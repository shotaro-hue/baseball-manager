"""Independent capacity arithmetic; never opens a game profile or changes evidence.

Only this directory receives writes. Compression below is an in-memory size
measurement of closed auxiliary evidence, not an archive or deletion approval.
"""
from pathlib import Path
import datetime, hashlib, io, json, math, os, subprocess, tarfile

import argparse
p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args()
ROOT=args.root.resolve();REPO=Path(__file__).resolve().parents[4];OUT=args.out.resolve()
OUT.mkdir(parents=True,exist_ok=False)
MiB, GiB = 1024**2, 1024**3

def read(name):
    return json.loads((ROOT / name).read_text())

def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024**2), b''):
            h.update(chunk)
    return h.hexdigest()

old = read('capacity-after-archiving.json')
frozen = read('capacity-at-2028-year-end.json')
stop = read('capacity-preservation-stop-20261231.json')
native = read('stopped-native-readback-20261231T021902Z.json')
stop_sha_before = sha(ROOT / 'browser/STOP')
done_sha_before = sha(ROOT / 'MONITOR-DONE')
archive_model = old['archiveModel']
reserve = old['components']['safetyReserveBytes']
pad = old['auditGrowthPaddingPerCopyBytes']
report_allow = old['components']['reportGrowthBytes']
evidence_allow = old['components']['receiptAndLogAllowanceBytes']
temporary_allow = 16 * MiB
assert reserve == GiB and pad == 32 * MiB
assert report_allow == 208861623 and evidence_allow == 16 * MiB

def archive_size(size):
    return math.ceil(archive_model['slope'] * size + archive_model['intercept']
                     + archive_model['maxPositiveResidual'])

original_runner = [x['sourceBytes'] for x in old['sequentialRunnerPeaks']]
original_audit = [x['sourceBytes'] for x in old['sequentialAuditPeaks']]
final_active = original_runner[-1]

def calculate(active, runner, audit, evidence=evidence_allow):
    base = reserve + report_allow + evidence
    checkpoint_sum = archive_sum = 0
    runner_peaks = []
    for index, size in enumerate(runner):
        runner_peaks.append(dict(index=index, sourceBytes=size,
            requiredIncludingReserveBytes=base + checkpoint_sum + archive_sum
                + size - active + 4 * size + temporary_allow))
        checkpoint_sum += size
        archive_sum += archive_size(size)
    audit_base = base + checkpoint_sum + archive_sum + final_active - active
    audit_archives = 0
    audit_peaks = []
    for index, size in enumerate(audit):
        working = size + pad
        stored = archive_size(working)
        audit_peaks.append(dict(index=index, sourceBytes=size,
            paddedWorkingCopyBytes=working, projectedArchiveBytes=stored,
            requiredIncludingReserveBytes=audit_base + audit_archives
                + 3 * working + temporary_allow))
        audit_archives += stored
    required = max(x['requiredIncludingReserveBytes'] for x in runner_peaks + audit_peaks)
    final_retained = (checkpoint_sum + archive_sum + final_active - active
                      + report_allow + evidence + audit_archives)
    components = dict(futureCheckpointCopiesBytes=checkpoint_sum,
        futureActiveGrowthBytes=final_active-active,
        futureClosedProfileArchiveBytes=archive_sum,
        all16AuditArchivesBytes=audit_archives, reportGrowthBytes=report_allow,
        safetyReserveBytes=reserve,
        archiveAndExtractionGuardPeakBytes=required-final_retained-reserve,
        receiptAndLogAllowanceBytes=evidence)
    return dict(components=components, requiredIncludingReserveBytes=required,
        sequentialRunnerPeaks=runner_peaks, sequentialAuditPeaks=audit_peaks,
        finalRetainedAdditionalBytes=final_retained)

reproduced_old = calculate(final_active-old['components']['futureActiveGrowthBytes'],
                           original_runner, original_audit)
for key in reproduced_old:
    assert reproduced_old[key] == old[key], key
audit = original_audit[:]
for point in frozen['actualCheckpoints']:
    year = int(point['label'][:4])
    kind = point['label'][5:]
    index = (year-2026)*3 + ['year-end','spring','next-year-first-game'].index(kind)
    audit[index] = point['allocatedBytes']
active = frozen['currentActiveAllocatedBytes']
runner = original_runner[1:]
projection = calculate(active, runner, audit)
for key in projection:
    assert projection[key] == frozen[key], key

def stat(path):
    s = path.stat()
    return dict(path=str(path.relative_to(ROOT)), logicalBytes=s.st_size,
                allocatedBytes=s.st_blocks*512)

