import { validateSpringYearChange } from './annualSpring';
import { retirementCareerEntries } from './annualRetirements';
import { validateEconomyClock } from './economyCalendar';
import { validatePostseasonSave } from './playoff';
import { saveFailure } from './saveDiagnostics';
import { validateEconomySave, economySaveMetadata, economyOverwriteIssue,
  economyRecoveryGuard, matchesEconomyRecoveryGuard } from './economyPersistence';
import { prepareRootBody, readRootBody, rootBodyReference, compressRootJson, decodeRootJson, rootCompressionApi } from './saveRootBodies';
import { validateFarmSaveState } from './farmMigration';
import { migrateEligibilityWorld } from './eligibilityMigration';
import { validateClubFinance } from './clubFinance';
import { GENERATION_VERSION, LEGACY_GENERATION_VERSION, prepareGeneration, readGeneration, readCareerGeneration, collectUnusedChunks } from './saveGenerations';
import { retainBattedBallReceipt, releaseCurrentBattedBallReceipt } from './battedBallRetention';
import { prepareCareerData, captureInlineCareerLogs, readLegacyCareerLogs } from './careerGenerations';
import { MATCH_HISTORY_FIELDS, matchHistorySnapshot, matchHistoryForSave } from './matchHistory';
import LZString from 'lz-string';
import { resolveInitialContractYears } from './realplayer';
import {
  BASEBALL_MANAGER_DB_STORES,
  openBaseballManagerDb,
  storageAccessFailureReason,
} from './baseballManagerDb';
import { ensureSaveId } from './saveIdentity';
import { validateBattedBallReceipt } from './battedBallRun';
import { MAX_BATTED_BALL_EVENTS, MAX_SPRAY_POINTS } from '../constants';
import {
  createEmptyBattedBallProfile,
  createRecentBattedBallProfile,
  updateBattedBallProfile,
} from './battedBallProfile';
import { hasSelectedTeam } from './teamId';
import { emptyStats } from './playerCore';
import {
  buildCareerLogSummary,
  getCareerEntryKey,
  getRecentCareerLog,
  normalizeCareerLogSummary,
} from './careerStats';

/* ═══════════════════════════════════════════════
   SAVE / LOAD — localStorage
═══════════════════════════════════════════════ */

const SAVE_KEY     = 'baseball_manager_v1';
const META_KEY     = 'baseball_manager_v1_meta';
const BACKUP_KEY_1 = 'baseball_manager_v1_bk1';
const BACKUP_KEY_2 = 'baseball_manager_v1_bk2';
const isDevEnv = import.meta.env?.DEV ?? false;
const PERF_LOG_KEY = 'baseball_manager_save_perf_logs';
const MAX_PERF_LOGS = 30;
const BACKUP_ROTATE_INTERVAL_MS = 5 * 60 * 1000;
const AUTO_SAVE_INTERVAL_MS = 60 * 1000;
const LAST_BACKUP_ROTATE_KEY = 'baseball_manager_v1_last_rotate_at';
const SAVE_SIZE_DEBUG_KEY = 'baseball_manager_debug_save_size';
const SAVE_DATA_VERSION = GENERATION_VERSION;
const INDEXED_DB_LARGE_DATA_VERSION = 3;
const IDB_STORES = {
  chunks: BASEBALL_MANAGER_DB_STORES.chunks,
  careerLogs: BASEBALL_MANAGER_DB_STORES.careerLogs,
};
const INDEXED_DB_CHUNK_SCOPES = ['seasonHistory', 'news', 'mailbox', 'matchHistory'];

const MAX_RECENT_CAREER_LOG_YEARS = 3;

export function createSaveRequestQueue(saveImpl) {
  let isSaving = false;
  const pending = [];
  const inheritOptions = (older, newer) => {
    const a=older.options.dirtyScopes,b=newer.options.dirtyScopes;
    const options={...newer.options,dirtyScopes:Array.isArray(a)&&Array.isArray(b)?[...new Set([...a,...b])]:undefined};
    if(older.state?.saveId===newer.state?.saveId && !(Number(newer.state?.year)<Number(older.state?.year))) {
      options.careerEntries=[...(older.options.careerEntries || []),...(newer.options.careerEntries || [])];
      if(options.initialCareerLogs===undefined && older.options.initialCareerLogs!==undefined) options.initialCareerLogs=older.options.initialCareerLogs;
    }
    return {...newer,options};
  };

  const runSave = async (payload, listeners = [], coalesce = true) => {
    isSaving = true;
    let succeeded = false;
    try {
      const result = await saveImpl(payload);
      succeeded = result?.ok !== false;
      listeners.forEach(({ resolve }) => resolve(result));
      return result;
    } catch (error) {
      listeners.forEach(({ reject }) => reject(error));
      throw error;
    } finally {
      isSaving = false;
      if (pending.length) {
        const next = pending.shift();
        let nextPayload = next.payload;
        if (!succeeded && coalesce && next.coalesce && payload?.options && nextPayload?.options) {
          nextPayload = inheritOptions(payload,nextPayload);
        }
        void runSave(nextPayload, next.listeners, next.coalesce).catch(() => {});
      }
    }
  };

  return {
    enqueue(payload, { coalesce = true } = {}) {
      if (!isSaving && !pending.length) {
        return runSave(payload, [], coalesce);
      }
      return new Promise((resolve, reject) => {
        const tail = pending.at(-1);
        // Only adjacent normal requests may share a payload/result. Protected
        // candidates retain their FIFO position, options and own completion.
        if (coalesce && tail?.coalesce) {
          if (tail.payload?.options && payload?.options) payload = inheritOptions(tail.payload, payload);
          tail.payload = payload;
          tail.listeners.push({ resolve, reject });
        } else {
          pending.push({ payload, coalesce, listeners: [{ resolve, reject }] });
        }
      });
    },
    getSnapshot() {
      return {
        isSaving,
        hasQueuedSave: pending.length > 0,
      };
    },
  };
}

function sanitizeNumber(value, fallback = 0) {
  const safeFallback = Number.isFinite(Number(fallback)) ? Number(fallback) : 0;
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : safeFallback;
}

function sanitizeYear(value) {
  const normalized = Math.trunc(sanitizeNumber(value, 0));
  if (!Number.isFinite(normalized) || normalized < 0 || normalized > 9999) return 0;
  return normalized;
}

function isSaveSizeDebugEnabled() {
  if (!isDevEnv) return false;
  try {
    return localStorage.getItem(SAVE_SIZE_DEBUG_KEY) === '1';
  } catch {
    return false;
  }
}

function logPerf(label, startedAt) {
  if (!isDevEnv || !Number.isFinite(startedAt)) return;
  const elapsedMs = performance.now() - startedAt;
  console.log(`[Perf] ${label}: ${elapsedMs.toFixed(1)}ms`);
}

