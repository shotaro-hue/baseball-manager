"""Summarize retained browser observations; never invent missing measurements."""
import argparse, collections, gzip, hashlib, json
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('raw',type=Path);p.add_argument('destination',type=Path);p.add_argument('--partial',action='store_true')
p.add_argument('--report',type=Path)
a=p.parse_args()
report_path=a.report or a.raw/'browser/report.json'
container=report_path.read_bytes()
report_bytes=gzip.decompress(container) if report_path.suffix=='.gz' else container
r=json.loads(report_bytes)
audit_path=a.raw/'browser/checkpoint-audit.json'
audit=json.loads(audit_path.read_text()) if audit_path.exists() else {}
assert r['years']==5
required=[f'{y}-{k}' for y in range(2026,2031) for k in ['year-end','spring','next-year-first-game']]
restores={x['label']:x for x in r.get('restores',[])}
if not a.partial:
    assert r['complete'] and audit['complete']
    assert all(k in restores and restores[k]['domain']['saveId']==r['saveId'] for k in required)
    assert len(audit['boundaries'])==16 and all(len(x['generations'])==3 for x in audit['boundaries'])
    assert r['stages'][-1]['year']==2031 and r['stages'][-1]['day']==3
initial={str(p['id']):p for t in r['stages'][0]['league'] for p in t['roster']['players']}
initial_dev={k for k,p in initial.items() if p['development']}
leagues=[]
for s in r['stages']:
    if not s.get('league'):continue
    teams=[]
    for t in s['league']:
        roster=t['roster']; players=roster['players']; ids={str(p['id']) for p in players}
        teams.append(dict(id=t['id'],name=t['name'],record=next(x for x in s['teams'] if x['id']==t['id']),**{k:v for k,v in roster.items() if k!='players'},
            finance=t['finance'],budgets=t['budgets'],initialPlayersRetained=len(ids&initial.keys()),
            newToInitialCohort=len(ids-initial.keys()),initialDevelopmentRetained=len(ids&initial_dev),
            initialDevelopmentNowControlled=sum(str(p['id']) in initial_dev and not p['development'] for p in players)))
    leagues.append(dict(label=s['label'],operatingYear=s['operatingYear'],year=s['year'],day=s['day'],phase=s['phase'],observedAt=s['observedAt'],teams=teams))
years=[]
for y in range(2026,2031):
    stages=[s for s in r['stages'] if s['operatingYear']==y]
    batches=[b for b in r.get('gameBatches',[]) if b['year']==y]
    years.append(dict(year=y,observed=bool(stages),last=stages[-1]['label'] if stages else None,
        batchGames=sum(b['to']-b['from'] for b in batches) if batches else None,batchWallMs=sum(b['wallMs'] for b in batches) if batches else None,
        cpuContracts=[b for b in r.get('cpuContracts',[]) if b['year']==y],
        marketTurns=[b for b in r.get('marketTurns',[]) if b.get('year')==y],
        springTransitions=[b for b in r.get('springTransitions',[]) if b['year']==y],
        maxObservedNodeRssBytes=max((s['resources']['nodeRssBytes'] for s in stages),default=None),
        maxObservedBrowserRssKiB=max((s['resources']['browserRssKiB'] or 0 for s in stages),default=None),
        maxObservedWorldBytes=max((s['logicalBytes'] for s in stages),default=None)))
resources=[json.loads(line) for line in (a.raw/'resources.jsonl').read_text().splitlines()]
manifest={}
for path in sorted(a.raw.rglob('*')):
    if not path.is_file() or path.suffix not in ['.json','.jsonl','.log','.mjs','.py','.gz']:continue
    # Profile internals are represented by the all-store proof, not mislabeled
    # as a byte-for-byte portable backup manifest.
    if any(part.startswith(('profile','checkpoint-','restored-','audit-')) for part in path.relative_to(a.raw).parts[:-1]):continue
    h=hashlib.sha256()
    with path.open('rb') as f:
        while block:=f.read(1024**2):h.update(block)
    manifest[str(path.relative_to(a.raw))]=dict(bytes=path.stat().st_size,sha256=h.hexdigest())
result=dict(sourceReport=dict(path=str(report_path),uncompressedBytes=len(report_bytes),uncompressedSha256=hashlib.sha256(report_bytes).hexdigest(),containerBytes=len(container),containerSha256=hashlib.sha256(container).hexdigest()),baseline='5a90270c7d952dc18eab1172c68f1797ff23512f',saveId=r.get('saveId'),complete=r.get('complete',False),
    auditComplete=audit.get('complete',False),requiredBoundaries=required,completedBoundaries=[k for k in required if k in restores],
    final={k:r['stages'][-1][k] for k in ['label','year','day','revision','phase','logicalBytes','counts']},
    years=years,leagues=leagues,restores=r.get('restores',[]),audit=audit,
    resources=dict(samples=len(resources),memoryLimit=resources[0]['memoryLimit'],
        minimumMemoryHeadroom=min(x['memoryHeadroom'] for x in resources),minimumDiskFree=min(x['diskFree'] for x in resources),lastEvents=resources[-1]['events']),
    attempts=r.get('attempts'),failures=r.get('failures',[])+([r['failure']] if r.get('failure') else []),timeoutObservations=r.get('timeoutObservations',[]),
    pageErrors=r['pageErrors'],rawRoot=str(a.raw),retention='Cloud disk lifetime only; not permanent external backup',manifest=manifest)
a.destination.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:result[k] for k in ['complete','auditComplete','completedBoundaries','final']},ensure_ascii=False))
