import { expect, it } from 'vitest';
import { parseContractDate } from '../contractCalendar';
it('preserves strict calendar validation on repeated, evicted and caller-mutated dates',()=>{
  const first=parseContractDate('2024-02-29');first.day=99;
  expect(parseContractDate('2024-02-29')).toEqual({year:2024,month:2,day:29,days:29});
  for(let year=1;year<=600;year++)parseContractDate(`${String(year).padStart(4,'0')}-02-01`);
  expect(parseContractDate('2024-02-29')).toEqual({year:2024,month:2,day:29,days:29});
  for(let repeat=0;repeat<2;repeat++)for(const value of [null,20260201,'0000-01-01','2026-02-29','1900-02-29','2026-04-31','2026-00-01','2026-13-01','2026-01-00','2026-1-1','2026-01-01\n'])
    expect(()=>parseContractDate(value)).toThrow();
  expect(parseContractDate('2000-02-29').day).toBe(29);
});
