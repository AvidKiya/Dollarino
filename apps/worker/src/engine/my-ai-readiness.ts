/**
 * PT-05: ONE readiness/activation contract for the personal AI (MY_AI).
 *
 * Before this module existed, `POST /api/my-ai/activate` refused to activate an untrained agent
 * (400 `MY_AI_UNTRAINED`) while the generic engine selector `POST /api/trading/engines` happily
 * wrote `user_ai_agents.is_active_for_trading = 1` for the very same untrained agent. Two doors,
 * two different answers, and the dashboard then reported an agent that could not trade as active.
 *
 * Every entry point (activate route, bulk engine selector, single toggle, reset, Telegram and the
 * bot executor guard) now asks this module the same question and gets the same answer:
 *   readyForTrading = agent exists AND trained AND not waiting for clarification.
 *
 * QA007/PT-05 fix — readiness, intent and armed-state are THREE different things:
 *
 *   readyForTrading  = eligibility  (agent exists AND trained AND not waiting for clarification)
 *   my_ai_requested  = intent       (the user asked for MY_AI; survives a refresh)
 *   is_active_for_trading = armed   (the user's explicit switch — ONLY explicit actions write it)
 *   effectiveActive  = armed AND ready  (what the selector, the executor and the UI consume)
 *
 * The old rule "write `is_active_for_trading` from `readyForTrading`" turned *becoming eligible*
 * into *being switched on*, so a trained agent the user had explicitly turned OFF was re-armed by
 * the very next `GET /api/my-ai`. QA-007 reproduced it twice in a row. Being ready is NOT
 * permission to run: repair is now DISARM-ONLY and a read can never re-arm anything.
 */
import { parseRulesJson, type TrainedAIRules } from './my-ai-rules.js';

export interface MyAiAgentRowLike {
  id?: string | null;
  user_id?: string | null;
  name?: string | null;
  training_notes?: string | null;
  system_rules_json?: string | null;
  is_active_for_trading?: number | null;
  last_trained_at?: string | null;
  updated_at?: string | null;
}

export type MyAiBlockedCode = 'MY_AI_UNTRAINED' | 'MY_AI_NEEDS_CLARIFICATION' | null;

export interface MyAiReadiness {
  /** An agent row exists for this user. */
  exists: boolean;
  /** The user taught it at least one rule and the rules are not ambiguous. */
  isTrained: boolean;
  /** The last instruction was ambiguous and a clarifying question is pending. */
  needsClarification: boolean;
  clarificationQuestion: string | null;
  ambiguityCode: TrainedAIRules['ambiguityCode'];
  /** Value currently stored in `user_ai_agents.is_active_for_trading` (the user's armed switch). */
  isActiveForTrading: boolean;
  /** QA007/PT-05: same stored switch, named for what it is — an explicit user decision. */
  armedByUser: boolean;
  /** QA007/PT-05: armed AND eligible. This is the only value an executor may act on. */
  effectiveActive: boolean;
  /** The ONLY condition under which MY_AI may be selected as a trading engine. */
  readyForTrading: boolean;
  /** Reason it is not ready (null when ready). */
  blockedCode: MyAiBlockedCode;
  blockedReasonFa: string | null;
  /** The rules that were actually stored, for the structured confirmation summary. */
  rules: TrainedAIRules;
}

export const MY_AI_UNTRAINED_REASON_FA =
  'هوش مصنوعی شخصی شما هنوز آموزش ندیده است. ابتدا حداقل یک قانون یا استراتژی به آن آموزش دهید تا «آماده معامله» شود.';

export const MY_AI_NEEDS_CLARIFICATION_REASON_FA =
  'دستور جهت یا قوانین هوش مصنوعی شخصی هنوز مبهم است و نیاز به شفاف‌سازی دارد؛ تا پاسخ شما ثبت نشده، این موتور فعال نمی‌شود.';

