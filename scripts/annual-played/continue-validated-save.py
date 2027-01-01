"""Resume only a failed batch whose UI settled and whose native cold read proves every game saved.

Never edits report/game data, clears STOP, retries an assertion, or treats a
failed wait as passing. Unknown errors and unconfirmed progress stop for review.
"""
import datetime,fcntl,importlib.util,json,os,shutil,subprocess,sys,uuid,re
from pathlib import Path
root=Path(os.environ.get('PHASE2E_ROOT','/workspace/phase2e')).resolve();repo=Path(__file__).resolve().parents[2];out=root/'browser'
env=os.environ.copy();env.setdefault('PHASE1F_URL','http://127.0.0.1:5173')
journal=root/('continuation-'+datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'.json')
events=[]
spec=importlib.util.spec_from_file_location('archive_evidence',repo/'docs/validation/phase2e-five-year-played/archive_evidence.py')
archive_module=importlib.util.module_from_spec(spec);spec.loader.exec_module(archive_module)
def initialize(preservation=False):
    global lock
    out.mkdir(parents=True,exist_ok=True)
    if (out/'HOLD.json').exists() or ((out/'STOP').exists() != preservation):raise SystemExit('STOP/HOLD prohibits this controller mode')
    lock=(out/'.validation.lock').open('a');fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    for proc in Path('/proc').glob('[0-9]*'):
        try:
            args=(proc/'cmdline').read_bytes().split(b'\0')
            if any(x.endswith(b'/scripts/validate-phase1f-browser.mjs') or x==b'scripts/validate-phase1f-browser.mjs' for x in args):
                raise SystemExit('A validation/inspection process is already active: '+proc.name)
        except (FileNotFoundError,PermissionError,ProcessLookupError):pass
def atomic_json(path,value):
    temporary=path.with_name(path.name+'.tmp')
    with temporary.open('w') as f:json.dump(value,f);f.flush();os.fsync(f.fileno())
    temporary.replace(path)

