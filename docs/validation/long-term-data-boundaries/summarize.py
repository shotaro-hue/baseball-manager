"""Summarize independent process samples, never blend inherited measurements."""
import hashlib
import json
import pathlib
import statistics
import subprocess
import sys

if sys.argv[1] == '--owned':
    raw = pathlib.Path(sys.argv[2])
    dest = pathlib.Path(__file__).parent
    records = [json.loads((raw / f'{mode}-{op}-{past}-{pair}.json').read_text())
               for past, pairs in ((0, 1), (5, 3)) for op in ('worker', 'commit')
               for pair in range(pairs) for mode in ('flat', 'owned')]
    counts = [json.loads((raw / f'counts-{mode}-{op}-5-0.json').read_text())
              for op in ('worker', 'commit') for mode in ('flat', 'owned')]
    safety = [json.loads((raw / f'safety-owned-{op}-1-0.json').read_text()) for op in ('worker', 'commit')]
    source_hash = hashlib.sha256((dest / 'owned-path.mjs').read_bytes()).hexdigest()
    assert all(r['probeSha256'] == source_hash for r in records + counts + safety)
    repo = dest.parents[2]
    base = '627bad3a305af846f25ea3c873e4abc963b1d0e4'
    head = subprocess.check_output(['git', '-C', str(repo), 'rev-parse', 'HEAD'], text=True).strip()
    subprocess.run(['git', '-C', str(repo), 'diff', '--exit-code', base, '--',
                    'src', 'scripts', 'tests', 'e2e', '.github', 'package.json', 'package-lock.json'], check=True)
    groups = []
    for past in (0, 5):
        for op in ('worker', 'commit'):
            subset = [r for r in records if r['past'] == past and r['op'] == op]
            assert len({r['fullBefore'] for r in subset}) == len({r['resultHash'] for r in subset}) == 1
            g = {'past': past, 'op': op, 'resultHash': subset[0]['resultHash'], 'modes': {}}
            for mode in ('flat', 'owned'):
                rows = [r for r in subset if r['mode'] == mode]
                m = {'operationMs': [r['quantities']['operationMs'] for r in rows],
                     'maxRSSKiB': [r['maxRSSKiB'] for r in rows],
                     'retainedHeapBytes': [r['retainedHeapBytes'] for r in rows],
                     'runtimeWorldBytes': rows[0]['quantities']['runtimeWorldBytes'],
                     'runtimeArchiveBytes': rows[0]['quantities']['runtimeArchiveBytes'],
                     'workerInputJsonBytes': rows[0]['workerInputJsonBytes'],
                     'workerOutputJsonBytes': rows[0]['workerOutputJsonBytes']}
                m['medianMs'] = statistics.median(m['operationMs'])
                g['modes'][mode] = m
            groups.append(g)
    for record in counts:
        expected = next(g for g in groups if g['past'] == record['past'] and g['op'] == record['op'])
        assert record['resultHash'] == expected['resultHash']
    result = {'base': base, 'observedHeadAtSummary': head, 'productDiffFromBase': 'empty',
              'probeSha256': source_hash, 'groups': groups, 'countRecords': counts,
              'safetyRecords': safety, 'timingRecords': records,
              'sourceSha256': {p: hashlib.sha256((repo / p).read_bytes()).hexdigest() for p in (
                  'src/engine/saveload.js', 'src/engine/saveGenerations.js', 'src/engine/annualGameProgress.js',
                  'src/workers/seasonBatchWorker.js', 'src/workers/seasonProgressProtocol.js',
                  'scripts/annual-played/worldComparison.js', 'package-lock.json')},
              'rawLocation': str(raw), 'retention': 'Cloud disk lifetime only',
              'rawManifest': [{'name': p.name, 'bytes': p.stat().st_size,
                               'sha256': hashlib.sha256(p.read_bytes()).hexdigest()}
                              for p in sorted(raw.glob('*')) if p.is_file()],
              'unmeasured': ['native Worker transfer bytes/latency/realm isolation', 'browser normal peak heap',
                             'owner construction/initial hydration time', 'live multitab storage epoch integration',
                             'in-flight corruption injection during owned commit', 'projection-check call count']}
    (dest / 'owned-results.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    for g in groups:
        print(g['past'], g['op'], json.dumps(g['modes']))
    sys.exit()

raw = pathlib.Path(sys.argv[1])
dest = pathlib.Path(__file__).parent
records = [json.loads((raw / f'{mode}-{past}-{pair}.json').read_text())
           for past in (0, 1, 3, 5) for pair in range(3) for mode in ('flat', 'yearly')]
assert len({r['probeSha256'] for r in records}) == 1
assert len({r['base'] for r in records}) == 1
repo = dest.parents[2]
observed_head = subprocess.check_output(['git', '-C', str(repo), 'rev-parse', 'HEAD'], text=True).strip()
subprocess.run(['git', '-C', str(repo), 'diff', '--exit-code', records[0]['base'], '--',
                'src', 'scripts', 'tests', 'e2e', '.github', 'package.json', 'package-lock.json'], check=True)
groups = []
for past in (0, 1, 3, 5):
    group = {'pastBlocks': past}
    for mode in ('flat', 'yearly'):
        rows = [r for r in records if r['mode'] == mode and r['fixture']['pastBlocks'] == past]
        summary = {}
        for name in ('prepareWriteMs', 'freshReadValidateMs', 'cloneMs', 'fullCompareMs', 'totalMs', 'materializedHeapBytes'):
            # Per-process medians, then the median/range across three processes.
            medians = [statistics.median(s[name] for s in r['samples']) for r in rows]
            summary[name] = {'processMedians': medians, 'median': statistics.median(medians),
                             'min': min(medians), 'max': max(medians)}
        for name in ('storeValueJsonBytes', 'maxRSSKiB', 'setupArchiveWriteMs', 'setupArchiveWriteBytes', 'viewReadMs'):
            values = [r[name] for r in rows]
            summary[name] = {'values': values, 'median': statistics.median(values)}
        summary['countsAndVolumes'] = {k: rows[0]['samples'][0][k] for k in (
            'getRequests', 'rowValidations', 'validatedPayloadJsonBytes', 'readPayloadJsonBytes',
            'rowWriteBytes', 'explicitFullClones', 'fullComparisons', 'fullClonePayloadJsonBytes', 'fullComparePayloadJsonBytes')}
        summary['storedRows'] = rows[0]['storedRows']
        summary['viewReadPayloadBytes'] = rows[0]['viewReadPayloadBytes']
        summary['fixture'] = rows[0]['fixture']
        group[mode] = summary
    groups.append(group)

manifest = []
for p in sorted(raw.glob('*')):
    if p.is_file():
        b = p.read_bytes()
        manifest.append({'name': p.name, 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
result = {'base': records[0]['base'], 'baseFieldMeaning': 'origin/main marker read by probe, not independently resolved execution HEAD',
          'observedHeadAtSummary': observed_head, 'productDiffFromBase': 'empty (checked with git diff, including uncommitted changes)',
          'loadedSourceSha256': {p: hashlib.sha256((repo / p).read_bytes()).hexdigest() for p in (
              'src/engine/matchHistory.js', 'scripts/annual-played/worldComparison.js',
              'src/engine/careerStats.js', 'src/constants.js', 'package-lock.json')},
          'viewTimingExcluded': 'flat computes two full-payload signatures; yearly computes one per-season signature; compare only I/O bytes, not viewReadMs',
          'node': records[0]['node'], 'cpu': records[0]['cpu'],
          'probeSha256': records[0]['probeSha256'], 'groups': groups, 'records': records,
          'rawLocation': str(raw), 'retention': 'Cloud disk lifetime only; source ZIP/fixture not included in Git',
          'rawManifest': manifest}
(dest / 'results.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
(dest / 'inventory.json').write_text((raw / 'inventory.json').read_text())
for g in groups:
    a, b = g['flat'], g['yearly']
    print(g['pastBlocks'], 'bytes', a['fixture']['historyBytes'],
          'stored', a['storeValueJsonBytes']['median'], b['storeValueJsonBytes']['median'],
          'total ms', round(a['totalMs']['median'], 1), round(b['totalMs']['median'], 1),
          'maxRSS KiB', a['maxRSSKiB']['values'], b['maxRSSKiB']['values'],
          'heap MiB', round(a['materializedHeapBytes']['median']/1048576, 1),
          round(b['materializedHeapBytes']['median']/1048576, 1))
