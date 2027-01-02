import json,time,shutil,pathlib,datetime
root=pathlib.Path('/workspace/phase2e')
(root/'browser').mkdir(parents=True,exist_ok=True)
while not (root/'MONITOR-DONE').exists():
    current=int(pathlib.Path('/sys/fs/cgroup/memory.current').read_text())
    limit=int(pathlib.Path('/sys/fs/cgroup/memory.max').read_text())
    stats=dict(line.split() for line in pathlib.Path('/sys/fs/cgroup/memory.stat').read_text().splitlines())
    headroom=limit-current+int(stats['inactive_file'])
    disk=shutil.disk_usage(root)
    row=dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),memoryCurrent=current,memoryLimit=limit,inactiveFile=int(stats['inactive_file']),memoryHeadroom=headroom,diskFree=disk.free,events=pathlib.Path('/sys/fs/cgroup/memory.events').read_text())
    with (root/'resources.jsonl').open('a') as f: f.write(json.dumps(row)+'\n')
    if headroom<768*1024**2 or disk.free<1024**3:
        (root/'browser'/'STOP').write_text(json.dumps(row))
    time.sleep(5)
