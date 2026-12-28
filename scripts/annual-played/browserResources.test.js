import {it,expect,vi,beforeEach} from 'vitest';
vi.mock('node:fs/promises',()=>({statfs:vi.fn(),readFile:vi.fn(),access:vi.fn()}));
import {statfs,readFile,access} from 'node:fs/promises';
import {browserResourceStatus} from './browserResources.js';
const GiB=1024**3;
beforeEach(()=>{
 statfs.mockResolvedValue({bavail:4*GiB,bsize:1});
 readFile.mockImplementation(async path=>path.endsWith('memory.current')?String(6*GiB):path.endsWith('memory.max')?String(8*GiB):'inactive_file '+GiB);
 access.mockRejectedValue(Error('absent'));
});
it('allows a healthy boundary and records reclaimable file memory separately',async()=>{
 const r=await browserResourceStatus('/run');expect(r.stop).toBe(false);expect(r.memoryHeadroomBytes).toBe(3*GiB);
});
it('stops before copies consume the disk reserve',async()=>{
 expect((await browserResourceStatus('/run',3.5*GiB)).stop).toBe(true);
});
it('honors an external stop at a saved boundary',async()=>{
 access.mockResolvedValue();const r=await browserResourceStatus('/run');expect(r.requested).toBe(true);expect(r.stop).toBe(true);
});
it('stops with less than 768 MiB of memory headroom',async()=>{
 readFile.mockImplementation(async path=>path.endsWith('memory.current')?String(7.5*GiB):path.endsWith('memory.max')?String(8*GiB):'inactive_file 0');
 expect((await browserResourceStatus('/run')).stop).toBe(true);
});

it('fails closed when a finite memory limit cannot be determined',async()=>{
 readFile.mockImplementation(async path=>path.endsWith('memory.max')?'max':path.endsWith('memory.current')?'100':'inactive_file 0');
 await expect(browserResourceStatus('/run')).rejects.toThrow(/finite Cloud memory limit/);
});