function appendSavePerfLog(log) {
  if (!isDevEnv || !log || typeof log !== 'object') return;
  try {
    const raw = localStorage.getItem(PERF_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const logs = Array.isArray(parsed) ? parsed : [];
    logs.push(log);
    const limited = logs.slice(-MAX_PERF_LOGS);
    localStorage.setItem(PERF_LOG_KEY, JSON.stringify(limited));
  } catch (e) {
    console.warn('Save perf log write failed:', e);
  }
}

function safeElapsedMs(startedAt) {
  if (!isDevEnv || !Number.isFinite(startedAt)) return 0;
  return performance.now() - startedAt;
}

// ── バックアップローテーション ──────────────────
// 保存前に呼ぶ: bk1→bk2, 現在→bk1
function rotateBk(cur, backup1) {
  try {
    if (backup1) localStorage.setItem(BACKUP_KEY_2, backup1);
    if (cur) localStorage.setItem(BACKUP_KEY_1, cur);
    localStorage.setItem(LAST_BACKUP_ROTATE_KEY, String(Date.now()));
    return true;
  } catch (e) {
    console.warn('Backup rotation failed:', e);
    return false;
  }
}

function shouldRotateBackupNow() {
  const lastRotateRaw = localStorage.getItem(LAST_BACKUP_ROTATE_KEY);
  const lastRotateAt = Number(lastRotateRaw);
  if (!Number.isFinite(lastRotateAt) || lastRotateAt <= 0) return true;
  return Date.now() - lastRotateAt >= BACKUP_ROTATE_INTERVAL_MS;
}

// ── 選手フィールドのマイグレーション ──────────────
function migratePlayer(p) {
  const legacyCareerLog = Array.isArray(p.careerLog) ? p.careerLog : [];
  const recentCareerLog = getRecentCareerLog(
    Array.isArray(p.recentCareerLog) ? p.recentCareerLog : legacyCareerLog,
    MAX_RECENT_CAREER_LOG_YEARS,
  );
  const legacyBattedBallEvents = Array.isArray(p?.stats?.battedBallEvents)
    ? p.stats.battedBallEvents.slice(-MAX_BATTED_BALL_EVENTS)
    : [];
  const migratedProfile = p?.stats?.battedBallProfile && typeof p.stats.battedBallProfile === 'object'
    ? { ...createEmptyBattedBallProfile(), ...p.stats.battedBallProfile }
    : legacyBattedBallEvents.reduce(
      (profile, event) => updateBattedBallProfile(profile, event),
      createEmptyBattedBallProfile(),
    );
  migratedProfile.recent = createRecentBattedBallProfile(legacyBattedBallEvents);
  const migratedStats = {
    ...emptyStats(),
    ...(p.stats ?? {}),
    sprayPoints: Array.isArray(p?.stats?.sprayPoints)
      ? p.stats.sprayPoints.slice(-MAX_SPRAY_POINTS)
      : [],
    battedBallEvents: legacyBattedBallEvents,
    battedBallProfile: migratedProfile,
  };
  return {
    ...p,
    entryAge:           p.entryAge           ?? p.age,
    serviceYears:       p.serviceYears       ?? 0,
    ikuseiYears:        p.ikuseiYears        ?? 0,
    condition:          p.condition          ?? 100,
    form:               p.form               ?? 50,
    morale:             p.morale             ?? 60,
    trust:              p.trust              ?? 50,
    injuryDaysLeft:     p.injuryDaysLeft     ?? 0,
    growthPhase:        p.growthPhase        ?? 'peak',
    recentPitchingDays: p.recentPitchingDays ?? [],
    careerLog:          [],
    recentCareerLog,
    trimmedCareerLogSummary: normalizeCareerLogSummary(p.trimmedCareerLogSummary ?? p.careerLogSummary ?? buildCareerLogSummary(legacyCareerLog)),
    careerLogSummary:   normalizeCareerLogSummary(p.trimmedCareerLogSummary ?? p.careerLogSummary ?? buildCareerLogSummary(legacyCareerLog)),
    peakAbilities:      p.peakAbilities      ?? null,
    stats:              migratedStats,
    playoffStats:       { ...emptyStats(), ...(p.playoffStats ?? {}) },
    stats2:             p.stats2             ?? { PA:0, H:0, HR:0, W:0, IP:0, ER:0, K:0 },
    entryType:          p.entryType          ?? (p.isForeign ? '外国人' : (p.entryAge??p.age) <= 19 ? '高卒' : (p.entryAge??p.age) <= 22 ? '大卒' : '社会人'),
    daysOnActiveRoster: p.daysOnActiveRoster ?? (p.serviceYears ?? 0) * 120,
  };
}

// ── セーブデータのバリデーション＆マイグレーション ──


function shouldFixInitialContractInSave(state) {
  const safeYear = Number(state?.year);
  const safeDay = Number(state?.gameDay);
  return Number.isFinite(safeYear) && safeYear === 2026 && Number.isFinite(safeDay) && safeDay <= 1;
}

function migrateInitialContractYears(player, teamName, state) {
  if (!shouldFixInitialContractInSave(state)) return player;
  if (!player || typeof player !== 'object') return player;

  const currentYears = Number(player.contractYears ?? 1);
  const currentLeft = Number(player.contractYearsLeft ?? 1);
  const isSingleYear = currentYears <= 1 && currentLeft <= 1;
  if (!isSingleYear) return player;

  const resolvedYears = resolveInitialContractYears(teamName, player.name);
  if (!Number.isFinite(resolvedYears) || resolvedYears <= 1) return player;

  return {
    ...player,
    contractYears: resolvedYears,
    contractYearsLeft: resolvedYears,
  };
}

function validateAndMigrateSave(state, eligibilityContext) {
  if (!state || !hasSelectedTeam(state.teams, state.myId) || !state.year) {
    return { ok: false };
  }
  const mode = validateEconomySave(state);
  validatePostseasonSave(state);
  // Introduced data is validated as-is; a corrupt ledger must reach backup recovery.
  validateFarmSaveState(state);
  for (const team of state.teams) {
    validateClubFinance(team.clubFinance);
    if (team.clubFinance !== undefined && team.clubFinance.year !== state.year) throw new Error('球団収支の年度が一致しません。');
  }
  // Native terms and legacy-opening evidence are already authoritative. Never
  // fill missing economic fields or run old initial-contract corrections here.
  if (mode === 'annual') return { ok: true, state: migrateEligibilityWorld({ ...state, ...matchHistorySnapshot(state) }, eligibilityContext) };
  const eligibilityState = migrateEligibilityWorld(state, eligibilityContext);
  const teams = eligibilityState.teams.map(t => ({
    ...t,
    wins:               t.wins               ?? 0,
    losses:             t.losses             ?? 0,
    budget:             t.budget             ?? 5000,
    pitchingPattern:    t.pitchingPattern    ?? {},
    stadiumLevel:       t.stadiumLevel       ?? 0,
    revenueThisSeason:  t.revenueThisSeason  ?? 0,
    players: Array.isArray(t.players) ? t.players.map(migratePlayer).map(p => migrateInitialContractYears(p, t.name, state)) : [],
  }));
  return { ok: true, state: { ...eligibilityState, ...matchHistorySnapshot(state), saveId: ensureSaveId(state.saveId), teams } };
}

function sanitizeSaveState(state) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.teams)) {
    throw new Error('Invalid state for saving');
  }
  const {
    seasonHistory, news, mailbox,
    saveRevision,
    ...rest
  } = state;
  const teams = state.teams.map((team) => ({
    ...team,
    players: Array.isArray(team?.players) ? team.players.map((p) => ({
      ...p,
      careerLog: [],
      recentCareerLog: normalizeRecentCareerLog(p),
      stats: {
        ...(p.stats || {}),
        sprayPoints: Array.isArray(p?.stats?.sprayPoints)
          ? p.stats.sprayPoints.slice(-MAX_SPRAY_POINTS)
          : [],
        battedBallEvents: Array.isArray(p?.stats?.battedBallEvents)
          ? p.stats.battedBallEvents.slice(-MAX_BATTED_BALL_EVENTS)
          : [],
      },
    })) : [],
    farm: Array.isArray(team?.farm) ? team.farm.map((p) => ({
      ...p,
      careerLog: [],
      recentCareerLog: normalizeRecentCareerLog(p),
      stats: {
        ...(p.stats || {}),
        sprayPoints: Array.isArray(p?.stats?.sprayPoints)
          ? p.stats.sprayPoints.slice(-MAX_SPRAY_POINTS)
          : [],
        battedBallEvents: Array.isArray(p?.stats?.battedBallEvents)
          ? p.stats.battedBallEvents.slice(-MAX_BATTED_BALL_EVENTS)
          : [],
      },
    })) : [],
  }));
  return { ...rest, teams, seasonHistory, news, mailbox, saveRevision: sanitizeNumber(saveRevision, 0) };
}

function formatJsonSize(byteSize) {
  if (!Number.isFinite(byteSize) || byteSize < 0) return '0B';
  if (byteSize >= 1024 * 1024) return `${(byteSize / (1024 * 1024)).toFixed(2)}MB`;
  if (byteSize >= 1024) return `${(byteSize / 1024).toFixed(2)}KB`;
  return `${Math.round(byteSize)}B`;
}

function getJsonByteSize(value) {
  try {
    const serializedValue = JSON.stringify(value);
    if (typeof serializedValue !== 'string') return 0;
    return new TextEncoder().encode(serializedValue).length;
  } catch (e) {
    if (isSaveSizeDebugEnabled()) console.warn('[SaveSize] JSONサイズ計測に失敗しました:', e);
    return -1;
  }
}


function collectObjectFieldSizes(target, fieldNames) {
  const fieldSizes = [];
  fieldNames.forEach((fieldName) => {
    const fieldValue = target?.[fieldName];
    const byteSize = getJsonByteSize(fieldValue);
    if (byteSize >= 0) fieldSizes.push({ key: fieldName, byteSize });
  });
  return fieldSizes;
}

function summarizeTopObjectFields(target, limit = 5) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) return [];
  return Object.keys(target)
    .map((key) => ({ key, byteSize: getJsonByteSize(target[key]) }))
    .filter((entry) => entry.byteSize >= 0)
    .sort((a, b) => b.byteSize - a.byteSize)
    .slice(0, limit);
}

