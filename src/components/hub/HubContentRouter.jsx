import { AnnualCoachPanel } from '../AnnualCoachPanel';
import { outcomeFields } from '../../engine/unavailableFixture';
import { draftCapacityContext } from '../../engine/rosterCapacity';
import { regularSeasonRequest } from '../../engine/seasonProgress';
import { Suspense, lazy } from 'react';
import { DashboardTab } from '../DashboardTab';
import { MobileHome } from '../MobileHome';
import { ContractTab } from '../tabs/ContractTab';
import { AnnualContractTab } from '../tabs/AnnualContractTab';
import { NewsTab } from '../tabs/NewsTab';
import { MailboxTab } from '../tabs/MailboxTab';
import { TradeTab } from '../tabs/TradeTab';
import { AlumniTab } from '../tabs/AlumniTab';
import { RosterTab } from '../tabs/RosterTab';
import { ScheduleTab } from '../tabs/ScheduleTab';
import { gameDayToDate } from '../../utils';
import {
  TRADE_DEADLINE_MONTH,
  POP_RELEASE_PENALTY,
  POP_RELEASE_SALARY_THRESHOLD,
  COACH_DEFS,
  COACH_GRADES,
} from '../../constants';
import { ownedPlayers, renewalEligible } from '../../engine/renewalRules';
import { releaseWaiverPlayers } from '../../engine/offseasonReview';
import { planningResumeScreen } from '../../engine/offseasonPlanning';
import { standingsContext } from '../../engine/standings';
import HubFaTab from './HubFaTab';
import { AnnualMarketTab } from '../tabs/AnnualMarketTab';
import HubScoutTab from './HubScoutTab';
import HubTabFallback from './HubTabFallback';
import HubManagementTab from './HubManagementTab';
import HubSettingsTab from './HubSettingsTab';
import { deliveredMailbox } from './hubNavigation';
import { postingMailbox } from '../../engine/humanPosting';

const StatsTab = lazy(() =>
  import('../tabs/StatsTab').then((module) => ({ default: module.StatsTab })),
);
const FinanceTab = lazy(() =>
  import('../tabs/FinanceTab').then((module) => ({
    default: module.FinanceTab,
  })),
);
const StandingsTab = lazy(() =>
  import('../tabs/StandingsTab').then((module) => ({
    default: module.StandingsTab,
  })),
);
const RecordsTab = lazy(() =>
  import('../tabs/RecordsTab').then((module) => ({
    default: module.RecordsTab,
  })),
);
const BalanceTab = lazy(() =>
  import('../tabs/BalanceTab').then((module) => ({
    default: module.BalanceTab,
  })),
);
const LeaderboardTab = lazy(() =>
  import('../tabs/LeaderboardTab').then((module) => ({
    default: module.LeaderboardTab,
  })),
);

function DeferredHubTab({ label, children }) {
  return (
    <Suspense fallback={<HubTabFallback label={label} />}>{children}</Suspense>
  );
}

