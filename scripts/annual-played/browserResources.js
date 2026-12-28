// Linux Cloud validation observer only; never changes game data or saves.
import {statfs,readFile,access} from 'node:fs/promises';
export async function browserResourceStatus(out,extraDiskBytes=0){
 const disk=await statfs(out),diskFreeBytes=Number(disk.bavail)*Number(disk.bsize);
 const current=Number(await readFile('/sys/fs/cgroup/memory.current','utf8'));
 const limit=Number(await readFile('/sys/fs/cgroup/memory.max','utf8'));
 const stats=await readFile('/sys/fs/cgroup/memory.stat','utf8');
 const inactive=Number(stats.match(/^inactive_file (\d+)/m)?.[1]??0);
 if(![current,limit,inactive].every(Number.isFinite))throw Error('Cannot determine finite Cloud memory limit; stop validation safely');
 const memoryHeadroomBytes=limit-current+inactive;
 const requested=await access(out+'/STOP').then(()=>true,()=>false);
 return {at:new Date().toISOString(),diskFreeBytes,memoryHeadroomBytes,extraDiskBytes,requested,
  stop:requested||diskFreeBytes<1024**3+extraDiskBytes||memoryHeadroomBytes<768*1024**2};
}