function logTeamsBreakdownSize(state) {
  if (!isSaveSizeDebugEnabled() || !state || !Array.isArray(state.teams)) return;
  const teamsTotalSize = getJsonByteSize(state.teams);
  if (teamsTotalSize >= 0) {
    console.info(`[SaveSize:teams] total: ${formatJsonSize(teamsTotalSize)}`);
  }

  state.teams.forEach((team) => {
    if (!team || typeof team !== 'object') return;
    const teamName = team.name ?? 'Unknown';
    const teamId = team.id ?? 'unknown';
    const teamSize = getJsonByteSize(team);
    console.info(`[SaveSize:team] id=${teamId} name=${teamName} total=${formatJsonSize(teamSize)}`);

    const targetTeamFields = [
      'players', 'farm', 'lineup', 'lineupDh', 'lineupNoDh', 'rotation',
      'pitchingPattern', 'coaches', 'staff', 'contracts', 'stats', 'gameLogs',
      'resultLogs', 'results', 'matchLogs', 'gameResultLogs',
    ];
    const knownFieldSizes = collectObjectFieldSizes(team, targetTeamFields);
    const knownFieldKeys = new Set(targetTeamFields);
    const unknownLargeFields = Object.keys(team)
      .filter((key) => !knownFieldKeys.has(key))
      .map((key) => ({ key, byteSize: getJsonByteSize(team[key]) }))
      .filter((entry) => entry.byteSize >= 50 * 1024)
      .sort((a, b) => b.byteSize - a.byteSize)
      .slice(0, 8);

    const safeTeamSize = teamSize > 0 ? teamSize : 1;
    const teamFieldSummary = knownFieldSizes
      .sort((a, b) => b.byteSize - a.byteSize)
      .map((entry) => `${entry.key}=${formatJsonSize(entry.byteSize)}(${((entry.byteSize / safeTeamSize) * 100).toFixed(1)}%)`)
      .join(' ');
    const unknownSummary = unknownLargeFields.length > 0
      ? unknownLargeFields.map((entry) => `${entry.key}=${formatJsonSize(entry.byteSize)}`).join(' ')
      : 'none';
    console.info(`[SaveSize:team.fields] ${teamName} ${teamFieldSummary} unknownLargeFields=${unknownSummary}`);

    const players = Array.isArray(team.players) ? team.players : [];
    const farm = Array.isArray(team.farm) ? team.farm : [];
    const rosterPlayers = [...players, ...farm].filter((player) => player && typeof player === 'object');
    const playersSize = getJsonByteSize(players);
    const farmSize = getJsonByteSize(farm);
    const totalPlayerCount = rosterPlayers.length;
    const averagePlayerByteSize = totalPlayerCount > 0
      ? rosterPlayers.reduce((sum, player) => sum + Math.max(getJsonByteSize(player), 0), 0) / totalPlayerCount
      : 0;
    console.info(`[SaveSize:team.players] ${teamName} playersTotal=${formatJsonSize(playersSize)} farmTotal=${formatJsonSize(farmSize)} averagePlayer=${formatJsonSize(averagePlayerByteSize)}`);

    const topPlayers = rosterPlayers
      .map((player) => ({ player, byteSize: getJsonByteSize(player) }))
      .filter((entry) => entry.byteSize >= 0)
      .sort((a, b) => b.byteSize - a.byteSize)
      .slice(0, 10);

    topPlayers.forEach(({ player, byteSize }, index) => {
      const playerName = player.name ?? `unknown-${index + 1}`;
      const playerFieldSizes = collectObjectFieldSizes(player, [
        'stats', 'injuryHistory', 'batting', 'pitching', 'gameLogs', 'battedBallLogs',
        'physicsLogs', 'seasonStats', 'careerStats', 'careerLog', 'careerLogSummary',
      ]);
      const knownPlayerFieldKeys = new Set(['stats', 'injuryHistory', 'batting', 'pitching', 'gameLogs', 'battedBallLogs', 'physicsLogs', 'seasonStats', 'careerStats', 'careerLog', 'careerLogSummary']);
      const playerUnknownLarge = Object.keys(player)
        .filter((key) => !knownPlayerFieldKeys.has(key))
        .map((key) => ({ key, byteSize: getJsonByteSize(player[key]) }))
        .filter((entry) => entry.byteSize >= 10 * 1024)
        .sort((a, b) => b.byteSize - a.byteSize)
        .slice(0, 5);
      const safePlayerSize = byteSize > 0 ? byteSize : 1;
      const playerFieldSummary = playerFieldSizes
        .sort((a, b) => b.byteSize - a.byteSize)
        .map((entry) => `${entry.key}=${formatJsonSize(entry.byteSize)}(${((entry.byteSize / safePlayerSize) * 100).toFixed(1)}%)`)
        .join(' ');
      const playerUnknownSummary = playerUnknownLarge.length > 0
        ? playerUnknownLarge.map((entry) => `${entry.key}=${formatJsonSize(entry.byteSize)}`).join(' ')
        : 'none';
      const careerLogCount = Array.isArray(player.careerLog) ? player.careerLog.length : 0;
      const careerLogSummarySize = getJsonByteSize(player.careerLogSummary);
      const trimmedEntries = sanitizeNumber(player?.careerLogSummary?.trimmedEntries, 0);
      console.info(`[SaveSize:player.top] ${teamName} rank=${index + 1} name=${playerName} total=${formatJsonSize(byteSize)} careerLogCount=${careerLogCount} careerLogSummarySize=${formatJsonSize(careerLogSummarySize)} trimmedEntries=${trimmedEntries} ${playerFieldSummary} unknownLargeFields=${playerUnknownSummary}`);
      const topObjectFields = summarizeTopObjectFields(player, 3)
        .map((entry) => `${entry.key}=${formatJsonSize(entry.byteSize)}`)
        .join(' ');
      console.info(`[SaveSize:player.top.fields] ${teamName} name=${playerName} topFields=${topObjectFields}`);
    });
  });
}

function logTopLevelSaveSize(state) {
  if (!isSaveSizeDebugEnabled() || !state || typeof state !== 'object' || Array.isArray(state)) return;
  const measuredEntries = [];
  Object.keys(state).forEach((topLevelKey) => {
    const keyByteSize = getJsonByteSize(state[topLevelKey]);
    if (keyByteSize < 0) {
      console.warn(`[SaveSize] ${topLevelKey}: 計測失敗`);
      return;
    }
    measuredEntries.push({ key: topLevelKey, byteSize: keyByteSize });
  });
  measuredEntries
    .sort((a, b) => b.byteSize - a.byteSize)
    .forEach(({ key, byteSize }) => {
      console.info(`[SaveSize] ${key}: ${formatJsonSize(byteSize)}`);
    });
}

// ── 公開 API ────────────────────────────────────

function compress(state) {
  const stringifyStart = isDevEnv ? performance.now() : 0;
  const json = JSON.stringify(state);
  logPerf('saveGame.stringify', stringifyStart);
  const compressStart = isDevEnv ? performance.now() : 0;
  const compressed = LZString.compressToUTF16(json);
  logPerf('saveGame.compressToUTF16', compressStart);
  return { compressed, jsonLength: json.length, compressedLength: compressed?.length ?? 0 };
}

function decompress(raw) {
  // 既存の非圧縮セーブとの後方互換: 展開失敗時は生 JSON として扱う
  try {
    const decompressed = LZString.decompressFromUTF16(raw);
    if (decompressed) {
      const parseStart = isDevEnv ? performance.now() : 0;
      const parsed = JSON.parse(decompressed);
      logPerf('loadGame.parse', parseStart);
      return parsed;
    }
  } catch { /* fall through */ }
  const parseStart = isDevEnv ? performance.now() : 0;
  const parsed = JSON.parse(raw);
  logPerf('loadGame.parse', parseStart);
  return parsed;
}

function openSaveDb() {
  return openBaseballManagerDb();
}

async function idbWrite(storeName, key, value) {
  const db = await openSaveDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(true); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB write failed')); };
  });
}

async function idbRead(storeName, key) {
  const db = await openSaveDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error || new Error('IndexedDB read failed')); };
  });
}

export function resolveIndexedDbChunkScopes(dirtyScopes) {
  if (!Array.isArray(dirtyScopes)) return [...INDEXED_DB_CHUNK_SCOPES];
  const requested = new Set(dirtyScopes.filter((scope) => typeof scope === 'string' && scope));
  return INDEXED_DB_CHUNK_SCOPES.filter((scope) => requested.has(scope));
}

function normalizeRecentCareerLog(player) {
  const source = Array.isArray(player?.recentCareerLog)
    ? player.recentCareerLog
    : (Array.isArray(player?.careerLog) ? player.careerLog : []);
  return getRecentCareerLog(source, MAX_RECENT_CAREER_LOG_YEARS);
}


function normalizePlayerId(playerId) {
  return typeof playerId === 'string' ? playerId.trim() : '';
}

async function upsertCareerLogEntriesBatch(entriesByPlayer) {
  const db = await openSaveDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORES.careerLogs, 'readwrite');
    const store = tx.objectStore(IDB_STORES.careerLogs);
    const queue = entriesByPlayer instanceof Map ? Array.from(entriesByPlayer.entries()) : [];

    const readCurrent = (playerId) => new Promise((res, rej) => {
      const req = store.get(playerId);
      req.onsuccess = () => res(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => rej(req.error || new Error('IndexedDB read failed'));
    });

    const writeNext = (playerId, value) => new Promise((res, rej) => {
      const req = store.put(value, playerId);
      req.onsuccess = () => res(true);
      req.onerror = () => rej(req.error || new Error('IndexedDB write failed'));
    });

    (async () => {
      for (const [playerIdRaw, rows] of queue) {
        const playerId = normalizePlayerId(playerIdRaw);
        if (!playerId || !Array.isArray(rows) || rows.length === 0) continue;
        const existing = await readCurrent(playerId);
        const byEntryKey = new Map();
        for (const row of existing) {
          const year = sanitizeYear(row?.year);
          if (year > 0) byEntryKey.set(getCareerEntryKey(row), row);
        }
        for (const row of rows) {
          const year = sanitizeYear(row?.year);
          if (year <= 0) continue;
          byEntryKey.set(getCareerEntryKey(row), row);
        }
        const merged = Array.from(byEntryKey.values()).sort((a, b) => sanitizeYear(a?.year) - sanitizeYear(b?.year));
        await writeNext(playerId, merged);
      }
    })().catch((error) => reject(error));

    tx.oncomplete = () => { db.close(); resolve({ ok: true }); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB batch upsert failed')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB batch upsert aborted')); };
  });
}

async function replaceCareerLogEntriesBatch(entriesByPlayer) {
  const db = await openSaveDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORES.careerLogs, 'readwrite');
    const store = tx.objectStore(IDB_STORES.careerLogs);
    for (const [playerIdRaw, rows] of entriesByPlayer instanceof Map ? entriesByPlayer.entries() : []) {
      const playerId = normalizePlayerId(playerIdRaw);
      if (!playerId || !Array.isArray(rows)) continue;
      store.put(
        rows
          .filter((row) => sanitizeYear(row?.year) > 0)
          .sort((a, b) => sanitizeYear(a?.year) - sanitizeYear(b?.year)),
        playerId,
      );
    }
    tx.oncomplete = () => { db.close(); resolve({ ok: true }); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB career log initialization failed')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('IndexedDB career log initialization aborted')); };
  });
}

