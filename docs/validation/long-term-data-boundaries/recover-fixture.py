"""Extract the existing CI847 fixture; never generate or complete game data."""
import hashlib
import io
import json
import pathlib
import sys
import zipfile

archive, dest = map(pathlib.Path, sys.argv[1:])
assert hashlib.sha256(archive.read_bytes()).hexdigest() == '1eb388bd157eea3c6c81103111b53a560e59db2122cf9ecc526f60f2640817ce'
with zipfile.ZipFile(archive) as outer:
    name = 'test-results/annual-formal-progression--22abb-ame-and-PS-resume-at-1440px-chromium/trace.zip'
    with zipfile.ZipFile(io.BytesIO(outer.read(name))) as trace:
        for line in trace.read('1-trace.trace').decode().splitlines():
            event = json.loads(line)
            body = event.get('params', {}).get('body')
            if event.get('method') == 'fulfill' and isinstance(body, str):
                payload = body.encode()
                if hashlib.sha256(payload).hexdigest() == 'd6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9':
                    assert len(payload) == 33313071
                    assert not dest.exists(), 'refuse to overwrite evidence'
                    dest.write_bytes(payload)
                    print('extracted existing fixture:', dest, len(payload))
                    break
        else:
            raise RuntimeError('recorded fixture absent; do not regenerate as replacement')
