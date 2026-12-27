"""Summarize independent process samples, never blend inherited measurements."""
import hashlib
import json
import pathlib
import statistics
import subprocess
import sys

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