async function saveGameImpl(state, options = {}, onPublished) {
  // ⚠️ 入力値検証: 想定外の形式を保存しない（破損セーブ防止）
  if (!state || typeof state !== 'object' || !Array.isArray(state.teams)) {
    console.error('Save failed: invalid state payload');
    return failedSave('invalid_state', 'validate_state', 'saveGame');
  }
  const saveGameStart = isDevEnv ? performance.now() : 0;
  const skipCompression = options?.skipCompression === true;
  const skipBackupRotation = options?.skipBackupRotation === true;

  const perfBreakdown = {};
  let safeState;
  let economyMode;
  try { economyMode = validateEconomySave(state); }
  catch (error) { return failedSave('economy_payload_invalid', 'validate_state', 'saveGame', error); }
  try { validatePostseasonSave(state); }
  catch (error) { return failedSave('postseason_payload_invalid', 'validate_state', 'validatePostseasonSave', error); }
  try {
    safeState = sanitizeSaveState(state);
    safeState.saveId = ensureSaveId(safeState.saveId);
    validateFarmSaveState(safeState);
    validateBattedBallReceipt(safeState.battedBallReceipt, safeState.saveId);
  } catch (e) {
    console.error('Save failed: sanitize state error', e);
    return failedSave('sanitize_state_failed', 'validate_state', 'validateFarmSaveState', e);
  }
  let currentRaw;
  try { currentRaw = localStorage.getItem(SAVE_KEY); }
  catch (error) { return failedSave('storage_read_failed', 'validate_previous', 'localStorage.getItem', error); }
  // Reclaim only previously unreferenced rows BEFORE staging a new generation.
  // A failed publication can otherwise leave enough orphan body bytes to strand retries.
  try { await cleanupSaveChunks(); } catch { /* Unknown/corrupt roots prohibit reclamation. */ }
  try {
    const indexedDbStart = isDevEnv ? performance.now() : 0;
    let previous = null;
    const known = validatedRoots.get(localStorage);
    if (known?.saveId === safeState.saveId && known.year === safeState.year) previous = known;
    else try { if (currentRaw) previous = await readSaveRoot(currentRaw); } catch { /* recovery */ }
    if (previous && previous !== known && previous.year !== safeState.year && previous.contractEconomy?.mode === 'annual')
      await hydrateSaveCandidate(previous, { strict: true });
    const economyIssue = economyOverwriteIssue(previous, safeState,
      previous === known ? known?.economySave : economySaveMetadata(previous));
    if (economyIssue) return failedSave(economyIssue, 'validate_previous', 'saveGame');
    if(previous?.saveId===safeState.saveId && Number(previous.year)>Number(safeState.year)) {
      return failedSave('stale_save', 'validate_previous', 'saveGame');
    }
    if(previous?.saveId===safeState.saveId && previous.farmCompetitionVersion===1 && safeState.farmCompetitionVersion!==1) {
      return failedSave('farm_payload_missing', 'validate_previous', 'saveGame');
    }
    if (previous?.saveId === safeState.saveId && previous.battedBallReceipt
      && (!safeState.battedBallReceipt || (previous.battedBallReceipt.head && !safeState.battedBallReceipt.head))) {
      return failedSave('archive_receipt_missing', 'validate_previous', 'saveGame');
    }
    let generationDirtyScopes=options?.dirtyScopes;
    // These chunks are part of the same economic world as the root ledger.
    // Reusing an older notification chunk would create a mixed revision.
    if (economyMode === 'annual' && Array.isArray(generationDirtyScopes))
      generationDirtyScopes = [...new Set([...generationDirtyScopes, 'news', 'mailbox', 'seasonHistory'])];
    if(safeState.farmCompetition && previous?.farmCompetition?.archiveSignature!==safeState.farmCompetition.archiveSignature
      && Array.isArray(generationDirtyScopes)) {
      generationDirtyScopes=[...new Set([...generationDirtyScopes,'seasonHistory','matchHistory'])];
    }
    // Final retirement detail and the alumni/ledger root publish atomically.
    // Do not depend on a UI caller staging a separate career patch.
    const retirementEntries = retirementCareerEntries(state, previous);
    const careerOptions = retirementEntries.length ? { ...options,
      careerEntries: [...(options.careerEntries ?? []), ...retirementEntries] } : options;
    const careerData = await prepareCareerData(safeState, previous, careerOptions, legacyCareerSeeds.get(previous),state);
    let prepared;
    try { prepared = await prepareGeneration(safeState, previous, generationDirtyScopes, careerData); }
    catch (error) {
      if (error?.name !== 'QuotaExceededError') throw error;
      // Reclaim only rows proven unreferenced, then retry once. Never remove a backup root.
      await cleanupSaveChunks({ force: true });
      prepared = await prepareGeneration(safeState, previous, generationDirtyScopes, careerData);
    }
    safeState.saveManifest = prepared.manifest;
    perfBreakdown.indexedDbMs = safeElapsedMs(indexedDbStart);
    perfBreakdown.indexedDbWriteCount = prepared.writeCount;
  } catch (e) {
    console.error('Save failed: IndexedDB write error', e);
    return failedSave('indexeddb_write_failed', 'prepare_generation', 'IndexedDB', e);
  }
  for (const key of MATCH_HISTORY_FIELDS) delete safeState[key];
  safeState.matchHistoryStored = true;
  safeState.seasonHistory = null;
  safeState.news = [];
  safeState.mailbox = [];
  safeState.teams = safeState.teams.map((team) => ({
    ...team,
    players: Array.isArray(team.players) ? team.players.map((p) => {
      const recentCareerLog = normalizeRecentCareerLog(p);
      const nextSummary = normalizeCareerLogSummary(p.careerLogSummary ?? buildCareerLogSummary(recentCareerLog));
      return { ...p, careerLog: [], recentCareerLog, careerLogSummary: nextSummary, trimmedCareerLogSummary: nextSummary };
    }) : [],
    farm: Array.isArray(team.farm) ? team.farm.map((p) => {
      const recentCareerLog = normalizeRecentCareerLog(p);
      const nextSummary = normalizeCareerLogSummary(p.careerLogSummary ?? buildCareerLogSummary(recentCareerLog));
      return { ...p, careerLog: [], recentCareerLog, careerLogSummary: nextSummary, trimmedCareerLogSummary: nextSummary };
    }) : [],
  }));
  safeState.saveDataVersion = SAVE_DATA_VERSION;

  const serializeStart = isDevEnv ? performance.now() : 0;
  logTopLevelSaveSize(safeState);
  logTeamsBreakdownSize(safeState);
  let json;
  try { json = JSON.stringify(safeState); }
  catch (error) { return failedSave('serialization_failed', 'serialize_state', 'JSON.stringify', error); }
  logPerf('saveGame.stringify', serializeStart);
  let compressed = json;
  let compressedLength = json.length;
  if (!skipCompression) {
    const compressStart = isDevEnv ? performance.now() : 0;
    try { compressed = await compressRootJson(json); }
    catch (error) { return failedSave('compression_failed', 'compress_state', rootCompressionApi(json), error); }
    compressedLength = compressed?.length ?? 0;
    logPerf('saveGame.compressRoot', compressStart);
  }
  const jsonLength = json.length;
  json = null; // Do not retain the full JSON during readback and rotation.
  const writeMeta = () => {
    const metaStart = isDevEnv ? performance.now() : 0;
    const myTeam = safeState.teams?.find(t => t.id === safeState.myId);
    localStorage.setItem(META_KEY, JSON.stringify({
      teamName:  myTeam?.name  ?? '不明',
      teamEmoji: myTeam?.emoji ?? '⚾',
      year:      safeState.year,
      gameDay:   safeState.gameDay,
      wins:      myTeam?.wins  ?? 0,
      losses:    myTeam?.losses ?? 0,
      savedAt:   new Date().toLocaleString('ja-JP'),
    }));
    perfBreakdown.writeMetaMs = safeElapsedMs(metaStart);
  };
  let commitStep = 'prepare_root_body';
  let commitApi = 'IndexedDB';
  try {
    compressed = await prepareRootBody(compressed);
    commitStep = 'verify_root';
    await verifySaveRoot(compressed);
    commitStep = 'prepare_rotation';
    commitApi = 'localStorage.getItem';
    // Stage rotation without modifying roots. Failed primary writes leave both backups untouched.
    let rotationRaw = null;
    let rotationBackup1 = null;
    if (!skipBackupRotation && shouldRotateBackupNow()) {
      const raw = localStorage.getItem(SAVE_KEY);
      commitApi = 'IndexedDB';
      rotationRaw = raw ? await prepareRotationRoot(raw) : null;
      if (rotationRaw) {
        commitApi = 'localStorage.getItem';
        const backup1 = localStorage.getItem(BACKUP_KEY_1);
        commitApi = 'IndexedDB';
        rotationBackup1 = backup1 ? await prepareRotationRoot(backup1) : null;
      }
    }
    const setItemStart = isDevEnv ? performance.now() : 0;
    commitStep = 'commit_root';
    commitApi = 'localStorage.setItem';
    localStorage.setItem(SAVE_KEY, compressed);
    onPublished?.(compressed);
    perfBreakdown.writeMainSaveMs = safeElapsedMs(setItemStart);
    logPerf('saveGame.localStorage.setItem', setItemStart);
    observations.set(localStorage, compressed);
    validatedRoots.set(localStorage, validatedRootMetadata(safeState));
    validatedRawRoots.set(localStorage, compressed);
    const warnings = [];
    try { rememberChunkRoot(compressed, safeState); }
    catch (error) { warnings.push('root_cache_failed'); console.warn('Save committed; root cache failed:', error); }
    const rotateStart = isDevEnv ? performance.now() : 0;
    if (rotationRaw && !rotateBk(rotationRaw, rotationBackup1)) warnings.push('backup_failed');
    perfBreakdown.rotateBackupMs = safeElapsedMs(rotateStart);
    try { writeMeta(); } catch (error) { warnings.push('metadata_failed'); console.warn('Save committed; metadata failed:', error); }
    const cleanupStart = isDevEnv ? performance.now() : 0;
    try { await cleanupSaveChunks(); } catch (error) { warnings.push('cleanup_failed'); console.warn('Save committed; cleanup failed:', error); }
    perfBreakdown.cleanupMs = safeElapsedMs(cleanupStart);
    perfBreakdown.totalMs = safeElapsedMs(saveGameStart);
    perfBreakdown.jsonLength = jsonLength;
    perfBreakdown.compressedLength = compressedLength;
    appendSavePerfLog({ at: new Date().toISOString(), ...perfBreakdown });
    if (isDevEnv) console.table({ saveGame: perfBreakdown });
    logPerf('saveGame', saveGameStart);
    return { ok: true, generation: safeState.saveManifest.generation, warnings };
  } catch (e) {
    const quota = e instanceof DOMException && e.name === 'QuotaExceededError';
    if (quota) {
      console.error('Save failed: storage quota exceeded; committed generations retained');
      return failedSave('quota_exceeded', commitStep, commitApi, e);
    }
    console.error('Save failed:', e);
    return failedSave((commitApi === 'IndexedDB') ? 'save_verification_failed' : commitStep === 'prepare_rotation' ? 'storage_read_failed' : 'storage_write_failed', commitStep, commitApi, e);
  }
}

