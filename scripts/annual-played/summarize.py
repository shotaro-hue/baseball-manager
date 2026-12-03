"""Small, inspectable evidence only; raw reports/checkpoints remain outside Git."""
import argparse, collections, gzip, hashlib, json, math
from pathlib import Path
p = argparse.ArgumentParser()
p.add_argument('--input', required=True); p.add_argument('--output', required=True)
p.add_argument('--seeds', nargs='+', type=int, default=[20261129,20261130,20261201,20261202,20261203])
a = p.parse_args()
old = {r['seed']: r for r in json.load(gzip.open('docs/validation/cpu-finance-health/after.json.gz'))}
results = []
for seed in a.seeds:
    path = Path(a.input) / f'{seed}.json'; raw = path.read_bytes(); r = json.loads(raw)
    assert r['stage'] == 'cpu-contracts-and-market'
    checkpoint = json.loads((Path(a.input) / f'{seed}.checkpoint.json').read_bytes())
    assert checkpoint['stage'] == r['stage']
    farm = checkpoint['world']['farmCompetition']
    stages = {s['stage']: {t['teamId']: t for t in s['teams']} for s in r['stages']}
    assert len(stages['initial']) == 12
    assert r['final']['games']['regular'] == 858
    assert r['final']['games']['farmPlayed'] + len(r['final']['games']['farmUnplayed']) == 858
    assert all(x['coldRoundTrip'] for x in r['saves'])
    assert all(x.get('replayUnchanged') for x in r['saves'] if x['label'] in ['open-budget','retired','demands','posted','cpu-contracts-and-market'])
    assert all(t['finance']['postedRounds'] == 143 for t in stages['closed-season'].values())
    assert all(sum(t['record'].values()) == 143 for t in stages['closed-season'].values())
    base = {t['teamId']: t for t in old[seed]['stages'][-1]['teams']}
    initial_base = {t['teamId']: t for t in old[seed]['stages'][0]['teams']}
    decisions = r['final']['cpuDecisions']['rows']
    clubs = []
    for f in r['final']['future']:
        tid = f['teamId']; initial = stages['initial'][tid]; closed = stages['closed-season'][tid]
        posted = stages['posted'][tid]; final = stages['cpu-contracts-and-market'][tid]
        if not f['human']: assert initial['budgets'] == initial_base[tid]['budgetRows']
        row = final['budgets'][0]; before = posted['budgets'][0]
        # This is a whole-CPU-batch diagnostic; formal per-offer/all-year admission
        # remains in the game receipts/tests, not reimplemented here.
        assert all(max(0,-b['remainingManYen']) <= max(0,-x['remainingManYen']) for b,x in zip(final['budgets'], posted['budgets']))
        outcomes = collections.Counter(d['outcome'] for d in decisions if d['teamId'] == tid)
        demands = stages['demands'][tid]['roster']['players']
        eligible = lambda k: sum(p['fa'].get('recorded',False) and p['fa'].get(k,{}).get('eligible',False) for p in demands)
        initial_dev = {p['id'] for p in initial['roster']['players'] if p['development']}
        future_ids = {p['id'] for p in f['players']}
        player_values = sorted([p for p in demands if not p['development']], key=lambda p: (-p['ability'],str(p['id'])))
        top = player_values[:math.ceil(len(player_values)/4)]
        pitchers = [p for p in closed['roster']['players'] if p['role'] in ['先発','中継ぎ','抑え','投手']]
        farm_pitchers = [dict(playerId=p['playerId'], name=p['name'], **t['pitching']) for p in farm['players'] for t in p['teams'] if t['teamId']==tid and 'pitching' in t]
        workload = dict(maxG=max((p['stats']['G'] for p in pitchers),default=None) if all('G' in p['stats'] for p in pitchers) else None, maxGS=max((p['stats']['GS'] for p in pitchers),default=None) if all('GS' in p['stats'] for p in pitchers) else None, maxIP=max((p['stats'].get('IP',0) for p in pitchers),default=0), injuredPitchers=sum((p.get('injuryDaysLeft') or 0)>0 for p in pitchers), conditionBelow50=sum((p.get('condition') or 100)<50 for p in pitchers), heaviest=sorted([dict(playerId=p['id'],name=p['name'],G=p['stats'].get('G'),GS=p['stats'].get('GS'),BF=p['stats'].get('BF'),IP=p['stats'].get('IP')) for p in pitchers],key=lambda p:-(p['BF'] or 0))[:3])
        farm_totals = {}
        for kind in ['batting','pitching']:
            inputs = [t[kind] for p in farm['players'] for t in p['teams'] if t['teamId']==tid and kind in t]
            farm_totals[kind] = {k:sum(t.get(k,0) for t in inputs) for k in sorted({k for t in inputs for k in t})}
        club = dict(workload=workload, farmStats=farm_totals, farmHeaviest=sorted(farm_pitchers,key=lambda p:-p['BF'])[:3], teamId=tid, name=final['name'], human=f['human'], record=closed['record'],
                    finance=closed['finance'], initialBudget=initial['budgets'][0], finalBudget=row,
                    inheritedNextSalary=before['salaryManYen'], inheritedNextGuarantee=before['guaranteeManYen'],
                    inheritedObligationsDeficit=max(0, before['salaryManYen']+before['guaranteeManYen']+before['staffManYen']+before['oneOffManYen']-before['approvedManYen']),
                    newSpendingDeficit=max(0, -row['remainingManYen'])-max(0,-before['remainingManYen']),
                    observedResourceGap=initial['budgets'][0]['salaryManYen']-closed['finance']['operatingResources'],
                    controlled=f['controlled'], development=f['development'], roles=f['roles'], age=f['age'], foreign=f['foreign'],
                    abilityMean=f['abilityMean'], potentialMean=f['potentialMean'], ability50=f['ability50'],
                    activeValid=f['activeValidation']['valid'], farmReady=f['farmSelection']['status'],
                    rosterErrors=f['activeValidation'].get('errors'), farmReasons=f['farmSelection'].get('reasons'),
                    domesticEligible=eligible('domestic'), overseasEligible=eligible('overseas'), outcomes=dict(outcomes),
                    developmentRetained=len(initial_dev & future_ids), developmentDeparted=len(initial_dev-future_ids),
                    developmentPromoted=sum(p['id'] in initial_dev and not p['development'] for p in f['players']),
                    topQuartileRetained=sum(p['id'] in future_ids for p in top), topQuartileTotal=len(top),
                    reinforcementPlan=len(next((e for e in r['final']['evaluation'] if e['teamId']==tid),{}).get('plan',{}).get('playerIds',[])))
        if not f['human']:
            b=base[tid]; club['pr569'] = dict(controlled=b['nextControlled'], development=b['development'], nextSalary=b['budgetRows'][0]['salaryManYen'], nextRoom=b['budgetRows'][0]['remainingManYen'])
        clubs.append(club)
    abnormal = []
    for d in decisions:
        if d['outcome'] in ['renewed','continuing']: continue
        detail = dict(d)
        detail['player'] = next((p for p in stages['demands'][d['teamId']]['roster']['players'] if p['id']==d['playerId']),None)
        abnormal.append(detail)
    # Farm warnings carry player IDs; workload in raw per-player stats is retained
    # in JSON, while this small summary counts warning classes.
    results.append(dict(seed=seed, rawSha256=hashlib.sha256(raw).hexdigest(), games=r['final']['games'],
                        stage=r['stage'], clubs=clubs, decisions=dict(collections.Counter(d['outcome'] for d in decisions)),
                        marketSize=len(r['stages'][-1]['market']), marketDecisions=abnormal,
                        farmWarningCounts=dict(collections.Counter(w['code'] for w in r['final']['games']['farmWarnings'])),
                        performance=dict(elapsedMs=r['elapsedMs'], peakRssBytes=r['peakRssBytes'],
                                         checkpointBytes=r['checkpointBytes'], indexedDbSerializedBytes=r['indexedDbSerializedBytes'],
                                         saves=r['saves'], metrics=r['metrics']),
                        unmodeled=r['final']['unmodeled']))
Path(a.output).write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
print(json.dumps([dict(seed=r['seed'],market=r['marketSize'],decisions=r['decisions'],rssMiB=round(r['performance']['peakRssBytes']/2**20)) for r in results],ensure_ascii=False))
