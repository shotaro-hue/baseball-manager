// Reuse the game's ability evaluator; do not reimplement its positional weights.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {ownedDraftCurrent} from '../../../src/engine/draftReports';
const root='docs/validation/cpu-finance-health/';
const data=JSON.parse(gunzipSync(readFileSync(root+'before.json.gz')).toString());
writeFileSync(root+'abilities.json',JSON.stringify(Object.fromEntries(data.map(s=>[s.seed,Object.fromEntries(s.players.map(p=>[p.playerId,ownedDraftCurrent(p.input)]))])),null,2)+'\n');
