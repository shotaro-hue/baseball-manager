"""Start an identified local server or the exclusive continuation controller."""
import datetime,json,os,pathlib,subprocess,sys,time,urllib.request,fcntl
from server_control import listener_pids,verify_server
repo=pathlib.Path(__file__).resolve().parents[2];root=pathlib.Path(os.environ.get('PHASE2E_ROOT','/workspace/phase2e')).resolve();root.mkdir(parents=True,exist_ok=True)
mode=sys.argv[1];stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
env=os.environ.copy();env.setdefault('PHASE1F_URL','http://127.0.0.1:5173')
if mode=='server':
    lock=(root/'.server-launch.lock').open('a');fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    if listener_pids(5173):raise SystemExit('5173 is already occupied; identify/stop it before a new launch')
    command=['npm','run','dev','--','--host','0.0.0.0','--port','5173','--strictPort'];log=root/f'vite-detached-{stamp}.log'
elif mode=='runner':
    if (root/'browser/STOP').exists() or (root/'browser/HOLD.json').exists():raise SystemExit('STOP/HOLD retained; no runner launched')
    verify_server(repo,env['PHASE1F_URL'])
    command=[sys.executable,str(repo/'scripts/annual-played/continue-validated-save.py')];log=root/f'controller-{stamp}.log'
else:raise SystemExit('server or runner required')
with log.open('xb') as output:
    process=subprocess.Popen(command,cwd=repo,env=env,stdin=subprocess.DEVNULL,stdout=output,stderr=subprocess.STDOUT,start_new_session=True)
if mode=='server':
    for attempt in range(40):
        if process.poll() is not None:raise SystemExit('Vite exited; inspect '+str(log))
        try:
            owners=verify_server(repo,'http://127.0.0.1:5173',parent=process.pid)
            with urllib.request.urlopen('http://127.0.0.1:5173/baseball-manager/e2e/fixtures/phase1d/index.html',timeout=2) as response:
                if response.status==200:break
        except (OSError,RuntimeError):time.sleep(.5)
    else:raise SystemExit('Identified Vite server not ready; inspect '+str(log))
record=dict(mode=mode,pid=process.pid,startedAt=stamp,command=command,log=str(log))
(root/f'launch-{mode}-{stamp}.json').write_text(json.dumps(record,indent=2)+'\n');(root/f'{mode}-launch.json').write_text(json.dumps(record,indent=2)+'\n');print(json.dumps(record))
