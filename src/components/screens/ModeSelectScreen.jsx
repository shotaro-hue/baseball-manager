import { useState } from 'react';

export default function ModeSelectScreen({ myTeam, oppTeam, gameDay, onSelect, onBack, isProcessing = false, processingPhase = '', recoveryRequired = false, onRecover }) {
  const [recovering, setRecovering] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const blocked = isProcessing || recoveryRequired;
  return (
    <div className="app">
      <div className="mode-wrap">
        <div style={{ marginBottom: 6, fontSize: 11, color: '#374151', letterSpacing: '.2em' }}>第{gameDay}戦</div>
        <div style={{ fontFamily: "'Bebas Neue',cursive", fontSize: 36, color: '#f5c842', letterSpacing: '.1em', marginBottom: 4 }}>
          vs {oppTeam?.name}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <span style={{ fontSize: 22 }}>{myTeam?.emoji}</span>
          <span style={{ fontFamily: "'Share Tech Mono',monospace", fontSize: 16, color: '#374151' }}>vs</span>
          <span style={{ fontSize: 22 }}>{oppTeam?.emoji}</span>
        </div>

        <div style={{ display: 'grid', gap: 14, width: '100%', maxWidth: 520, marginBottom: 8 }}>
          <div
            className="mode-card tactical"
            role="button"
            aria-disabled={blocked}
            tabIndex={blocked ? -1 : 0}
            onClick={() => { if (!blocked) onSelect?.('tactical'); }}
            onKeyDown={(event) => {
              if (blocked) return;
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onSelect?.('tactical');
            }}
            style={blocked ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
          >
            <div style={{ fontSize: 42, marginBottom: 10 }}>🎮</div>
            <div style={{ fontFamily: "'Bebas Neue',cursive", fontSize: 28, color: '#f5c842', letterSpacing: '.1em', marginBottom: 6 }}>
              試合モード
            </div>
            <div style={{ fontSize: 12, color: '#4b5563', lineHeight: 1.6 }}>
              TacticalGame 画面で試合を進行します。<br />
              采配や継投を操作したい場合はこちらを選択します。
            </div>
          </div>

          <div
            className="mode-card auto"
            role="button"
            aria-disabled={blocked}
            tabIndex={blocked ? -1 : 0}
            onClick={() => { if (!blocked) onSelect?.('auto'); }}
            onKeyDown={(event) => {
              if (blocked) return;
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onSelect?.('auto');
            }}
            style={blocked ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
          >
            <div style={{ fontSize: 42, marginBottom: 10 }}>⚡</div>
            <div style={{ fontFamily: "'Bebas Neue',cursive", fontSize: 28, color: '#34d399', letterSpacing: '.1em', marginBottom: 6 }}>
              オートシムモード
            </div>
            <div style={{ fontSize: 12, color: '#4b5563', lineHeight: 1.6 }}>
              試合を高速に進行します。<br />
              結果だけを見たいときに使います。
            </div>
          </div>
        </div>

        {isProcessing && (
          <div style={{ marginTop: 8, marginBottom: 8, fontSize: 12, color: '#374151', textAlign: 'center' }}>
            試合を処理中です{processingPhase ? ` - ${processingPhase}` : ''}
          </div>
        )}

        {recoveryRequired && <section role="alert" style={{ maxWidth: 520, width: '100%', color: '#162b3d', background: '#fff', padding: 16, boxSizing: 'border-box' }}>
          <p>試合は正式保存済みですが、画面への反映を確認できませんでした。再計算せず保存済みの試合を復旧します。</p>
          <button className="btn" style={{ minHeight: 44, background: '#1764d8', color: '#fff', border: 0, padding: '10px 16px' }} disabled={recovering} onClick={async () => {
            setRecovering(true); setRecoveryFailed(false);
            try { const result = await onRecover?.(); setRecoveryFailed(!result?.ok); }
            catch { setRecoveryFailed(true); }
            finally { setRecovering(false); }
          }}>{recovering ? '復旧を確認中' : '保存済みの試合を復旧'}</button>
          {recoveryFailed && <p>復旧を確認できません。再読込して保存済みの試合から再開してください。</p>}
        </section>}
        <button onClick={onBack} disabled={blocked} style={{ background: 'transparent', border: 'none', color: '#374151', cursor: isProcessing ? 'not-allowed' : 'pointer', fontSize: 12, marginTop: 4, opacity: isProcessing ? 0.5 : 1 }}>
          ← ハブに戻る
        </button>
      </div>
    </div>
  );
}
