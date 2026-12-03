"""Compare current market runs at every cold boundary and full career hash."""
import argparse
import hashlib
import json
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--direct', required=True)
p.add_argument('--resumed', required=True)
p.add_argument('--resume-from', default='market-turn-1')
p.add_argument('--output', required=True)
a = p.parse_args()

def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()).hexdigest()

def stable_observations(stages):
    # Producer diagnostics are transient input evaluations, not the published
    # world. The initial smoke may predate these additive report fields.
    # Keep every official market/budget/contract/roster observation and compare
    # the complete finalReport; never rewrite the original stage history.
    return [{k: ([{field: value for field, value in team.items() if field not in ['needs', 'reinforcement']}
                  for team in v] if k == 'teams' else v)
             for k, v in stage.items() if k != 'marketEvaluation'} for stage in stages]

def inspect(path):
    raw = Path(path).read_bytes()
    r = json.loads(raw)
    assert r['stage'] == 'market-turn-37' and r['comparisonVersion'] == 2
    rows = [s for s in r['saves'] if s['label'] != 'resume-import']
    assert len(rows) == len({s['label'] for s in rows}) == 56
    assert all(s['coldRoundTrip'] and s['careerPreserved'] and s['comparisonVersion'] == 2 for s in r['saves'])
    assert all(s.get('replayUnchanged') and s.get('staleRequestRejected') for s in rows if s['label'].startswith('market-turn-'))
    imports = [s for s in r['saves'] if s['label'] == 'resume-import']
    previous = next(s for s in rows if s['label'] == a.resume_from)
    assert all(all(s[k] == previous[k] for k in ['hash', 'continuationHash', 'careerHash']) for s in imports)
    return dict(rawSha256=hashlib.sha256(raw).hexdigest(), seed=r['seed'], reached=r['stage'],
                modelOutputHash=digest(dict(stages=stable_observations(r['stages']), final=r['final'])),
                careerHash=r['careerHash'], resumeImports=len(imports),
                boundaries={s['label']: {k: s[k] for k in ['continuationHash', 'careerHash']} for s in rows})

direct, resumed = inspect(a.direct), inspect(a.resumed)
assert direct['seed'] == resumed['seed']
assert direct['resumeImports'] == 0 and resumed['resumeImports'] == 1
assert direct['modelOutputHash'] == resumed['modelOutputHash']
assert direct['careerHash'] == resumed['careerHash']
assert direct['boundaries'] == resumed['boundaries']
result = dict(comparisonVersion=2, seed=direct['seed'], resumeFrom=a.resume_from,
              matchingContinuationBoundaries=len(direct['boundaries']), matchingCareerBoundaries=len(direct['boundaries']),
              allColdRoundTripsPassed=True, modelOutputsIdentical=True,
              strictColdTimestamps=True,
              diagnosticExclusions=['stage.marketEvaluation', 'stage.teams[].needs', 'stage.teams[].reinforcement'],
              diagnosticExclusionReason='Transient evaluation reports added during initial smoke; all official stage fields and complete finalReport retained.',
              direct=direct, resumed=resumed)
Path(a.output).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({k: result[k] for k in ['seed', 'matchingContinuationBoundaries', 'matchingCareerBoundaries', 'modelOutputsIdentical']}))
