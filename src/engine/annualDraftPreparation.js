import { initDraftPool } from './draft';
import { ensureDraftEvaluation } from './draftReports';
import { newDraftRules } from './draftConference';
import { economyRandomContext } from './economyRandom';
import { hasSavedAnnualDraftConference } from './annualDraftResume';

// Pure preparation. The caller publishes this with its existing save barrier.
// An empty saved pool is still a saved class; never replace old rules/reports.
export function prepareAnnualDraftWorld(world) {
  const p = world.offseasonPlan;
  if (world.contractEconomy?.mode !== 'annual' || p?.year !== world.year || (p.myId != null && p.myId !== world.myId))
    throw Error('同年度のオフ計画が必要です。');
  const saved = p.draftResult?.pool ?? p.draftPool;
  const views=p.draftViews??{},view=p.resumeScreen==='draft_lottery'?views.lottery??views.draft:views.draft??views.lottery;
  const savedEvaluation=p.draftEvaluation??view?.evaluation??views.lottery?.evaluation??views.draft?.evaluation;
  const observed = hasSavedAnnualDraftConference(p) || savedEvaluation || p.draftRules;
  // Generic annual projection historically materialized [] before preparation.
  // A recorded empty class with observations/rules is still authoritative.
  if(observed && !Array.isArray(saved))throw Error('観測・会議に対応する保存済み候補がありません。');
  const existing = saved?.length || observed ? saved : undefined;
  const random = economyRandomContext(world.contractEconomy.randomRoot, {
    saveId: world.saveId, epoch: world.contractEconomy.epoch, season: world.year,
    subjectId: 'draft-class', operationId: 'prepare-draft' }, 'draft-generation');
  const pool = existing ?? initDraftPool(undefined, random);
  const evaluation = ensureDraftEvaluation({ existing: savedEvaluation, teams: world.teams,
    pool, year: world.year, myId: world.myId, allocation: p.draftAllocation,
    legacy: view?.scouted || view?.scoutPt != null ? view : views.lottery ?? views.draft });
  return { ...world, offseasonPlan: { ...p, draftPool: pool, draftEvaluation: evaluation,
    ...(!existing ? { draftRules: newDraftRules() } : {}), cpuOpportunityPlanning: 1 } };
}