// Observations are per storage surface so tests and isolated browsing contexts do not leak state.
const observations = new WeakMap();
const backupObservations = new WeakMap();
const validatedRoots = new WeakMap();
const validatedRawRoots = new WeakMap();
const deletionEpochs = new WeakMap();
const loadEpochs = new WeakMap();
const chunkRootCache = new WeakMap();
const legacyCareerSeeds = new WeakMap();
function validatedRootMetadata(state) {
  // Legacy career migration still needs its inline player records until explicit save.
  if (!(state.saveDataVersion >= GENERATION_VERSION)) {
    // The caller owns the loaded world and can mutate it. Keep the identity and
    // economic observation independent even before the first generation save.
    const metadata = { ...state, economySave: economySaveMetadata(state) };
    if (legacyCareerSeeds.has(state)) legacyCareerSeeds.set(metadata, legacyCareerSeeds.get(state));
    return metadata;
  }
  return { saveId: state.saveId, year: state.year, saveDataVersion: state.saveDataVersion,
    economySave: economySaveMetadata(state),
    battedBallReceipt: state.battedBallReceipt ? structuredClone(state.battedBallReceipt) : null,
    farmCompetitionVersion: state.farmCompetitionVersion,
    farmCompetition: state.farmCompetition ? {archiveSignature:state.farmCompetition.archiveSignature} : undefined,
    saveManifest: JSON.parse(JSON.stringify(state.saveManifest)) };
}
let localSaveTail = Promise.resolve();
let lastLoadResult = { status: 'none' };
function observePrimary() {
  observations.set(localStorage, localStorage.getItem(SAVE_KEY));
  backupObservations.set(localStorage, [localStorage.getItem(BACKUP_KEY_1), localStorage.getItem(BACKUP_KEY_2)]);
}
function rememberChunkRoot(raw, root) {
  let cache = chunkRootCache.get(localStorage);
  if (!cache) { cache = new Map(); chunkRootCache.set(localStorage, cache); }
  // Own only the metadata: callers may subsequently mutate loaded game state.
  const compact = structuredClone({ saveDataVersion: root.saveDataVersion,
    saveId: root.saveId, saveManifest: root.saveManifest, battedBallReceipt: root.battedBallReceipt,
    rootBodyKey: rootBodyReference(raw)?.key });
  cache.set(raw, compact);
  if (cache.size > 4) cache.delete(cache.keys().next().value);
  return compact;
}
async function cleanupSaveChunks(options) {
  const keys = [SAVE_KEY, BACKUP_KEY_1, BACKUP_KEY_2];
  const snapshot = keys.map(key => localStorage.getItem(key));
  const raws = snapshot.filter(raw => raw !== null);
  const cache = chunkRootCache.get(localStorage);
  // Prune even when a corrupt root later makes cleanup fail conservatively.
  if (cache) for (const raw of cache.keys()) if (!raws.includes(raw)) cache.delete(raw);
  const roots = await Promise.all(raws.map(async raw => {
    if (cache?.has(raw)) return cache.get(raw);
    const root = await readSaveRoot(raw);
    // A cache miss must still protect the decoded persistent root if caching fails.
    try { return rememberChunkRoot(raw, root); } catch { return { ...root, rootBodyKey: rootBodyReference(raw)?.key }; }
  }));
  return collectUnusedChunks(roots, { ...options,
    ownsSnapshot: () => keys.every((key, index) => localStorage.getItem(key) === snapshot[index]),
  });
}
export function saveGame(state, options = {}) {
  return enqueueSaveSnapshot(state, options, false);
}
function enqueueSaveSnapshot(state, options, coalesce) {
  try {
    const active = economyCommits.get(localStorage);
    if (active) return Promise.resolve(economyCommitFailure(active.pending ? 'economy_commit_pending' : 'economy_adoption_required'));
    const snapshot = structuredClone(state);
    return sharedSaveQueue.enqueue({ state: snapshot, options: structuredClone(options),
      deletionEpoch: deletionEpochs.get(localStorage) ?? 0 },
    // Do not hide invalid/unknown envelopes by replacing them with a later save.
    { coalesce: coalesce && snapshot?.contractEconomy === undefined });
  }
  catch (error) { return Promise.resolve(failedSave('snapshot_failed', 'snapshot', 'structuredClone', error)); }
}
function saveOwnedSnapshot(snapshot, safeOptions, deletionEpoch = deletionEpochs.get(localStorage) ?? 0, transaction) {
  try {
    if (!observations.has(localStorage)) observePrimary();
  } catch (error) { return Promise.resolve(failedSave('storage_read_failed', 'observe_root', 'localStorage.getItem', error)); }
  const run = async () => {
    const locked = async () => {
      try {
        let currentPrimary, backupChanged;
        try {
          currentPrimary = localStorage.getItem(SAVE_KEY);
          backupChanged = currentPrimary === null && (backupObservations.get(localStorage) ?? []).some((raw, index) => raw !== localStorage.getItem([BACKUP_KEY_1, BACKUP_KEY_2][index]));
        } catch (error) { return failedSave('storage_read_failed', 'check_conflict', 'localStorage.getItem', error); }
        if (deletionEpoch !== (deletionEpochs.get(localStorage) ?? 0) || observations.get(localStorage) !== currentPrimary || backupChanged) {
          return failedSave('save_conflict', 'check_conflict', 'localStorage.getItem');
        }
        if (transaction?.recover) return await transaction.recover();
        const rejected = await transaction?.before?.();
        if (rejected) return rejected;
        const archivePin = await retainBattedBallReceipt(snapshot.battedBallReceipt);
        try {
          const result = await saveGameImpl(snapshot, safeOptions, transaction?.published);
          return result.ok && transaction?.after ? await transaction.after(result) : result;
        }
        finally { archivePin.release(); }
      } catch (error) {
        return failedSave('save_failed', 'save', 'saveGame', error);
      }
    };
    if (globalThis.navigator?.locks?.request) {
      try { return await navigator.locks.request('baseball-manager-save', locked); }
      catch (error) { return failedSave('save_lock_failed', 'acquire_lock', 'navigator.locks.request', error); }
    }
    // A browser without origin-wide locking must fail closed instead of silently racing tabs.
    if (typeof window !== 'undefined') return failedSave('save_lock_unavailable', 'acquire_lock', 'navigator.locks.request');
    return locked();
  };
  const result = localSaveTail.then(run, run);
  localSaveTail = result.catch(() => {});
  return result;
}
const sharedSaveQueue = createSaveRequestQueue(({ state, options, deletionEpoch, execute }) => execute ? execute() : saveOwnedSnapshot(state, options, deletionEpoch));

// Commit operations own this slot from enqueue through adoption. Ordinary
// snapshots made during that interval must be rebuilt by their producer.
const economyCommits = new WeakMap();
function releaseEconomyCommit(storage, entry) {
  if (economyCommits.get(storage) === entry) economyCommits.delete(storage);
}
// The CAS content fence still serializes every field on every check. Build the
// same ordered object without allocating a pair array for each nested field.
// Keep __proto__ as an own data property, as Object.fromEntries did.
export const canonicalEconomy = value => JSON.stringify(value, (_, item) => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const ordered = {};
  for (const key of Object.keys(item).sort()) {
    if (key === '__proto__') Object.defineProperty(ordered, key,
      { value: item[key], enumerable: true, writable: true, configurable: true });
    else ordered[key] = item[key];
  }
  return ordered;
});
const adoptionFields = ['saveId', 'myId', 'year', 'gameDay', 'teams', 'faPool', 'faYears',
  'offseasonPlan', 'schedule', 'news', 'mailbox', 'seasonHistory', 'contractEconomy', 'farmCompetition', 'farmCompetitionVersion', 'battedBallReceipt'];
// Presence and undefined are part of the state contract, not JSON omissions.
const adoptionContent = world => canonicalEconomy([adoptionFields.map(key =>
  [key, Object.hasOwn(world ?? {}, key), typeof world?.[key], world?.[key]]), matchHistorySnapshot(world)]);
