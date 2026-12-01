import { logAudit } from './executor.js';
import { describeStrategyBlocked, resolveStrategyValidationGate } from './strategy-validation.js';
import {
  describeMyAiBlocked,
  resolveMyAiReadiness,
  resolveMyAiReadinessFromRow,
  type MyAiAgentRowLike,
  type MyAiBlockedCode,
  type MyAiReadiness,
} from './my-ai-readiness.js';

export type TradingEngineChoice =
  | 'CENTRAL_AI'
  | 'MY_AI'
  | 'STRATEGY'
  | 'COPY_TRADE'
  | 'LISTING_SNIPER';

export const ALL_ENGINE_CHOICES: TradingEngineChoice[] = [
  'CENTRAL_AI',
  'MY_AI',
  'STRATEGY',
  'COPY_TRADE',
  'LISTING_SNIPER',
];

export interface ActiveEngineState {
  activeEngine: TradingEngineChoice | 'MULTI' | 'NONE';
  activeEngines: TradingEngineChoice[];
  strategyKey: string;
  botState: string;
  isBotRunning: boolean;
  myAiActive: boolean;
  sniperEnabled: boolean;
  activeCopyTradersCount: number;
  /** PT-05: MY_AI readiness, reported by every engine endpoint so no surface can disagree. */
  myAiTrained: boolean;
  myAiReadyForTrading: boolean;
  myAiBlockedCode: MyAiBlockedCode;
  myAiBlockedReasonFa: string | null;
  /** PT-05: the user asked for MY_AI but it is not ready — "selected, not tradable". */
  myAiSelectedButNotReady: boolean;
  /** QA007/PT-05: the stored explicit switch, reported separately from eligibility. */
  myAiArmedByUser: boolean;
  /** QA007/PT-05: armed AND eligible (identical to `myAiActive`, named for the contract). */
  myAiEffectiveActive: boolean;
}

/** PT-05: an engine the user requested that the readiness invariant refused to arm. */
export interface BlockedEngineSelection {
  engine: TradingEngineChoice;
  code: string;
  reasonFa: string;
  selectedButNotReady: boolean;
}

export function normalizeEngineArray(raw: unknown): TradingEngineChoice[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<TradingEngineChoice>();
  for (const item of raw) {
    const up = String(item || '').trim().toUpperCase() as TradingEngineChoice;
    if (ALL_ENGINE_CHOICES.includes(up)) valid.add(up);
  }
  return Array.from(valid);
}

export function parseActiveEnginesFromConfig(
  activeEnginesJson: string | null | undefined,
  strategyKey: string | null | undefined,
  myAiActive: boolean,
  activeCopyCount: number,
  sniperEnabled: boolean,
  botState?: string | null
): TradingEngineChoice[] {
  if (typeof activeEnginesJson === 'string' && activeEnginesJson.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(activeEnginesJson) as unknown;
      if (Array.isArray(parsed)) {
        const list = normalizeEngineArray(parsed);
        if (sniperEnabled && !list.includes('LISTING_SNIPER')) {
          list.push('LISTING_SNIPER');
        }
        if (!sniperEnabled) {
          return list.filter((e) => e !== 'LISTING_SNIPER');
        }
        return list;
      }
    } catch {
      // fall through to heuristic
    }
  }

  // If the bot is STOPPED and the user never explicitly enabled engines, keep ALL 5 engines OFF by default
  const isRunning = botState === 'RUNNING_PAPER' || botState === 'RUNNING_LIVE';
  if (!isRunning && !sniperEnabled && !myAiActive) {
    return [];
  }

  const out: TradingEngineChoice[] = [];
  if (strategyKey === 'copy_trade' || (activeCopyCount > 0 && botState === 'STOPPED')) {
    out.push('COPY_TRADE');
  } else if (strategyKey === 'ai_autonomous_agent') {
    out.push('CENTRAL_AI');
  } else if (strategyKey === 'my_custom_ai' || myAiActive) {
    out.push('MY_AI');
  } else if (strategyKey && isRunning) {
    out.push('STRATEGY');
  }
  if (sniperEnabled && !out.includes('LISTING_SNIPER')) {
    out.push('LISTING_SNIPER');
  }
  return out;
}

