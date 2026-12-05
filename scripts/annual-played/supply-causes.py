"""Actual played-checkpoint supply/retention evidence; no simulation changes."""
import argparse
import collections
import hashlib
import json
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--input', default='/tmp/gm01-real')
p.add_argument('--seed29-checkpoint')
p.add_argument('--output', default='/tmp/supply-causes.json')
a = p.parse_args()

def attempts(rows):
    aa = [v for row in rows for v in row.get('attempts', [])]
    refused = [v for v in aa if v.get('evaluation', {}).get('accepted') is True and not v.get('admitted')]
    return dict(total=len(aa), consentDeclined=sum(v.get('evaluation', {}).get('accepted') is False for v in aa),
                consentAcceptedAdmissionRefused=len(refused), admitted=sum(v.get('admitted') is True for v in aa),
                admissionRefusalReasons=dict(collections.Counter(v.get('reason', 'unrecorded') for v in refused)))

def inspect(seed):
    file = Path(a.seed29_checkpoint) if seed == 20261129 and a.seed29_checkpoint else Path(a.input) / f'{seed}.checkpoint.json'
    with file.open() as f:
        r = json.load(f)
    assert r['seed'] == seed and r['stage'] == 'market-turn-37'
    w = r['world']
    posted = next(s for s in r['stages'] if s['stage'] == 'posted')
    people = {(t['teamId'], person['id']): person for t in posted['teams'] if not t['human'] for person in t['roster']['players']}
    rows = [row for tx in w['contractEconomy']['engine']['transactions'] for row in tx.get('cpuContracts', {}).get('rows', [])]
    by_person = {(row['teamId'], row['playerId']): row for row in rows}
    assert len(by_person) == len(rows) and people.keys() == by_person.keys(), 'CPU input/receipt coverage differs'

    def eligibility(keys, right):
        known = [key for key in keys if people[key]['fa'].get('recorded')]
        eligible = [key for key in known if people[key]['fa'].get(right, {}).get('eligible')]
        counted = collections.Counter(by_person[key]['outcome'] for key in eligible)
        current = [by_person[key] for key in eligible if by_person[key]['outcome'] != 'continuing']
        return dict(inputPlayers=len(keys), recorded=len(known), unrecorded=len(keys)-len(known), eligible=len(eligible),
                    estimatedRecorded=sum(bool(people[key]['fa'].get('estimated')) for key in known),
                    eligibleEstimated=sum(bool(people[key]['fa'].get('estimated')) for key in eligible),
                    eligibleOutcomes=dict(counted), continuingEligible=counted['continuing'], expiringEligible=len(current),
                    expiringEligibleRenewed=counted['renewed'], domesticDeclared=counted['domestic-fa'], overseasDeclared=counted['overseas-fa'],
                    released=counted['release'], expired=counted['expiry'], expiringAttempts=attempts(current))

    listings = w['faPool'] + [h['player'] for h in w['contractEconomy']['engine'].get('acquisitions', [])]
    listings_by_entry = {(person['id'], person['marketEntry']['id']): person for person in listings}
    assert len(listings_by_entry) == len(listings)
    bad = [dict(playerId=person['id'], name=person.get('name'), salary=person.get('salary')) for person in listings
           if not isinstance(person.get('salary'), (int, float)) or person['salary'] <= 0]
    market = r['stages'][-1]['marketActivity']
    clubs = []
    for team in posted['teams']:
        if team['human']:
            continue
        team_rows = [row for row in rows if row['teamId'] == team['teamId']]
        keys = [key for key in people if key[0] == team['teamId']]
        clubs.append(dict(teamId=team['teamId'], name=team['name'], outcomes=dict(collections.Counter(row['outcome'] for row in team_rows)),
                          domestic=eligibility(keys, 'domestic'), overseas=eligibility(keys, 'overseas')))
    departures = []
    for row in rows:
        if row['outcome'] in ['renewed', 'continuing']:
            continue
        person = people[(row['teamId'], row['playerId'])]
        departures.append(dict(teamId=row['teamId'], playerId=row['playerId'], name=row['name'], outcome=row['outcome'],
                               reason=row['reason'], salary=person.get('salary'), fa=person['fa'],
                               demand=row.get('demand'), attempts=row['attempts']))
    h = hashlib.sha256()
    with file.open('rb') as f:
        for chunk in iter(lambda: f.read(1024*1024), b''):
            h.update(chunk)
    return dict(seed=seed, source='actual-played-seed', checkpoint=str(file), checkpointSha256=h.hexdigest(),
                continuationHash=r['saves'][-1]['continuationHash'], scope='CPU roster immediately after posting, before CPU contract preparation',
                outcomes=dict(collections.Counter(row['outcome'] for row in rows)), domestic=eligibility(list(people), 'domestic'),
                overseas=eligibility(list(people), 'overseas'), allRenewalAttempts=attempts(rows),
                supply=len(listings), remainingSupply=len(w['faPool']), supplyKinds=dict(collections.Counter(person['marketEntry']['kind'] for person in listings)),
                invalidOrNonpositiveSalary=bad, formalOffers=market['formalOffers'], marketOutcomes=market['outcomes'],
                clubs=clubs, departures=departures)

result = [inspect(seed) for seed in [20261129, 20261130, 20261201, 20261202, 20261203]]
Path(a.output).write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
print(json.dumps([dict(seed=r['seed'], outcomes=r['outcomes'], eligible=r['domestic']['eligible'],
                       eligibleOutcomes=r['domestic']['eligibleOutcomes'], supply=r['supply'], offers=r['formalOffers'],
                       invalidOrNonpositiveSalary=len(r['invalidOrNonpositiveSalary'])) for r in result], ensure_ascii=False))
