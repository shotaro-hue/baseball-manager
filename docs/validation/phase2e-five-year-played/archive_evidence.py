"""Losslessly retain an explicitly selected, closed validation artifact.

This is evidence storage, not a game-save format or portable-backup API.
Preserves paths, regular-file bytes, modes, uid/gid and mtime (ns via manifest).
Inode, ctime and atime are not part of the comparison. Unsupported file types,
hardlinks and xattrs fail closed. Call only after the producer/context stops.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import tarfile
import tempfile
import uuid

RESERVE = 1024**3


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        while block := f.read(1024**2):
            h.update(block)
    return h.hexdigest()


def tree(path):
    rows = {}
    for p in [path, *sorted(path.rglob('*'))] if path.is_dir() else [path]:
        s = p.lstat()
        if not (stat.S_ISDIR(s.st_mode) or stat.S_ISREG(s.st_mode)):
            raise ValueError('Unsupported file type: ' + str(p))
        if stat.S_ISREG(s.st_mode) and s.st_nlink != 1:
            raise ValueError('Hardlink: ' + str(p))
        if os.listxattr(p, follow_symlinks=False):
            raise ValueError('Unsupported xattrs: ' + str(p))
        rows[str(p.relative_to(path.parent))] = dict(
            kind='dir' if p.is_dir() else 'file', mode=stat.S_IMODE(s.st_mode),
            uid=s.st_uid, gid=s.st_gid, mtimeNs=s.st_mtime_ns,
            **(dict(bytes=s.st_size, sha256=digest(p)) if p.is_file() else {}))
    return rows


def overlaps(a, b):
    return a == b or a in b.parents or b in a.parents


def protect(source, root, report):
    if any((p/'HOLD.json').exists() for p in [root/'browser', report.parent, *source.parents] if p==root or root in p.parents):
        raise ValueError('Unsettled validation HOLD prohibits archival')
    if source.is_symlink() or source.resolve() != source:
        raise ValueError('Source path contains a symlink')
    if source == root or root not in source.parents:
        raise ValueError('Source outside evidence root')
    relative = source.relative_to(root).parts
    browser = report.parent.relative_to(root).parts
    if len(browser) != 1:
        raise ValueError('Expected report in a direct child of evidence root')
    allowed = ((len(relative) == 1 and source.name.startswith(('profile-before-', 'interrupted-profile-')))
               or (len(relative) == 2 and relative[0] == browser[0]
                   and (source.name.startswith(('restored-', 'inspected-world-')) or source.name == 'profile'))
               or (len(relative) == 1 and source.name.startswith('report-before-') and source.suffix == '.json')
               or (len(relative) == 3 and relative[0] == browser[0] and relative[1].startswith('audit-')
                   and source.name.startswith(tuple(str(y)+'-' for y in range(2026, 2031)))))
    if not allowed:
        raise ValueError('Source is not an allowed validation artifact')
    r = json.loads(report.read_text())
    protected = [report, Path(r['activeProfile']),
                 *(Path(x['backup']) for x in r.get('restores', [])), root/'archives']
    if r.get('protectedReport'):
        protected.append(Path(r['protectedReport']))
    if r.get('stages'):
        last = r['stages'][-1]
        protected.extend(report.parent.glob(
            f"inspected-world-{last['year']}-day-{last['day']}-r{last['revision']}-attempt-*.json"))
    if any(overlaps(source, p.resolve()) for p in protected):
        raise ValueError('Protected evidence source')
    assert_closed(source)


def assert_closed(source):
    if source.is_dir() and any(source.glob('Singleton*')):
        raise ValueError('Browser singleton marker: source not confirmed closed')
    # Observe open descriptors as an additional check, not a substitute for
    # sequencing after context.close(). Do not print other processes' arguments.
    for proc in Path('/proc').glob('[0-9]*'):
        try:
            args = (proc/'cmdline').read_bytes().split(b'\0')
            if ('--user-data-dir=' + str(source)).encode() in args:
                raise ValueError('Browser still uses source')
            for fd in (proc/'fd').iterdir():
                try:
                    target = fd.resolve(strict=True)
                    if target == source or source in target.parents:
                        raise ValueError('Open descriptor in source')
                except (FileNotFoundError, PermissionError):
                    pass
        except (FileNotFoundError, PermissionError, ProcessLookupError):
            pass


def persist(path, value):
    tmp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    with tmp.open('x') as f:
        json.dump(value, f, ensure_ascii=False, indent=2)
        f.write('\n')
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)
    fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def restore(archive, destination, rows):
    with tarfile.open(archive, 'r:gz') as f:
        members = f.getmembers()
        if len(members) != len(rows) or {m.name.rstrip('/') for m in members} != set(rows):
            raise ValueError('Archive member set mismatch')
        if any(not (m.isdir() or m.isreg()) or Path(m.name).is_absolute()
               or '..' in Path(m.name).parts for m in members):
            raise ValueError('Unsafe archive member')
        f.extractall(destination, filter='data')
    for name, row in sorted(rows.items(), key=lambda x: len(Path(x[0]).parts), reverse=True):
        p = destination/name
        os.chmod(p, row['mode'])
        os.utime(p, ns=(row['mtimeNs'], row['mtimeNs']))
    result = destination/next(iter(rows)).split('/')[0]
    if tree(result) != rows:
        raise ValueError('Extracted artifact differs from source manifest')
    return result


def archive(source, root, report):
    source, root, report = map(lambda p: Path(p).absolute(), (source, root, report))
    directory = root/'archives'
    directory.mkdir(exist_ok=True)
    with (directory/'archive.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        protect(source, root, report)
        key = hashlib.sha256(str(source.relative_to(root)).encode()).hexdigest()[:20]
        output = directory/(source.name + '-' + key + '.tar.gz')
        receipt = output.with_suffix(output.suffix + '.json')
        if output.exists() or receipt.exists():
            raise ValueError('Archive already exists; inspect its receipt before recovery')
        rows = tree(source)
        allocated = sum(p.lstat().st_blocks*512 for p in
                        ([source, *source.rglob('*')] if source.is_dir() else [source]))
        size = max(allocated, sum(x.get('bytes', 0) for x in rows.values()))
        if shutil.disk_usage(root).free < RESERVE + 2*size + 16*1024**2:
            raise ValueError('Insufficient space for archive, extraction and reserve')
        temporary = output.with_name(output.name + '.' + uuid.uuid4().hex + '.partial')
        with tarfile.open(temporary, 'w:gz', compresslevel=3, dereference=False) as f:
            f.add(source, arcname=source.name)
        with temporary.open('rb') as f:
            os.fsync(f.fileno())
        with tempfile.TemporaryDirectory(prefix='verify-', dir=directory) as working:
            restore(temporary, Path(working), rows)
        if tree(source) != rows:
            raise ValueError('Source changed during archival; original retained')
        protect(source, root, report)
        record = dict(source=str(source), archive=str(output), archiveBytes=temporary.stat().st_size,
                      archiveSha256=digest(temporary), sourceAllocatedBytes=allocated,
                      helperSha256=digest(Path(__file__)),
                      comparison='path/type/bytes/SHA256/mode/uid/gid/mtimeNs',
                      excludedMetadata=['inode', 'ctime', 'atime'], entries=rows,
                      extractionVerified=True, sourceCompacted=False)
        os.replace(temporary, output)
        persist(receipt, record)
        # The published, fsynced archive and manifest already contain the entire
        # artifact. A failure here leaves that recovery source intact.
        if source.is_dir():
            shutil.rmtree(source)
        else:
            source.unlink()
        parent_fd = os.open(source.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent_fd)
        finally:
            os.close(parent_fd)
        record['sourceCompacted'] = True
        persist(receipt, record)
        return {k: v for k, v in record.items() if k != 'entries'} | {'receipt': str(receipt)}


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path, nargs='?', help='Explicit closed artifact to retain')
    p.add_argument('--root', type=Path)
    p.add_argument('--report', type=Path)
    p.add_argument('--restore-receipt', type=Path)
    p.add_argument('--destination', type=Path)
    a = p.parse_args()
    if a.restore_receipt:
        if not a.destination or a.source:
            p.error('Restore requires --destination and no source')
        record = json.loads(a.restore_receipt.read_text())
        stored = Path(record['archive'])
        if digest(stored) != record['archiveSha256']:
            raise ValueError('Archive hash mismatch')
        a.destination.mkdir(parents=True, exist_ok=False)
        print(json.dumps(dict(restored=str(restore(stored, a.destination, record['entries'])))))
    else:
        if not (a.source and a.root and a.report):
            p.error('Archive requires source, --root and --report')
        print(json.dumps(archive(a.source, a.root, a.report), ensure_ascii=False))