attempts = []
for number in range(52,59):
    paths = [ROOT/'browser'/f'runner-attempt-{number}.mjs',
             ROOT/'browser'/f'failure-before-timeout-observation-attempt-{number}.json',
             ROOT/'browser'/f'timeout-observation-attempt-{number}.json']
    paths += sorted((ROOT/'browser'/f'attempt-{number}').glob('*.png'))
    files = [stat(p) for p in paths if p.is_file()]
    attempts.append(dict(attempt=number, files=files,
        allocatedBytes=sum(x['allocatedBytes'] for x in files)))

events = read('continuation-20261231T013248Z.json')
probe_archives = []
for event in events:
    if event['action'] == 'verification-report-retained':
        a = event['archive']
        paths = [Path(a['archive']), Path(a['receipt'])]
        probe_archives.append(dict(at=event['at'], archiveBytes=a['archiveBytes'],
            sourceAllocatedBytes=a['sourceAllocatedBytes'],
            retainedAllocatedBytes=sum(p.stat().st_blocks*512 for p in paths)))

resource_first = resource_last = None
resource_count = resource_bytes = 0
window = []
window_bytes = 0
with (ROOT/'resources.jsonl').open('rb') as f:
    for line in f:
        value = json.loads(line)
        resource_first = resource_first or value
        resource_last = value
        resource_count += 1
        resource_bytes += len(line)
        if '2026-12-31T01:30:00' <= value['at'] <= '2026-12-31T02:12:00':
            window.append(value)
            window_bytes += len(line)
parse_time = lambda s: datetime.datetime.fromisoformat(s.replace('Z','+00:00'))
window_seconds = (parse_time(window[-1]['at'])-parse_time(window[0]['at'])).total_seconds()
monitor_rate = window_bytes/window_seconds

aux = sorted(set(list((ROOT/'browser').glob('runner-attempt-*.mjs'))
    + list((ROOT/'browser').glob('attempt-*/*failure*.png'))
    + list((ROOT/'browser').glob('failure-before-timeout-observation-attempt-*.json'))
    + list((ROOT/'browser').glob('timeout-observation-attempt-*.json'))))
# Actual compression bytes, but no extract/metadata/source-stability proof.
buffer = io.BytesIO()
with tarfile.open(fileobj=buffer, mode='w:gz', compresslevel=3) as tar:
    for path in aux:
        tar.add(path, arcname=str(path.relative_to(ROOT)), recursive=False)
aux_allocated = sum(p.stat().st_blocks*512 for p in aux)
measured_bundle = len(buffer.getvalue())
rounded_bundle = math.ceil(measured_bundle/4096)*4096
hypothetical_saving = aux_allocated-rounded_bundle-16*1024

report_bytes = (ROOT/'browser/report.json').stat().st_size
# Copy/proof phases are serial with archive/audit phases. Preserve the already
# reviewed 2-profile + 2-report diagnostic guard, using the full report allowance.
future_report = report_bytes + report_allow
diagnostic_peaks = []
checkpoint_sum = archive_sum = 0
base = reserve + report_allow + evidence_allow
for index, size in enumerate(runner):
    diagnostic_peaks.append(dict(index=index, sourceBytes=size,
        requiredIncludingReserveBytes=base+checkpoint_sum+archive_sum+size-active
            +2*size+2*future_report+temporary_allow))
    checkpoint_sum += size
    archive_sum += archive_size(size)
current_probe_guard = reserve+2*active+2*report_bytes
diagnostic_peak = max(x['requiredIncludingReserveBytes'] for x in diagnostic_peaks)
assert diagnostic_peak < projection['requiredIncludingReserveBytes']

free = os.statvfs(ROOT).f_bavail*os.statvfs(ROOT).f_frsize
required = projection['requiredIncludingReserveBytes']
margin = free-required
no_retained_audit_peaks = [x['requiredIncludingReserveBytes']
    - sum(y['projectedArchiveBytes'] for y in projection['sequentialAuditPeaks'][:x['index']])
    for x in projection['sequentialAuditPeaks']]
offloaded_peak = max([x['requiredIncludingReserveBytes']
    for x in projection['sequentialRunnerPeaks']] + no_retained_audit_peaks + [diagnostic_peak])
cases = []
for label, delta in [('no_change',0),('additional_1GiB_usable',GiB),
                     ('hypothetical_verified_auxiliary_archive',hypothetical_saving)]:
    cases.append(dict(name=label, addedOrRecoveredUsableBytes=delta,
        nominalMarginBytes=free+delta-required,
        completeRunCapacityEstablished=False,
        reason='Future failed-operation count/duration and source/archive extrapolation remain unbounded.'))
