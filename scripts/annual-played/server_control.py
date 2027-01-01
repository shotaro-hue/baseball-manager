"""Identify the local Vite listener; a fallback port never proves readiness."""
import os
from pathlib import Path
from urllib.parse import urlparse

def listener_pids(port):
    inodes=set()
    for name in ['tcp','tcp6']:
        for line in Path('/proc/net',name).read_text().splitlines()[1:]:
            row=line.split()
            if int(row[1].split(':')[1],16)==port and row[3]=='0A':inodes.add(row[9])
    owners=set()
    for proc in Path('/proc').glob('[0-9]*'):
        try:
            for fd in (proc/'fd').iterdir():
                try:
                    if os.readlink(fd).removeprefix('socket:[').removesuffix(']') in inodes:owners.add(int(proc.name))
                except (FileNotFoundError,PermissionError,ProcessLookupError):pass
        except (FileNotFoundError,PermissionError,ProcessLookupError):pass
    return owners

def is_descendant(pid,parent):
    while pid>1:
        if pid==parent:return True
        try:pid=int(Path('/proc',str(pid),'stat').read_text().split(') ')[1].split()[1])
        except (FileNotFoundError,ProcessLookupError):return False
    return False

def verify_server(repo,url,parent=None):
    parsed=urlparse(url)
    if parsed.scheme!='http' or parsed.hostname not in ['127.0.0.1','localhost'] or parsed.path not in ['','/']:raise RuntimeError('Only an identified local Vite server is admitted')
    owners=listener_pids(parsed.port or 80)
    if not owners:raise RuntimeError('No identified Vite listener')
    for pid in owners:
        proc=Path('/proc',str(pid));args=(proc/'cmdline').read_bytes().split(b'\0')
        if (proc/'cwd').resolve()!=repo or not any(b'vite' in a and (b'node_modules/' in a) for a in args) or (parent is not None and not is_descendant(pid,parent)):
            raise RuntimeError('Listener does not belong to this Vite checkout/launch')
    return sorted(owners)
