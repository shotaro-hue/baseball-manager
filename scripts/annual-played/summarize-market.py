"""Summarize actual played CLI market turns; keep the earlier baseline intact."""
import argparse
import collections
import hashlib
import json
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--input', required=True)
p.add_argument('--output', required=True)
p.add_argument('--baseline', default='docs/validation/annual-played/summary.json')
p.add_argument('--seeds', nargs='+', type=int, default=[20261129, 20261130, 20261201, 20261202, 20261203])
a = p.parse_args()
baseline = {r['seed']: r for r in json.loads(Path(a.baseline).read_text())}
results = []
for seed in a.seeds:
    raw = (Path(a.input) / f'{seed}.json').read_bytes()
    r = json.loads(raw)
    assert r['stage'] == r['final']['reached'] == 'market-turn-37'
    assert r['comparisonVersion'] == 2
    assert r['marketSaveTurns'] == [1, 2, 3, 4, 37]
    stages = {s['stage']: s for s in r['stages']}
    turns = [stages[f'market-turn-{turn}'] for turn in range(1, 38)]
    assert [s['offseasonTurn'] for s in turns] == list(range(1, 38))
    assert len(r['marketTurnChecks']) == 37
    assert [s['turn'] for s in r['marketTurnChecks']] == list(range(1, 38))
    assert all(s['staleRequestRejected'] and s['replayUnchanged'] for s in r['marketTurnChecks'])
    assert all(s['coldRoundTrip'] and s['careerPreserved'] for s in r['saves'])
    assert all(s.get('staleRequestRejected') and s.get('replayUnchanged')
               for s in r['saves'] if s['label'].startswith('market-turn-'))
    before = {t['teamId']: t for t in stages['cpu-contracts-and-market']['teams']}
    old = {t['teamId']: t for t in baseline[seed]['clubs']}
    clubs = []
    for t in turns[-1]['teams']:
        prior = before[t['teamId']]
        before_budgets = {b['season']: b for b in prior['budgets']}
        increased_deficit = {b['season']: max(0, -b['remainingManYen'])
                             - max(0, -before_budgets[b['season']]['remainingManYen']) for b in t['budgets']}
        assert all(v <= 0 for v in increased_deficit.values()), (seed, t['teamId'], increased_deficit)
        evaluations = [team['reinforcement'] for s in turns if s['marketEvaluation']['source'] == 'cpu-producer'
                       for team in s['teams'] if team['teamId'] == t['teamId'] and team['reinforcement']]
        reasons = collections.Counter()
        for e in evaluations:
            reasons.update(e['candidateReasons'])
        clubs.append(dict(teamId=t['teamId'], name=t['name'], human=t['human'],
                          market=t['market'], beforeBudgets=prior['budgets'], afterBudgets=t['budgets'],
                          evaluatedRounds=len(evaluations), evaluatedCandidates=sum(e['candidateCount'] for e in evaluations),
                          evaluatedCandidateReasons=dict(reasons),
                          increasedDeficitManYen=increased_deficit,
                          needsBefore=prior['needs'], needsAfter=t['needs'],
                          rosterBefore=prior['future'], rosterAfter=t['future'],
                          priorPlayedBaseline={k: old[t['teamId']][k] for k in
                                               ['controlled', 'development', 'roles', 'finalBudget', 'outcomes']}))
    activity = r['final']['market']
    assert activity['formalOffers'] == sum(activity['outcomes'].values())
    assert activity['outcomes']['pending'] == 0
    results.append(dict(seed=seed, source='actual-played-seed', rawSha256=hashlib.sha256(raw).hexdigest(),
                        reached=r['stage'], continuousYears=r['final']['continuousYears'], games=r['final']['games'],
                        market=activity, clubs=clubs,
                        turns=[dict(stage=s['stage'], revision=s['revision'],
                                    remaining=len(s['market']), formalOffers=s['marketActivity']['formalOffers'],
                                    outcomes=s['marketActivity']['outcomes'],
                                    competedPlayerIds=s['marketActivity']['competedPlayerIds']) for s in turns],
                        performance={k: r[k] for k in ['elapsedMs', 'peakRssBytes', 'checkpointBytes', 'indexedDbSerializedBytes']},
                        elapsedScope=r.get('elapsedScope', 'unknown'), marketSaveTurns=r['marketSaveTurns'],
                        marketTurnChecks=r['marketTurnChecks'],
                        saves=r['saves'], metrics=r['metrics'], unmodeled=r['final']['unmodeled']))
Path(a.output).write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n')
print(json.dumps([dict(seed=r['seed'], offers=r['market']['formalOffers'], outcomes=r['market']['outcomes'],
                       supply=r['market']['supply']['cpuContractOutcomes']) for r in results], ensure_ascii=False))
