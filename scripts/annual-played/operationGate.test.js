import {it,expect,vi} from 'vitest';
import {createOperationGate,createSettlementProbe} from './operationGate.js';
it('checks STOP again after asynchronous resource inspection and latches it',async()=>{
 let release,stop=false;const check=new Promise(r=>release=r),operation=vi.fn();
 const gate=createOperationGate({check:()=>check,stopRequested:()=>stop});
 const pending=gate.perform('offer',operation);stop=true;release();
 await expect(pending).rejects.toThrow(/STOP/);expect(operation).not.toHaveBeenCalled();
 stop=false;await expect(gate.perform('next',operation)).rejects.toThrow(/latched/);expect(operation).not.toHaveBeenCalled();
});
it('drains an accepted operation but never dispatches the next one after STOP',async()=>{
 let finish,stop=false;const operation=vi.fn(()=>new Promise(r=>finish=r));
 const gate=createOperationGate({check:async()=>{},stopRequested:()=>stop});
 const pending=gate.perform('save',operation);await vi.waitFor(()=>expect(operation).toHaveBeenCalledOnce());
 stop=true;finish('saved');expect(await pending).toBe('saved');expect(gate.last.pending).toBe(false);
 await expect(gate.perform('next',operation)).rejects.toThrow(/STOP/);expect(operation).toHaveBeenCalledOnce();
});
it('checks resources immediately before every dispatch, including inputs',async()=>{
 const check=vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(Error('disk'));
 const op=vi.fn();const gate=createOperationGate({check,stopRequested:()=>false});
 await gate.perform('fill',op);await expect(gate.perform('offer',op)).rejects.toThrow('disk');expect(op).toHaveBeenCalledOnce();
});
const resources=async()=>({diskFreeBytes:2*1024**3,memoryHeadroomBytes:1024**3});
const action={id:3,acceptedAt:'2026-01-01T00:00:00Z',pending:false};
const sample={actionId:3,sampledAt:'2026-01-01T00:00:01Z',resultVisible:true,busy:false,queue:{isSaving:false,hasQueuedSave:false}};
async function observe(change,opts={}){let clock=0;const value=structuredClone(sample);change(value);
 return createSettlementProbe({sample:async()=>value,action:{...action,...opts.action},physicalResources:resources,now:()=>clock,delay:ms=>new Promise(r=>setImmediate(()=>{clock+=ms;r();})),...opts,action:{...action,...opts.action}}).observe(50);}
it('closes only on a fresh known completion with an idle save queue',async()=>{expect((await observe(()=>{})).safe).toBe(true);});
it.each([
 ['old action',s=>s.actionId--],['old sample',s=>s.sampledAt='2025-01-01'],['unknown completion',s=>s.resultVisible=false],
 ['busy UI',s=>s.busy=true],['writing',s=>s.queue.isSaving=true],['queued',s=>s.queue.hasQueuedSave=true],
])('keeps the context/lock held for %s',async(label,change)=>{expect((await observe(change)).safe).toBe(false);});
it('an acknowledged click alone does not prove a delayed GM save completed',async()=>{expect((await observe(s=>s.resultVisible=false,{action:{pending:false}})).safe).toBe(false);});
it('a verified snapshot or readonly navigation can witness the accepted action',async()=>{
 expect((await observe(s=>s.resultVisible=false,{settledId:3})).safe).toBe(true);
 expect((await observe(s=>s.resultVisible=false,{action:{uiOnly:true}})).safe).toBe(true);
});
it('a pending click remains held even with an old success display',async()=>{expect((await observe(()=>{},{action:{pending:true}})).safe).toBe(false);});
it('fails closed on resource-read failure or nonfinite headroom',async()=>{
 expect((await observe(()=>{},{physicalResources:async()=>{throw Error('statfs');}})).reason).toBe('resource-read-failed');
 expect((await observe(()=>{},{physicalResources:async()=>({diskFreeBytes:NaN,memoryHeadroomBytes:NaN})})).safe).toBe(false);
});
it('does not enqueue a second page read when the first one has stalled',async()=>{
 let clock=0;const read=vi.fn(()=>new Promise(()=>{}));const p=createSettlementProbe({sample:read,action,physicalResources:resources,now:()=>clock,delay:async ms=>{clock+=ms;}});
 expect((await p.observe(5)).safe).toBe(false);expect((await p.observe(5)).safe).toBe(false);expect(read).toHaveBeenCalledOnce();
});

it('readonly navigation cannot hide a previous GM operation awaiting native proof',async()=>{
 const gate=createOperationGate({check:async()=>{},stopRequested:()=>false});
 await gate.perform('save',async()=>{}, {operation:'unknown'});const saved=gate.last;
 await gate.perform('tab',async()=>{}, {uiOnly:true});expect(gate.shutdownAction).toBe(saved);
 gate.markSettled();expect(gate.shutdownAction).toBe(gate.last);
});

it('also catches STOP in the microtask between preflight return and dispatch',async()=>{
 let stop=false;const op=vi.fn();const gate=createOperationGate({check:async()=>{queueMicrotask(()=>queueMicrotask(()=>{stop=true;}));},stopRequested:()=>stop});
 await expect(gate.perform('offer',op)).rejects.toThrow(/STOP/);expect(op).not.toHaveBeenCalled();
});