function economyCommitFailure(reason) { return { ok: false, reason }; }
function matchesCommitSession(current, expected) {
  return current?.world?.saveId === expected.saveId
    && current.world.contractEconomy?.epoch === expected.epoch
    && current.sessionToken === expected.sessionToken && current.progressToken === expected.progressToken;
}
async function readPublishedEconomy(raw) {
  if (!raw || localStorage.getItem(SAVE_KEY) !== raw) throw new Error('published_root_changed');
  const world = await readSaveRoot(raw);
  await hydrateSaveCandidate(world, { strict: true });
  if (validateEconomySave(world) !== 'annual') throw new Error('annual_root_required');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const committed = { saveId: world.saveId, epoch: world.contractEconomy.epoch,
    revision: world.contractEconomy.revision,
    rootSignature: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''),
    receiptIds: world.contractEconomy.engine.transactions.map(receipt => receipt.id) };
  if (localStorage.getItem(SAVE_KEY) !== raw) throw new Error('published_root_changed');
  return { world, committed };
}
async function adoptPublishedEconomy(entry, expected, bindings) {
  const { world, committed } = await readPublishedEconomy(entry.raw);
  if (['saveId', 'epoch', 'baseRevision', 'sessionToken'].some(key => expected?.[key] !== entry.identity[key])
    || world.saveId !== expected.saveId || world.contractEconomy.epoch !== expected.epoch
    || canonicalEconomy(world.contractEconomy) !== entry.terms) throw new Error('candidate_identity_changed');
  const content = adoptionContent(world);
  const alreadyAdopted = entry.recovering && adoptionContent(bindings.readCurrent()?.world) === content;
  const canAdopt = () => {
    const current = bindings.readCurrent();
    return localStorage === entry.storage
      && localStorage.getItem(SAVE_KEY) === entry.raw
      && (deletionEpochs.get(localStorage) ?? 0) === entry.deletionEpoch
      && matchesCommitSession(current, expected)
      && (alreadyAdopted ? adoptionContent(current.world) === content
        : current.progressToken === entry.identity.progressToken
          && adoptionContent(current.world) === entry.baseContent);
  };
  if (!canAdopt()) throw new Error('adoption_session_changed');
  // A dispatch may have completed before its caller threw. Recovery is a
  // readback acknowledgement in that case, not a second reducer transition.
  if (alreadyAdopted) return { ok: true, committed };
  // Bindings must atomically check canAdopt immediately before their reducer
  // dispatch, and resolve only after that complete world is observable.
  const accepted = await bindings.adopt(world, structuredClone(committed), canAdopt);
  const current = bindings.readCurrent();
  if (accepted !== true || localStorage !== entry.storage || localStorage.getItem(SAVE_KEY) !== entry.raw
    || (deletionEpochs.get(localStorage) ?? 0) !== entry.deletionEpoch
    || current?.sessionToken !== expected.sessionToken || adoptionContent(current?.world) !== content)
    throw new Error('adoption_not_confirmed');
  return { ok: true, committed };
}

export function commitEconomyCandidate(candidate, expected, bindings, options = {}) {
  const storage = localStorage;
  if (economyCommits.has(storage)) return Promise.resolve(economyCommitFailure('economy_commit_pending'));
  let snapshot, identity, safeOptions;
  try {
    snapshot = structuredClone(candidate); identity = structuredClone(expected); safeOptions = structuredClone(options);
    if (!identity || !Number.isSafeInteger(identity.progressToken) || !Number.isSafeInteger(identity.sessionToken)
      || typeof bindings?.readCurrent !== 'function' || typeof bindings?.adopt !== 'function'
      || validateEconomySave(snapshot) !== 'annual' || snapshot.saveId !== identity.saveId
      || snapshot.contractEconomy.epoch !== identity.epoch
      || snapshot.contractEconomy.revision !== identity.baseRevision + 1) throw new Error('invalid_candidate');
  } catch { return Promise.resolve(economyCommitFailure('economy_candidate_invalid')); }
  const entry = { storage, identity, pending: true, deletionEpoch: deletionEpochs.get(storage) ?? 0,
    terms: canonicalEconomy(snapshot.contractEconomy), raw: null };
  economyCommits.set(storage, entry);
  return sharedSaveQueue.enqueue({ execute: async () => {
    try {
      const result = await saveOwnedSnapshot(snapshot, safeOptions, entry.deletionEpoch, {
        before: async () => {
          const current = bindings.readCurrent();
          if (!matchesCommitSession(current, identity) || current.world.contractEconomy.revision !== identity.baseRevision)
            return economyCommitFailure('economy_candidate_stale');
          entry.baseContent = adoptionContent(current.world);
          // Never overwrite a newer published base even if the caller is stale.
          const base = await readPublishedEconomy(storage.getItem(SAVE_KEY));
          if (base.world.saveId !== identity.saveId || base.world.contractEconomy.epoch !== identity.epoch
            || base.world.contractEconomy.revision !== identity.baseRevision
            || !matchesCommitSession(bindings.readCurrent(), identity)
            || adoptionContent(bindings.readCurrent().world) !== entry.baseContent) return economyCommitFailure('economy_candidate_stale');
          validateEconomyClock(snapshot, base.world);
          validateSpringYearChange(base.world, snapshot);
          return null;
        },
        published: raw => { entry.raw = raw; },
        after: async result => ({ ...result, ...await adoptPublishedEconomy(entry, identity, bindings) }),
      });
      entry.pending = false;
      if (result.ok || !entry.raw) releaseEconomyCommit(storage, entry);
      return entry.raw && !result.ok ? economyCommitFailure('economy_adoption_required') : result;
    } catch {
      entry.pending = false;
      if (!entry.raw) releaseEconomyCommit(storage, entry);
      return economyCommitFailure(entry.raw ? 'economy_adoption_required' : 'economy_candidate_stale');
    }
  } }, { coalesce: false });
}

export function recoverEconomyCommit(expected, bindings) {
  const storage = localStorage, entry = economyCommits.get(storage);
  if (!entry?.raw || sharedSaveQueue.getSnapshot().isSaving) return Promise.resolve(economyCommitFailure('economy_recovery_unavailable'));
  let identity;
  try { identity = structuredClone(expected); } catch { return Promise.resolve(economyCommitFailure('economy_candidate_invalid')); }
  // A failed delete invalidates waiting candidates, but does not invalidate
  // an explicit readback of the identical surviving published root.
  const deletionEpoch = deletionEpochs.get(storage) ?? 0;
  return sharedSaveQueue.enqueue({ execute: async () => {
    const result = await saveOwnedSnapshot(null, {}, deletionEpoch, { recover: async () => {
      if (economyCommits.get(storage) !== entry) throw new Error('recovery_slot_changed');
      // Recovery may acknowledge the published world or adopt from the original
      // base. Never bless a changed world/session by replacing the saved fence.
      const result = await adoptPublishedEconomy({ ...entry, deletionEpoch, recovering: true }, identity, bindings);
      releaseEconomyCommit(storage, entry);
      return result;
    } });
    return result.ok ? result : economyCommitFailure('economy_adoption_required');
  } }, { coalesce: false });
}

// Explicit handoff after a component remount. This never adopts or rewrites a
// world and does not relax recoverEconomyCommit's original-session fence. The
// new owner must already have committed the entire published save via hydration.
export function recoverLoadedEconomyCommit(bindings) {
  const storage = localStorage, entry = economyCommits.get(storage);
  if (!entry?.raw || entry.pending || sharedSaveQueue.getSnapshot().isSaving)
    return Promise.resolve(economyCommitFailure('economy_recovery_unavailable'));
  const current = bindings?.readCurrent?.();
  if (!current?.world) return Promise.resolve(economyCommitFailure('economy_adoption_required'));
  const identity = { sessionToken: current.sessionToken, progressToken: current.progressToken };
  const deletionEpoch = deletionEpochs.get(storage) ?? 0;
  const content = world => canonicalEconomy({ domain: adoptionContent(world),
    seasonHistory: world?.seasonHistory ?? {}, saveRevision: world?.saveRevision ?? 0,
    history: matchHistorySnapshot(world) });
  return sharedSaveQueue.enqueue({ execute: async () => {
    const result = await saveOwnedSnapshot(null, {}, deletionEpoch, { recover: async () => {
      const unchanged = () => localStorage === storage && economyCommits.get(storage) === entry
        && (deletionEpochs.get(storage) ?? 0) === deletionEpoch && storage.getItem(SAVE_KEY) === entry.raw;
      if (!unchanged()) throw new Error('recovery_slot_changed');
      const { world, committed } = await readPublishedEconomy(entry.raw);
      const live = bindings.readCurrent();
      if (!unchanged() || live?.sessionToken !== identity.sessionToken
        || live?.progressToken !== identity.progressToken || content(live?.world) !== content(migrateEligibilityWorld(world)))
        throw new Error('reloaded_world_not_confirmed');
      releaseEconomyCommit(storage, entry);
      return { ok: true, committed };
    } });
    return result.ok ? result : economyCommitFailure('economy_adoption_required');
  } }, { coalesce: false });
}

export function enqueueSaveGame(state, options = {}) {
  return enqueueSaveSnapshot(state, options, true);
}

function failedSave(reason, step, api, error) {
  return saveFailure(api === 'IndexedDB' ? storageAccessFailureReason(error, reason) : reason,
    { step, api, error, queue: sharedSaveQueue.getSnapshot() });
}

export function getLastLoadResult() { return { ...lastLoadResult }; }

