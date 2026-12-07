// Real router/hooks/storage, with an annual fixture; no release gate override.
import React, { lazy, Suspense, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useGameState } from '../../src/hooks/useGameState';
import { useOffseason } from '../../src/hooks/useOffseason';
import AppScreenRouter from '../../src/components/AppScreenRouter';
const HubShell = lazy(() => import('../../src/components/hub/HubShell'));

export function mountRookieView(world, { legacy = false, screen = 'draft_review', hub = false, tab = 'dashboard' } = {}) {
  let committed;
  function Harness() {
    const gs = useGameState(), os = useOffseason(gs);
    useLayoutEffect(() => { committed = gs; });
    if (!gs.contractEconomy) return null;
    const app = { gs: legacy ? { ...gs, contractEconomy: undefined } : gs, os, sf: {} };
    if (hub && gs.screen === 'hub') return <Suspense fallback={<p>新年度の画面を読み込んでいます</p>}><HubShell state={{gs}} flows={{os,sf:app.sf}} app={app} /></Suspense>;
    return <AppScreenRouter app={app} />;
  }
  const app = document.getElementById('root'); app.style.display = 'none';
  const target = document.createElement('div'); target.className = 'app calm-shell'; document.body.append(target);
  const root = createRoot(target);
  flushSync(() => root.render(<Harness />));
  flushSync(() => {
    if (!committed.hydrateSavedWorld(world, { progressToken: committed.getProgressToken(), sessionToken: committed.getProgressSessionToken() })) throw Error('hydration rejected');
    committed.setScreen(screen);
    committed.setTab(tab);
  });
  return { current: () => committed, unmount: () => { flushSync(() => root.unmount()); target.remove(); app.style.display = ''; } };
}
