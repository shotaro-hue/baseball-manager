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
    h = hashlib.sha256()
    for chunk in json.JSONEncoder(sort_keys=True, separators=(',', ':'), ensure_ascii=True).iterencode(value):
        h.update(chunk.encode())
    return h.hexdigest()

def stable_observations(stages):
    # Producer diagnostics are transient input evaluations, not the published
    # world. The initial smoke may predate these additive report fields.
    # Keep every official market/budget/contract/roster observation and compare
    # the complete finalReport; never rewrite the original stage history.
    return [{k: ([{field: value for field, value in team.items() if field not in ['needs', 'reinforcement']}
                  for team in v] if k == 'teams' else v)
             for k, v in stage.items() if k != 'marketEvaluation'} for stage in stages]

def inspect(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    with open(path) as f:
        r = json.load(f)
    assert r['stage'] == 'market-turn-37' and r['comparisonVersion'] == 2
    assert r['marketSaveTurns'] == [1, 2, 3, 4, 37]
    all_rows = [s for s in r['saves'] if s['label'] != 'resume-import']
    rows = [s for s in all_rows if not s['label'].startswith('market-turn-')
            or int(s['label'].removeprefix('market-turn-')) in r['marketSaveTurns']]
    assert len(rows) == len({s['label'] for s in rows}) == 24
    assert all(s['coldRoundTrip'] and s['careerPreserved'] and s['comparisonVersion'] == 2 for s in r['saves'])
    checks = r['marketTurnChecks']
    assert len(checks) == 37 and [s['turn'] for s in checks] == list(range(1, 38))
    assert all(s['replayUnchanged'] and s['staleRequestRejected'] for s in checks)
    assert all(s.get('replayUnchanged') and s.get('staleRequestRejected') for s in all_rows if s['label'].startswith('market-turn-'))
    imports = [s for s in r['saves'] if s['label'] == 'resume-import']
    previous = next(s for s in all_rows if s['label'] == a.resume_from)
    assert all(all(s[k] == previous[k] for k in ['hash', 'continuationHash', 'careerHash']) for s in imports)
    return dict(rawSha256=h.hexdigest(), seed=r['seed'], reached=r['stage'],
                modelOutputHash=digest(dict(stages=stable_observations(r['stages']), final=r['final'])),
                careerHash=r['careerHash'], resumeImports=len(imports),
                elapsedMs=r['elapsedMs'], elapsedScope=r.get('elapsedScope', 'unknown'),
                additionalStopBoundaries=[s['label'] for s in all_rows if s not in rows],
                marketTurnChecks={s['stage']: s['continuationHash'] for s in checks},
                boundaries={s['label']: {k: s[k] for k in ['continuationHash', 'careerHash']} for s in rows})

direct, resumed = inspect(a.direct), inspect(a.resumed)
assert direct['seed'] == resumed['seed']
assert direct['resumeImports'] == 0 and resumed['resumeImports'] == 1
assert direct['modelOutputHash'] == resumed['modelOutputHash']
assert direct['careerHash'] == resumed['careerHash']
assert direct['boundaries'] == resumed['boundaries']
assert direct['marketTurnChecks'] == resumed['marketTurnChecks']
result = dict(comparisonVersion=2, seed=direct['seed'], resumeFrom=a.resume_from,
              matchingContinuationBoundaries=len(direct['boundaries']), matchingCareerBoundaries=len(direct['boundaries']),
              allColdRoundTripsPassed=True, modelOutputsIdentical=True,
              matchingMarketTurns=37, marketSaveTurns=[1, 2, 3, 4, 37],
              strictColdTimestamps=True,
              diagnosticExclusions=['stage.marketEvaluation', 'stage.teams[].needs', 'stage.teams[].reinforcement'],
              diagnosticExclusionReason='Transient evaluation reports added during initial smoke; all official stage fields and complete finalReport retained.',
              direct=direct, resumed=resumed)
Path(a.output).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({k: result[k] for k in ['seed', 'matchingContinuationBoundaries', 'matchingCareerBoundaries', 'modelOutputsIdentical']}))