export function getSaveQueueSnapshot() {
  return sharedSaveQueue.getSnapshot();
}

export function getSavePerfLogs() {
  try {
    const raw = localStorage.getItem(PERF_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearSavePerfLogs() {
  try {
    localStorage.removeItem(PERF_LOG_KEY);
    return { ok: true };
  } catch (e) {
    console.error('Clear save perf logs failed:', e);
    return { ok: false };
  }
}

export function getSavePerfSummary() {
  const logs = getSavePerfLogs();
  if (!Array.isArray(logs) || logs.length === 0) {
    return {
      count: 0,
      average: null,
      slowest: null,
    };
  }
  const safeNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  const sum = logs.reduce((acc, row) => ({
    totalMs: acc.totalMs + safeNumber(row.totalMs),
    rotateBackupMs: acc.rotateBackupMs + safeNumber(row.rotateBackupMs),
    writeMainSaveMs: acc.writeMainSaveMs + safeNumber(row.writeMainSaveMs),
    writeMetaMs: acc.writeMetaMs + safeNumber(row.writeMetaMs),
    jsonLength: acc.jsonLength + safeNumber(row.jsonLength),
    compressedLength: acc.compressedLength + safeNumber(row.compressedLength),
  }), {
    totalMs: 0,
    rotateBackupMs: 0,
    writeMainSaveMs: 0,
    writeMetaMs: 0,
    jsonLength: 0,
    compressedLength: 0,
  });
  const average = {
    totalMs: sum.totalMs / logs.length,
    rotateBackupMs: sum.rotateBackupMs / logs.length,
    writeMainSaveMs: sum.writeMainSaveMs / logs.length,
    writeMetaMs: sum.writeMetaMs / logs.length,
    jsonLength: sum.jsonLength / logs.length,
    compressedLength: sum.compressedLength / logs.length,
  };
  const slowest = logs.reduce((prev, current) => (safeNumber(current.totalMs) > safeNumber(prev?.totalMs) ? current : prev), logs[0]);
  return { count: logs.length, average, slowest };
}

// Hydrate a private decoded candidate without publishing cache, observations or load status.
async function readSaveRoot(raw) {
  const body=await readRootBody(raw),json=await decodeRootJson(body);
  return json===null?decompress(body):JSON.parse(json);
}

async function verifySaveRoot(raw) {
  // Scope the hydrated copy to this call; retaining it through rotation multiplies peak heap.
  const state = await readSaveRoot(raw);
  await hydrateSaveCandidate(state, { strict: true });
  if (!validateAndMigrateSave(state).ok) throw new Error('save_verification_failed');
}

async function prepareRotationRoot(raw) {
  let state;
  try {
    state = await readSaveRoot(raw);
    await hydrateSaveCandidate(state, { strict: true });
  } catch (error) {
    if (provenCorruptCandidate(error)) return null;
    throw error; // I/O failure is never evidence that a recoverable root may be discarded.
  }
  try { if (!validateAndMigrateSave(state).ok) return null; }
  catch { return null; } // Pure semantic validation, no storage operations.
  return prepareRootBody(raw); // Staging failures abort before any root is published.
}

async function hydrateSaveCandidate(state, { strict = false, onCareerData } = {}) {
  if (state?.saveDataVersion >= LEGACY_GENERATION_VERSION) {
    Object.assign(state, await readGeneration(state, { onCareerData }));
  } else if (state?.saveDataVersion >= INDEXED_DB_LARGE_DATA_VERSION) {
    try {
      state.seasonHistory = (await idbRead(IDB_STORES.chunks, 'seasonHistory')) ?? state.seasonHistory;
      state.news = (await idbRead(IDB_STORES.chunks, 'news')) ?? state.news;
      state.mailbox = (await idbRead(IDB_STORES.chunks, 'mailbox')) ?? state.mailbox;
      if (state.matchHistoryStored) {
        const history = await idbRead(IDB_STORES.chunks, 'matchHistory');
        if (!history) throw new Error('missing_match_history');
        Object.assign(state, matchHistorySnapshot(history));
      }
      state.saveRevision = sanitizeNumber(state.saveRevision, 0);
    } catch (e) {
      if (strict || state.matchHistoryStored) throw e;
      console.warn('IndexedDB load failed. Fallback to localStorage payload.', e);
    }
  }
}

function provenCorruptCandidate(error) {
  return error instanceof SyntaxError || /^(invalid_root_(body|reference|encoding)|invalid_save_manifest|invalid_chunk(?:_reference)?:(news|mailbox|seasonHistory|matchHistory|careerLogs)|invalid_career_(encoding|payload)|missing_match_history)$/.test(error?.message ?? '');
}

export async function loadGame() {
  const loadGameStart = isDevEnv ? performance.now() : 0;
  const storage = globalThis.localStorage;
  const loadEpoch = (loadEpochs.get(storage) ?? 0) + 1;
  loadEpochs.set(storage, loadEpoch);
  const ownsLoad = () => storage === globalThis.localStorage && loadEpochs.get(storage) === loadEpoch;
  const deletionEpoch = deletionEpochs.get(storage) ?? 0;
  const deletionChanged = () => deletionEpoch !== (deletionEpochs.get(storage) ?? 0);
  lastLoadResult = { status: 'none' };
  let foundCandidate = false;
  let primaryAtLoad;
  let backupsAtLoad;
  try {
    primaryAtLoad = storage.getItem(SAVE_KEY);
    backupsAtLoad = [storage.getItem(BACKUP_KEY_1), storage.getItem(BACKUP_KEY_2)];
    // A cold tab must remember what it read even if another tab changes roots
    // before validation completes, so a later save still fails closed.
    if (!observations.has(storage)) observations.set(storage, primaryAtLoad);
    if (!backupObservations.has(storage)) backupObservations.set(storage, backupsAtLoad);
  } catch { primaryAtLoad = null; backupsAtLoad = []; }
  const canPublish = () => {
    try {
      return !deletionChanged() && ownsLoad()
        && storage.getItem(SAVE_KEY) === primaryAtLoad
        && backupsAtLoad.length === 2
        && backupsAtLoad.every((raw, index) => storage.getItem([BACKUP_KEY_1, BACKUP_KEY_2][index]) === raw);
    } catch { return false; }
  };
  const candidates = [
    { key: SAVE_KEY,     label: 'primary' },
    { key: BACKUP_KEY_1, label: 'backup-1' },
    { key: BACKUP_KEY_2, label: 'backup-2' },
  ];
  const knownEconomyRoot = validatedRoots.get(storage);
  let recoveryGuard = economyRecoveryGuard(knownEconomyRoot, knownEconomyRoot?.economySave);
  for (const { key, label } of candidates) {
    if (deletionChanged()) return null;
    try {
      const getItemStart = isDevEnv ? performance.now() : 0;
      const raw = localStorage.getItem(key);
      logPerf('loadGame.localStorage.getItem', getItemStart);
      if (!raw) continue;
      foundCandidate = true;
      const state = await readSaveRoot(raw);
      if (key === SAVE_KEY) {
        const decodedGuard = economyRecoveryGuard(state);
        // A separately initialized save supersedes this process's observation;
        // losing the mode on the same save ID does not erase that observation.
        if (decodedGuard || state.saveId !== recoveryGuard?.saveId) recoveryGuard = decodedGuard;
      }
      // When the primary is absent/opaque, the first recognizable backup also
      // fences older backups; unsupported schema is never a legacy fallback.
      if (!recoveryGuard) recoveryGuard = economyRecoveryGuard(state);
      if (!matchesEconomyRecoveryGuard(state, recoveryGuard)) continue;
      let registrationHistoryByPlayerId;
      await hydrateSaveCandidate(state, { onCareerData: data => { registrationHistoryByPlayerId = new Map(data.players); } });
      if (deletionChanged()) return null;
      if (state?.saveDataVersion >= INDEXED_DB_LARGE_DATA_VERSION && state.saveDataVersion < GENERATION_VERSION) {
        const pending = [...(state.teams ?? []).flatMap(t => [...(t.players ?? []), ...(t.farm ?? [])]), ...(state.faPool ?? [])]
          .filter(p => p?.id != null && p.eligibility === undefined);
        if (pending.length) {
          try { registrationHistoryByPlayerId = await readLegacyCareerLogs([...new Set(pending.map(p => String(p.id)))]); }
          // Fixed-key archives were optional in these versions. Keep an inline
          // save readable when that optional legacy storage is unavailable.
          catch (error) { console.warn('Legacy registration history unavailable; using saved inline history.', error); }
        }
      }
      if(!(state?.saveDataVersion >= GENERATION_VERSION)) legacyCareerSeeds.set(state,captureInlineCareerLogs(state));
      // Eligibility needs the full saved career, before display-only compaction.
      const result = validateAndMigrateSave(state, { registrationHistoryByPlayerId });
      for (const team of (result.state?.teams || [])) {
        for (const bucket of ['players', 'farm']) {
          for (const player of (team?.[bucket] || [])) {
            const legacyCareerLog = Array.isArray(player?.careerLog) ? player.careerLog : [];
            const recentCareerLog = Array.isArray(player?.recentCareerLog)
              ? getRecentCareerLog(player.recentCareerLog, MAX_RECENT_CAREER_LOG_YEARS)
              : getRecentCareerLog(legacyCareerLog, MAX_RECENT_CAREER_LOG_YEARS);
            player.recentCareerLog = recentCareerLog;
            player.careerLogSummary = normalizeCareerLogSummary(player.careerLogSummary ?? buildCareerLogSummary(legacyCareerLog));
            player.trimmedCareerLogSummary = normalizeCareerLogSummary(player.trimmedCareerLogSummary ?? player.careerLogSummary);
            player.careerLog = [];
          }
        }
      }
      if (result.ok) {
        if(legacyCareerSeeds.has(state)) legacyCareerSeeds.set(result.state,legacyCareerSeeds.get(state));
        // Acquire a native live reference before publishing a loaded snapshot.
        // A concurrent rotation while acquiring it still fails the checks below.
        const archivePin = await retainBattedBallReceipt(result.state.battedBallReceipt);
        // Never let a delayed read undo deletion or replace newer observations,
        // validated roots, chunk metadata, or the latest reported load result.
        if (!canPublish()) {
          archivePin.release();
          if (ownsLoad() && !deletionChanged()) lastLoadResult = { status: 'conflict', reason: 'load_conflict' };
          return null;
        }
        if (key !== SAVE_KEY) console.warn(`Loaded from ${label}`);
        logPerf('loadGame', loadGameStart);
        observations.set(localStorage, primaryAtLoad);
        backupObservations.set(localStorage, backupsAtLoad);
        validatedRoots.set(localStorage, validatedRootMetadata(result.state));
        validatedRawRoots.set(localStorage, raw);
        try { rememberChunkRoot(raw, result.state); }
        catch (error) { console.warn('Load succeeded; root cache failed:', error); }
        lastLoadResult = { status: key === SAVE_KEY ? 'primary' : 'recovered', source: label, generation: state.saveManifest?.generation };
        archivePin.adopt();
        return result.state;
      }
      console.warn(`Validation failed for ${label}`);
    } catch (e) {
      if (deletionChanged()) return null;
      console.error(`Load from ${label} failed:`, e);
    }
  }
  if (canPublish()) lastLoadResult = { status: foundCandidate ? 'unrecoverable' : 'none' };
  else if (ownsLoad() && !deletionChanged()) lastLoadResult = { status: 'conflict', reason: 'load_conflict' };
  return null;
}

export async function loadPlayerCareerLogById(playerId, saveId) {
  if (typeof playerId !== 'string' || playerId.trim() === '') return [];
  if (saveId) {
    let root=validatedRoots.get(localStorage);
    if(root?.saveId!==saveId) root=await loadGame();
    if(root?.saveId!==saveId) throw new Error('career_save_mismatch');
    if(root.saveDataVersion===GENERATION_VERSION) {
      const data=await readCareerGeneration(root);return new Map(data.players).get(playerId) || [];
    }
    const data=await prepareCareerData(root,root,{},legacyCareerSeeds.get(root));
    return new Map(data.players).get(playerId) || [];
  }
  try {
    const loaded = await idbRead(IDB_STORES.careerLogs, playerId);
    return Array.isArray(loaded) ? loaded : [];
  } catch (e) {
    console.warn('Career log load failed:', e);
    return [];
  }
}

export async function appendCareerEntryToIndexedDb(playerId, careerEntry) {
  const normalizedPlayerId = normalizePlayerId(playerId);
  if (!normalizedPlayerId || !careerEntry || typeof careerEntry !== 'object') return { ok: false };
  try {
    const entriesByPlayer = new Map([[normalizedPlayerId, [careerEntry]]]);
    await upsertCareerLogEntriesBatch(entriesByPlayer);
    return { ok: true };
  } catch (e) {
    console.warn('Career log append failed:', e);
    return { ok: false };
  }
}

export async function appendCareerEntriesToIndexedDb(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, appendedPlayers: 0 };
  const entriesByPlayer = new Map();
  for (const item of entries) {
    const playerId = normalizePlayerId(item?.playerId);
    const careerEntry = item?.careerEntry;
    if (!playerId || !careerEntry || typeof careerEntry !== 'object') continue;
    const existing = entriesByPlayer.get(playerId) || [];
    entriesByPlayer.set(playerId, [...existing, careerEntry]);
  }
  if (entriesByPlayer.size === 0) return { ok: false, appendedPlayers: 0 };
  try {
    await upsertCareerLogEntriesBatch(entriesByPlayer);
    return { ok: true, appendedPlayers: entriesByPlayer.size };
  } catch (e) {
    console.warn('Career log batch append failed:', e);
    return { ok: false, appendedPlayers: 0 };
  }
}

export async function initializeCareerLogsInIndexedDb(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return { ok: true, initializedPlayers: 0 };
  const entriesByPlayer = new Map();
  for (const item of entries) {
    const playerId = normalizePlayerId(item?.playerId);
    const careerEntries = Array.isArray(item?.careerEntries) ? item.careerEntries : [];
    if (!playerId || careerEntries.length === 0) continue;
    entriesByPlayer.set(playerId, careerEntries);
  }
  if (entriesByPlayer.size === 0) return { ok: false, initializedPlayers: 0 };
  try {
    await replaceCareerLogEntriesBatch(entriesByPlayer);
    return { ok: true, initializedPlayers: entriesByPlayer.size };
  } catch (e) {
    console.error('Career log initialization failed:', e);
    return { ok: false, initializedPlayers: 0, reason: 'indexeddb_write_failed' };
  }
}


export function getAutoSaveIntervalMs() {
  return AUTO_SAVE_INTERVAL_MS;
}

export function hasSave() {
  try {
    return [SAVE_KEY, BACKUP_KEY_1, BACKUP_KEY_2].some(key => !!localStorage.getItem(key));
  } catch (error) {
    // ⚠️ セキュリティ: ブラウザ設定によりStorage API【＝ブラウザ内保存機能】が拒否される場合があるため、必ず例外を握りつぶして初期表示を継続する
    console.warn('hasSave failed. Falling back to no-save mode.', error);
    return false;
  }
}

export function getSaveMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    const meta = raw ? JSON.parse(raw) : null;
    // Metadata is an optional title summary, never evidence that a root is valid.
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)
      || typeof meta.teamName !== 'string' || !meta.teamName.trim()
      || !['year', 'gameDay', 'wins', 'losses'].every(key => Number.isInteger(meta[key]) && meta[key] >= 0)
      || meta.year < 1 || meta.gameDay < 1
      || (meta.teamEmoji != null && typeof meta.teamEmoji !== 'string')
      || (meta.savedAt != null && typeof meta.savedAt !== 'string')) return null;
    return meta;
  } catch {
    return null;
  }
}

