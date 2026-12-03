"""Compare v2 continuation evidence without retaining multiple giant reports."""
import argparse
import collections
import hashlib
import json
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--direct', required=True)
p.add_argument('--resumed', required=True)
p.add_argument('--baseline', required=True)
p.add_argument('--output', required=True)
a = p.parse_args()

def digest(value):
    h = hashlib.sha256()
    for chunk in json.JSONEncoder(sort_keys=True, separators=(',', ':'), ensure_ascii=True).iterencode(value):
        h.update(chunk.encode())
    return h.hexdigest()

def inspect(path, version):
    with open(path) as f:
        r = json.load(f)
    assert r.get('comparisonVersion', 1) == version
    assert r['seed'] == 20261129 and r['stage'] == 'cpu-contracts-and-market'
    rows = [s for s in r['saves'] if s['label'] != 'resume-import']
    assert len(rows) == len({s['label'] for s in rows}) == 19
    assert all(s['coldRoundTrip'] and s['careerPreserved'] for s in r['saves'])
    winter = ['open-budget','retired','demands','posted','cpu-contracts-and-market']
    assert all(s['replayUnchanged'] for s in rows if s['label'] in winter)
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024*1024), b''):
            h.update(chunk)
    summary = dict(rawSha256=h.hexdigest(), comparisonVersion=version, seed=r['seed'],
                   modelOutputHash=digest(dict(stages=r['stages'], final=r['final'])),
                   reached=r['stage'], careerHash=r['careerHash'], coldBoundaries=len(r['saves']),
                   commandReplays=sum(s.get('replayUnchanged', False) for s in rows),
                   games={k:r['final']['games'][k] for k in ['regular','farmPlayed','postseason']},
                   marketSize=len(r['stages'][-1]['market']),
                   elapsedMs=r['elapsedMs'], peakRssBeforeReportBytes=r['peakRssBytes'])
    if version == 2:
        assert all(s['comparisonVersion'] == 2 for s in rows)
        times = sorted(s['comparisonMs'] for s in rows)
        summary.update(boundaries={s['label']:dict(hash=s['hash'],continuationHash=s['continuationHash'],careerHash=s['careerHash']) for s in rows},
                       comparisonMs=dict(total=sum(times), median=times[len(times)//2], maximum=max(times)),
                       componentCounts=sorted({s['componentCount'] for s in rows}))
        imports = [s for s in r['saves'] if s['label'] == 'resume-import']
        if imports:
            assert len(imports) == 1
            previous = next(s for s in rows if s['label']=='regular-12')
            assert imports[0]['hash'] == previous['hash'] and imports[0]['careerHash'] == previous['careerHash']
    return summary

direct, resumed, baseline = inspect(a.direct, 2), inspect(a.resumed, 2), inspect(a.baseline, 1)
assert direct['modelOutputHash'] == resumed['modelOutputHash'] == baseline['modelOutputHash']
assert direct['careerHash'] == resumed['careerHash'] == baseline['careerHash']
assert direct['boundaries'].keys() == resumed['boundaries'].keys()
for stage, row in direct['boundaries'].items():
    assert row['continuationHash'] == resumed['boundaries'][stage]['continuationHash'], stage
    assert row['careerHash'] == resumed['boundaries'][stage]['careerHash'], stage
result = dict(comparisonVersion=2, seed=20261129, resumeFrom='regular-12',
              matchingContinuationBoundaries=19, matchingCareerBoundaries=19,
              allColdRoundTripsPassed=True, modelOutputsUnchangedFromC25=True,
              strictColdTimestamps=True, crossRunNormalization='Only batch game/interview/allstar news display timestamps; order and all domain dates retained',
              fiveSeedRerun=False, direct=direct, resumed=resumed, originalC25=baseline)
Path(a.output).write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
print(json.dumps({k:result[k] for k in ['seed','matchingContinuationBoundaries','matchingCareerBoundaries','modelOutputsUnchangedFromC25']}, ensure_ascii=False))