export function classifyEngineFromStrategyKey(
  strategyKey: string | null | undefined,
  myAiActive: boolean,
  activeCopyCount: number,
  botState: string | null | undefined
): TradingEngineChoice | 'NONE' {
  const isRunning = botState === 'RUNNING_PAPER' || botState === 'RUNNING_LIVE';
  if (activeCopyCount > 0 && !isRunning) {
    return 'COPY_TRADE';
  }
  if (strategyKey === 'copy_trade' && activeCopyCount > 0) {
    return 'COPY_TRADE';
  }
  if (strategyKey === 'ai_autonomous_agent') {
    return 'CENTRAL_AI';
  }
  if (strategyKey === 'my_custom_ai' || (myAiActive && !isRunning)) {
    return 'MY_AI';
  }
  if (strategyKey) {
    return 'STRATEGY';
  }
  return activeCopyCount > 0 ? 'COPY_TRADE' : 'NONE';
}

export async function getActiveEngineState(db: D1Database, userId: string): Promise<ActiveEngineState> {
  const [cfg, agent, copyCnt] = await Promise.all([
    db
      .prepare(
        `SELECT bot_state, strategy_key, active_engines_json, COALESCE(sniper_enabled, 0) AS sniper_enabled,
                COALESCE(my_ai_requested, 0) AS my_ai_requested
         FROM bot_configs WHERE user_id = ? LIMIT 1`
      )
      .bind(userId)
      .first<{
        bot_state: string;
        strategy_key: string;
        active_engines_json?: string | null;
        sniper_enabled?: number;
        my_ai_requested?: number;
      }>()
      .catch(() => null),
    db
      .prepare(
        `SELECT id, user_id, name, training_notes, system_rules_json, is_active_for_trading, last_trained_at
         FROM user_ai_agents WHERE user_id = ? LIMIT 1`
      )
      .bind(userId)
      .first<MyAiAgentRowLike>()
      .catch(() => null),
    db
      .prepare(`SELECT COUNT(*) as cnt FROM copy_subscriptions WHERE user_id = ? AND is_active = 1`)
      .bind(userId)
      .first<{ cnt: number }>()
      .catch(() => ({ cnt: 0 })),
  ]);

  const botState = cfg?.bot_state || 'STOPPED';
  const strategyKey = cfg?.strategy_key || 'dollarino_v01';
  // PT-05: readiness is derived from the same invariant everywhere, never from the raw flag alone.
  const myAiReadiness = resolveMyAiReadinessFromRow(agent);
  const myAiActive = myAiReadiness.isActiveForTrading && myAiReadiness.readyForTrading;
  const myAiRequested = (() => {
    // PT-05: intent is stored separately from the tradable list, so "selected but not ready"
    // survives a refresh and can never be confused with "armed".
    if (Number(cfg?.my_ai_requested ?? 0) === 1) return true;
    const raw = cfg?.active_engines_json;
    if (typeof raw === 'string' && raw.trim().startsWith('[')) {
      try {
        const arr = JSON.parse(raw) as unknown;
        if (Array.isArray(arr)) return normalizeEngineArray(arr).includes('MY_AI');
      } catch {
        // fall through to the heuristic below
      }
    }
    return strategyKey === 'my_custom_ai' || myAiReadiness.isActiveForTrading;
  })();
  const sniperEnabled = Boolean(cfg?.sniper_enabled);
  const activeCopyTradersCount = Number(copyCnt?.cnt ?? 0);
  const isBotRunning = botState === 'RUNNING_PAPER' || botState === 'RUNNING_LIVE';

  const activeEngines = parseActiveEnginesFromConfig(
    cfg?.active_engines_json,
    strategyKey,
    myAiActive,
    activeCopyTradersCount,
    sniperEnabled,
    botState
  );

  const activeEngine: ActiveEngineState['activeEngine'] =
    activeEngines.length === 0
      ? 'NONE'
      : activeEngines.length === 1
        ? activeEngines[0]!
        : 'MULTI';

  return {
    activeEngine,
    activeEngines,
    strategyKey,
    botState,
    isBotRunning,
    myAiActive,
    sniperEnabled,
    activeCopyTradersCount,
    myAiTrained: myAiReadiness.isTrained,
    myAiReadyForTrading: myAiReadiness.readyForTrading,
    myAiBlockedCode: myAiReadiness.blockedCode,
    myAiBlockedReasonFa: myAiReadiness.blockedReasonFa,
    myAiSelectedButNotReady: Boolean(myAiRequested && !myAiReadiness.readyForTrading),
    myAiArmedByUser: myAiReadiness.armedByUser,
    myAiEffectiveActive: myAiActive,
  };
}

/**
 * Sets the exact user-selected set of active engines (single OR simultaneous).
 * Does NOT auto-start the bot (bot_state stays unchanged unless explicitly changed elsewhere).
 * Strictly enforces isolation: engines NOT in `engines` never fire trades!
 *
 * PT-05: MY_AI goes through the SAME readiness invariant as `POST /api/my-ai/activate`. An
 * untrained (or still-ambiguous) agent is recorded as *requested* but is never written into the
 * tradable engine list, never flips `is_active_for_trading`, never becomes `strategy_key`, and the
 * caller gets an explicit `blockedEngines` entry instead of a silent success.
 */
