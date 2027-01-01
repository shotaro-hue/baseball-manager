import {it,expect,afterEach} from 'vitest';
import {spawn} from 'node:child_process';
const active=new Set();afterEach(()=>{for(const p of active)p.kill('SIGTERM');active.clear();});
it.each(['general','renewal','admission'])('checks tracked Python %s',async group=>{
 const result=await new Promise((resolve,reject)=>{
  const child=spawn('python3',['scripts/annual-played/continuation.test.py','--group='+group]);active.add(child);let output='';
  child.stdout.on('data',s=>{output+=s;});child.stderr.on('data',s=>{output+=s;});child.on('error',reject);
  child.on('exit',code=>{active.delete(child);resolve({code,output});});
 });
 expect(result.code,result.output).toBe(0);
});
