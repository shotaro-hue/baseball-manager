"""python docs/validation/cpu-roster-health/compare.py (after audit before/after.json.gz)"""
import collections, gzip, json, pathlib, hashlib
root=pathlib.Path(__file__).parent
read=lambda name:json.loads(gzip.decompress((root/name).read_bytes()))
before,after=read('before.json.gz'),read('after.json.gz')
assert len(before)==len(after)==5
summary=[]
for b,a in zip(before,after):
    assert b['seed']==a['seed']
    assert b['stages'][:-1]==a['stages'][:-1], 'upstream inputs differ'
    assert {p['playerId']:p['input'] for p in b['players']}=={p['playerId']:p['input'] for p in a['players']}, 'players differ'
    teams=[]
    for bt,at in zip(b['stages'][-1]['teams'],a['stages'][-1]['teams']):
        assert bt['teamId']==at['teamId']
        tid=bt['teamId']
        pair={}
        for name,result,t in [('before',b,bt),('after',a,at)]:
            ev=next(e for e in result['evaluation'] if e['teamId']==tid)
            players=[p for p in result['players'] if p['teamId']==tid]
            pair[name]={'controlled':t['nextControlled'],'development':t['development'],
                'positions':t['positions'],'outcomes':dict(collections.Counter(p['outcome'] for p in players)),
                'reasons':dict(collections.Counter(p['reason'] for p in players if p['outcome'] not in ['renewed','continuing'])),
                'consentRejectedPlayers':sum(any(not x['evaluation']['accepted'] for x in p['attempts']) for p in players),
                'budgetRejectedPlayers':sum(any(x['evaluation']['accepted'] and not x['admitted'] for x in p['attempts']) for p in players),
                'budgetRows':t['budgetRows'],'needs':ev['needs'],'planCount':len(ev['plan']['playerIds']),
                'proposals':ev['plan']['proposals'],'candidateStatuses':ev['candidateStatuses']}
        teams.append({'teamId':tid,'name':bt['name'],**pair})
    summary.append({'seed':a['seed'],'marketBefore':b['stages'][-1]['marketSize'],'marketAfter':a['stages'][-1]['marketSize'],'teams':teams})
metrics={}
for side in ['before','after']:
    rows=[t[side] for s in summary for t in s['teams']]
    metrics[side]={'meanControlled':sum(t['controlled'] for t in rows)/len(rows),'worstControlled':min(t['controlled'] for t in rows),
        'below40':sum(t['controlled']<40 for t in rows),'below29':sum(t['controlled']<29 for t in rows),
        'catchersBelow2':sum(t['positions'].get('捕手',0)<2 for t in rows),
        'negativeBudget':sum(t['budgetRows'][0]['remainingManYen']<0 for t in rows),
        'budgetBelow420':sum(t['budgetRows'][0]['remainingManYen']<420 for t in rows)}
out={'base':'db8aa72ed0d9da2dff1394acea1fd147efc18041','identicalUpstreamAndPlayerInputs':True,
     'sourceSha256':{name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in ['before.json.gz','after.json.gz']},
     'metrics':metrics,'seeds':summary}
(root/'comparison.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(metrics,ensure_ascii=False))
for seed in summary:
    print(seed['seed'], 'market', seed['marketBefore'], '->', seed['marketAfter'])
    for t in seed['teams']:
        b,a=t['before'],t['after'];print(t['teamId'],f"{b['controlled']}→{a['controlled']}",f"{b['budgetRows'][0]['remainingManYen']}→{a['budgetRows'][0]['remainingManYen']}",f"plans {b['planCount']}→{a['planCount']}")