recovery = projection['components']['all16AuditArchivesBytes']
cases.append(dict(name='future_audit_archives_on_verified_durable_other_storage',
    maximumEventualLocalRetentionAvoidedBytes=recovery,
    localRequiredIncludingReserveBytesUnderCounterfactual=offloaded_peak,
    nominalMarginUnderCounterfactualBytes=free-offloaded_peak,
    bareProjectedArchivePayloadOtherStorageBytes=recovery,
    completeRunCapacityEstablished=False,
    reason='Counterfactual only: no durable target established; capacity must be recomputed chronologically after connection/retrieval verification.'))

result = dict(version=1, at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=REPO,text=True).strip(),
    scope=dict(noGameProfileOpened=True, noGameOperations=True, noDeletion=True,
        unchangedReserveAndAuditPadding=True, writesRestrictedTo=str(OUT),
        STOPUnchanged=sha(ROOT/'browser/STOP')==stop_sha_before,
        MONITOR_DONEUnchanged=sha(ROOT/'MONITOR-DONE')==done_sha_before),
    state=dict(nativeYear=native['native']['year'], nativeDay=native['native']['day'],
        nativeRevision=native['native']['revision'], originalManifestUnchanged=native['originalFileManifestUnchanged'],
        mandatoryBoundaries=7, requiredBoundaries=15, allAuditPoints=16, auditGenerationsPerPoint=3),
    inputs={name:dict(sha256=sha(ROOT/name),bytes=(ROOT/name).stat().st_size) for name in [
        'capacity-after-archiving.json','capacity-at-2028-year-end.json',
        'capacity-preservation-stop-20261231.json','recalculate-capacity-2028-year-end.py',
        'stopped-native-readback-20261231T021902Z.json','continuation-20261231T013248Z.json']},
    arithmetic=dict(oldModelExactReproduction=True, frozenCurrentModelExactReproduction=True,
        originalRequiredBytes=old['requiredIncludingReserveBytes'],
        frozenActiveAllocatedBytes=active, activeMeasurementAt=frozen['at'],
        activeProfileNotRemeasured=True, requiredUsingFrozenInputsBytes=required,
        observedFreeBytes=free, nominalMarginBytes=margin,
        extraEvidenceAllowanceNeededAbove16MiBFormula='max(0, E_future - 16777216)',
        capacityFormula='required = 4960858916 + E_future - delta_active + other_model_corrections',
        additionalUsableStorageFormula='max(0, 4960858916 + E_future - delta_active + other_model_corrections - free)',
        deltaActiveMeaning='Fresh measured active allocated bytes minus 112455680; unknown here.',
        retainedEvidenceNotAddedAgain=True, projection=projection),
    recentEvidence=dict(attempts=attempts,
        attempts52to57AllocatedBytes=sum(x['allocatedBytes'] for x in attempts[:6]),
        attempt58SeparatePreservationStop=True, probeArchives=probe_archives,
        probeArchiveAllocatedBytes=sum(x['retainedAllocatedBytes'] for x in probe_archives),
        rawControllerJournal=stat(ROOT/'continuation-20261231T013248Z.json'),
        successfulAndInspectionLogsAreAdditional=True,
        futureExpression='E_future = sum(actual_future_attempt_evidence) + probe_archive_receipts + controller_and_operation_logs + monitor_rate*T_seconds + other_receipts',
        unknownFutureFailureCount=None, unknownFutureDurationSeconds=None,
        resourceLog=dict(firstAt=resource_first['at'],lastAt=resource_last['at'],samples=resource_count,
            bytes=resource_bytes,allocatedBytes=(ROOT/'resources.jsonl').stat().st_blocks*512,
            recentWindowSeconds=window_seconds,recentWindowBytes=window_bytes,
            recentObservedBytesPerSecond=monitor_rate,
            recentObservedBytesPerHour=monitor_rate*3600,
            measurementIsNotAnUpperBound=True,monitorStopped=True)),
    temporaryCopies=dict(currentPreservationProbeGuardBytes=current_probe_guard,
        futureReportBytesWithFullExistingAllowance=future_report,
        sequentialDiagnosticPeaks=diagnostic_peaks,
        largestDiagnosticRequiredIncludingReserveBytes=diagnostic_peak,
        largestAuditRequiredIncludingReserveBytes=required,
        singleSerialDiagnosticNotNewOverallPeakUnderExistingPredictions=True,
        concurrencyNotAllowedByModel=True,
        observedProfileAuditSaveGrowthBytes=old['observedAuditGrowthBytes'],
        auditPaddingBytesUnchanged=pad),
    alternatives=cases,
    auxiliaryCompressionMeasurement=dict(files=len(aux),currentAllocatedBytes=aux_allocated,
        inMemoryTarGzipBytes=measured_bundle,roundedContainerBytes=rounded_bundle,
        receiptAllowanceBytes=16384,hypotheticalNetRecoveryBytes=hypothetical_saving,
        noArchiveWritten=True,noSourceRemoved=True,notExtractionOrPreservationProof=True,
        helperAllowlistAndIndependentPreservationReviewRequiredBeforeAnyCompaction=True),
    threeYearComparison=dict(
        sources=['/workspace/baseball-manager/docs/validation/phase2d-three-year-played/README.md',
                 '/workspace/baseball-manager/docs/validation/phase2d-three-year-played/environment.json',
                 '/workspace/baseball-manager/docs/validation/phase2d-three-year-played/reintegration.md',
                 '/workspace/baseball-manager/docs/validation/phase2e-five-year-played/environment.json'],
        sameReportedConditions=['seed20261129, human team and approved GM policy',
            'save schema1/DB5 and native Chromium storage workflow',
            'Node v24.22.3, Playwright1.64.0 and 8GiB cgroup memory limit'],
        differences=[
            dict(topic='Storage units',threeYear='Published capacity table is five-store value JSON MiB and localStorage UTF-16 KiB.',
                 fiveYear='This capacity model uses filesystem allocated bytes and gzip container bytes.',
                 implication='Do not compare those figures as physical-disk improvement or use the three-year table as a physical-space ceiling.'),
            dict(topic='End state and audit extent',threeYear='Completed 2029 day3, ten points / thirty generations.',
                 fiveYear='Stopped 2028 offseason r566, seven mandatory boundaries; target sixteen points / forty-eight generations.',
                 implication='Different horizon and number of retained audit copies/archives.'),
            dict(topic='Process/operation history',threeYear='Seventeen attempts, initial runner bodies1-3 not retained; original raw profiles unavailable here; 25-game exception later ten.',
                 fiveYear='Fifty-eight attempts recorded; ten then five-game batches and single-step postseason; repeated offer failure/native proof cycles.',
                 implication='Neither elapsed time nor auxiliary evidence growth is matched operation for operation.'),
            dict(topic='Evidence representation',threeYear='Historical raw kept original closed/restored profiles; no equivalent gzip/minified-report capacity table.',
                 fiveYear='Verified reversible archives for closed working profiles and minified report; active/checkpoint originals protected.',
                 implication='Compression/layout changes affect retained physical bytes independently of game-save schema.'),
            dict(topic='Environment',threeYear='AMD EPYC9V74, three logical CPUs reported.',
                 fiveYear='Intel Xeon8573C, cpuQuota200000/100000 recorded.',
                 implication='Same 8GiB cap does not make time/RSS samples a matched performance comparison.'),
            dict(topic='Code/input version',threeYear='Product changed during run; final run src ed389d8e, later mutable-return repair ca9d806e; reintegration did not rerun three years.',
                 fiveYear='Fresh constructor run from main5a90270c/#592; original three-year complete profile not recovered.',
                 implication='Functional inheritance and same schema do not establish identical native input or capacity/performance equality.')],
        narrowConclusion='Three-year results support historical functional context, not a current five-year physical-space or performance bound.'),
    uncertainties=[
        'No current original-profile size measurement was made; frozen active allocation predates final r566 closure.',
        'Future profile sizes are linear extrapolations of 2026/2027, not upper bounds.',
        'Archive regression is based on 12 closed profiles/copies plus maximum observed positive residual, not an upper bound.',
        'Future failed-operation count, successful-operation count, run duration and additional receipts are unknown.',
        '208861623 future report bytes and 16MiB receipt/log allowance remain unchanged; they are allowances, not measured bounds.',
        'Current free already includes all retained old evidence; same bytes must not be added to requirements again.',
        'Any concurrent diagnostic copy or changed archive retention order needs a new chronological peak calculation.'],
    decision=dict(noAdditionalStorageSafeToResumeFullOperation=False,
        retainSTOP=True,retainMONITOR_DONE=True,
        preservationOnlyDerivedCopyMeasurementsAreSeparateFromResume=True,
        additionalStorage1GiBIsOnlyConditionalCandidate=True,
        reason='Even the frozen nominal model has no reliable margin; future evidence and extrapolated growth are not bounded.'))
assert all(result['scope'][k] for k in ['noGameProfileOpened','noGameOperations','noDeletion','STOPUnchanged','MONITOR_DONEUnchanged'])
(OUT/'capacity-analysis.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(dict(requiredBytes=required,freeBytes=free,marginBytes=margin,
    recentSixAttemptAllocatedBytes=result['recentEvidence']['attempts52to57AllocatedBytes'],
    hypotheticalAuxRecoveryBytes=hypothetical_saving,diagnosticPeakBytes=diagnostic_peak,
    noAdditionalStorageSafeToResumeFullOperation=False)))