async function deleteSaveImpl() {
  const storage = globalThis.localStorage;
  const keys = [META_KEY, BACKUP_KEY_2, BACKUP_KEY_1, SAVE_KEY];
  const before = keys.map(key => storage.getItem(key));
  let retainedKey = null, saveId = null;
  // A missing/corrupt primary is common during backup recovery. Retain the first
  // currently recoverable candidate, not simply the key named primary.
  for (const key of [SAVE_KEY, BACKUP_KEY_1, BACKUP_KEY_2]) {
    const raw = before[keys.indexOf(key)];
    if (raw === null) continue;
    let state;
    try { state = await readSaveRoot(raw); }
    catch (error) { if (provenCorruptCandidate(error)) continue; throw error; }
    try { await hydrateSaveCandidate(state, { strict: true }); }
    catch (error) {
      if (provenCorruptCandidate(error)) continue;
      // I/O failure is not evidence of corrupt data: stop before any removal.
      throw error;
    }
    let result;
    try { result = validateAndMigrateSave(state); }
    catch { continue; } // Pure state validation; no storage operations.
    if (result.ok) { retainedKey = key; saveId = result.state.saveId; break; }
  }
  if (storage !== globalThis.localStorage || keys.some((key, index) => storage.getItem(key) !== before[index])) {
    throw new Error('delete_roots_changed');
  }
  const removalOrder = retainedKey ? [...keys.filter(key => key !== retainedKey), retainedKey] : keys;
  try {
    for (const key of removalOrder) storage.removeItem(key);
  } catch (error) {
    // Best effort only: a failed rollback must not stop restoration of other keys.
    // Individual removeItem calls are atomic, but this sequence is not a transaction.
    keys.forEach((key, index) => {
      try {
        if (before[index] !== null && storage.getItem(key) === null) storage.setItem(key, before[index]);
      } catch { /* The verified candidate was removed last and remains usable. */ }
    });
    throw error;
  }
  chunkRootCache.delete(localStorage);
  observations.set(localStorage, null);
  backupObservations.set(localStorage, [null, null]);
  validatedRoots.delete(localStorage);
  validatedRawRoots.delete(localStorage);
  lastLoadResult = { status: 'none' };
  economyCommits.delete(localStorage);
  releaseCurrentBattedBallReceipt(saveId);
  try { await cleanupSaveChunks({ force: true }); }
  catch (error) { console.warn('Save deleted; archive cleanup deferred:', error); }
  if (saveId) {
    import('./battedBallArchive')
      .then((mod) => mod.deleteBattedBallArchiveBySaveId(saveId))
      .catch((error) => console.warn('打球アーカイブ削除に失敗しました', error));
  }
  return { ok: true };
}

export function deleteSave() {
  // Invalidate requests already waiting in the coalescing queue before taking the same lock.
  deletionEpochs.set(localStorage, (deletionEpochs.get(localStorage) ?? 0) + 1);
  const run = async () => {
    try {
      if (globalThis.navigator?.locks?.request) return await navigator.locks.request('baseball-manager-save', deleteSaveImpl);
      if (typeof window !== 'undefined') return { ok: false, reason: 'save_lock_unavailable' };
      return await deleteSaveImpl();
    } catch { return { ok: false, reason: 'delete_failed' }; }
  };
  const result = localSaveTail.then(run, run);
  localSaveTail = result.catch(() => {});
  return result;
}