export async function setActiveTradingEngines(
  db: D1Database,
  userId: string,
  engines: TradingEngineChoice[],
  opts?: {
    strategyKey?: string;
    customStrategyId?: string | null;
    auditSource?: string;
  }
): Promise<ActiveEngineState & { blockedEngines: BlockedEngineSelection[]; myAiReadiness: MyAiReadiness }> {
  const unique = normalizeEngineArray(engines);
  const hasCentralAi = unique.includes('CENTRAL_AI');
  const requestsMyAi = unique.includes('MY_AI');
  const hasStrategy = unique.includes('STRATEGY');
  const hasCopy = unique.includes('COPY_TRADE');
  const hasSniper = unique.includes('LISTING_SNIPER');

  const myAiReadiness = await resolveMyAiReadiness(db, userId);
  const myAiBlocked = requestsMyAi ? describeMyAiBlocked(myAiReadiness) : null;
  const hasMyAi = requestsMyAi && !myAiBlocked;
  const blockedEngines: BlockedEngineSelection[] = myAiBlocked ? [myAiBlocked] : [];

  const currentCfg = await db
    .prepare(`SELECT strategy_key, active_custom_strategy_id FROM bot_configs WHERE user_id = ? LIMIT 1`)
    .bind(userId)
    .first<{ strategy_key: string; active_custom_strategy_id?: string | null }>()
    .catch(() => null);

  // PT-07: STRATEGY is armed only when the referenced custom strategy passed validation for the
  // exact code text stored now. Otherwise it is recorded as blocked, exactly like an untrained MY_AI.
  const strategyCandidateId = opts?.customStrategyId ?? currentCfg?.active_custom_strategy_id ?? null;
  const strategyGate = hasStrategy && strategyCandidateId
    ? await resolveStrategyValidationGate(db, userId, strategyCandidateId)
    : null;
  const strategyBlocked = hasStrategy && strategyGate && !strategyGate.ok
    ? {
        engine: 'STRATEGY' as TradingEngineChoice,
        code: String(strategyGate.code || 'STRATEGY_NOT_VALIDATED'),
        reasonFa: describeStrategyBlocked(strategyGate),
        selectedButNotReady: true,
      }
    : null;
  const hasValidStrategy = hasStrategy && !strategyBlocked;
  if (strategyBlocked) blockedEngines.push(strategyBlocked);

  // What is actually persisted as tradable: MY_AI/STRATEGY only when their invariants allow it.
  let tradable = hasMyAi ? unique : unique.filter((e) => e !== 'MY_AI');
  if (!hasValidStrategy) tradable = tradable.filter((e) => e !== 'STRATEGY');

  let nextStrategyKey = opts?.strategyKey || currentCfg?.strategy_key || 'dollarino_v01';
  if (hasValidStrategy && (nextStrategyKey === 'ai_autonomous_agent' || nextStrategyKey === 'my_custom_ai' || nextStrategyKey === 'copy_trade')) {
    nextStrategyKey = 'dollarino_v01';
  } else if (!hasStrategy) {
    if (hasCentralAi) nextStrategyKey = 'ai_autonomous_agent';
    else if (hasMyAi) nextStrategyKey = 'my_custom_ai';
    else if (hasCopy) nextStrategyKey = 'copy_trade';
  }
  // An untrained MY_AI must never leave the account keyed to `my_custom_ai`.
  if (!hasMyAi && nextStrategyKey === 'my_custom_ai' && !opts?.strategyKey) {
    nextStrategyKey = hasCentralAi ? 'ai_autonomous_agent' : hasCopy ? 'copy_trade' : 'dollarino_v01';
  }

  const aiGateEnabled = hasCentralAi ? 1 : 0;
  const sniperEnabled = hasSniper ? 1 : 0;
  const myAiRequestedFlag = requestsMyAi ? 1 : 0;

  if (opts?.customStrategyId !== undefined && hasValidStrategy) {
    await db
      .prepare(
        `UPDATE bot_configs
         SET active_engines_json = ?,
             strategy_key = ?,
             active_custom_strategy_id = ?,
             ai_gate_enabled = ?,
             sniper_enabled = ?,
             my_ai_requested = ?,
             updated_at = datetime('now')
         WHERE user_id = ?`
      )
      .bind(
        JSON.stringify(tradable),
        nextStrategyKey,
        opts.customStrategyId,
        aiGateEnabled,
        sniperEnabled,
        myAiRequestedFlag,
        userId
      )
      .run()
      .catch(() => {});
  } else {
    await db
      .prepare(
        `UPDATE bot_configs
         SET active_engines_json = ?,
             strategy_key = ?,
             ai_gate_enabled = ?,
             sniper_enabled = ?,
             my_ai_requested = ?,
             updated_at = datetime('now')
         WHERE user_id = ?`
      )
      .bind(JSON.stringify(tradable), nextStrategyKey, aiGateEnabled, sniperEnabled, myAiRequestedFlag, userId)
      .run()
      .catch(() => {});
  }

  if (requestsMyAi) {
    // Creating the row is safe: it starts UNTRAINED and inactive, exactly like the MyAI page does.
    await db
      .prepare(
        `INSERT OR IGNORE INTO user_ai_agents (id, user_id, name, training_notes, system_rules_json, is_active_for_trading)
         VALUES (?, ?, 'هوش مصنوعی شخصی من', '', '{}', 0)`
      )
      .bind(`myai_${userId.slice(-12)}`, userId)
      .run()
      .catch(() => {});
  }

  // PT-05: the stored flag is a pure function of readiness — never of the request alone.
  const postInsertReadiness = requestsMyAi ? await resolveMyAiReadiness(db, userId) : myAiReadiness;
  const armedFlag = requestsMyAi && postInsertReadiness.readyForTrading ? 1 : 0;
  await db
    .prepare(`UPDATE user_ai_agents SET is_active_for_trading = ?, updated_at = datetime('now') WHERE user_id = ?`)
    .bind(armedFlag, userId)
    .run()
    .catch(() => {});

  // Keep copy_subscriptions auto_mirror aligned ONLY when bot is already running or user toggled Copy off
  if (!hasCopy) {
    await db
      .prepare(`UPDATE copy_subscriptions SET auto_mirror = 0, updated_at = datetime('now') WHERE user_id = ?`)
      .bind(userId)
      .run()
      .catch(() => {});
  }

  await logAudit(
    db,
    userId,
    'SYSTEM',
    blockedEngines.length ? 'WARN' : 'INFO',
    `Active engines updated -> [${tradable.join(', ') || 'NONE'}]` +
      `${blockedEngines.length ? ` | blocked: ${blockedEngines.map((b) => `${b.engine}(${b.code})`).join(', ')}` : ''}` +
      `${opts?.auditSource ? ` via ${opts.auditSource}` : ''}`
  ).catch(() => {});

  const state = await getActiveEngineState(db, userId);
  return { ...state, blockedEngines, myAiReadiness: postInsertReadiness };
}

