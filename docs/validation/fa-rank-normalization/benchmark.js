// npx vite-node docs/validation/fa-rank-normalization/benchmark.js <source.json>
// Generate source with CPU_VALIDATION_DIR=<dir> and the existing CPU hook test.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {reduceEconomyCommand} from '../../../src/engine/contractEconomy';
import {cpuContractsRequest} from '../../../src/engine/annualCpuContracts';
import {validateEconomySave} from '../../../src/engine/economyPersistence';
const source=readFileSync(process.argv[2],'utf8'),runs=[];
for(let i=0;i<3;i++){
 const w=JSON.parse(source),start=performance.now(),r=reduceEconomyCommand(w,cpuContractsRequest(w));
 if(!r.ok)throw Error(r.error);
 const elapsedMs=performance.now()-start,cold=JSON.parse(JSON.stringify(r.world)),v=performance.now();
 validateEconomySave(cold);
 runs.push({elapsedMs,validationMs:performance.now()-v,sha256:createHash('sha256').update(JSON.stringify(r.world)).digest('hex'),
   declarations:r.world.contractEconomy.engine.faDeclarations?.length??0});
}
console.log(JSON.stringify({runs},null,2));
