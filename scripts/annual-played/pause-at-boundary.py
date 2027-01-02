"""Request the existing STOP only after a completed checkpoint publishes its protection manifest."""
import datetime,json,sys,time,os
from pathlib import Path
root=Path(os.environ.get('PHASE2E_ROOT','/workspace/phase2e')).resolve(); expected=sys.argv[1]
manifest=root/'browser/archive-protected.json';stop=root/'browser/STOP'
while not stop.exists():
    try:
        data=json.loads(manifest.read_text())
        if data.get('lastBoundary')==expected:
            record=dict(reason='Planned resource projection recheck after completed checkpoint',boundary=expected,
                        at=datetime.datetime.now(datetime.timezone.utc).isoformat())
            with stop.open('x') as f:json.dump(record,f)
            (root/('pause-request-'+expected+'.json')).write_text(json.dumps(record,indent=2)+'\n')
            print(json.dumps(record),flush=True)
            break
    except (FileNotFoundError,json.JSONDecodeError):
        pass
    time.sleep(1)
