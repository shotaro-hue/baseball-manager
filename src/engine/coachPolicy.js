import { COACH_DEFS, COACH_GRADES } from '../constants';

// 2026-12-14: fixed annual pay and explicit one-year renewal chosen by the user.
export const COACH_ANNUAL_SALARIES = Object.freeze([800, 1200, 1800, 3000]);
export const isAnnualCoachContract = c => c?.kind === 'specialist-coach';
export function coachTerms(role, grade) {
  const def = COACH_DEFS.find(d => d.type === role), rank = COACH_GRADES.find(g => g.g === grade);
  if (!def || !rank) throw Error('コーチの職種・グレードを確認してください。');
  return { annualSalaryManYen: COACH_ANNUAL_SALARIES[grade - 1],
    coach: { type: role, typeName: def.name, emoji: def.emoji, grade, label: rank.label, bonus: rank.bonus } };
}
export const activeCoaches = (team, season) => (team.coaches ?? []).filter(c =>
  c.staffContractVersion !== 1 || season === undefined || c.season === season);
export function projectCoachTeams(teams, contracts, season) {
  return teams.map(t => {
    const managed = contracts.filter(c => isAnnualCoachContract(c) && c.teamId === t.id);
    if (!managed.length) return t; // Preserve unconverted annual/legacy staff.
    return { ...t, coaches: managed.filter(c => c.season === season && !c.endedBy).map(c => ({ ...c.coach,
      id: c.coachId, staffContractVersion: 1, staffContractId: c.id, season: c.season, salary: c.annualSalaryManYen })) };
  });
}
