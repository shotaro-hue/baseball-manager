import { rookieFixture } from './rookieWorld';
import { cpuContractsId } from '../../annualCpuContracts';
import { fromAnnualState, toAnnualState } from '../../contractEconomy';
export function draftFixture() {
  const w=rookieFixture();
  delete w.offseasonPlan.draftResult;w.offseasonPlan.draftPool=rookieFixture().offseasonPlan.draftResult.pool.map(p=>{const q={...p};delete q._drafted;delete q._r1winner;return q;});
  w.offseasonPlan.draftViews={};w.offseasonPlan.draftRules={version:2,maxPicks:10};
  w.contractEconomy.engine.transactions=[{id:cpuContractsId(w.year),signature:'legacy'}];
  w.contractEconomy.clock.offseasonTurn=37;
  return fromAnnualState(w,toAnnualState(w));
}