def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def publish(event):
    events.append(dict(at=now(),**event));journal.write_text(json.dumps(events,ensure_ascii=False,indent=2)+'\n')
    (root/'continuation-status.json').write_text(json.dumps(events[-1],ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(events[-1],ensure_ascii=False),flush=True)
def read_state(path=None,preservation=False):
    # A separate process releases the full report graph before the next browser.
    if (out/'HOLD.json').exists():raise SystemExit('HOLD prohibits state inspection')
    if (out/'STOP').exists() and not preservation:
        publish(dict(action='STOP-present-no-state-parser'));raise SystemExit(0)
    command=[sys.executable,str(Path(__file__).with_name('read-validation-state.py'))]+([str(path)] if path else [])+(['--preservation'] if preservation else [])
    p=subprocess.run(command,cwd=repo,env=env,text=True,capture_output=True,check=True)
    value=json.loads(p.stdout)
    if value.get('stopPresent'):
        publish(dict(action='STOP-observed-by-state-parser'));raise SystemExit(0)
    if path is None:
        global current_source
        current_source=Path(value['activeProfile'])
        if current_source.resolve()!=current_source or current_source.parent!=out:raise SystemExit('Source profile must belong to the canonical formal output')
    return value
def run(inspect=False,output=None,source_profile=None,copy_verified=False,preservation=False):
    output=output or out
    if (out/'HOLD.json').exists() or ((out/'STOP').exists() != preservation):
        publish(dict(action='STOP-or-HOLD-present-child-not-started'));return None
    command=['node',str(repo/'scripts/validate-phase1f-browser.mjs'),str(output),'--years=5','--batch-cap=5','--resume']
    command+=['--inspect-only'] if inspect else ['--gm-policy-approved','--archive-closed-profiles','--observe-batch-timeout']
    source_profile=source_profile or current_source
    target_profile=Path(json.loads((output/'report.json').read_text())['activeProfile']) if inspect else source_profile
    if source_profile.parent!=out or source_profile.resolve()!=source_profile:raise RuntimeError('Noncanonical formal profile')
    if inspect and (not copy_verified or target_profile==source_profile):raise RuntimeError('Inspection requires a verified separate copy')
    spec=importlib.util.spec_from_file_location('server_control',Path(__file__).with_name('server_control.py'));server=importlib.util.module_from_spec(spec);spec.loader.exec_module(server);server.verify_server(repo,env['PHASE1F_URL'])
    control_dir=out/'.admissions';control_dir.mkdir(exist_ok=True);token=uuid.uuid4().hex
    control=(control_dir/(token+'.json')).resolve();active=(out/'.validation-active.json').resolve()
    owner=dict(pid=os.getpid(),startTicks=Path('/proc/self/stat').read_text().split(') ')[1].split()[19])
    state=dict(token=token,owner=owner,child=None,formalOut=str(out),sourceProfile=str(source_profile),allowedOut=str(output.resolve()),allowedProfile=str(target_profile.resolve()),mode='inspect' if inspect else 'validation',copyVerified=copy_verified,lockPath=str((out/'.validation.lock').resolve()),activeFile=str(active))
    atomic_json(control,state);atomic_json(active,dict(token=token,stateFile=str(control)))
    command.append('--control-state='+str(control))
    state['allowedArgs']=command[2:]
    if preservation:
        import hashlib
        if not inspect or not copy_verified:raise RuntimeError('Preservation requires verified inspection copy')
        state.update(mode='preservation',stopSha256=hashlib.sha256((out/'STOP').read_bytes()).hexdigest())
    atomic_json(control,state)
    stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    log=root/('controlled-'+('inspect-' if inspect else 'run-')+stamp+'-'+uuid.uuid4().hex[:6]+'.log')
    with log.open('xb') as f:
        child=subprocess.Popen(command,cwd=repo,env=env,stdin=subprocess.DEVNULL,stdout=f,stderr=subprocess.STDOUT,start_new_session=True)
        state['child']=dict(pid=child.pid,startTicks=Path('/proc/'+str(child.pid)+'/stat').read_text().split(') ')[1].split()[19]);atomic_json(control,state)
        record=dict(pid=child.pid,startedAt=stamp,command=command,log=str(log),kind='inspect' if inspect else 'validation')
        (root/'runner-launch.json').write_text(json.dumps(record,indent=2)+'\n')
        publish(dict(action='launched',**record))
        code=child.wait()
    publish(dict(action='exited',code=code,log=str(log)))
    return code
def healthy(s):
    return s['years']==5 and s['stage']['load']['source']=='primary' and s['stage']['load'].get('status')=='primary' and s['pageErrors']==[] and s['stage']['archive']['status']!='incomplete'
def posting_denial_matches(s,g,request):
    try:
        before=s['stage'];p=g.get('postingDenialProof') or {};c=p.get('command') or {};r=p.get('sourceRequest') or {};application=p.get('application') or {};decision=p.get('decisionRecord') or {};owner=p.get('originalRequest') or {}
        if any(type(request.get(k)) is not int or request[k]<0 for k in ['revision','transactions','applications']):return False
        identity=json.loads(p['transactionId'])
        return (request['revision']==before['revision'] and request['transactions']==before['counts']['transactions'] and request['applications']==before['counts']['postingApplications']
            and g['revision']==request['revision']+1 and g['myId']==request['teamId']==before['myId']
            and g['counts']['transactions']==p['transactions']==request['transactions']+1 and g['counts']['postingApplications']==p['applications']==request['applications']+1
            and identity==['human-posting-decision',r] and c['id']==p['transactionId'] and c['type']=='decide-posting' and c['decision']=='reject'
            and r['saveId']==s['saveId'] and r['baseRevision']==request['revision'] and r['season']==request['year'] and r['teamId']==request['teamId'] and r['decision']=='reject'
            and decision['id']==p['transactionId'] and decision['kind']=='decision' and decision['decision']=='reject' and decision['requestId']==c['requestId']
            and owner['id']==c['requestId'] and owner['season']==request['year'] and owner['teamId']==request['teamId'] and owner['playerId']==application['playerId']
            and c['requestId']==r['requestId']==application['id'] and application['season']==request['year'] and application['teamId']==request['teamId'] and application['status']=='rejected'
            and p['predecessorEconomyHash']==before['hashes'][1] and all(g['hashes'][i]==before['hashes'][i] for i in [0,*range(2,13)]))
    except (KeyError,TypeError,IndexError,ValueError):return False

def renewal_offer_matches(s,g,request):
    try:
        child=subprocess.Popen(['node',str(repo/'scripts/annual-played/verify-renewal-readback.mjs')],
            stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,cwd=repo,env=env)
        stdout,_=child.communicate(json.dumps(dict(expected=request,data=g)))
        return child.returncode==0 and json.loads(stdout).get('ok') is True
    except (OSError,ValueError,TypeError):return False

def eligible(s):
    o=s['observation'];renewal=bool(s.get('knownRenewalOfferWait'));denial=bool(not renewal and s.get('knownPostingDenialWait'));ps=bool(not renewal and not denial and s.get('knownPostseasonWait') and s.get('postseasonSingle'))
    request=s.get('lastRenewalOfferRequest') if renewal else s.get('lastPostingDenialRequest') if denial else s.get('lastPostseasonRequest') if ps else s['lastBatchRequest']
    denial_ok=(denial and request and type(request.get('count')) is int and request['count']==1 and type(request.get('teamId')) is int and request['teamId'] in range(12) and o and o.get('operation')=='posting-denial' and request.get('revision')==s['stage']['revision'] and request.get('year')==s['stage']['year'] and request.get('day')==s['stage']['day']==144 and s['stage']['phase']=='offseason' and request.get('teamId')==s['stage'].get('myId') and all(type(request.get(k)) is int and request[k]>=0 for k in ['revision','transactions','applications']))
    renewal_ok=(renewal and request and o and o.get('operation')=='renewal-offer' and request.get('saveId')==s['saveId']
        and type(request.get('attempt')) is int and request['attempt']==s.get('attemptCount')
        and isinstance(request.get('startedAt'),str) and s['lastAttempt'].get('time','z')<=request['startedAt']<=s['failure'].get('caughtAt','')
        and request.get('year')==s['stage']['year'] and request.get('day')==s['stage']['day']==144 and s['stage']['phase']=='offseason'
        and type(request.get('teamId')) is int and request['teamId'] in range(12) and request['teamId']==s['stage'].get('myId')
        and type(request.get('revision')) is int and request['revision']==s['stage']['revision']
        and type(request.get('salary')) is int and request['salary']>0 and type(request.get('years')) is int and request['years'] in range(1,8)
        and isinstance(request.get('playerId'),str) and bool(request['playerId'])
        and request.get('hashes')==s['stage'].get('hashes') and request.get('counts')==s['stage'].get('counts'))
    kind_ok=renewal_ok or denial_ok or (ps and request and request['count']==1 and o and o.get('operation')=='postseason') or (not renewal and not denial and not ps and s['knownBatchWait'])
    return (healthy(s) and kind_ok and request and o and o['batch']==request and o['endReason']=='result-visible-and-queue-idle' and not s['failure']['observerError'])
def verify(s):
    if (out/'STOP').exists() or (out/'HOLD.json').exists():
        publish(dict(action='STOP-present-no-verification'));return False
    if not eligible(s):
        publish(dict(action='stopped-unconfirmed-operation-no-verification'));return False
    renewal=bool(s.get('knownRenewalOfferWait'));denial=bool(not renewal and s.get('knownPostingDenialWait'));ps=bool(not renewal and not denial and s.get('knownPostseasonWait') and s.get('postseasonSingle'))
    request=s['lastRenewalOfferRequest'] if renewal else s['lastPostingDenialRequest'] if denial else s['lastPostseasonRequest'] if ps else s['lastBatchRequest'];before=s['stage'];save_id=s['saveId'];from_day=144 if ps or denial or renewal else request['day'];expected=144 if ps or denial or renewal else min(144,request['day']+request['count'])
    source=Path(s['activeProfile']);assert source.is_dir() and source.resolve()==source and root in source.parents
    archive_module.assert_closed(source)
    source_manifest=archive_module.tree(source)
    allocated=sum(p.lstat().st_blocks*512 for p in [source,*source.rglob('*')])
    if shutil.disk_usage(root).free<1024**3+2*allocated:
        publish(dict(action='stopped-verification-space-reserve'));return False
    probe=root/('cold-verification-'+uuid.uuid4().hex);probe.mkdir();profile=probe/'profile'
    shutil.copytree(source,profile,symlinks=True)
    normalize=lambda rows,name:{('.' if k==name else k[len(name)+1:]):v for k,v in rows.items()}
    assert normalize(archive_module.tree(profile),profile.name)==normalize(source_manifest,source.name)
    assert archive_module.tree(source)==source_manifest
    thin=dict(years=5,batchCap=5,seed=s['seed'],policy=s['policy'],saveId=save_id,activeProfile=str(profile),stages=[],pageErrors=[],complete=False,verificationFromDay=1 if ps or denial or renewal else request['day'],attempts=[dict(s['lastAttempt'],sourceReference=True)],sourceReport=str(out/'report.json'))
    if renewal:thin['verificationRenewalOffer']=request
    if denial:thin['verificationPostingDenial']={k:request[k] for k in ['revision','transactions','applications']}
    (probe/'report.json').write_text(json.dumps(thin))
    if run(inspect=True,output=probe,source_profile=source,copy_verified=True)!=0:
        publish(dict(action='stopped-native-inspection-failed',retainedProbe=str(probe)));return False
    if (out/'STOP').exists():
        publish(dict(action='STOP-present-probe-retained',retainedProbe=str(probe)));return False
    after=read_state(probe/'report.json');g=after['stage'];new=[x for x in after['results'] if (1 if ps or denial or renewal else request['day'])<=int(x['day'])<expected]
    clubs=after['clubResultRange'] or []
    played=(len(clubs)==12 and sorted(x['teamId'] for x in clubs)==list(range(12)) and all(sorted(x['day'] for x in t['results'])==list(range(1 if ps or denial or renewal else request['day'],expected)) and all(x['outcome'] is None for x in t['results']) for t in clubs))
    operation_ok=True
    if ps:
        prior_ps=before.get('postseason') or {};next_ps=g.get('postseason') or {};receipt=next_ps.get('lastReceipt') or {};steps=receipt.get('steps') or []
        operation_ok=(len(steps)==1 and steps[0].get('kind') in ['game','rest'] and receipt.get('kind')=='annual-postseason' and receipt.get('season')==request['year'] and receipt.get('baseRevision')==request['revision'] and receipt.get('revision')==g['revision']==request['revision']+1 and receipt.get('completed')==int(steps[0]['kind']=='game') and next_ps.get('played')==request['fromPlayed']+receipt['completed'] and bool(prior_ps.get('pastHistoryHash')) and prior_ps.get('pastHistoryHash')==next_ps.get('pastHistoryHash') and all(before['hashes'][i]==g['hashes'][i] for i in [3,4,5,6,7]))
    if denial:operation_ok=posting_denial_matches(s,g,request)
    if renewal:operation_ok=renewal_offer_matches(s,g,request)
    valid=(healthy(after) and after['saveId']==save_id and g['year']==request['year'] and g['phase']==('offseason' if denial or renewal else 'season') and g['day']==expected and g['revision']>before['revision'] and after['teamIds']==list(range(12)) and all(n==expected-1 for n in after['teamDays']) and len(new)==(143 if ps or denial or renewal else expected-request['day']) and all(x.get('log',0)>0 and x.get('outcome') is None for x in new) and played and operation_ok and archive_module.tree(source)==source_manifest and after['lastAttempt']['productTree']==s['lastAttempt']['productTree'] and after['lastAttempt']['productDiffSha256']==s['lastAttempt']['productDiffSha256'])
    publish(dict(action='native-progress-confirmed' if valid else 'stopped-native-progress-mismatch',operation='renewal-offer' if renewal else 'posting-denial' if denial else 'postseason-single' if ps else 'regularSeason',fromDay=from_day,expectedDay=expected,stage=g,originalWaitPassed=False,originalFailure=s['failure'],newResults=[] if ps or denial or renewal else new,sourceProfile=str(source),verificationProfile=str(profile)))
    if not valid:return False
    # The derived verification profile is temporary. The original closed save
    # has never been mounted by this inspection and remains the continuation.
    if (out/'STOP').exists():
        publish(dict(action='STOP-present-before-probe-retention',retainedProbe=str(probe)));return False
    protection=out/'verification-protected.json'
    protection.write_text(json.dumps(dict(protectedReport=str(out/'report.json'),activeProfile=str(source),restores=[dict(backup=p) for p in s['checkpointSources']],stages=[{k:before[k] for k in ['year','day','revision']}])))
    retained=root/('report-before-cold-verification-'+probe.name+'.json');(probe/'report.json').rename(retained)
    a=subprocess.run([sys.executable,str(repo/'docs/validation/phase2e-five-year-played/archive_evidence.py'),str(retained),'--root',str(root),'--report',str(protection)],cwd=repo,env=env,text=True,capture_output=True,check=True)
    publish(dict(action='verification-report-retained',archive=json.loads(a.stdout)))
    shutil.rmtree(profile)
    return True
def preserve_inspect():
    """Keep STOP, hash-check a separate native copy, and never mount the source."""
    initialize(preservation=True)
    s=read_state(preservation=True);source=Path(s['activeProfile'])
    archive_module.assert_closed(source)
    rows=archive_module.tree(source)
    allocated=sum(p.lstat().st_blocks*512 for p in [source,*source.rglob('*')])
    if shutil.disk_usage(root).free<1024**3+2*allocated+32*1024**2:raise RuntimeError('Insufficient copy/inspection reserve')
    probe=root/('preservation-inspection-'+uuid.uuid4().hex);probe.mkdir();profile=probe/'profile'
    shutil.copytree(source,profile)
    normalize=lambda values,name:{('.' if k==name else k[len(name)+1:]):v for k,v in values.items()}
    if normalize(archive_module.tree(profile),profile.name)!=normalize(rows,source.name) or archive_module.tree(source)!=rows:raise RuntimeError('Copy/source manifest mismatch')
    thin=dict(years=5,batchCap=5,seed=s['seed'],policy=s['policy'],saveId=s['saveId'],activeProfile=str(profile),stages=[],pageErrors=[],complete=False,attempts=[dict(s['lastAttempt'],sourceReference=True)],sourceReport=str(out/'report.json'))
    (probe/'report.json').write_text(json.dumps(thin))
    code=run(inspect=True,output=probe,source_profile=source,copy_verified=True,preservation=True)
    after=read_state(probe/'report.json',preservation=True)
    stable=archive_module.tree(source)==rows
    valid=(code==0 and stable and healthy(after) and after['saveId']==s['saveId'] and all(after['stage'][k]==s['stage'][k] for k in ['year','day','revision','hashes','counts']))
    receipt=root/('preservation-receipt-'+uuid.uuid4().hex+'.json')
    atomic_json(receipt,dict(valid=valid,sourceProfile=str(source),sourceManifest=rows,reportSha256=archive_module.digest(out/'report.json'),saveId=s['saveId'],stage={k:after['stage'][k] for k in ['year','day','revision','hashes','counts','load']},productTree=s['lastAttempt']['productTree'],originalFailure=s['failure'],STOPRetained=(out/'STOP').exists()))
    publish(dict(receipt=str(receipt),action='preservation-inspection-confirmed' if valid else 'preservation-inspection-mismatch',probe=str(probe),sourceUnchanged=stable,stage=after['stage'],STOPRetained=(out/'STOP').exists()))
    return 0 if valid else 1

def complete_native_stage(stage):
    keys=['contracts','reservations','resolutions','transactions','postingApplications','transitionReceipts','authorizations','oneOffCosts','teamHistory']
    return (isinstance(stage,dict) and all(type(stage.get(k)) is int for k in ['year','day','revision'])
        and 2026<=stage['year']<=2031 and 1<=stage['day']<=144 and stage['revision']>=0
        and isinstance(stage.get('load'),dict) and stage['load'].get('source')=='primary' and stage.get('load',{}).get('status')=='primary'
        and isinstance(stage.get('hashes'),list) and len(stage['hashes'])==13
        and all(isinstance(h,str) and re.fullmatch('[a-f0-9]{64}',h) for h in stage['hashes'])
        and isinstance(stage.get('counts'),dict) and all(k in stage['counts'] for k in keys)
        and all(type(v) is int and v>=0 for v in stage['counts'].values()))

def reviewed_native_receipt(s,path):
    try:
        path=Path(path).resolve()
        if root not in path.parents:return False
        receipt=json.loads(path.read_text());source=Path(s['activeProfile']);archive_module.assert_closed(source)
        valid=(complete_native_stage(s['stage']) and complete_native_stage(receipt.get('stage')) and healthy(s) and receipt['valid'] is True and receipt['STOPRetained'] is True
            and receipt['sourceProfile']==str(source) and receipt['sourceManifest']==archive_module.tree(source)
            and receipt['reportSha256']==archive_module.digest(out/'report.json') and receipt['saveId']==s['saveId']
            and receipt['productTree']==s['lastAttempt']['productTree']
            and all(receipt['stage'][k]==s['stage'][k] for k in ['year','day','revision','hashes','counts','load']))
        if valid:publish(dict(action='reviewed-same-native-state-original-failure-retained',receipt=str(path),originalFailure=s['failure']))
        return valid
    except (OSError,ValueError,KeyError,TypeError):return False

def main():
    if '--preserve-inspect' in sys.argv:return preserve_inspect()
    if (out/'STOP').exists() or (out/'HOLD.json').exists():
        publish(dict(action='STOP-present-no-initial-read'));return 0
    initialize()
    initial=read_state()
    if initial['failure']['message']:
        receipt=next((a.split('=',1)[1] for a in sys.argv if a.startswith('--reviewed-native-receipt=')),None)
        if not (receipt and reviewed_native_receipt(initial,receipt)) and (not eligible(initial) or not verify(initial)):
            publish(dict(action='stopped-initial-failure-needs-review'));return 1
    del initial
    while not (out/'STOP').exists():
        started=now();code=run()
        if (out/'STOP').exists():
            publish(dict(action='paused-for-resource-review',code=code));break
        s=read_state()
        if code==0 and s['complete']:
            publish(dict(action='game-complete-pending-full-audit',stage=s['stage'],originalFailuresRemainRecorded=True));break
        if (out/'STOP').exists():
            publish(dict(action='paused-for-resource-review',stage=s['stage'],restoredLabels=s['restoredLabels']));break
        if not (code!=0 and eligible(s) and s['failure']['caughtAt'] and datetime.datetime.fromisoformat(s['failure']['caughtAt'].replace('Z','+00:00'))>=datetime.datetime.fromisoformat(started)):
            publish(dict(action='stopped-unexpected-or-unconfirmed-failure',code=code,stage=s['stage'],failure=s['failure'],observation=s['observation']));break
        if not verify(s):break
        del s
    else:
        publish(dict(action='STOP-present-no-run'))

if __name__=='__main__':
    sys.exit(main())
