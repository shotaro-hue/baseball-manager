"""Summarize explicit completed samples; never include aborted attempts by glob."""
import hashlib
import json
import pathlib
import statistics
import sys

evidence, destination = map(pathlib.Path, sys.argv[1:])
names = ["offer-counts", "cpu-counts", "game-counts", "spring-counts",
         "heavy-offer-before-counts", "heavy-offer-trial-counts", "cpu", "game", "spring",
         "heavy-offer-before", "heavy-offer-trial", "heavy-offer-before-2", "heavy-offer-trial-2",
         "heavy-offer-before-3", "heavy-offer-trial-3"]
samples = {n: json.loads((evidence / f"{n}.json").read_text()) for n in names}
before = [samples["heavy-offer-before" + suffix] for suffix in ["", "-2", "-3"]]
after = [samples["heavy-offer-trial" + suffix] for suffix in ["", "-2", "-3"]]
assert len({r["sourceSha256"] for r in before + after}) == 1
assert len({r["resultSha256"] for r in before + after}) == 1
assert all(r["roundtrip"] for r in before + after)
median = lambda rows, key: statistics.median(r[key] for r in rows)
inputs = ["CI847.zip", "final.json", "inputs/history-1.json", "inputs/history-3.json", "inputs/cpu-result.json", "inputs/spring.json"]
manifest = {}
for name in inputs:
    payload = (evidence / name).read_bytes()
    manifest[name] = {"bytes": len(payload), "sha256": hashlib.sha256(payload).hexdigest()}
result = {
    "baseline": "df81d377782818c3a8d4a712de07f7f2439d8693",
    "productChangeAdopted": False,
    "rawRoot": str(evidence), "retention": "Cloud disk lifetime only; no permanent backup",
    "inputManifest": manifest,
    "comparison": {
        "pairOrder": ["before/trial", "trial/before", "before/trial"],
        "beforeMedianMs": median(before, "totalMs"), "trialMedianMs": median(after, "totalMs"),
        "medianReductionPercent": 100 * (1 - median(after, "totalMs") / median(before, "totalMs")),
        "pairedReductionPercent": [100 * (1 - a["totalMs"] / b["totalMs"]) for b, a in zip(before, after)],
        "beforeMaxRSSMiB": [r["maxRSSKiB"] / 1024 for r in before],
        "trialMaxRSSMiB": [r["maxRSSKiB"] / 1024 for r in after],
        "note": "No stable >=15% overall gain. Deterministic normalization reduction is real; small inclusive-time savings do not explain the variable whole-save difference. Do not infer a general speed or memory benefit."
    },
    "cpuSelfProfile": json.loads((evidence / "cpu-self-profile.json").read_text()),
    "profileBenchmark": json.loads((evidence / "cpu-profile.json").read_text()),
    "samples": samples,
    "excludedAttempts": [
        "Initial probe aborted before operation: sandbox execFileSync git EPERM; switched to async execFile.",
        "Initial trial aborted before operation: overlay marker matched two expressions; restricted to accepted-history comparison only.",
        "Initial game probe completed commit but stopped on flush.ok assertion: recovered JSON has no original external batted-ball DB. Final diagnostic records false and does not certify archive completeness.",
        "Initial minimal spring fixture stopped on full fingerprint mismatch; final diagnostic reports all differing components/fields, preserves exact economy comparison, and does not claim full roundtrip success.",
        "Earlier successful samples of heavy-offer-before and spring were superseded during diagnostic development; not added to final comparison."
    ],
    "limitations": ["Not recovered real three-year saves; not 3/5/10-year play.",
                    "Node/Vite SSR, fake-IDB, Worker message shim; no browser/React/physical-storage/iPhone claims.",
                    "Inclusive timings are nested; never sum them. Instrumented samples are separate from plain timing samples.",
                    "RSS is whole-process high water; heap is a post-GC checkpoint including setup/input/cold readback.",
                    "Offer/CPU/spring totals are reducer + fresh production compressed save, not Hook commit/autosave/CAS latency.",
                    "Game total includes real commit/CAS/readback with synchronous adoption, not native Worker transfer.",
                    "Small spring fixture retains exact economy data, but full player fingerprint differs after writer normalization.",
                    "Recovered game fixture lacks original external batted-ball history; flush false is retained, not accepted as full archive safety."]
}
destination.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(result["comparison"], ensure_ascii=False, indent=2))
