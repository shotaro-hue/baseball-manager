"""Read the large report only in a short-lived process while no browser writer runs."""
import json,re,sys,os
from pathlib import Path
root=Path(os.environ.get('PHASE2E_ROOT','/workspace/phase2e')).resolve()
if (root/'browser/HOLD.json').exists():raise SystemExit('HOLD prohibits state inspection')
if (root/'browser/STOP').exists() and '--preservation' not in sys.argv:
    print(json.dumps(dict(stopPresent=True)));sys.exit(0)
arguments=[a for a in sys.argv[1:] if a!='--preservation'];path=Path(arguments[0]) if arguments else root/'browser/report.json';r=json.loads(path.read_text());s=r['stages'][-1]
f=r.get('failure') or {};message=f.get('message','');request=r.get('lastBatchRequest');o=(r.get('timeoutObservations') or [None])[-1]
obs=None if o is None else {k:o.get(k) for k in ['batch','operation','version','endReason','observerError','failureCaughtAt','artifact']}
state=dict(years=r.get('years'),seed=r.get('seed'),policy=r.get('policy'),saveId=r.get('saveId'),activeProfile=r.get('activeProfile'),complete=r.get('complete',False),
 stage={k:s.get(k) for k in ['label','saveId','year','day','revision','phase','load','archive','hashes','resources','logicalBytes','counts','observedAt','loadAndObserveMs','postseason','myId','postingDenialProof','renewalOfferProof','renewalInvariantHash']},
 teamIds=sorted(t['id'] for t in s['teams']),teamDays=[sum(t.get(k,0) for k in ['wins','losses','draws','noContests']) for t in s['teams']],
 results=s['results'],clubResultRange=s.get('clubResultRange'),pageErrors=r['pageErrors'],lastBatchRequest=request,lastPostseasonRequest=r.get('lastPostseasonRequest'),lastRenewalOfferRequest=r.get('lastRenewalOfferRequest'),attemptCount=len(r['attempts']),lastPostingDenialRequest=r.get('lastPostingDenialRequest'),postseasonSingle=r.get('postseasonSingle',False),observation=obs,
 failure=dict(caughtAt=f.get('caughtAt'),message=message,observerError=f.get('observerError')),
 knownBatchWait=bool(f and 'regularSeason' in message and 'ホームへ戻る' in message and re.search(r'Timeout:\s*120000ms',message)),
 knownPostseasonWait=bool(f and 'at postseason (' in message and ('正式保存済み' in message or '正式保存を確認しています' in message) and re.search(r'Timeout:\s*120000ms',message)),
 knownRenewalOfferWait=bool(f and 'at offseason (' in message and "name: 'この条件で提示する'" in message and 'locator.click: Timeout 30000ms exceeded' in message and 'performing click action' in message),
 knownPostingDenialWait=bool(f and 'at offseason (' in message and "name: '拒否を確定する'" in message and 'locator.click: Timeout 30000ms exceeded' in message and 'performing click action' in message),
 lastAttempt=r['attempts'][-1],checkpointSources=[x['backup'] for x in r.get('restores',[])],restoredLabels=[x['label'] for x in r.get('restores',[])])
print(json.dumps(state,ensure_ascii=False))