/** Pure readiness resolution — the single invariant shared by API, engine, bot and UI. */
export function resolveMyAiReadinessFromRow(row: MyAiAgentRowLike | null | undefined): MyAiReadiness {
  const rules = parseRulesJson(row?.system_rules_json ?? null);
  const needsClarification = Boolean(rules.needsClarification);
  const hasTraining = Boolean(
    row && (row.last_trained_at || String(row.training_notes || '').trim().length > 0)
  );
  const isTrained = Boolean(row) && hasTraining && !needsClarification;

  let blockedCode: MyAiBlockedCode = null;
  let blockedReasonFa: string | null = null;
  if (!isTrained) {
    if (needsClarification) {
      blockedCode = 'MY_AI_NEEDS_CLARIFICATION';
      blockedReasonFa = rules.clarificationQuestion || MY_AI_NEEDS_CLARIFICATION_REASON_FA;
    } else {
      blockedCode = 'MY_AI_UNTRAINED';
      blockedReasonFa = MY_AI_UNTRAINED_REASON_FA;
    }
  }

  return {
    exists: Boolean(row),
    isTrained,
    needsClarification,
    clarificationQuestion: rules.clarificationQuestion || null,
    ambiguityCode: rules.ambiguityCode ?? null,
    isActiveForTrading: Boolean(row?.is_active_for_trading),
    armedByUser: Boolean(row?.is_active_for_trading),
    effectiveActive: Boolean(row?.is_active_for_trading) && isTrained,
    readyForTrading: isTrained,
    blockedCode,
    blockedReasonFa,
    rules,
  };
}

/** DB-backed readiness lookup used by routes, the engine selector and the bot executor. */
export async function resolveMyAiReadiness(
  db: D1Database,
  userId: string
): Promise<MyAiReadiness> {
  const row = await db
    .prepare(
      `SELECT id, user_id, name, training_notes, system_rules_json, is_active_for_trading, last_trained_at
       FROM user_ai_agents WHERE user_id = ? LIMIT 1`
    )
    .bind(userId)
    .first<MyAiAgentRowLike>()
    .catch(() => null);
  return resolveMyAiReadinessFromRow(row);
}

/**
 * QA007/PT-05: DISARM-ONLY repair of the armed switch.
 *
 * Writes `is_active_for_trading = 0` when the agent is armed but no longer eligible (untrained,
 * wiped by a reset, or waiting for clarification) — fail-closed. It NEVER writes 1: turning MY_AI
 * on is an explicit user action (`POST /my-ai/activate`, the engine selector or a Telegram
 * command) and no background/read path may take that decision on the user's behalf.
 *
 * Safe to call from a GET: it can only make the state safer, never trade more.
 */
export async function enforceMyAiArmedInvariant(
  db: D1Database,
  userId: string,
  readiness: MyAiReadiness
): Promise<{ disarmed: boolean; armedAfter: boolean }> {
  const armed = Boolean(readiness.isActiveForTrading);
  if (!armed || readiness.readyForTrading) return { disarmed: false, armedAfter: armed };
  await db
    .prepare(`UPDATE user_ai_agents SET is_active_for_trading = 0, updated_at = datetime('now') WHERE user_id = ?`)
    .bind(userId)
    .run()
    .catch(() => {});
  return { disarmed: true, armedAfter: false };
}

/**
 * @deprecated QA007/PT-05: kept so existing imports keep compiling, but the behaviour is now the
 * disarm-only invariant above. It must never re-arm an agent the user switched off.
 */
export async function syncMyAiActiveFlagToReadiness(
  db: D1Database,
  userId: string,
  readiness: MyAiReadiness
): Promise<boolean> {
  const { disarmed } = await enforceMyAiArmedInvariant(db, userId, readiness);
  return disarmed;
}

/** Compact, user-facing description of a blocked MY_AI selection (API + UI share it). */
export function describeMyAiBlocked(readiness: MyAiReadiness): {
  engine: 'MY_AI';
  code: Exclude<MyAiBlockedCode, null>;
  reasonFa: string;
  selectedButNotReady: true;
} | null {
  if (readiness.readyForTrading || !readiness.blockedCode) return null;
  return {
    engine: 'MY_AI',
    code: readiness.blockedCode,
    reasonFa: readiness.blockedReasonFa || MY_AI_UNTRAINED_REASON_FA,
    selectedButNotReady: true,
  };
}
