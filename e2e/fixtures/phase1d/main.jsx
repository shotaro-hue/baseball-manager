// Internal test harness only. The public App's annual release gate stays OFF.
// Load the saved fixture through the same validated hydrate API as Hook tests.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useGameState } from '../../../src/hooks/useGameState';
import { useSeasonFlow } from '../../../src/hooks/useSeasonFlow';
import { useOffseason } from '../../../src/hooks/useOffseason';
import HubShell from '../../../src/components/hub/HubShell';
import AppScreenRouter from '../../../src/components/AppScreenRouter';
import { loadGame } from '../../../src/engine/saveload';
import '../../../src/styles.css';

function Harness() {
  const gs = useGameState(), sf = useSeasonFlow(gs), os = useOffseason(gs);
  // Read-only fault-test observation; no production gate or state injection.
  window.__phase1dRevision = gs.contractEconomy?.revision;
  const [ready, setReady] = useState(false), [error, setError] = useState(null);
  useEffect(() => {
    let alive = true;
    const expected = { sessionToken: gs.getProgressSessionToken(), progressToken: gs.getProgressToken() };
    loadGame().then(world => {
      if (!alive) return;
      if (!world || !gs.hydrateSavedWorld(world, expected)) throw new Error('Validated annual hydration failed');
      gs.setScreen('hub'); setReady(true);
    }).catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!ready || !gs.myTeam) return <p>検証用セーブを読み込んでいます</p>;
  if (gs.screen === 'hub') return <HubShell state={{ gs }} flows={{ sf, os }} app={{ gs, sf, os }} />;
  return <AppScreenRouter app={{ gs, sf, os }} />;
}
createRoot(document.getElementById('root')).render(<Harness />);