export async function toggleTradingEngine(
  db: D1Database,
  userId: string,
  engine: TradingEngineChoice,
  enabled: boolean,
  opts?: { strategyKey?: string; customStrategyId?: string | null; auditSource?: string }
): Promise<ActiveEngineState & { blockedEngines: BlockedEngineSelection[]; myAiReadiness: MyAiReadiness }> {
  const cur = await getActiveEngineState(db, userId);
  const next = new Set<TradingEngineChoice>(cur.activeEngines);
  if (enabled) next.add(engine);
  else next.delete(engine);
  // PT-05: a "requested but not ready" MY_AI must survive a toggle of another engine, otherwise
  // turning CENTRAL_AI on/off would silently erase the user's MY_AI request.
  if (engine !== 'MY_AI' && cur.myAiSelectedButNotReady) next.add('MY_AI');
  return setActiveTradingEngines(db, userId, Array.from(next), opts);
}

/**
 * Legacy helper preserved for single-selection callers: sets `target` as primary engine
 * (preserving LISTING_SNIPER if already enabled unless target is COPY_TRADE only).
 */
export async function activateExclusiveTradingEngine(
  db: D1Database,
  userId: string,
  target: Exclude<TradingEngineChoice, 'LISTING_SNIPER'>,
  opts?: {
    strategyKey?: string;
    customStrategyId?: string | null;
    stopBotOnCopyTrade?: boolean;
    auditSource?: string;
  }
): Promise<{
  cancelledCopyCount: number;
  stoppedBot: boolean;
  disabledMyAi: boolean;
}> {
  const cur = await getActiveEngineState(db, userId);
  const next: TradingEngineChoice[] = [target];
  if (cur.sniperEnabled) next.push('LISTING_SNIPER');
  await setActiveTradingEngines(db, userId, next, {
    strategyKey: opts?.strategyKey,
    customStrategyId: opts?.customStrategyId,
    auditSource: opts?.auditSource,
  });
  return {
    cancelledCopyCount: 0,
    stoppedBot: false,
    disabledMyAi: target !== 'MY_AI' && cur.myAiActive,
  };
}
