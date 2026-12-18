// Internal test harness only. The public App's annual release gate stays OFF.
// Load the saved fixture through the same validated hydrate API as Hook tests.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useGameState } from '../../../src/hooks/useGameState';
import { useSeasonFlow } from '../../../src/hooks/useSeasonFlow';
import { useOffseason } from '../../../src/hooks/useOffseason';
import HubShell from '../../../src/components/hub/HubShell';
import AppScreenRouter from '../../../src/components/AppScreenRouter';
import TitleScreen from '../../../src/components/TitleScreen';
import { loadGame, saveGame } from '../../../src/engine/saveload';
import '../../../src/styles.css';

function Harness() {
  const gs = useGameState(), sf = useSeasonFlow(gs), os = useOffseason(gs);
  // Read-only fault-test observation; no production gate or state injection.
  window.__phase1dRevision = gs.contractEconomy?.revision;
  window.__phase1dSaveState = {reason:gs.saveResult?.reason,error:gs.saveResult?.error,saving:gs.saveQueueState?.isSaving,recovery:gs.isEconomyRecoveryPending};
  const newGame = new URLSearchParams(location.search).has('new');
  const [creating, setCreating] = useState(false);
  const [ready, setReady] = useState(false), [error, setError] = useState(null);
  useEffect(() => {
    if (newGame) return;
    let alive = true;
    const expected = { sessionToken: gs.getProgressSessionToken(), progressToken: gs.getProgressToken() };
    loadGame().then(world => {
      if (!alive) return;
      if (!world || !gs.hydrateSavedWorld(world, expected)) throw new Error('Validated annual hydration failed');
      gs.setScreen('hub'); setReady(true);
    }).catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, []);
  async function createAnnual(id) {
    if (creating) return; setCreating(true);
    try {
      // Validation-only explicit forecast policy; same real-roster factory,
      // annual constructor and initial career storage as the existing runner.
      const { initialWorld } = await import('../../../scripts/annual-played/path');
      const { collectCareerLogsForIndexedDb } = await import('../../../src/engine/careerStats');
      const world={...initialWorld(20261129,{preseason:true}),myId:id};
      if (!(await saveGame(world,{initialCareerLogs:collectCareerLogsForIndexedDb(world.teams)})).ok) throw Error('Initial annual save failed');
      if (!gs.hydrateSavedWorld(await loadGame(),{sessionToken:gs.getProgressSessionToken(),progressToken:gs.getProgressToken()})) throw Error('Initial annual hydration failed');
      gs.setScreen('hub'); setReady(true);
    } catch(e) { setError(e.message); } finally { setCreating(false); }
  }
  if (!ready && newGame && !error) return <TitleScreen saveExists={false} initializationStatus={creating?'initializing':'idle'} onSelectTeam={createAnnual} />;
  if (error) return <p role="alert">{error}</p>;
  if (!ready || !gs.myTeam) return <p>検証用セーブを読み込んでいます</p>;
  if (gs.screen === 'hub') return <>{gs.contractEconomy.clock.phase==='preseason' && <button onClick={()=>gs.setScreen('new_season')}>開幕前の確認へ</button>}<HubShell state={{ gs }} flows={{ sf, os }} app={{ gs, sf, os }} /></>;
  return <AppScreenRouter app={{ gs, sf, os }} />;
}
createRoot(document.getElementById('root')).render(<Harness />);
