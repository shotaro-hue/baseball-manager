import { toAnnualState } from './contractEconomy';
import { evaluateCpuReinforcements } from './annualCpuReinforcement';
import { acquisitionRequest, reduceCpuAcquisitionOffer, validateAcquisitionDecisions } from './acquisitionDecisions';

// Bounded derived memo for an entirely unchanged no-bid round. The key is
// content, never mutable object identity, and no successful bid is cached.
let lastPassKey;

// A bounded round of formal bids. The club-only plan never signs a player;
// every submission uses the latest world/revision and common official review.
export function offerCpuMarket(world) {
  try {
    const e = world.contractEconomy;
    if (e?.mode !== 'annual' || e.clock.phase !== 'offseason') throw Error('正式オフ市場が必要です。');
    if (e.clock.offseasonTurn > 30 || !world.faPool.length) return { ok: true, world, replayed: true };
    const teamIds = world.teams.filter(t => t.id !== world.myId && !e.decisions.some(d => d.kind === 'cpu-acquisition'
      && d.teamId === t.id && d.status === 'pending')).map(t => t.id);
    if (!teamIds.length) return { ok: true, world, replayed: true };
    const holds = [...e.engine.spending.reservations, ...e.engine.spending.resolvedReservations];
    const excludedPlayerIdsByTeam = Object.fromEntries(teamIds.map(id => [id, e.decisions.filter(d => d.kind === 'cpu-acquisition'
      && d.teamId === id && d.season === world.year && world.faPool.some(p => p.id === d.playerId
        && p.marketEntry?.id === holds.find(h => h.proposal.id === d.proposalId)?.proposal.marketEntry?.id)).map(d => d.playerId)]));
    // Empty filtered markets need neither snapshot nor 11 repeated previews.
    const eligibleIds = teamIds.filter(id => world.faPool.some(p => !excludedPlayerIdsByTeam[id].includes(p.id)));
    if (!eligibleIds.length) return { ok: true, world, replayed: true };
    const state = toAnnualState(world);
    const { economyIdentity, offseasonTurn, ...snapshot } = state;
    const passKey = JSON.stringify([snapshot, { ...economyIdentity, baseRevision: undefined }, world.myId, e.decisions]);
    if (passKey === lastPassKey) return { ok: true, world, replayed: true };
    const report = evaluateCpuReinforcements(state, { humanTeamId: world.myId, teamIds: eligibleIds, excludedPlayerIdsByTeam });
    if (!report.ok) throw Error(report.error);
    if (report.teams.every(t => !t.plan.proposals.length)) lastPassKey = passKey;
    let next = world;
    for (const team of report.teams) for (const p of team.plan.proposals) {
      const result = reduceCpuAcquisitionOffer(next, acquisitionRequest(next, { type: 'offer', teamId: team.teamId,
        playerId: p.contract.playerId, salary: p.contract.annualSalaryManYen, years: p.contract.termYears }), e.revision);
      // A stale preview is never admission. A refused official offer leaves no
      // reservation; the next round may evaluate other attainable candidates.
      if (result.ok) next = result.world;
      else throw Error(result.error);
    }
    if (next !== world) {
      next = { ...next, contractEconomy: { ...next.contractEconomy, revision: e.revision + 1 } };
      validateAcquisitionDecisions(next); toAnnualState(next);
    }
    return { ok: true, world: next, replayed: next === world, report };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}
