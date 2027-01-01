// Fixed-input diagnostic of the existing runner's compact JSON stringify/write pattern.
// Run only after native browser diagnostics finish. Never changes source report.
// node report-tool.mjs SOURCE_REPORT OUTPUT_DIR PROFILE_BYTES
import {readFile,writeFile,mkdir,stat,statfs} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const [sourceArg,outArg,sizeArg]=process.argv.slice(2),source=resolve(sourceArg),out=resolve(outArg),profileBytes=Number(sizeArg);await mkdir(out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={source,sourceBytes:(await stat(source)).size,profileBytes,startedAt:new Date().toISOString(),method:'Same five-year JSON.stringify(report,null,undefined) and UTF-8 writeFile as f9b5247 runner, isolated fixed native report input; not concurrent renderer/operation latency',stages:{}};
const disk=await statfs(out),current=Number(await readFile('/sys/fs/cgroup/memory.current','utf8')),limit=Number(await readFile('/sys/fs/cgroup/memory.max','utf8')),stats=await readFile('/sys/fs/cgroup/memory.stat','utf8'),inactive=Number(stats.match(/^inactive_file (\d+)/m)?.[1]??0);
report.preflight={freeBytes:Number(disk.bavail)*Number(disk.bsize),memoryHeadroomBytes:limit-current+inactive,requiredFreeBytes:1024**3+2*profileBytes+2*report.sourceBytes};
if(report.preflight.freeBytes<=report.preflight.requiredFreeBytes||report.preflight.memoryHeadroomBytes<768*1024**2)throw Error('Resource reserve would be exceeded');
async function stage(name,fn){const t=performance.now();const value=await fn();report.stages[name]={ms:performance.now()-t};return value;}
let raw=await stage('sourceRead',()=>readFile(source));report.sourceSha256=await stage('sourceHash',()=>sha(raw));
const parsed=await stage('jsonParse',()=>JSON.parse(raw));raw=null;
if(parsed.years!==5)throw Error('Expected five-year report');
let text=await stage('jsonStringifyCompact',()=>JSON.stringify(parsed,null,undefined));report.outputBytes=Buffer.byteLength(text);report.outputSha256=sha(text);
await stage('writeReportCopy',()=>writeFile(resolve(out,'report-output.json'),text));text=null;
const h=createHash('sha256');for await(const chunk of createReadStream(source))h.update(chunk);report.sourceSha256After=h.digest('hex');report.sourceUnchanged=report.sourceSha256After===report.sourceSha256;
report.maxRssKiB=process.resourceUsage().maxRSS;report.memory=process.memoryUsage();report.completedAt=new Date().toISOString();report.limitations=['One fixed input, one sample. No general performance improvement claimed.','Parse is diagnostic setup, not part of the live runner report write.','SHA measurement is a tool observation; the live runner does not hash its whole report on every snapshot.','The output copy is diagnostic evidence, not a new game save or continuous-play stage.'];
await writeFile(resolve(out,'result.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
if(!report.sourceUnchanged)process.exitCode=1;
