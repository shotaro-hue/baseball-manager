"""Run after audit.js for both policies. Amounts in 万円."""
import collections, gzip, json, pathlib, hashlib, statistics
root=pathlib.Path(__file__).parent
read=lambda name:json.loads(gzip.decompress((root/name).read_bytes()))
before,after=read('before.json.gz'),read('after.json.gz')
assert len(before)==len(after)==5
abilities=json.loads((root/'abilities.json').read_text())
summary=[]
for b,a in zip(before,after):
 assert b['seed']==a['seed']
 bi={p['playerId']:p['input'] for p in b['players']};ai={p['playerId']:p['input'] for p in a['players']}
 assert all(bi[k]==ai[k] for k in bi.keys()&ai.keys()), 'common renewal inputs differ'
 postingEffect={'onlyBeforeCpuRows':[{'id':k,'name':bi[k]['name'],'teamId':bi[k]['teamId']} for k in sorted(bi.keys()-ai.keys())], 'onlyAfterCpuRows':[{'id':k,'name':ai[k]['name'],'teamId':ai[k]['teamId']} for k in sorted(ai.keys()-bi.keys())], 'before':[{'teamId':r['teamId'],'playerId':r['player']['id'],'name':r['player']['name']} for r in b['departures']['posting']],'after':[{'teamId':r['teamId'],'playerId':r['player']['id'],'name':r['player']['name']} for r in a['departures']['posting']]}
 assert b['departures']['retirements']==a['departures']['retirements']
 for bs,as_ in zip(b['stages'][:4],a['stages'][:4]):
  assert bs['stage']==as_['stage']
  for bt,at in zip(bs['teams'],as_['teams']):
   for key in ['teamId','controlled','development','positions','nextControlled','salary','finance','futurePlayers']:
    assert bt[key]==at[key], (b['seed'],bs['stage'],bt['teamId'],key)
 teams=[]
 for bt,at in zip(b['stages'][-1]['teams'],a['stages'][-1]['teams']):
  tid=bt['teamId'];pair={}
  inputs={p['input']['id']:p['input'] for p in a['players'] if p['input']['teamId']==tid}
  # Pending controlled top-quartile by post-growth ownedDraftCurrent; fixed IDs across both policies.
  pending=[p for p in b['players'] if p['teamId']==tid and not p['input'].get('isIkusei') and not p['input'].get('育成')]
  cores=sorted(pending,key=lambda p:(abilities[str(a['seed'])][p['playerId']],p['playerId']),reverse=True)[:max(1,len(pending)//4)]
  core_ids={p['playerId'] for p in cores}
  for name,result,t in [('before',b,bt),('after',a,at)]:
   ev=next(e for e in result['evaluation'] if e['teamId']==tid)
   players=[p for p in result['players'] if p['teamId']==tid]
   fp=t['futurePlayers'];controlled=[p for p in fp if not p['development']]
   finance=t['finance'];revenue=sum(finance['income'].values());cost=sum(finance['costs'].values())
   outcomes=collections.Counter(p['outcome'] for p in players)
   pair[name]={'controlled':t['nextControlled'],'development':sum(p['development'] for p in fp),'positions':t['positions'],
    'ageBands':dict(collections.Counter('under25' if p['age']<=24 else 'over30' if p['age']>=31 else '25to30' for p in fp)),
    'meanControlledAbility':statistics.mean(p['ability'] for p in controlled) if controlled else None,
    'readyControlled':sum(p['ability']>=50 for p in controlled),
    'abilityExpiryCoreRetained':sum(p['id'] in core_ids for p in fp),'abilityExpiryCoreCount':len(core_ids),
    'youngDevelopment':sum(p['development'] and p['age']<=24 for p in fp),
    'outcomes':dict(outcomes),'consentRejected':sum(any(not x['evaluation']['accepted'] for x in p['attempts']) for p in players),
    'budgetRejected':sum(any(x['evaluation']['accepted'] and not x['admitted'] for x in p['attempts']) for p in players),
    'revenue':revenue,'operatingCosts':cost,'payrollBeforeResource':finance['operatingSurplus'],
    'currentSalary':t['salary'],'budgetRows':t['budgetRows'],'needs':ev['needs'],
    'planCount':len(ev['plan']['playerIds']),'candidateStatuses':ev['candidateStatuses'],'candidateReasons':ev['candidateReasons']}
  teams.append({'teamId':tid,'name':bt['name'],**pair})
 summary.append({'seed':a['seed'],'postingPolicyEffect':postingEffect,'marketBefore':b['stages'][-1]['marketSize'],'marketAfter':a['stages'][-1]['marketSize'],'teams':teams})
metrics={}
for side in ['before','after']:
 rows=[t[side] for s in summary for t in s['teams']]
 metrics[side]={'meanControlled':statistics.mean(t['controlled'] for t in rows),'worstControlled':min(t['controlled'] for t in rows),
  'below40':sum(t['controlled']<40 for t in rows),'catchersBelow2':sum(t['positions'].get('捕手',0)<2 for t in rows),
  'negativeBudget':sum(t['budgetRows'][0]['remainingManYen']<0 for t in rows),
  'minimumHeadroom':min(t['budgetRows'][0]['remainingManYen'] for t in rows),
  'developmentTotal':sum(t['development'] for t in rows),'coreRetained':sum(t['abilityExpiryCoreRetained'] for t in rows),
  'meanAbility':statistics.mean(t['meanControlledAbility'] for t in rows),'readyControlled':sum(t['readyControlled'] for t in rows)}
out={'base':'004eb5f05b7e818322ba1fae37dea9a1353d42c5','scope':'Partial annual producers; no matches, season rollover or market acquisitions.',
 'identicalThroughDemandsExceptBudgets':True,'identicalCommonCpuInputs':True,'postingPolicyEffectSeparated':True,'sourceSha256':{n:hashlib.sha256((root/n).read_bytes()).hexdigest() for n in ['before.json.gz','after.json.gz']},'metrics':metrics,'seeds':summary}
(root/'comparison.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(metrics,ensure_ascii=False))