export default function HubContentRouter({ app, tab, onTabChange, onOpen = onTabChange, onOpenCase, focusRequest, comparison, notifications, active = true }) {
  const { gs, sf, os } = app;
  const { myTeam, myId, teams, year, gameDay, schedule, faPool } = gs;

  const allMailbox = gs.getMailboxBySelector();
  const mailboxForView = deliveredMailbox(postingMailbox(gs, allMailbox), gameDay);
  const newsForView = gs.getNewsBySelector({ limit: 200 });
  const unreadMailboxCount = gs.getUnreadMailboxCount(gameDay);
  const latestNewsId = gs.getLatestNewsId();
  const foreignActiveCount =
    myTeam?.players?.filter((player) => player.isForeign).length || 0;

  const request = regularSeasonRequest({ teams, myId, year, gameDay, schedule, offseasonPlan: gs.offseasonPlan, gameResultsMap: gs.gameResultsMap }, 1);
  const canSim = request.count > 0;
  if (tab === 'management' || tab === 'reinforcement') return <HubManagementTab team={myTeam} recruitment={tab === 'reinforcement'} onNavigate={onTabChange} onOpen={onOpen} notifications={notifications} capacityContext={draftCapacityContext(gs.offseasonPlan, year, teams)} />;
  if (tab === 'settings') return <HubSettingsTab onNavigate={onOpen} />;
  if (tab === 'dashboard') {
    const rankingContext = standingsContext(gs.getSeasonHistory(), gs.allTeamResultsMap, year);
    return (
      <>
      <MobileHome myTeam={myTeam} teams={teams} schedule={schedule} gameDay={gameDay} year={year}
        recentResults={gs.recentResults} onTabSwitch={onTabChange} onStartGame={sf.handleStartGame}
        onBatchSim={sf.handleBatchSim} onSeasonSim={sf.handleSeasonSim} batchProgress={sf.batchProgress} canSim={canSim} simReason={request.reason} rankingContext={rankingContext}/>
      <div className="desktop-dashboard"><DashboardTab
        myTeam={myTeam}
        onStartGame={sf.handleStartGame}
        disableStart={!canSim || Boolean(sf.batchProgress)}
        canSim={canSim} simReason={request.reason} rankingContext={rankingContext}
        onBatchSim={sf.handleBatchSim} onSeasonSim={sf.handleSeasonSim} batchProgress={sf.batchProgress}
        teams={teams}
        schedule={schedule}
        gameDay={gameDay}
        year={year}
        recentResults={gs.recentResults}
        mailbox={mailboxForView}
        faPool={faPool}
        onTabSwitch={onTabChange}
        onPlayerClick={gs.handlePlayerClick}
        unreadMailboxCount={unreadMailboxCount}
        latestNewsId={latestNewsId}
      /></div>
      </>
    );
  }

  if (tab === 'roster') {
    return (
      <>
        <RosterTab
          annualGs={gs.contractEconomy?.mode === 'annual' ? gs : undefined}
          farmState={{farmCompetition:gs.farmCompetition,year:gs.year,teams:gs.teams,seasonHistory:gs.getSeasonHistory?.()??gs.seasonHistory}}
          team={myTeam}
          allTeams={teams}
          draftContext={draftCapacityContext(gs.offseasonPlan,year,teams)}
          onToggle={gs.toggleLineup}
          onReplaceLineup={gs.replaceLineup}
          onSetLineupOrder={gs.setLineupOrder}
          onSetRosterDhMode={gs.setRosterDhMode}
          onSetPlayerPosition={gs.setPlayerPosition}
          onSetStarter={gs.setStarter}
          onPromo={gs.promote}
          onDemo={gs.demote}
          onSetTrainingFocus={gs.setTrainingFocus}
          onConvertIkusei={gs.convertIkusei}
          onMoveRotation={gs.moveRotation}
          onRemoveFromRotation={gs.removeFromRotation}
          onSetPitchingPattern={gs.setPitchingPattern}
          onReplaceRotation={gs.replaceRotation}
          onReplaceFullRoster={gs.replaceFullRoster}
          onApplyRosterPlan={gs.applyRosterPlan}
          onPlayerClick={gs.handlePlayerClick}
          onSetDevGoal={gs.setDevGoal}
          onPlayerTalk={gs.handlePlayerTalk}
          onSetConvertTarget={gs.setConvertTarget}
          onSetManagementPolicy={gs.setManagementPolicy}
          onSetRosterAutomationMode={gs.setRosterAutomationMode}
          gameDay={gameDay}
        />

        {gs.contractEconomy?.mode === 'annual' && gs.coachManagement ? <AnnualCoachPanel gs={gs} /> : <>
        <div className="card">
          <div className="card-h">コーチ</div>
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 10,
            }}
          >
            {myTeam?.coaches.map((coach, index) => (
              <div
                key={`${coach.type}-${coach.grade}-${index}`}
                className="card2"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flex: '1 1 190px',
                }}
              >
                <span style={{ fontSize: 18 }}>{coach.emoji}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    {coach.typeName}{' '}
                    <span style={{ color: '#f5c842', fontSize: 10 }}>
                      Lv{coach.grade}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: '#374151' }}>
                    {coach.name}
                  </div>
                </div>
                <button className="bsm bgr" onClick={() => gs.fireCoach(index)}>
                  解任
                </button>
              </div>
            ))}
          </div>

          <details>
            <summary
              style={{ fontSize: 11, color: '#374151', cursor: 'pointer' }}
            >
              + コーチを雇う
            </summary>
            <div className="g2" style={{ marginTop: 8 }}>
              {COACH_DEFS.map((coachDef) =>
                COACH_GRADES.map((grade) => {
                  const hired = myTeam?.coaches.some(
                    (coach) =>
                      coach.type === coachDef.type && coach.grade === grade.g,
                  );
                  return (
                    <div
                      key={`${coachDef.type}-${grade.g}`}
                      className="card2"
                      style={{ opacity: hired ? 0.5 : 1 }}
                    >
                      <div className="fsb">
                        <span style={{ fontSize: 11 }}>
                          {coachDef.emoji}
                          {coachDef.name} Lv{grade.g}
                        </span>
                        <button
                          className="bsm bga"
                          disabled={hired}
                          onClick={() => gs.hireCoach(coachDef, grade)}
                        >
                          {hired ? '雇用済み' : '雇う'}
                        </button>
                      </div>
                    </div>
                  );
                }),
              )}
            </div>
          </details>
        </div>
        </>}
      </>
    );
  }

  if (tab === 'schedule') {
    const previousView = sf.gameResult?._source === 'schedule' ? sf.gameResult._scheduleView : null;
    const returnView = previousView && previousView.year === year && previousView.gameDay === gameDay
      && previousView.saveId === gs.saveId && previousView.myId === myId
      && previousView.sessionToken === gs.getProgressSessionToken?.() ? previousView : null;
    return (
      <ScheduleTab
        schedule={schedule}
        gameDay={gameDay}
        myTeam={myTeam}
        teams={teams}
        year={year}
        gameResultsMap={gs.gameResultsMap}
        allStarDone={gs.allStarDone}
        allStarResult={gs.allStarResult}
        allStarTriggerDay={gs.allStarTriggerDay}
        scheduleArchive={gs.scheduleArchive || []}
        initialView={returnView}
        onReturnViewConsumed={() => sf.setGameResult(previous => previous ? { ...previous, _scheduleView: null } : previous)}
        onResultClick={(dayNo, selection) => {
          const result = gs.gameResultsMap[dayNo];
          if (!result) return;
          sf.setGameResult({
            score: { my: result.myScore, opp: result.oppScore },
            ...outcomeFields(result),
            log: result.log || [],
            inningSummary: result.inningSummary || [],
            oppTeam: result.oppTeam,
            won: result.won,
            isHome: result.isHome,
            gameNo: dayNo,
            _source: 'schedule',
            _scheduleView: { ...selection, year, gameDay, saveId: gs.saveId, myId, sessionToken: gs.getProgressSessionToken?.() },
          });
          gs.setScreen('result');
        }}
      />
    );
  }

  if (tab === 'records') {
    return (
      <DeferredHubTab label="Loading records...">
        <RecordsTab history={gs.seasonHistory} />
      </DeferredHubTab>
    );
  }

  if (tab === 'news') {
    return (
      <NewsTab
        news={newsForView}
        onInterview={gs.handleInterview}
        needsRecovery={gs.isEconomyRecoveryPending || gs.saveResult?.reason==='economy_adoption_required'}
        onRecover={gs.recoverEconomyCommand}
        transfers={gs.getSeasonHistory().transfers || []}
        currentYear={year}
      />
    );
  }

  if (tab === 'mailbox') {
    return (
      <MailboxTab
        annualContracts={gs.contractEconomy?.mode === 'annual'}
        annualGs={gs.contractEconomy?.mode === 'annual' ? gs : undefined}
        mailbox={mailboxForView}
        onRead={os.handleMailRead}
        onAction={os.handleMailAction}
        teams={teams}
        myTeam={myTeam}
        onTrade={os.handleTrade}
        onTeamClick={gs.handleTeamClick}
        gameDay={gameDay}
        unreadCount={unreadMailboxCount}
        onNavigate={(target, id) => id != null && onOpenCase ? onOpenCase(target, id) : onOpen(target)}
      />
    );
  }

  if (tab === 'trade') {
    const tradeMails = mailboxForView.filter(
      (mail) => mail.type === 'trade' && mail.offer,
    );
    const deadlinePassed = (() => {
      const date = gameDayToDate(gameDay, schedule);
      return date ? date.month > TRADE_DEADLINE_MONTH : gameDay > 95;
    })();
    return (
      <TradeTab
        annualGs={gs.contractEconomy?.mode === 'annual' ? gs : undefined}
        myTeam={myTeam}
        teams={teams}
        onTrade={os.handleTrade}
        offerMails={tradeMails}
        focusRequest={focusRequest}
        active={active}
        capacityContext={draftCapacityContext(gs.offseasonPlan, year, teams)}
        onAcceptOffer={(index) =>
          os.handleMailAction(tradeMails[index]?.id, 'accept')
        }
        onDeclineOffer={(index) =>
          os.handleMailAction(tradeMails[index]?.id, 'decline')
        }
        deadlinePassed={deadlinePassed}
        onPlayerClick={gs.handlePlayerClick}
        onToggleCompare={comparison?.onToggle}
        comparePlayerIds={comparison?.players?.map(player => player.id) || []}
      />
    );
  }

  if (tab === 'contract') {
    if (gs.contractEconomy !== undefined && !(gs.contractEconomy?.schemaVersion === 1
      && gs.contractEconomy.mode === 'legacy' && gs.contractEconomy.engine === undefined))
      return <AnnualContractTab gs={gs} os={os} focusRequest={focusRequest} />;
    return (
      <ContractTab
        team={myTeam}
        allTeams={teams}
        onPlayerClick={gs.handlePlayerClick}
        year={year}
        gameDay={gameDay}
        mailbox={allMailbox}
        focusRequest={focusRequest}
        active={active}
        onToggleCompare={comparison?.onToggle}
        comparePlayerIds={comparison?.players?.map(player => player.id) || []}
        onResumeOffseason={['planning', 'open', 'results'].includes(gs.offseasonPlan?.stage) && gs.offseasonPlan.year === year && gs.offseasonPlan.myId === myId
          ? () => gs.setScreen(planningResumeScreen(gs.offseasonPlan, year, myId)) : undefined}
        onOffer={os.handleContractOffer}
        onRelease={(pid) => {
          const player = ownedPlayers(myTeam).find(entry => entry.id === pid);
          if (!player || !renewalEligible(player, year)) return false;
          gs.upd(myId, team => releaseWaiverPlayers(team, [pid], year, POP_RELEASE_PENALTY, POP_RELEASE_SALARY_THRESHOLD));
          gs.setFaPool(prev => prev.some(p => p.id === pid) ? prev : [...prev, { ...player, isFA: true, isWaiverReleased: true,
            contractYearsLeft: 0, marketEntryReason: '自由契約', departureReason: 'release', marketLastStats: player.stats,
            faEnteredYear: year, faOriginTeamId: myId, faOriginTeamName: myTeam.name,
            faOriginRoster: myTeam.farm?.some(p => p.id === pid) ? 'farm' : 'active' }]);
          gs.notify('選手を自由契約にしました', 'warn');
          return true;
        }}
      />
    );
  }

  if (tab === 'alumni') {
    return <AlumniTab myTeam={myTeam} year={year} saveId={gs.saveId} />;
  }

  if (tab === 'fa') {
    if (gs.contractEconomy !== undefined && !(gs.contractEconomy?.schemaVersion === 1
      && gs.contractEconomy.mode === 'legacy' && gs.contractEconomy.engine === undefined))
      return <AnnualMarketTab gs={gs} os={os} comparison={comparison} />;
    return (
      <HubFaTab
        myTeam={myTeam}
        teams={teams}
        offseasonPlan={gs.offseasonPlan}
        faPool={faPool}
        faYears={gs.faYears}
        setFaYears={gs.setFaYears}
        foreignActiveCount={foreignActiveCount}
        gameDay={gameDay}
        year={year}
        myId={myId}
        notify={gs.notify}
        upd={gs.upd}
        setFaPool={gs.setFaPool}
        onPlayerClick={gs.handlePlayerClick}
        onToggleCompare={comparison?.onToggle}
        comparePlayerIds={comparison?.players?.map(player => player.id) || []}
      />
    );
  }

  if (tab === 'scout') {
    return (
      <HubScoutTab
        myTeam={myTeam}
        active={active}
        onNavigate={onTabChange}
        onPlayerClick={gs.handlePlayerClick}
        onToggleCompare={comparison?.onToggle}
        comparePlayerIds={comparison?.players?.map(player => player.id) || []}
      />
    );
  }

  if (tab === 'finance') {
    return (
      <DeferredHubTab label="Loading finance...">
        <FinanceTab
          team={myTeam}
          economy={gs.contractEconomy}
          onStadiumUpgrade={gs.handleStadiumUpgrade}
          onTicketPriceChange={gs.handleSetTicketPrice}
          gameDay={gameDay}
          schedule={schedule}
          onNavigate={onTabChange}
        />
      </DeferredHubTab>
    );
  }

  if (tab === 'standings') {
    return (
      <DeferredHubTab label="Loading standings...">
        <StandingsTab
          teams={teams}
          myId={myId}
          rankingContext={standingsContext(gs.getSeasonHistory(), gs.allTeamResultsMap, year)}
          onTeamClick={gs.handleTeamClick}
        />
      </DeferredHubTab>
    );
  }

  if (tab === 'stats') {
    return (
      <DeferredHubTab label="Loading stats...">
        <StatsTab
          teams={teams}
          farmState={{farmCompetition:gs.farmCompetition,year:gs.year,teams:gs.teams,seasonHistory:gs.getSeasonHistory?.()??gs.seasonHistory}}
          myId={myId}
          saveId={gs.saveId}
          year={year}
          onPlayerClick={gs.handlePlayerClick}
          onToggleCompare={comparison?.onToggle}
          comparePlayerIds={comparison?.players?.map((player) => player.id) || []}
        />
      </DeferredHubTab>
    );
  }

  if (tab === 'leaderboard') {
    return (
      <DeferredHubTab label="Loading leaderboard...">
        <LeaderboardTab
          teams={teams}
          year={year}
          myId={myId}
          gameDay={gameDay}
          onPlayerClick={gs.handlePlayerClick}
          onToggleCompare={comparison?.onToggle}
          comparePlayerIds={comparison?.players?.map((player) => player.id) || []}
        />
      </DeferredHubTab>
    );
  }

  if (tab === 'balance') {
    return (
      <DeferredHubTab label="Loading balance...">
        <BalanceTab teams={teams} myTeam={myTeam} upd={gs.upd} myId={myId} />
      </DeferredHubTab>
    );
  }

  return null;
}
