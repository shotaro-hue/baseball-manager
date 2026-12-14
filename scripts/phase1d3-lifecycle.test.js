import {expect,it} from 'vitest';
import {canonicalNewValidationPlayers} from './phase1d3-lifecycle.mjs';
import {createEmptyCareerLogSummary} from '../src/engine/careerStats';
const canonical=players=>canonicalNewValidationPlayers(players,new Set(['veteran']),createEmptyCareerLogSummary());
it('recognizes empty career defaults for a fresh rookie without mutating its candidate',()=>{
 const rookie={id:'rookie',stats:{PA:0},salary:600},before=structuredClone(rookie),[p]=canonical([rookie]);
 expect(p.careerLog).toEqual([]);expect(p.recentCareerLog).toEqual([]);expect(p.careerLogSummary).toEqual(createEmptyCareerLogSummary());
 expect(p.trimmedCareerLogSummary).toEqual(createEmptyCareerLogSummary());expect(rookie).toEqual(before);
});
it('does not normalize an existing player even if its career fields went missing',()=>{
 const old={id:'veteran',stats:{PA:0}};expect(canonical([old])[0]).toBe(old);
 expect(canonical([old])[0]).not.toEqual({...old,careerLog:[],recentCareerLog:[],careerLogSummary:createEmptyCareerLogSummary()});
});
it('retains supplied rookie career observations instead of replacing them with zeros',()=>{
 const rookie={id:'rookie',careerLogSummary:{totalHits:7}};expect(canonical([rookie])[0]).toBe(rookie);
 expect(canonical([rookie])[0].careerLogSummary.totalHits).toBe(7);
});
it('does not hide changed statistics, contracts or nonzero loaded rookie careers',()=>{
 const original={id:'rookie',stats:{PA:0},salary:600};
 for(const change of [p=>p.stats.PA++,p=>p.salary++,p=>{p.careerLogSummary={totalHits:1};}]) {
  const bad=structuredClone(original);change(bad);expect(canonical([bad])).not.toEqual(canonical([original]));
 }
});
