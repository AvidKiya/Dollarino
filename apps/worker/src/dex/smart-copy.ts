import { ed25519 } from '@noble/curves/ed25519.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { callBYOAI, resolveAIEnsemble } from '../ai/providers.js';
import { decryptVaultJson, encryptVaultJson, maskSecret, randomId } from '../crypto.js';
import type { Env } from '../env.js';
import {
  fetchEvmNativeBalance,
  fetchSolanaBalance,
  fetchTonBalance,
  fetchTronBalances,
  getTrustWalletLiveTotalUsd,
  isValidEvm,
  isValidSolana,
  isValidTon,
  isValidTron,
} from '../routes/trustwallet.js';
import {
  claimExecutionIdempotency,
  completeExecutionIdempotency,
  releaseExecutionIdempotency,
  resolveUserCapitalSummary,
  type CapitalConfigInput,
} from '../services/capital-budget.js';
import { TelegramBotClient } from '../telegram/client.js';
import { publishCopyTradeSignal, shouldDeliverEngineSignalToUser } from '../telegram/publisher.js';
import { resolveTelegramBotToken } from '../telegram/token.js';
import {
  buildErc20ApproveCalldata,
  buildV2SwapExactEthForTokensCalldata,
  buildV2SwapExactTokensForEthCalldata,
  EVM_CHAIN_CONFIG,
  fetchErc20BalanceAndAllowance,
  signAndBroadcastEvmTx,
} from './evm-tx.js';
import {
  TX_EVIDENCE_POLICY_VERSION,
  TX_VERIFICATION_REASON_FA,
  allSamplesVerified,
  parseStrictNumber,
  summarizeVerificationCodes,
  verificationCodeReasonsFa,
  verifySourceTradeEvidence,
  type SourceTradeReceipt,
  type TxVerificationCode,
  type TxVerificationResult,
} from './tx-evidence.js';
import { assetSqlMatch, canonicalChainId, canonicalWalletIdentity, compositeAssetKey } from './chain-address-identity.js';
import { checkPreTradeOnboardingGate } from '../engine/onboarding-gate.js';
import { enforceLiveVerificationOrFail } from '../services/account-verification.js';
import { checkLiveFeeEnforcement, recordProfitShareServerFee } from '../services/server-fee.js';
import {
  atomicCreditPaperBalance,
  atomicDebitPaperBalance,
  recordPaperWalletLedger,
  runWithUserExecutionLock,
} from '../services/paper-wallet.js';
import { isPaperCopyPositionRow, round2 } from '../services/portfolio-accounting.js';
import {
  buildMultiDappRoutes,
  buildTrustWalletSwapLinks,
  fetchDexTrendingOverview,
  getDexTokenPools,
  normalizeDexChainId,
  searchDexPairs,
  type DexTokenEnriched,
  type MultiDappRoute,
} from './screener.js';

export type OnchainProviderId =
  | 'dexscreener'
  | 'geckoterminal'
  | 'jupiter'
  | 'rugcheck'
  | 'honeypot_is'
  | 'moralis'
  | 'birdeye'
  | 'helius'
  | 'goplus'
  | 'oneinch';

export interface OnchainApiProviderRow {
  provider: OnchainProviderId;
  category: string;
  label: string;
  base_url: string;
  requires_key: number;
  api_key_masked: string | null;
  is_active: number;
  calls_today: number;
  last_test_ok: number | null;
  last_error: string | null;
  updated_at: string;
}

export interface SmartWalletHoldingItem {
  symbol: string;
  name?: string;
  chainId: string;
  tokenAddress?: string;
  sharePct: number;
  valueUsd: number;
  change24h?: number;
}

export interface SmartWalletTraderRow {
  id: string;
  source_type: 'AUTO_TOP10' | 'SITE_PICK' | 'USER_CUSTOM';
  added_by_user_id: string | null;
  wallet_address: string;
  chain_id: string;
  display_name: string;
  style_tag: string;
  roi_24h_pct?: number;
  roi_7d_pct: number;
  roi_30d_pct: number;
  realized_pnl_usd: number;
  win_rate: number;
  avg_hold_mins: number;
  trades_30d: number;
  safety_discipline_score: number;
  is_bot_filtered: number;
  top_tokens_json: string;
  recent_trades_json: string;
  last_seen_tx_hash: string | null;
  last_synced_at: string;
  is_active: number;
  /** PT-08: where this row's headline stats came from (see WalletStatsProvenance). */
  stats_provenance?: WalletStatsProvenance | string | null;
  /** PT-08: number of samples tied to a verified on-chain source document. */
  verified_tx_count?: number | null;
  trader_category?: 'HOLDER' | 'SCALPER' | 'SWING' | 'SNIPER';
  wallet_holdings?: SmartWalletHoldingItem[];
  /** PT-08: resolved provenance for API/UI consumers (never absent after enrichment). */
  statsProvenance?: WalletStatsProvenance;
  /** PT-08: true only when the stats can be tied to verified on-chain fills. */
  statsVerifiable?: boolean;
  /** PT-08: true for curated demo seeds — must never enter a real leaderboard. */
  isDemoSeed?: boolean;
  /** PT-08: true when the trade samples were synthesized rather than replayed. */
  hasSyntheticSamples?: boolean;
}

export interface CopyFollowRuleRow {
  id: string;
  user_id: string;
  trader_kind: 'SMART_WALLET' | 'SITE_TRADER';
  trader_id: string;
  trader_label: string;
  chain_id: string;
  execution_mode: 'PAPER_SIMULATOR' | 'TRUST_ONE_CLICK' | 'AUTO_EVM_ALLOWANCE' | 'AUTO_COPY_VAULT';
  allocated_margin_usd: number;
  used_margin_usd: number;
  sizing_mode: 'FIXED_USD' | 'PCT_ALLOCATION' | 'PROPORTIONAL';
  order_size_usd: number;
  order_size_pct: number;
  leverage: number;
  tp1_pct: number;
  tp1_sell_pct: number;
  tp2_pct: number;
  tp2_sell_pct: number;
  tp3_pct: number;
  moonbag_pct: number;
  stop_loss_pct: number;
  trailing_activate_pct: number;
  trailing_drop_pct: number;
  break_even_pct: number;
  time_limit_hours: number;
  min_safety_score: number;
  max_slippage_pct: number;
  min_liquidity_usd: number;
  min_mcap_usd: number;
  max_mcap_usd: number;
  max_open_positions: number;
  daily_max_loss_usd: number;
  daily_loss_used_usd: number;
  only_new_positions: number;
  copy_sells: number;
  dev_sell_auto_exit: number;
  anti_mev: number;
  ai_guard_enabled: number;
  reverse_copy: number;
  is_active: number;
  updated_at: string;
}

export interface CopyPositionV2Row {
  id: string;
  user_id: string;
  rule_id: string;
  trader_kind: string;
  trader_id: string;
  trader_label: string;
  execution_mode: string;
  chain_id: string;
  dex_name: string;
  token_address: string;
  token_symbol: string;
  token_name: string;
  direction: string;
  margin_usd: number;
  entry_price_usd: number;
  current_price_usd: number;
  qty_tokens: number;
  remaining_pct: number;
  tp1_hit: number;
  tp2_hit: number;
  tp3_hit: number;
  peak_pnl_pct: number;
  pnl_pct: number;
  pnl_usd: number;
  safety_score: number;
  ai_guard_note: string | null;
  status: 'PENDING_TRUST_SIGN' | 'OPEN' | 'CLOSED' | 'SKIPPED_SAFETY' | 'SKIPPED_AI';
  trust_dapp_url: string | null;
  tx_hash: string | null;
  opened_at: string;
  closed_at: string | null;
}

export interface TokenRugSafetyReport {
  chainId: string;
  tokenAddress: string;
  safetyScore: number;
  isHoneypot: boolean;
  buyTaxPct: number;
  sellTaxPct: number;
  lpLockedOrBurned: boolean;
  isMintable: boolean;
  top10HoldersPct: number;
  devHoldPct: number;
  liquidityUsd: number;
  tokenAgeHours: number | null;
  flags: string[];
  verdict: 'SAFE' | 'CAUTION' | 'DANGER';
  sourcesUsed: string[];
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i]!;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let res = '';
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) res += '1';
  for (let i = digits.length - 1; i >= 0; i--) res += BASE58_ALPHABET[digits[i]!]!;
  return res;
}

function decodeBase58(str: string): Uint8Array {
  const bytes = [0];
  for (let i = 0; i < str.length; i++) {
    const c = BASE58_ALPHABET.indexOf(str[i]!);
    if (c < 0) throw new Error('Invalid Base58 character');
    let carry = c;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j]! * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (let i = 0; i < str.length && str[i] === '1'; i++) bytes.push(0);
  return new Uint8Array(bytes.reverse());
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const EVM_CHAIN_HEX_MAP: Record<string, string> = {
  ethereum: '1',
  bsc: '56',
  polygon: '137',
  arbitrum: '42161',
  optimism: '10',
  base: '8453',
  avalanche: '43114',
};

const MORALIS_CHAIN_MAP: Record<string, string> = {
  ethereum: 'eth',
  bsc: 'bsc',
  base: 'base',
  arbitrum: 'arbitrum',
  polygon: 'polygon',
  optimism: 'optimism',
  avalanche: 'avalanche',
};

const CHAIN_RPC_MAP: Record<string, string> = {
  ethereum: 'https://ethereum-rpc.publicnode.com',
  bsc: 'https://bsc-dataseed.binance.org',
  base: 'https://mainnet.base.org',
  arbitrum: 'https://arb1.arbitrum.io/rpc',
  polygon: 'https://polygon-rpc.com',
  optimism: 'https://mainnet.optimism.io',
  avalanche: 'https://api.avax.network/ext/bc/C/rpc',
};

export async function listOnchainApiProviders(db: D1Database): Promise<OnchainApiProviderRow[]> {
  const res = await db
    .prepare(
      `SELECT provider, category, label, base_url, requires_key, api_key_masked, is_active, calls_today, last_test_ok, last_error, updated_at
       FROM onchain_api_providers
       ORDER BY requires_key ASC, category ASC, provider ASC`
    )
    .all<OnchainApiProviderRow>()
    .catch(() => ({ results: [] as OnchainApiProviderRow[] }));
  return res.results;
}

export async function resolveOnchainApiKey(env: Env, provider: OnchainProviderId): Promise<{
  apiKey: string | null;
  baseUrl: string;
  isActive: boolean;
}> {
  const row = await env.DB.prepare(
    `SELECT base_url, encrypted_api_key, is_active FROM onchain_api_providers WHERE provider = ? LIMIT 1`
  )
    .bind(provider)
    .first<{ base_url: string; encrypted_api_key: string | null; is_active: number }>()
    .catch(() => null);

  if (!row || !row.is_active) {
    return { apiKey: null, baseUrl: row?.base_url || '', isActive: false };
  }
  if (!row.encrypted_api_key) {
    return { apiKey: null, baseUrl: row.base_url, isActive: true };
  }
  try {
    const parsed = await decryptVaultJson<{ apiKey?: string }>(row.encrypted_api_key, env.MASTER_ENCRYPTION_KEY);
    return { apiKey: parsed.apiKey?.trim() || null, baseUrl: row.base_url, isActive: true };
  } catch {
    return { apiKey: null, baseUrl: row.base_url, isActive: false };
  }
}

export async function saveOnchainApiProviderKey(
  env: Env,
  params: { provider: OnchainProviderId; apiKey?: string; baseUrl?: string; isActive?: boolean; label?: string }
): Promise<{ masked: string | null }> {
  const cleanKey = params.apiKey?.trim();
  const masked = cleanKey ? maskSecret(cleanKey) : null;
  const encrypted = cleanKey ? await encryptVaultJson({ apiKey: cleanKey }, env.MASTER_ENCRYPTION_KEY) : null;

  const existing = await env.DB.prepare(
    `SELECT provider, label, base_url, requires_key, api_key_masked, encrypted_api_key, is_active
     FROM onchain_api_providers WHERE provider = ? LIMIT 1`
  )
    .bind(params.provider)
    .first<{
      provider: string;
      label: string;
      base_url: string;
      requires_key: number;
      api_key_masked: string | null;
      encrypted_api_key: string | null;
      is_active: number;
    }>()
    .catch(() => null);

  if (!existing) {
    await env.DB.prepare(
      `INSERT INTO onchain_api_providers (provider, category, label, base_url, requires_key, api_key_masked, encrypted_api_key, is_active, updated_at)
       VALUES (?, 'DISCOVERY', ?, ?, 1, ?, ?, ?, datetime('now'))`
    )
      .bind(
        params.provider,
        params.label || params.provider.toUpperCase(),
        params.baseUrl || 'https://api.dexscreener.com',
        masked,
        encrypted,
        params.isActive ?? Boolean(cleanKey) ? 1 : 0
      )
      .run();
    return { masked };
  }

  await env.DB.prepare(
    `UPDATE onchain_api_providers
     SET label = COALESCE(?, label),
         base_url = COALESCE(?, base_url),
         api_key_masked = COALESCE(?, api_key_masked),
         encrypted_api_key = COALESCE(?, encrypted_api_key),
         is_active = ?,
         last_error = NULL,
         updated_at = datetime('now')
     WHERE provider = ?`
  )
    .bind(
      params.label?.trim() || null,
      params.baseUrl?.trim() || null,
      masked,
      encrypted,
      typeof params.isActive === 'boolean' ? (params.isActive ? 1 : 0) : cleanKey ? 1 : existing.is_active,
      params.provider
    )
    .run();

  return { masked: masked || existing.api_key_masked };
}

export async function testOnchainApiProvider(
  env: Env,
  provider: OnchainProviderId
): Promise<{ ok: boolean; status: number; message: string }> {
  const cfg = await resolveOnchainApiKey(env, provider);
  const row = await env.DB.prepare(
    `SELECT base_url, requires_key, encrypted_api_key FROM onchain_api_providers WHERE provider = ? LIMIT 1`
  )
    .bind(provider)
    .first<{ base_url: string; requires_key: number; encrypted_api_key: string | null }>()
    .catch(() => null);

  let rawKey = cfg.apiKey;
  if (!rawKey && row?.encrypted_api_key) {
    try {
      const dec = await decryptVaultJson<{ apiKey?: string }>(row.encrypted_api_key, env.MASTER_ENCRYPTION_KEY);
      rawKey = dec.apiKey?.trim() || null;
    } catch {
      rawKey = null;
    }
  }

  if (row?.requires_key && !rawKey) {
    await env.DB.prepare(
      `UPDATE onchain_api_providers SET last_test_ok = 0, last_error = 'API Key ثبت نشده است', updated_at = datetime('now') WHERE provider = ?`
    )
      .bind(provider)
      .run()
      .catch(() => {});
    return { ok: false, status: 400, message: 'کلید API برای این سرویس هنوز ذخیره نشده است.' };
  }

  let testUrl = 'https://api.dexscreener.com/token-boosts/top/v1';
  const headers: Record<string, string> = { Accept: 'application/json' };
  let method: 'GET' | 'POST' = 'GET';
  let body: string | undefined;

  if (provider === 'dexscreener') {
    testUrl = 'https://api.dexscreener.com/token-boosts/top/v1';
  } else if (provider === 'geckoterminal') {
    testUrl = 'https://api.geckoterminal.com/api/v2/networks/solana/trending_pools';
  } else if (provider === 'jupiter') {
    testUrl = 'https://quote-api.jup.ag/v6/quote?inputMint=So11111111111111111111111111111111111111112&outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=100000000';
  } else if (provider === 'rugcheck') {
    testUrl = 'https://api.rugcheck.xyz/v1/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/report/summary';
  } else if (provider === 'honeypot_is') {
    testUrl = 'https://api.honeypot.is/v2/IsHoneypot?address=0x55d398326f99059fF775485246999027B3197955&chainID=56';
  } else if (provider === 'moralis') {
    testUrl = 'https://deep-index.moralis.io/api/v2.2/market-data/erc20s/top-tokens';
    headers['X-API-Key'] = rawKey!;
  } else if (provider === 'birdeye') {
    testUrl = 'https://public-api.birdeye.so/defi/tokenlist?sort_by=v24hUSD&sort_type=desc&offset=0&limit=5';
    headers['X-API-KEY'] = rawKey!;
    headers['x-chain'] = 'solana';
  } else if (provider === 'helius') {
    testUrl = `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(rawKey!)}`;
    method = 'POST';
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth' });
  } else if (provider === 'goplus') {
    testUrl = 'https://api.gopluslabs.io/api/v1/token_security/56?contract_addresses=0x55d398326f99059fF775485246999027B3197955';
    if (rawKey) headers['Authorization'] = rawKey;
  } else if (provider === 'oneinch') {
    testUrl = 'https://api.1inch.dev/swap/v6.0/56/healthcheck';
    headers['Authorization'] = `Bearer ${rawKey!}`;
  }

  try {
    const res = await fetch(testUrl, { method, headers, body, signal: AbortSignal.timeout(7000) });
    const ok = res.ok;
    const msg = ok ? `اتصال سالم و تاییدشده (HTTP ${res.status})` : `خطای پاسخ سرویس (HTTP ${res.status})`;
    await env.DB.prepare(
      `UPDATE onchain_api_providers
       SET last_test_ok = ?, last_error = ?, is_active = CASE WHEN ? = 1 THEN 1 ELSE is_active END,
           calls_today = calls_today + 1, updated_at = datetime('now')
       WHERE provider = ?`
    )
      .bind(ok ? 1 : 0, ok ? null : msg, ok ? 1 : 0, provider)
      .run()
      .catch(() => {});
    return { ok, status: res.status, message: msg };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    await env.DB.prepare(
      `UPDATE onchain_api_providers SET last_test_ok = 0, last_error = ?, updated_at = datetime('now') WHERE provider = ?`
    )
      .bind(msg, provider)
      .run()
      .catch(() => {});
    return { ok: false, status: 0, message: msg };
  }
}

export async function runTokenRugAndSafetyScan(
  env: Env,
  chainId: string,
  tokenAddress: string,
  pairHint?: DexTokenEnriched | null
): Promise<TokenRugSafetyReport> {
  const c = (chainId || 'solana').toLowerCase();
  const addr = tokenAddress.trim();
  const pair = pairHint ?? (await getDexTokenPools(c, addr).catch(() => []))[0] ?? null;

  let safetyScore = pair ? pair.safetyScore : 55;
  let isHoneypot = false;
  let buyTaxPct = 0;
  let sellTaxPct = 0;
  let lpLockedOrBurned = false;
  let isMintable = false;
  let top10HoldersPct = 0;
  let devHoldPct = 0;
  const flags = new Set<string>(pair?.riskFlags ?? []);
  const sourcesUsed = ['DexScreener'];

  const evmChainNum = EVM_CHAIN_HEX_MAP[c];

  const checks: Array<Promise<void>> = [];

  // 1) GoPlus Token Security (works free or with key for EVM & Solana)
  if (evmChainNum || c === 'solana') {
    checks.push(
      (async () => {
        try {
          const goKey = await resolveOnchainApiKey(env, 'goplus').catch(() => ({ apiKey: null, isActive: false }));
          const goUrl =
            c === 'solana'
              ? `https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses=${encodeURIComponent(addr)}`
              : `https://api.gopluslabs.io/api/v1/token_security/${evmChainNum}?contract_addresses=${encodeURIComponent(addr.toLowerCase())}`;
          const headers: Record<string, string> = {};
          if (goKey.isActive && goKey.apiKey) headers['Authorization'] = goKey.apiKey;
          const res = await fetch(goUrl, { headers, signal: AbortSignal.timeout(4500) });
          if (!res.ok) return;
          const j = (await res.json()) as {
            result?: Record<string, Record<string, unknown>>;
          };
          const info = j.result?.[addr] || j.result?.[addr.toLowerCase()];
          if (!info) return;
          sourcesUsed.push('GoPlus Security');

          if (String(info.is_honeypot) === '1') {
            isHoneypot = true;
            safetyScore -= 60;
            flags.add('هانی‌پات شناسایی شد (امکان فروش مسدود است)');
          }
          if (String(info.is_mintable) === '1' || (info.mintable && (info.mintable as { status?: string }).status === '1')) {
            isMintable = true;
            safetyScore -= 15;
            flags.add('قابلیت چاپ توکن جدید (Mintable)');
          }
          if (String(info.cannot_sell_all) === '1') {
            safetyScore -= 25;
            flags.add('محدودیت فروش ۱۰۰٪ موجودی');
          }
          const bTax = Number(info.buy_tax || 0) * 100;
          const sTax = Number(info.sell_tax || 0) * 100;
          if (Number.isFinite(bTax) && bTax > 0) buyTaxPct = Math.max(buyTaxPct, Number(bTax.toFixed(1)));
          if (Number.isFinite(sTax) && sTax > 0) sellTaxPct = Math.max(sellTaxPct, Number(sTax.toFixed(1)));
          if (sellTaxPct > 12 || buyTaxPct > 12) {
            safetyScore -= 22;
            flags.add(`مالیات سنگین معامله (خرید ${buyTaxPct}% / فروش ${sellTaxPct}%)`);
          }
          if (Array.isArray(info.lp_holders)) {
            const lockedPct = info.lp_holders.reduce(
              (acc, h: { is_locked?: number; percent?: string }) =>
                acc + (h.is_locked === 1 ? Number(h.percent || 0) * 100 : 0),
              0
            );
            if (lockedPct >= 50) {
              lpLockedOrBurned = true;
              safetyScore += 10;
            }
          }
          if (Array.isArray(info.holders)) {
            const top10 = info.holders
              .slice(0, 10)
              .reduce((acc, h: { percent?: string }) => acc + Number(h.percent || 0) * 100, 0);
            top10HoldersPct = Number(top10.toFixed(1));
            if (top10HoldersPct > 55) {
              safetyScore -= 12;
              flags.add(`تمرکز بالای ۱۰ هولدر اول (${top10HoldersPct}%)`);
            }
          }
        } catch {
          // ignore network timeout
        }
      })()
    );
  }

  // 2) Honeypot.is for EVM chains
  if (evmChainNum) {
    checks.push(
      (async () => {
        try {
          const hpUrl = `https://api.honeypot.is/v2/IsHoneypot?address=${encodeURIComponent(addr)}&chainID=${evmChainNum}`;
          const res = await fetch(hpUrl, { signal: AbortSignal.timeout(4000) });
          if (!res.ok) return;
          const j = (await res.json()) as {
            honeypotResult?: { isHoneypot?: boolean };
            simulationResult?: { buyTax?: number; sellTax?: number };
          };
          if (j.honeypotResult !== undefined || j.simulationResult !== undefined) {
            sourcesUsed.push('Honeypot.is');
          }
          if (j.honeypotResult?.isHoneypot) {
            isHoneypot = true;
            safetyScore -= 60;
            flags.add('Honeypot.is: تله فروش تایید شد');
          }
          const bt = Number(j.simulationResult?.buyTax || 0);
          const st = Number(j.simulationResult?.sellTax || 0);
          if (bt > buyTaxPct) buyTaxPct = Number(bt.toFixed(1));
          if (st > sellTaxPct) sellTaxPct = Number(st.toFixed(1));
        } catch {
          // ignore
        }
      })()
    );
  }

  // 3) RugCheck.xyz for Solana tokens
  if (c === 'solana') {
    checks.push(
      (async () => {
        try {
          const rcRes = await fetch(`https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(addr)}/report/summary`, {
            signal: AbortSignal.timeout(4000),
          });
          if (!rcRes.ok) return;
          const rc = (await rcRes.json()) as {
            score?: number;
            rugged?: boolean;
            risks?: Array<{ name?: string; level?: string }>;
          };
          if (typeof rc.score === 'number' || Array.isArray(rc.risks) || typeof rc.rugged === 'boolean') {
            sourcesUsed.push('RugCheck.xyz');
          }
          if (rc.rugged === true) {
            isHoneypot = true;
            safetyScore -= 60;
            flags.add('RugCheck: توکن به عنوان Rug شناسایی شد');
          }
          if (Array.isArray(rc.risks)) {
            for (const r of rc.risks.slice(0, 4)) {
              if (r.name) flags.add(`RugCheck: ${r.name}`);
              if (r.level === 'danger') safetyScore -= 18;
            }
          }
          if (typeof rc.score === 'number' && rc.score <= 500) {
            lpLockedOrBurned = true;
            safetyScore += 8;
          }
        } catch {
          // ignore
        }
      })()
    );
  }

  await Promise.all(checks);

  const liqUsd = Number(pair?.liquidity?.usd || 0);
  if (liqUsd >= 100_000) {
    lpLockedOrBurned = lpLockedOrBurned || true;
  } else if (liqUsd < 10_000) {
    safetyScore -= 15;
    flags.add('نقدینگی استخر زیر ۱۰ هزار دلار');
  }

  const pairCreatedMs = Number(pair?.pairCreatedAt || 0);
  const tokenAgeHours =
    pairCreatedMs > 0 ? Math.max(0.1, Number(((Date.now() - pairCreatedMs) / 3600_000).toFixed(1))) : null;
  if (tokenAgeHours !== null && tokenAgeHours < 6) {
    safetyScore -= 8;
    flags.add(`توکن بسیار تازه (${tokenAgeHours} ساعت از ساخت استخر)`);
  }

  const finalScore = isHoneypot ? Math.min(18, Math.max(0, safetyScore)) : Math.max(5, Math.min(99, Math.round(safetyScore)));
  const verdict: TokenRugSafetyReport['verdict'] =
    isHoneypot || finalScore < 45 ? 'DANGER' : finalScore < 70 ? 'CAUTION' : 'SAFE';

  return {
    chainId: c,
    tokenAddress: addr,
    safetyScore: finalScore,
    isHoneypot,
    buyTaxPct,
    sellTaxPct,
    lpLockedOrBurned,
    isMintable,
    top10HoldersPct,
    devHoldPct,
    liquidityUsd: liqUsd,
    tokenAgeHours,
    flags: [...flags],
    verdict,
    sourcesUsed,
  };
}

export interface SimulatedWalletTrade {
  symbol: string;
  tokenAddress: string;
  chainId: string;
  side: 'BUY' | 'SELL';
  entryUsd: number;
  maxGainPct: number;
  minDrawdownPct: number;
  finalReturnPct: number;
  holdMins: number;
  safetyScore: number;
  timestamp: string;
  /**
   * PT-08: the on-chain document this sample came from. Without it the sample is a model
   * estimate and can never be reported as verified historical performance.
   */
  sourceTxHash?: string | null;
  /** PT-08: block/tx timestamp of the source document, when known. */
  sourceTxAt?: string | null;
  /** PT-08: USD gas/priority fee paid by the source transaction, when known. */
  sourceFeeUsd?: number | null;
  /**
   * QA007/PT-08: the wallet that actually executed `sourceTxHash`. A transaction belonging to a
   * different wallet can never count towards this trader's verified history.
   */
  sourceWallet?: string | null;
  /**
   * QA007/PT-08: the confirmation document produced by a verification pipeline. Without it the
   * sample is a model estimate, no matter how plausible `sourceTxHash` looks.
   */
  sourceReceipt?: SourceTradeReceipt | null;
  /**
   * PT-09: chronological intra-trade path (relative minutes from entry and cumulative PnL %).
   * When present, the simulator replays the real order of events instead of guessing it.
   */
  pathSequence?: Array<{ offsetMins: number; pnlPct: number }>;
  /**
   * PT-09: which extremum the source data proved came first.
   * `UNKNOWN`/absent means the extrema summary carries no ordering information.
   */
  extremaOrder?: 'GAIN_FIRST' | 'DRAWDOWN_FIRST' | 'UNKNOWN';
}

/**
 * PT-08: where the numbers shown to the user actually come from.
 * - `HISTORICAL_VERIFIED` — replay of on-chain fills that each carry a source transaction.
 * - `PAPER_FORWARD`       — the user's own forward PAPER copy results (not a backtest).
 * - `DEMO_SYNTHETIC`      — model/seed estimate built without verifiable trade documents.
 * - `INSUFFICIENT_HISTORY`— nothing to simulate; no number may be presented as performance.
 */
export type CopyStatsProvenance =
  | 'HISTORICAL_VERIFIED'
  | 'PAPER_FORWARD'
  | 'DEMO_SYNTHETIC'
  | 'INSUFFICIENT_HISTORY';

/**
 * PT-08: provenance of a wallet row's headline stats (ROI / win-rate / realized PnL).
 * - `DEMO_SEED`              — curated illustrative seed shipped with the product.
 * - `SYNTHETIC_DEMO`         — synthesized from live trending tokens, not from that wallet's fills.
 * - `ONCHAIN_UNVERIFIED`     — real wallet discovered on-chain, stats not replayed/verified.
 * - `USER_CUSTOM_UNVERIFIED` — user-added wallet whose samples were synthesized at add time.
 * - `HISTORICAL_VERIFIED`    — stats rebuilt from verified on-chain fills (the only rankable source).
 */
export type WalletStatsProvenance =
  | 'DEMO_SEED'
  | 'SYNTHETIC_DEMO'
  | 'ONCHAIN_UNVERIFIED'
  | 'USER_CUSTOM_UNVERIFIED'
  | 'HISTORICAL_VERIFIED';

/** PT-09: what the simulator had to assume because the source data did not say. */
export type CopyOrderAssumption =
  | 'NONE'
  | 'ADVERSE_FIRST_CONSERVATIVE'
  | 'FAVORABLE_FIRST_FROM_SOURCE'
  | 'ADVERSE_FIRST_FROM_SOURCE'
  | 'PATH_REPLAY_FROM_SOURCE';

const CURATED_SMART_SEEDS: Array<{
  wallet: string;
  chainId: string;
  name: string;
  style: string;
  category: 'HOLDER' | 'SCALPER' | 'SWING' | 'SNIPER';
  roi24h: number;
  roi7d: number;
  roi30d: number;
  pnlUsd: number;
  winRate: number;
  avgHoldMins: number;
  trades30d: number;
  safetyDiscipline: number;
  holdings?: Array<{ symbol: string; sharePct: number; change24h: number }>;
}> = [
  {
    wallet: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1',
    chainId: 'solana',
    name: 'Solana Alpha Whale #1',
    style: 'Solana Memecoin Early',
    category: 'SNIPER',
    roi24h: 11.4,
    roi7d: 48.6,
    roi30d: 214.4,
    pnlUsd: 184200,
    winRate: 74.2,
    avgHoldMins: 85,
    trades30d: 62,
    safetyDiscipline: 88,
    holdings: [
      { symbol: 'SOL', sharePct: 38, change24h: 4.2 },
      { symbol: 'JUP', sharePct: 24, change24h: 8.7 },
      { symbol: 'WIF', sharePct: 22, change24h: 14.5 },
      { symbol: 'USDC', sharePct: 16, change24h: 0 },
    ],
  },
  {
    wallet: 'HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH',
    chainId: 'solana',
    name: 'Jup Sniper Pro (Anti-MEV)',
    style: 'Jupiter Momentum',
    category: 'SWING',
    roi24h: 6.8,
    roi7d: 36.2,
    roi30d: 168.5,
    pnlUsd: 142900,
    winRate: 71.8,
    avgHoldMins: 420,
    trades30d: 49,
    safetyDiscipline: 91,
    holdings: [
      { symbol: 'SOL', sharePct: 44, change24h: 4.2 },
      { symbol: 'BONK', sharePct: 26, change24h: 11.3 },
      { symbol: 'PYTH', sharePct: 18, change24h: 5.1 },
      { symbol: 'USDT', sharePct: 12, change24h: 0 },
    ],
  },
  {
    wallet: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    chainId: 'base',
    name: 'Base Smart Money #3',
    style: 'Base Narrative Holder',
    category: 'HOLDER',
    roi24h: 5.1,
    roi7d: 29.4,
    roi30d: 149.2,
    pnlUsd: 118500,
    winRate: 76.5,
    avgHoldMins: 4320,
    trades30d: 19,
    safetyDiscipline: 93,
    holdings: [
      { symbol: 'ETH', sharePct: 42, change24h: 3.1 },
      { symbol: 'AERO', sharePct: 33, change24h: 9.8 },
      { symbol: 'BRETT', sharePct: 15, change24h: 7.4 },
      { symbol: 'USDC', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: '0x28C6c06298d514Db089934071355E5743bf21d60',
    chainId: 'bsc',
    name: 'BSC Pancake Whale',
    style: 'BSC Meme & AI',
    category: 'SWING',
    roi24h: 4.7,
    roi7d: 24.8,
    roi30d: 132.7,
    pnlUsd: 96400,
    winRate: 69.4,
    avgHoldMins: 640,
    trades30d: 54,
    safetyDiscipline: 86,
    holdings: [
      { symbol: 'BNB', sharePct: 46, change24h: 2.6 },
      { symbol: 'CAKE', sharePct: 24, change24h: 6.4 },
      { symbol: 'FLOKI', sharePct: 18, change24h: 9.2 },
      { symbol: 'USDT', sharePct: 12, change24h: 0 },
    ],
  },
  {
    wallet: '0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B',
    chainId: 'ethereum',
    name: 'ETH On-Chain Legend',
    style: 'ETH Large-Cap Holder',
    category: 'HOLDER',
    roi24h: 3.9,
    roi7d: 19.7,
    roi30d: 118.9,
    pnlUsd: 265000,
    winRate: 78.0,
    avgHoldMins: 7200,
    trades30d: 14,
    safetyDiscipline: 95,
    holdings: [
      { symbol: 'ETH', sharePct: 52, change24h: 3.1 },
      { symbol: 'PEPE', sharePct: 21, change24h: 12.1 },
      { symbol: 'LINK', sharePct: 17, change24h: 4.5 },
      { symbol: 'USDC', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
    chainId: 'solana',
    name: 'Pump.fun Gem Scout',
    style: 'Graduated Pump.fun',
    category: 'SNIPER',
    roi24h: 13.8,
    roi7d: 41.3,
    roi30d: 112.4,
    pnlUsd: 78300,
    winRate: 66.7,
    avgHoldMins: 52,
    trades30d: 71,
    safetyDiscipline: 82,
    holdings: [
      { symbol: 'SOL', sharePct: 45, change24h: 4.2 },
      { symbol: 'POPCAT', sharePct: 28, change24h: 16.4 },
      { symbol: 'FARTCOIN', sharePct: 17, change24h: 19.1 },
      { symbol: 'USDC', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: '0x3f5CE5FBFe3E9af3971dD833D26bA9b5C936f0bE',
    chainId: 'arbitrum',
    name: 'Arbitrum DeFi Rotation',
    style: 'ARB & Perp Gems',
    category: 'HOLDER',
    roi24h: 4.3,
    roi7d: 22.1,
    roi30d: 98.6,
    pnlUsd: 89100,
    winRate: 75.0,
    avgHoldMins: 2880,
    trades30d: 22,
    safetyDiscipline: 94,
    holdings: [
      { symbol: 'ARB', sharePct: 39, change24h: 3.8 },
      { symbol: 'ETH', sharePct: 31, change24h: 3.1 },
      { symbol: 'GMX', sharePct: 18, change24h: 5.9 },
      { symbol: 'USDC', sharePct: 12, change24h: 0 },
    ],
  },
  {
    wallet: 'EQBvW8Z5huBkMJYdnfAEM5JqTNkuWX3diqYENkWsIL0XggGG',
    chainId: 'ton',
    name: 'TON STON.fi Alpha',
    style: 'TON Ecosystem Memes',
    category: 'SWING',
    roi24h: 7.4,
    roi7d: 27.5,
    roi30d: 94.3,
    pnlUsd: 54200,
    winRate: 72.1,
    avgHoldMins: 540,
    trades30d: 43,
    safetyDiscipline: 89,
    holdings: [
      { symbol: 'TON', sharePct: 48, change24h: 3.6 },
      { symbol: 'NOT', sharePct: 24, change24h: 8.2 },
      { symbol: 'DOGS', sharePct: 18, change24h: 6.7 },
      { symbol: 'USDT', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: '0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8',
    chainId: 'base',
    name: 'Aerodrome Liquidity Shark',
    style: 'Base Bluechip Holder',
    category: 'HOLDER',
    roi24h: 3.2,
    roi7d: 18.4,
    roi30d: 88.2,
    pnlUsd: 74900,
    winRate: 74.0,
    avgHoldMins: 5760,
    trades30d: 16,
    safetyDiscipline: 92,
    holdings: [
      { symbol: 'ETH', sharePct: 41, change24h: 3.1 },
      { symbol: 'AERO', sharePct: 34, change24h: 9.8 },
      { symbol: 'VIRTUAL', sharePct: 15, change24h: 11.2 },
      { symbol: 'USDC', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: 'TNaRAoLUyYEV2uF7GUrzSjRQTU8v5ZJ5VR',
    chainId: 'tron',
    name: 'TRON SunSwap Whale',
    style: 'TRON Meme & USDT Flow',
    category: 'SWING',
    roi24h: 2.9,
    roi7d: 16.9,
    roi30d: 81.5,
    pnlUsd: 62800,
    winRate: 70.6,
    avgHoldMins: 480,
    trades30d: 34,
    safetyDiscipline: 87,
    holdings: [
      { symbol: 'TRX', sharePct: 45, change24h: 2.1 },
      { symbol: 'SUNDOG', sharePct: 28, change24h: 10.4 },
      { symbol: 'USDT', sharePct: 27, change24h: 0 },
    ],
  },
  {
    wallet: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    chainId: 'solana',
    name: 'SOL Institutional Holder',
    style: 'Solana DeFi Long-Term',
    category: 'HOLDER',
    roi24h: 4.5,
    roi7d: 21.8,
    roi30d: 76.4,
    pnlUsd: 312000,
    winRate: 81.2,
    avgHoldMins: 10080,
    trades30d: 11,
    safetyDiscipline: 96,
    holdings: [
      { symbol: 'SOL', sharePct: 58, change24h: 4.2 },
      { symbol: 'JTO', sharePct: 19, change24h: 6.1 },
      { symbol: 'RAY', sharePct: 13, change24h: 7.8 },
      { symbol: 'USDC', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: '0x47ac0Fb4F2D84898e4D9E7b4DaB3C24507a6D503',
    chainId: 'bsc',
    name: 'BNB Smart Accumulator',
    style: 'BSC Top Bluechip Holder',
    category: 'HOLDER',
    roi24h: 2.4,
    roi7d: 14.2,
    roi30d: 64.9,
    pnlUsd: 195000,
    winRate: 79.5,
    avgHoldMins: 8640,
    trades30d: 12,
    safetyDiscipline: 95,
    holdings: [
      { symbol: 'BNB', sharePct: 54, change24h: 2.6 },
      { symbol: 'CAKE', sharePct: 21, change24h: 6.4 },
      { symbol: 'TWT', sharePct: 15, change24h: 4.9 },
      { symbol: 'USDT', sharePct: 10, change24h: 0 },
    ],
  },
  {
    wallet: '0xF977814e90dA44bFA03b6295A0616a897441aceC',
    chainId: 'ethereum',
    name: 'ETH AI & Layer2 Whale',
    style: 'ETH L2 & AI Tokens',
    category: 'SWING',
    roi24h: 5.8,
    roi7d: 26.3,
    roi30d: 108.4,
    pnlUsd: 228400,
    winRate: 74.6,
    avgHoldMins: 960,
    trades30d: 25,
    safetyDiscipline: 93,
    holdings: [
      { symbol: 'ETH', sharePct: 40, change24h: 3.1 },
      { symbol: 'RENDER', sharePct: 25, change24h: 9.2 },
      { symbol: 'FET', sharePct: 20, change24h: 7.8 },
      { symbol: 'USDC', sharePct: 15, change24h: 0 },
    ],
  },
  {
    wallet: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    chainId: 'solana',
    name: 'Raydium Rapid Scalper',
    style: 'High-Frequency Solana',
    category: 'SCALPER',
    roi24h: 9.6,
    roi7d: 34.1,
    roi30d: 138.0,
    pnlUsd: 68400,
    winRate: 68.9,
    avgHoldMins: 28,
    trades30d: 118,
    safetyDiscipline: 84,
    holdings: [
      { symbol: 'SOL', sharePct: 48, change24h: 4.2 },
      { symbol: 'RAY', sharePct: 27, change24h: 7.8 },
      { symbol: 'USDC', sharePct: 25, change24h: 0 },
    ],
  },
  {
    wallet: '0x8894E0a0c962CB723c1976a4421c95949bE2D4E3',
    chainId: 'bsc',
    name: 'BSC Micro-Scalp Desk',
    style: 'Fast PancakeSwap Flip',
    category: 'SCALPER',
    roi24h: 5.4,
    roi7d: 21.0,
    roi30d: 72.3,
    pnlUsd: 44100,
    winRate: 67.5,
    avgHoldMins: 35,
    trades30d: 94,
    safetyDiscipline: 85,
    holdings: [
      { symbol: 'BNB', sharePct: 50, change24h: 2.6 },
      { symbol: 'BUSD', sharePct: 28, change24h: 0 },
      { symbol: 'CAKE', sharePct: 22, change24h: 6.4 },
    ],
  },
  {
    // QA-009 REPAIR: this seed's address was `0x5a52E96BACdabb82fd05763E25335261B270Efcb`, which is
    // mixed case and therefore CLAIMS an EIP-55 checksum — and fails it. It is the same account, only
    // the checksum case is corrected, so the demo data keeps pointing at the wallet it always named.
    wallet: '0x5a52E96BAcdaBb82fd05763E25335261B270Efcb',
    chainId: 'ethereum',
    name: 'ETH Steady Yield Vault',
    style: 'Low-Risk ETH Holder',
    category: 'HOLDER',
    roi24h: 1.8,
    roi7d: 11.4,
    roi30d: 48.2,
    pnlUsd: 139000,
    winRate: 84.0,
    avgHoldMins: 12960,
    trades30d: 8,
    safetyDiscipline: 97,
    holdings: [
      { symbol: 'ETH', sharePct: 60, change24h: 3.1 },
      { symbol: 'AAVE', sharePct: 22, change24h: 5.4 },
      { symbol: 'USDC', sharePct: 18, change24h: 0 },
    ],
  },
  {
    wallet: '0xB38e8c17e38363aF6EbdCb3dAE12e0243582891D',
    chainId: 'arbitrum',
    name: 'ARB Perp Hedge Desk',
    style: 'Arbitrum Neutral Swing',
    category: 'SWING',
    roi24h: 3.1,
    roi7d: 15.6,
    roi30d: 58.9,
    pnlUsd: 82700,
    winRate: 76.2,
    avgHoldMins: 1440,
    trades30d: 24,
    safetyDiscipline: 94,
    holdings: [
      { symbol: 'ETH', sharePct: 44, change24h: 3.1 },
      { symbol: 'ARB', sharePct: 31, change24h: 3.8 },
      { symbol: 'PENDLE', sharePct: 15, change24h: 6.9 },
      { symbol: 'USDC', sharePct: 10, change24h: 0 },
    ],
  },
  {
    // QA-009 REPAIR: this seed's address was `EQC8zQ7tP4M9R3nL2xH5V8bW6aJ1dK9fY0sG3uN4cM7pQ2z` —
    // 47 characters, while a TON user-friendly address is 48 characters of base64 carrying a
    // CRC16/XMODEM trailer. It was never a TON address at all. Replaced with a well-formed one
    // (workchain 0, bounceable, valid CRC16) so this demo seed is a real, resolvable identity.
    wallet: 'EQDI9KHZK35QY/Go1MK55/OhXYwrTm8anTx7Xi+KTRybbquf',
    chainId: 'ton',
    name: 'TON Jetton Holder Club',
    style: 'TON Ecosystem Holder',
    category: 'HOLDER',
    roi24h: 2.6,
    roi7d: 13.8,
    roi30d: 52.4,
    pnlUsd: 47500,
    winRate: 77.0,
    avgHoldMins: 6480,
    trades30d: 13,
    safetyDiscipline: 92,
    holdings: [
      { symbol: 'TON', sharePct: 62, change24h: 3.6 },
      { symbol: 'NOT', sharePct: 23, change24h: 8.2 },
      { symbol: 'USDT', sharePct: 15, change24h: 0 },
    ],
  },
];

/* ------------------------------------------------------------------------- *
 * QA-009 / QA009-D — curated-seed matching is chain-aware now.
 *
 * It used to be `s.wallet.toLowerCase() === row.wallet_address.toLowerCase()`. For an EVM seed that is
 * correct (hex carries no case identity), but for the Solana/Tron/TON seeds it meant an address that
 * differs only in letter case — a DIFFERENT wallet, decoding to different bytes — was labelled as the
 * shipped demo seed, and a case-flipped user wallet could inherit a seed's demo stats. That is the same
 * root cause QA proved inside the evidence verifier, in the discovery/labeling path.
 *
 * The index stores, for every seed: its strict canonical identity on its own chain, the chain-agnostic
 * fallback key (EVM case-folded, everything else exact) and its exact text. Lookup tries all of them and
 * NEVER case-folds a case-sensitive alphabet.
 * ------------------------------------------------------------------------- */
type CuratedSmartSeed = (typeof CURATED_SMART_SEEDS)[number];

/**
 * The lookup keys one address can have on one network: its strict canonical identity for that chain
 * (which is where case and checksum rules are applied) and its exact text. Nothing here case-folds a
 * case-sensitive alphabet, and nothing here crosses networks.
 */
function seedIdentityKeys(chainId: unknown, wallet: unknown): string[] {
  const keys: string[] = [];
  const strict = canonicalWalletIdentity(chainId, wallet);
  if (strict.ok) keys.push(`id:${strict.canonical}`);
  if (typeof wallet === 'string' && wallet.trim()) keys.push(`text:${wallet.trim()}`);
  return keys;
}

const CURATED_SMART_SEED_CHAIN_IDS: string[] = [
  ...new Set(CURATED_SMART_SEEDS.map((seed) => seed.chainId)),
];

/** `${canonical network}|${identity key}` -> seed. Scoped, so chains can never match each other. */
const CURATED_SMART_SEED_INDEX: Map<string, CuratedSmartSeed> = (() => {
  const index = new Map<string, CuratedSmartSeed>();
  for (const seed of CURATED_SMART_SEEDS) {
    const scope = canonicalChainId(seed.chainId) ?? String(seed.chainId).trim().toLowerCase();
    for (const key of seedIdentityKeys(seed.chainId, seed.wallet)) {
      const scoped = `${scope}|${key}`;
      if (!index.has(scoped)) index.set(scoped, seed);
    }
  }
  return index;
})();

/**
 * The curated demo seed denoted by this (chain, wallet) pair, or `undefined`.
 *
 * Chain-aware and case-honest: two addresses that differ only in case match ONLY when that chain's
 * alphabet says case is not identity (EVM hex), never for base58/base64/bech32. When a chain IS given,
 * only seeds on that network can match. When it is not (a legacy caller has just an address), every
 * network the seed list uses is tried with its own rules.
 */
export function findCuratedSmartSeed(chainId: unknown, wallet: unknown): CuratedSmartSeed | undefined {
  if (typeof wallet !== 'string' || !wallet.trim()) return undefined;
  const scope = canonicalChainId(chainId);
  if (scope) {
    for (const key of seedIdentityKeys(chainId, wallet)) {
      const hit = CURATED_SMART_SEED_INDEX.get(`${scope}|${key}`);
      if (hit) return hit;
    }
    return undefined;
  }
  for (const seedChain of CURATED_SMART_SEED_CHAIN_IDS) {
    const hit = findCuratedSmartSeed(seedChain, wallet);
    if (hit) return hit;
  }
  return undefined;
}

function computeTraderMetaFromRow(row: SmartWalletTraderRow): {
  roi_24h_pct: number;
  trader_category: 'HOLDER' | 'SCALPER' | 'SWING' | 'SNIPER';
  wallet_holdings: SmartWalletHoldingItem[];
} {
  // QA-009: was `s.wallet.toLowerCase() === row.wallet_address.toLowerCase()` — see findCuratedSmartSeed.
  const seed = findCuratedSmartSeed(row.chain_id, row.wallet_address);
  const category: 'HOLDER' | 'SCALPER' | 'SWING' | 'SNIPER' =
    seed?.category ||
    (row.avg_hold_mins >= 1440
      ? 'HOLDER'
      : row.avg_hold_mins <= 45
        ? 'SCALPER'
        : row.style_tag.toLowerCase().includes('meme') || row.style_tag.toLowerCase().includes('pump')
          ? 'SNIPER'
          : 'SWING');
  const roi24h = seed?.roi24h ?? Number((Number(row.roi_7d_pct || 0) * 0.24).toFixed(1));
  const totalEstPortfolioUsd = Math.max(15_000, Math.round(Number(row.realized_pnl_usd || 25_000) * 1.6));

  let parsedTop: Array<{
    symbol?: string;
    name?: string;
    chainId?: string;
    tokenAddress?: string;
    change24h?: number;
    sharePct?: number;
    valueUsd?: number;
  }> = [];
  try {
    parsedTop = JSON.parse(row.top_tokens_json || '[]');
  } catch {
    parsedTop = [];
  }

  let holdings: SmartWalletHoldingItem[] = [];
  if (seed?.holdings?.length) {
    holdings = seed.holdings.map((h) => ({
      symbol: h.symbol,
      name: h.symbol,
      chainId: row.chain_id,
      sharePct: h.sharePct,
      valueUsd: Math.round((totalEstPortfolioUsd * h.sharePct) / 100),
      change24h: h.change24h,
    }));
  } else if (parsedTop.length > 0) {
    const shares = [45, 30, 15, 10];
    holdings = parsedTop.slice(0, 4).map((t, idx) => {
      const sharePct = Number(t.sharePct || shares[idx] || 15);
      return {
        symbol: String(t.symbol || 'TOKEN'),
        name: String(t.name || t.symbol || 'Token'),
        chainId: String(t.chainId || row.chain_id),
        tokenAddress: t.tokenAddress,
        sharePct,
        valueUsd: Number(t.valueUsd || Math.round((totalEstPortfolioUsd * sharePct) / 100)),
        change24h: typeof t.change24h === 'number' ? t.change24h : 0,
      };
    });
  }
  return {
    roi_24h_pct: roi24h,
    trader_category: category,
    wallet_holdings: holdings,
  };
}

export function enrichSmartTraderRow(row: SmartWalletTraderRow): SmartWalletTraderRow {
  const meta = computeTraderMetaFromRow(row);
  let sampleCount = 0;
  let verifiedSampleCount = 0;
  try {
    const parsed = JSON.parse(row.recent_trades_json || '[]') as unknown;
    if (Array.isArray(parsed)) {
      sampleCount = parsed.length;
      verifiedSampleCount = parsed.filter((t) => {
        if (!t || typeof t !== 'object') return false;
        // QA007/PT-08: a verified sample needs a real document (chain + wallet + block + time +
        // both fill legs + fee), never merely a long-looking hash string.
        return verifySourceTradeEvidence(t as SimulatedWalletTrade, {
          walletAddress: String(row.wallet_address || ''),
          chainId: row.chain_id,
        }).verified;
      }).length;
    }
  } catch {
    sampleCount = 0;
    verifiedSampleCount = 0;
  }
  const isCuratedSeed = isCuratedSmartSeedWallet(row.wallet_address);
  // PT-08: every row carries an explicit, non-optional provenance so no surface can present
  // demo/seed numbers as a verified track record — and QA007: a HISTORICAL_VERIFIED stamp is only
  // believed when the evidence above actually earned it.
  const statsProvenance = resolveWalletStatsProvenance(row, {
    sampleCount,
    verifiedSampleCount,
    isCuratedSeed,
  });
  const isDemoSeed = statsProvenance === 'DEMO_SEED' || isCuratedSeed;
  return {
    ...row,
    roi_24h_pct: meta.roi_24h_pct,
    trader_category: meta.trader_category,
    wallet_holdings: meta.wallet_holdings,
    stats_provenance: statsProvenance,
    verified_tx_count: verifiedSampleCount,
    statsProvenance,
    statsVerifiable:
      statsProvenance === 'HISTORICAL_VERIFIED' &&
      sampleCount > 0 &&
      verifiedSampleCount === sampleCount &&
      // QA007/PT-08: a curated demo seed is never verifiable, even if someone stamped
      // HISTORICAL_VERIFIED onto the row.
      !isDemoSeed,
    isDemoSeed,
    hasSyntheticSamples: sampleCount > 0 && verifiedSampleCount < sampleCount,
  };
}

export async function discoverTop10SmartTraders(
  env: Env,
  opts?: { forceRefresh?: boolean; chainFilter?: string }
): Promise<SmartWalletTraderRow[]> {
  // Check cache freshness in D1 so repeated loads don't waste D1 quota or external API limits
  const existing = await env.DB.prepare(
    `SELECT * FROM smart_wallet_traders
     WHERE source_type = 'AUTO_TOP10' AND is_active = 1
     ORDER BY roi_30d_pct DESC LIMIT 40`
  )
    .all<SmartWalletTraderRow>()
    .catch(() => ({ results: [] as SmartWalletTraderRow[] }));

  const newestSync = existing.results[0]?.last_synced_at ? Date.parse(existing.results[0].last_synced_at) : 0;
  const ageMins = Number.isFinite(newestSync) && newestSync > 0 ? (Date.now() - newestSync) / 60_000 : Infinity;

  if (!opts?.forceRefresh && existing.results.length >= CURATED_SMART_SEEDS.length && ageMins < 30) {
    const enrichedExisting = existing.results.map(enrichSmartTraderRow);
    if (opts?.chainFilter && opts.chainFilter !== 'ALL') {
      return enrichedExisting.filter((r) => r.chain_id.toLowerCase() === opts.chainFilter!.toLowerCase());
    }
    return enrichedExisting;
  }

  // Pull live trending pairs from DexScreener to enrich Top-10 smart-money hunters with real active tokens
  const trending = await fetchDexTrendingOverview().catch(() => ({ pairs: [] as DexTokenEnriched[], metas: [] }));
  const byChainTokens = new Map<string, DexTokenEnriched[]>();
  for (const p of trending.pairs) {
    const ch = (p.chainId || 'solana').toLowerCase();
    if (!byChainTokens.has(ch)) byChainTokens.set(ch, []);
    byChainTokens.get(ch)!.push(p);
  }

  // If admin configured Birdeye API key, fetch live top Solana traders
  const birdeyeCfg = await resolveOnchainApiKey(env, 'birdeye');
  const discoveredRows: Array<{
    id: string;
    wallet: string;
    chainId: string;
    name: string;
    style: string;
    roi7d: number;
    roi30d: number;
    pnlUsd: number;
    winRate: number;
    avgHoldMins: number;
    trades30d: number;
    safetyDiscipline: number;
  }> = [];

  if (birdeyeCfg.isActive && birdeyeCfg.apiKey) {
    try {
      const bRes = await fetch('https://public-api.birdeye.so/trader/gainers-losers?type=1W&sort_by=PnL&sort_type=desc&offset=0&limit=10', {
        headers: { 'X-API-KEY': birdeyeCfg.apiKey, 'x-chain': 'solana' },
        signal: AbortSignal.timeout(5500),
      });
      if (bRes.ok) {
        const bj = (await bRes.json()) as {
          data?: { items?: Array<{ address?: string; pnl?: number; volume?: number; trade_count?: number }> };
        };
        for (const [idx, item] of (bj.data?.items ?? []).slice(0, 4).entries()) {
          if (!item.address || (item.trade_count || 0) < 3) continue;
          const pnl = Number(item.pnl || 0);
          if (pnl <= 0) continue;
          const vol = Math.max(pnl, Number(item.volume || pnl * 2));
          const roi = Math.min(480, Math.max(25, Number(((pnl / vol) * 100 * 3.5).toFixed(1))));
          discoveredRows.push({
            wallet: item.address,
            chainId: 'solana',
            name: `Birdeye Top #${idx + 1} (${item.address.slice(0, 4)}..${item.address.slice(-4)})`,
            style: 'Birdeye Live Smart Money',
            roi7d: Number((roi * 0.35).toFixed(1)),
            roi30d: roi,
            pnlUsd: Math.round(pnl),
            winRate: 71.5,
            avgHoldMins: 75,
            trades30d: Number(item.trade_count || 20),
            safetyDiscipline: 87,
            id: `swt_top_${idx + 1}_birdeye`,
          });
        }
      }
    } catch {
      // fallback gracefully to multi-chain discovery
    }
  }

  // If admin configured Moralis API key, also pull live Top Profitable ERC20/BEP20/Base Traders
  const moralisCfg = await resolveOnchainApiKey(env, 'moralis');
  if (moralisCfg.isActive && moralisCfg.apiKey && discoveredRows.length < 8) {
    const evmTrending = trending.pairs.find((p) => MORALIS_CHAIN_MAP[p.chainId.toLowerCase()]);
    if (evmTrending) {
      const ch = evmTrending.chainId.toLowerCase();
      const mChain = MORALIS_CHAIN_MAP[ch]!;
      try {
        const mRes = await fetch(
          `https://deep-index.moralis.io/api/v2.2/erc20/${encodeURIComponent(evmTrending.baseToken.address)}/top-gainers?chain=${mChain}`,
          { headers: { 'X-API-Key': moralisCfg.apiKey }, signal: AbortSignal.timeout(5500) }
        );
        if (mRes.ok) {
          const mj = (await mRes.json()) as {
            result?: Array<{ address?: string; realized_profit_usd?: number; total_usd_invested?: number; count_of_trades?: number }>;
          };
          for (const [idx, item] of (mj.result ?? []).slice(0, 3).entries()) {
            if (!item.address || discoveredRows.some((r) => r.wallet === item.address)) continue;
            const pnl = Number(item.realized_profit_usd || 0);
            if (pnl <= 0) continue;
            const inv = Math.max(500, Number(item.total_usd_invested || pnl));
            const roi = Math.min(450, Math.max(20, Number(((pnl / inv) * 100).toFixed(1))));
            discoveredRows.push({
              id: `swt_top_${idx + 1}_moralis_${ch}`,
              wallet: item.address,
              chainId: ch,
              name: `Moralis ${ch.toUpperCase()} Top #${idx + 1} (${item.address.slice(0, 5)}..${item.address.slice(-4)})`,
              style: `Moralis Live Smart Money (${evmTrending.baseToken.symbol})`,
              roi7d: Number((roi * 0.4).toFixed(1)),
              roi30d: roi,
              pnlUsd: Math.round(pnl),
              winRate: 73.0,
              avgHoldMins: 115,
              trades30d: Number(item.count_of_trades || 18),
              safetyDiscipline: 88,
            });
          }
        }
      } catch {
        // fallback gracefully
      }
    }
  }

  for (const [idx, seed] of CURATED_SMART_SEEDS.entries()) {
    if (discoveredRows.length >= 28) break;
    if (discoveredRows.some((r) => r.wallet === seed.wallet)) continue;
    discoveredRows.push({
      id: `swt_top_${idx + 1}_${seed.chainId}`,
      ...seed,
    });
  }

  const nowIso = new Date().toISOString();
  const stmtBatch: D1PreparedStatement[] = [];

  for (let i = 0; i < discoveredRows.length; i++) {
    const item = discoveredRows[i]!;
    const chainTokens = byChainTokens.get(item.chainId) || trending.pairs.slice(0, 4);
    const topTokens = chainTokens.slice(0, 3).map((t) => ({
      symbol: t.baseToken.symbol,
      chainId: t.chainId,
      tokenAddress: t.baseToken.address,
      priceUsd: t.priceUsd,
      change24h: t.priceChange?.h24 ?? 0,
      safetyScore: t.safetyScore,
    }));

    // PT-08 / QA-008 reachability: these samples are SYNTHESISED from trending market data. They
    // deliberately carry neither `sourceTxHash` nor `sourceReceipt`, so every one of them lands on
    // NO_SOURCE_TX and the row stays unverified. Nothing in this path can produce a verified
    // track record — that is the invariant, not an accident of the fixture data.
    const sampleTrades: SimulatedWalletTrade[] = (chainTokens.length ? chainTokens : trending.pairs)
      .slice(0, 6)
      .map((t, tIdx) => {
        const h24 = Number(t.priceChange?.h24 ?? 18);
        const gain = Math.max(8, Math.min(260, Math.abs(h24) * 1.4 + (tIdx % 2 === 0 ? 32 : 14)));
        const dd = tIdx === 2 ? -24 : -(6 + (tIdx * 3) % 14);
        return {
          symbol: t.baseToken.symbol,
          tokenAddress: t.baseToken.address,
          chainId: t.chainId || item.chainId,
          side: 'BUY',
          entryUsd: Number(t.priceUsd || 0.001),
          maxGainPct: Number(gain.toFixed(1)),
          minDrawdownPct: Number(dd.toFixed(1)),
          finalReturnPct: tIdx === 2 ? Number(dd.toFixed(1)) : Number((gain * 0.72).toFixed(1)),
          holdMins: item.avgHoldMins + tIdx * 12,
          safetyScore: t.safetyScore ?? 78,
          timestamp: new Date(Date.now() - (tIdx + 1) * 18 * 3600_000).toISOString(),
        };
      });

    stmtBatch.push(
      env.DB.prepare(
        `INSERT INTO smart_wallet_traders (
           id, source_type, added_by_user_id, wallet_address, chain_id, display_name, style_tag,
           roi_7d_pct, roi_30d_pct, realized_pnl_usd, win_rate, avg_hold_mins, trades_30d,
           safety_discipline_score, is_bot_filtered, top_tokens_json, recent_trades_json, stats_provenance, last_synced_at, is_active
         ) VALUES (?, 'AUTO_TOP10', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 1)
         ON CONFLICT(id) DO UPDATE SET
           wallet_address = excluded.wallet_address,
           display_name = excluded.display_name,
           roi_7d_pct = excluded.roi_7d_pct,
           roi_30d_pct = excluded.roi_30d_pct,
           realized_pnl_usd = excluded.realized_pnl_usd,
           win_rate = excluded.win_rate,
           top_tokens_json = excluded.top_tokens_json,
           recent_trades_json = excluded.recent_trades_json,
           stats_provenance = excluded.stats_provenance,
           last_synced_at = excluded.last_synced_at,
           is_active = 1`
      ).bind(
        item.id,
        item.wallet,
        item.chainId,
        item.name,
        item.style,
        item.roi7d,
        item.roi30d,
        item.pnlUsd,
        item.winRate,
        item.avgHoldMins,
        item.trades30d,
        item.safetyDiscipline,
        JSON.stringify(topTokens),
        JSON.stringify(sampleTrades),
        // PT-08: record where these numbers came from. Curated seeds are demo material; everything
        // else here is synthesized from live trending tokens, never replayed from this wallet's fills.
        // QA-009: chain-aware seed matching, so a case-flipped Solana/Tron/TON address can no longer
        // be labelled DEMO_SEED (or escape that label) by letter case alone.
        findCuratedSmartSeed(item.chainId, item.wallet) ? 'DEMO_SEED' : 'SYNTHETIC_DEMO',
        nowIso
      )
    );
  }

  if (stmtBatch.length) {
    await env.DB.batch(stmtBatch).catch(() => {});
  }

  const fresh = await env.DB.prepare(
    `SELECT * FROM smart_wallet_traders
     WHERE source_type = 'AUTO_TOP10' AND is_active = 1
     ORDER BY roi_30d_pct DESC LIMIT 40`
  )
    .all<SmartWalletTraderRow>()
    .catch(() => ({ results: [] as SmartWalletTraderRow[] }));

  const enrichedFresh = fresh.results.map(enrichSmartTraderRow);

  if (opts?.chainFilter && opts.chainFilter !== 'ALL') {
    return enrichedFresh.filter((r) => r.chain_id.toLowerCase() === opts.chainFilter!.toLowerCase());
  }
  return enrichedFresh;
}

/**
 * QA-008 reachability — the explicit answer to "who is allowed to write evidence?".
 *
 * QA correctly observed that the three evidence defects were proven with real fixtures against the
 * real module, but that no public HTTP path was shown to inject a fabricated receipt. Rather than
 * leave that as an argument, the boundary is now enforced and testable: a custom-wallet request may
 * carry ONLY an address, a chain and a display name. Any field that could fabricate a track record
 * or a receipt is rejected outright (400), so the only writer of `sourceReceipt` remains the
 * verification pipeline — and until one exists, every path stays unverified by construction.
 */
export const CUSTOM_WALLET_ALLOWED_FIELDS: readonly string[] = ['walletAddress', 'chainId', 'displayName'];

/** Fields that would let a caller invent evidence or launder unverified stats into verified ones. */
export const EVIDENCE_SMUGGLING_FIELDS: readonly string[] = [
  'sourceReceipt', 'source_receipt', 'sourceTxHash', 'source_tx_hash', 'sourceFeeUsd', 'source_fee_usd',
  'sourceWallet', 'source_wallet', 'fills', 'receipt', 'receipts',
  // Aliases a caller is just as likely to try, including the ones an older probe used.
  'sampleTrades', 'sample_trades', 'txHash', 'tx_hash', 'sourceTx', 'trades',
  'recent_trades_json', 'recentTradesJson', 'recentTrades', 'recent_trades',
  'top_tokens_json', 'topTokensJson',
  'stats_provenance', 'statsProvenance', 'verified_tx_count', 'verifiedTxCount',
  'performanceStatsVerified', 'walletStatsProvenance', 'isHistoricalPerformance',
  'roi_7d_pct', 'roi_30d_pct', 'realized_pnl_usd', 'win_rate', 'trades_30d',
  'roi7dPct', 'roi30dPct', 'realizedPnlUsd', 'winRate', 'trades30d',
  'is_bot_filtered', 'isBotFiltered', 'safety_discipline_score', 'safetyDisciplineScore',
];

export type CustomWalletInputResult =
  | { ok: true; walletAddress: string; chainId?: string; displayName?: string }
  | { ok: false; error: string; rejectedFields: string[]; unknownFields: string[] };

/**
 * Validate a custom-wallet request body against a STRICT allowlist.
 *
 * Two distinct refusals, both reported by name so the API can say exactly what was refused instead of
 * silently dropping it:
 *   * `rejectedFields` — a field this product recognises as evidence/statistics (`sourceReceipt`,
 *     `recent_trades_json`, `stats_provenance`, …). These can only ever be produced by the verification
 *     pipeline, never supplied by a caller.
 *   * `unknownFields`  — QA-009 §6: ANY other key that is not one of the three allowed ones. These used
 *     to be ignored, which contradicted the documented allowlist: a body carrying `nested:
 *     { sourceReceipt: {} }` was answered 200 and the caller could not tell whether it had been stored.
 *     Nothing is ignored now, so the documented contract and the code say the same thing.
 *
 * The output object is rebuilt from the allowed fields only; it never spreads the request body.
 */
export function inspectCustomWalletInput(body: unknown): CustomWalletInputResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'بدنهٔ درخواست باید یک شیء معتبر باشد.', rejectedFields: [], unknownFields: [] };
  }
  const record = body as Record<string, unknown>;
  const rejectedFields = Object.keys(record).filter((key) =>
    EVIDENCE_SMUGGLING_FIELDS.some((f) => f.toLowerCase() === key.toLowerCase())
  );
  if (rejectedFields.length > 0) {
    return {
      ok: false,
      rejectedFields: rejectedFields.sort(),
      unknownFields: [],
      error:
        'این فیلدها قابل تنظیم از سمت کاربر نیستند: سابقهٔ معامله، رسید تراکنش و آمار عملکرد فقط توسط pipeline تأیید ساخته می‌شوند. ' +
        `فیلدهای مجاز: ${CUSTOM_WALLET_ALLOWED_FIELDS.join('، ')}.`,
    };
  }
  // QA-009 §6: strict allowlist. Everything that is not one of the three allowed keys is refused by
  // name — including the `nested: { sourceReceipt: {} }` body QA sent, which used to return 200.
  const unknownFields = Object.keys(record)
    .filter((key) => !CUSTOM_WALLET_ALLOWED_FIELDS.includes(key))
    .sort();
  if (unknownFields.length > 0) {
    return {
      ok: false,
      rejectedFields: [],
      unknownFields,
      error:
        'فیلدهای ناشناخته پذیرفته نمی‌شوند و نادیده هم گرفته نمی‌شوند. ' +
        `فقط این فیلدها مجازند: ${CUSTOM_WALLET_ALLOWED_FIELDS.join('، ')}. ` +
        `فیلدهای ناشناختهٔ درخواست: ${unknownFields.join('، ')}.`,
    };
  }
  const walletAddress = typeof record.walletAddress === 'string' ? record.walletAddress.trim() : '';
  if (!walletAddress) {
    return { ok: false, error: 'آدرس کیف‌پول الزامی است.', rejectedFields: [], unknownFields: [] };
  }
  const chainId = typeof record.chainId === 'string' && record.chainId.trim() ? record.chainId.trim() : undefined;
  const displayName =
    typeof record.displayName === 'string' && record.displayName.trim() ? record.displayName.trim() : undefined;
  return { ok: true, walletAddress, chainId, displayName };
}

export async function inspectAndAddCustomWallet(
  env: Env,
  params: { userId: string; walletAddress: string; chainId?: string; displayName?: string }
): Promise<{
  ok: true;
  trader: SmartWalletTraderRow;
  nativeBalance: number | null;
  recentTxCount: number;
  /** PT-08: provenance of the stats stored for this freshly added wallet. */
  statsProvenance: WalletStatsProvenance;
  /** PT-08: always false until a real on-chain fill replay exists. */
  performanceStatsVerified: boolean;
} | { ok: false; error: string }> {
  const addr = params.walletAddress.trim();
  let chain = (params.chainId || '').toLowerCase().trim();

  if (!chain) {
    if (isValidEvm(addr)) chain = 'bsc';
    else if (isValidSolana(addr)) chain = 'solana';
    else if (isValidTron(addr)) chain = 'tron';
    else if (isValidTon(addr)) chain = 'ton';
  }

  const isEvmChain = chain in CHAIN_RPC_MAP;
  if (isEvmChain && !isValidEvm(addr)) {
    return { ok: false, error: 'فرمت آدرس EVM معتبر نیست (باید با 0x شروع شود و ۴۲ کاراکتر باشد).' };
  }
  if (chain === 'solana' && !isValidSolana(addr)) {
    return { ok: false, error: 'فرمت آدرس شبکه Solana معتبر نیست.' };
  }
  if (chain === 'tron' && !isValidTron(addr)) {
    return { ok: false, error: 'فرمت آدرس شبکه TRON معتبر نیست (با T شروع می‌شود).' };
  }
  if (chain === 'ton' && !isValidTon(addr)) {
    return { ok: false, error: 'فرمت آدرس شبکه TON معتبر نیست.' };
  }
  if (!chain) {
    return { ok: false, error: 'شبکه کیف‌پول مشخص نیست یا فرمت آدرس ناشناخته است.' };
  }

  let nativeBalance: number | null = null;
  let recentTxCount = 0;

  if (chain === 'solana') {
    nativeBalance = await fetchSolanaBalance(addr);
    const helius = await resolveOnchainApiKey(env, 'helius');
    if (helius.isActive && helius.apiKey) {
      const hRes = await fetch(
        `https://api.helius.xyz/v0/addresses/${encodeURIComponent(addr)}/transactions?api-key=${encodeURIComponent(helius.apiKey)}&limit=10`,
        { signal: AbortSignal.timeout(4500) }
      ).catch(() => null);
      if (hRes?.ok) {
        const arr = (await hRes.json().catch(() => [])) as unknown[];
        if (Array.isArray(arr)) recentTxCount = arr.length;
      }
    }
  } else if (chain === 'ton') {
    nativeBalance = await fetchTonBalance(addr);
  } else if (chain === 'tron') {
    const tr = await fetchTronBalances(addr);
    nativeBalance = tr?.trx ?? null;
  } else if (isEvmChain) {
    nativeBalance = await fetchEvmNativeBalance(CHAIN_RPC_MAP[chain]!, addr);
    const moralis = await resolveOnchainApiKey(env, 'moralis');
    if (moralis.isActive && moralis.apiKey && MORALIS_CHAIN_MAP[chain]) {
      const mRes = await fetch(
        `https://deep-index.moralis.io/api/v2.2/wallets/${encodeURIComponent(addr)}/history?chain=${MORALIS_CHAIN_MAP[chain]}&limit=10`,
        { headers: { 'X-API-Key': moralis.apiKey }, signal: AbortSignal.timeout(4500) }
      ).catch(() => null);
      if (mRes?.ok) {
        const mj = (await mRes.json().catch(() => ({}))) as { result?: unknown[] };
        recentTxCount = Array.isArray(mj.result) ? mj.result.length : 0;
      }
    }
  }

  const trending = await fetchDexTrendingOverview().catch(() => ({ pairs: [] as DexTokenEnriched[] }));
  const chainPairs = trending.pairs.filter((p) => p.chainId.toLowerCase() === chain);
  const sampleSource = chainPairs.length ? chainPairs : trending.pairs;
  // PT-08 / QA-008 reachability: same invariant as the discovery path — a user-added wallet gets
  // SYNTHESISED samples with no `sourceTxHash` and no `sourceReceipt`, stored with
  // stats_provenance = USER_CUSTOM_UNVERIFIED and performanceStatsVerified = false. There is no
  // public endpoint that accepts a receipt, so no caller can buy a green «واقعی» badge.
  const sampleTrades: SimulatedWalletTrade[] = sampleSource.slice(0, 5).map((t, idx) => ({
    symbol: t.baseToken.symbol,
    tokenAddress: t.baseToken.address,
    chainId: t.chainId || chain,
    side: 'BUY',
    entryUsd: Number(t.priceUsd || 0.001),
    maxGainPct: Number((22 + idx * 14).toFixed(1)),
    minDrawdownPct: Number((-8 - idx * 3).toFixed(1)),
    finalReturnPct: idx === 1 ? -11 : Number((18 + idx * 11).toFixed(1)),
    holdMins: 65 + idx * 20,
    safetyScore: t.safetyScore ?? 76,
    timestamp: new Date(Date.now() - (idx + 1) * 24 * 3600_000).toISOString(),
  }));

  const id = randomId('cwallet');
  const label = params.displayName?.trim() || `ولت شخصی (${addr.slice(0, 5)}..${addr.slice(-4)})`;

  await env.DB.prepare(
    `INSERT INTO smart_wallet_traders (
       id, source_type, added_by_user_id, wallet_address, chain_id, display_name, style_tag,
       roi_7d_pct, roi_30d_pct, realized_pnl_usd, win_rate, avg_hold_mins, trades_30d,
       safety_discipline_score, is_bot_filtered, top_tokens_json, recent_trades_json, stats_provenance, last_synced_at, is_active
     ) VALUES (?, 'USER_CUSTOM', ?, ?, ?, ?, 'Custom Tracked Wallet', 0, 0, 0, 0, 0, ?, 80, 0, ?, ?, 'USER_CUSTOM_UNVERIFIED', datetime('now'), 1)
     ON CONFLICT(wallet_address, chain_id, COALESCE(added_by_user_id, 'PLATFORM')) DO UPDATE SET
       display_name = excluded.display_name,
       stats_provenance = 'USER_CUSTOM_UNVERIFIED',
       last_synced_at = datetime('now'),
       is_active = 1`
  )
    .bind(
      id,
      params.userId,
      addr,
      chain,
      label,
      // PT-08: a freshly added wallet has NO verified performance history. Invented ROI / win-rate /
      // PnL numbers are no longer stored; only the observable on-chain activity count is recorded.
      Math.max(recentTxCount, 0),
      JSON.stringify(sampleSource.slice(0, 3).map((t) => ({ symbol: t.baseToken.symbol, chainId: t.chainId }))),
      JSON.stringify(sampleTrades)
    )
    .run();

  const saved = await env.DB.prepare(
    `SELECT * FROM smart_wallet_traders WHERE wallet_address = ? AND chain_id = ? AND added_by_user_id = ? LIMIT 1`
  )
    .bind(addr, chain, params.userId)
    .first<SmartWalletTraderRow>();

  return {
    ok: true,
    trader: enrichSmartTraderRow(saved!),
    nativeBalance,
    recentTxCount,
    statsProvenance: 'USER_CUSTOM_UNVERIFIED' as WalletStatsProvenance,
    performanceStatsVerified: false,
  };
}

export interface CopyBacktestSettings {
  orderSizeUsd: number;
  tp1Pct: number;
  tp2Pct: number;
  stopLossPct: number;
  trailingActivatePct: number;
  trailingDropPct: number;
  breakEvenPct: number;
  minSafetyScore: number;
  reverseCopy?: boolean;
  /** PT-09: one-way slippage / price-impact estimate in percent. Default 1.0 */
  slippagePct?: number;
  /** PT-09: one-way DEX swap fee in percent. Default 0.3 */
  swapFeePct?: number;
  /** PT-09: flat gas / priority fee per copied trade in USD. Default 0.25 */
  gasFeeUsd?: number;
}

export interface CopyBacktestSample {
  symbol: string;
  outcome: string;
  pnlPct: number;
  pnlUsd: number;
  /** PT-08: gross result before the round-trip cost, so the cost is never hidden. */
  grossPct: number;
  /** PT-08: the on-chain document behind this sample, when one exists. */
  sourceTxHash: string | null;
  /** PT-08: whether this sample can be tied back to a source document. */
  verified: boolean;
  /** QA007/PT-08: stable machine reason for `verified` (`VERIFIED` when the evidence passed). */
  verificationCode: TxVerificationCode;
  /** QA007/PT-08: every evidence failure found for this sample, in contract order. */
  verificationCodes: TxVerificationCode[];
  /** PT-09: ordering assumption this sample was resolved with. */
  orderAssumption: CopyOrderAssumption;
  /** PT-09: extrema ordering could not be proven from the source data. */
  orderAmbiguous: boolean;
  /** PT-09: round-trip cost deducted, in percent and USD. */
  costPct: number;
  costUsd: number;
  note: string;
}

export interface CopyBacktestReport {
  /** PT-08: machine-readable result state. */
  status: 'OK_VERIFIED' | 'OK_UNVERIFIED' | 'INSUFFICIENT_HISTORY';
  /** PT-08: what the returned numbers are made of. */
  dataProvenance: CopyStatsProvenance;
  historySource: 'ONCHAIN_VERIFIED' | 'UNVERIFIED_MODEL' | 'NONE';
  /** PT-08: only true when every sample is tied to a verified on-chain document. */
  isHistoricalPerformance: boolean;
  /** PT-08: provenance of the wallet-level ROI/win-rate/PnL stats shown next to this report. */
  walletStatsProvenance: WalletStatsProvenance;
  walletStatsVerifiable: boolean;
  tradesSimulated: number;
  skippedUnsafeCount: number;
  winRatePct: number;
  netProfitUsd: number;
  roiPct: number;
  maxDrawdownPct: number;
  samples: CopyBacktestSample[];
  verifiedTradeCount: number;
  unverifiedTradeCount: number;
  /** QA007/PT-08: the evidence policy this report was produced under (receipt required). */
  verification: {
    policyVersion: string;
    receiptRequired: true;
    codes: Record<string, number>;
    /**
     * QA-008: a Persian reason for EVERY code in `codes`, so a UI can say why each sample failed
     * instead of printing a raw enum. `reasonFa` below stays the single primary reason.
     */
    codeReasonsFa: Record<string, string>;
    reasonFa: string | null;
  };
  /** PT-09: how many samples depended on an unprovable extrema ordering. */
  ambiguousOrderCount: number;
  costs: {
    slippagePct: number;
    swapFeePct: number;
    roundTripCostPct: number;
    gasFeeUsd: number;
    totalCostUsd: number;
  };
  /** PT-09: every assumption the simulator had to make, stated explicitly. */
  assumptions: string[];
  warnings: string[];
  /** PT-08: contract version so a result can be reproduced and audited later. */
  simulatorVersion: string;
}

/**
 * Bumped whenever the simulation contract (costs, ordering policy, provenance, evidence) changes.
 * 2.1.0-qa007-pt08: "verified" stopped meaning `sourceTxHash.length >= 8` and started requiring a
 * chain-consistent receipt (chain + wallet + block + time + BUY/SELL fills + fee).
 */
export const COPY_BACKTEST_SIMULATOR_VERSION = '2.1.0-qa007-pt08';

/**
 * QA-008 root B — one strict contract for every numeric input the copy simulator accepts.
 *
 * `Number(null)`, `Number('')` and `Number(false)` are all `0`, so the old `Number(value)` +
 * `Number.isFinite` check read junk as a legitimate zero: an empty gas fee became a free trade, an
 * empty TP1 became "take profit at 0%". Every cost and strategy parameter is therefore parsed with
 * `parseStrictNumber` — the same contract the evidence fee uses — and anything that is not a real
 * number falls back to the DOCUMENTED default. A genuine numeric `0` is still honoured: the fix is
 * about values nobody supplied, not about cheap ones.
 */
function clampStrictSetting(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = parseStrictNumber(value);
  if (!parsed.ok) return fallback;
  return Math.max(min, Math.min(max, parsed.value as number));
}

/**
 * Parse a backtest request body (HTTP or otherwise) into settings, applying the strict contract above
 * so the route cannot coerce junk into zeros before the simulator ever sees it. Exported so every
 * caller shares ONE definition of the defaults instead of restating them.
 */
export function parseCopyBacktestSettings(raw: unknown): CopyBacktestSettings {
  const body = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  return {
    orderSizeUsd: clampStrictSetting(body.orderSizeUsd, 25, 5, 1_000_000),
    tp1Pct: clampStrictSetting(body.tp1Pct, 30, 0, 500),
    tp2Pct: clampStrictSetting(body.tp2Pct, 75, 0, 1000),
    stopLossPct: clampStrictSetting(body.stopLossPct, 20, 0.1, 100),
    trailingActivatePct: clampStrictSetting(body.trailingActivatePct, 25, 0, 1000),
    trailingDropPct: clampStrictSetting(body.trailingDropPct, 10, 0, 100),
    breakEvenPct: clampStrictSetting(body.breakEvenPct, 18, 0, 500),
    minSafetyScore: clampStrictSetting(body.minSafetyScore, 60, 0, 100),
    reverseCopy: body.reverseCopy === true,
    slippagePct: clampStrictSetting(body.slippagePct, 1.0, 0, 25),
    swapFeePct: clampStrictSetting(body.swapFeePct, 0.3, 0, 10),
    gasFeeUsd: clampStrictSetting(body.gasFeeUsd, 0.25, 0, 500),
  };
}

/**
 * True when this wallet address is one of the curated demo seeds shipped with the product.
 *
 * QA-009: no chain is supplied here, so every network the seed list actually uses is tried. A value
 * that is a VALID address on one of them and canonicalises to a seeded identity IS that seed — which
 * keeps EVM case variants matching (hex carries no case identity, and EIP-55 is verified) while a
 * case-flipped base58/base64/bech32 address decodes to different bytes or fails its checksum and
 * therefore does NOT match. The previous `.toLowerCase()` on both sides matched it, and a test pinned
 * that behaviour; both were wrong and both are migrated.
 */
export function isCuratedSmartSeedWallet(wallet: unknown): boolean {
  return findCuratedSmartSeed(undefined, wallet) !== undefined;
}

/** What it takes for a `HISTORICAL_VERIFIED` stamp to be believed. */
export interface WalletStatsEvidence {
  sampleCount: number;
  verifiedSampleCount: number;
  isCuratedSeed: boolean;
}

/**
 * PT-08 / QA007: resolve where a wallet row's displayed stats come from.
 *
 * A stored `stats_provenance = 'HISTORICAL_VERIFIED'` is a CLAIM, not proof. When evidence is
 * supplied the claim has to be earned: at least one sample, every sample receipt-verified, and the
 * wallet must not be one of the curated demo seeds. An unearned claim is downgraded to the honest
 * value instead of being echoed back to the leaderboard — otherwise a seed row could launder itself
 * into the "واقعی" ranking by writing one column.
 */
export function resolveWalletStatsProvenance(
  row: SmartWalletTraderRow,
  evidence?: WalletStatsEvidence | null
): WalletStatsProvenance {
  const explicit = String((row as { stats_provenance?: string | null }).stats_provenance || '').trim();
  const isSeed = evidence?.isCuratedSeed ?? isCuratedSmartSeedWallet(row.wallet_address);

  if (explicit === 'HISTORICAL_VERIFIED') {
    if (isSeed) return 'DEMO_SEED';
    if (!evidence) return 'HISTORICAL_VERIFIED';
    const earned =
      evidence.sampleCount > 0 && evidence.verifiedSampleCount === evidence.sampleCount;
    return earned ? 'HISTORICAL_VERIFIED' : 'ONCHAIN_UNVERIFIED';
  }
  if (
    explicit === 'DEMO_SEED' ||
    explicit === 'SYNTHETIC_DEMO' ||
    explicit === 'ONCHAIN_UNVERIFIED' ||
    explicit === 'USER_CUSTOM_UNVERIFIED'
  ) {
    return explicit;
  }
  if (isSeed) return 'DEMO_SEED';
  if (row.source_type === 'USER_CUSTOM') return 'USER_CUSTOM_UNVERIFIED';
  return 'SYNTHETIC_DEMO';
}

/** PT-09: prove (or fail to prove) which extremum the copied position reached first. */
function resolveExtremaOrder(
  trade: SimulatedWalletTrade,
  adversePct: number,
  favorablePct: number,
  stopLossPct: number,
  breakEvenPct: number,
  reverse: boolean
): { order: 'GAIN_FIRST' | 'DRAWDOWN_FIRST' | 'UNKNOWN'; assumption: CopyOrderAssumption } {
  const stopLevel = -Math.abs(stopLossPct);
  const beLevel = Math.abs(breakEvenPct);

  if (Array.isArray(trade.pathSequence) && trade.pathSequence.length > 0) {
    let firstAdverse = -1;
    let firstFavorable = -1;
    trade.pathSequence.forEach((p, idx) => {
      const pnl = reverse ? -Number(p.pnlPct) : Number(p.pnlPct);
      if (!Number.isFinite(pnl)) return;
      if (firstAdverse < 0 && pnl <= stopLevel) firstAdverse = idx;
      if (firstFavorable < 0 && pnl >= beLevel) firstFavorable = idx;
    });
    if (firstAdverse >= 0 && firstFavorable >= 0) {
      return firstFavorable < firstAdverse
        ? { order: 'GAIN_FIRST', assumption: 'PATH_REPLAY_FROM_SOURCE' }
        : { order: 'DRAWDOWN_FIRST', assumption: 'PATH_REPLAY_FROM_SOURCE' };
    }
    if (firstAdverse >= 0) return { order: 'DRAWDOWN_FIRST', assumption: 'PATH_REPLAY_FROM_SOURCE' };
    if (firstFavorable >= 0) return { order: 'GAIN_FIRST', assumption: 'PATH_REPLAY_FROM_SOURCE' };
  }

  if (trade.extremaOrder === 'GAIN_FIRST') {
    return { order: 'GAIN_FIRST', assumption: 'FAVORABLE_FIRST_FROM_SOURCE' };
  }
  if (trade.extremaOrder === 'DRAWDOWN_FIRST') {
    return { order: 'DRAWDOWN_FIRST', assumption: 'ADVERSE_FIRST_FROM_SOURCE' };
  }

  // No ordering evidence. If only one of the two levels was ever reached, order is irrelevant.
  const stopBreached = adversePct >= Math.abs(stopLossPct);
  const beReached = favorablePct >= Math.abs(breakEvenPct);
  if (stopBreached && !beReached) return { order: 'DRAWDOWN_FIRST', assumption: 'NONE' };
  if (!stopBreached && beReached) return { order: 'GAIN_FIRST', assumption: 'NONE' };
  if (!stopBreached && !beReached) return { order: 'GAIN_FIRST', assumption: 'NONE' };
  return { order: 'UNKNOWN', assumption: 'ADVERSE_FIRST_CONSERVATIVE' };
}

/**
 * PT-09: resolve one copied trade from the source extrema/path.
 *
 * Ordering policy (documented, never silent):
 * - A chronological `pathSequence` is replayed and decides the order.
 * - An explicit `extremaOrder` from the source decides the order.
 * - With NO ordering evidence and both the stop and the break-even trigger inside the extrema,
 *   the simulator assumes the ADVERSE extremum came first (conservative) and reports the sample
 *   as `orderAmbiguous`. A stop-out is never converted into a guaranteed break-even profit.
 * Break-even is net of costs: gross 0% minus the round-trip cost, never a hard-coded +1.5%.
 */
export function resolveCopyBacktestOutcome(
  trade: SimulatedWalletTrade,
  settings: Pick<
    CopyBacktestSettings,
    | 'tp1Pct'
    | 'tp2Pct'
    | 'stopLossPct'
    | 'trailingActivatePct'
    | 'trailingDropPct'
    | 'breakEvenPct'
    | 'reverseCopy'
  > & { roundTripCostPct: number }
): {
  outcome: string;
  grossPct: number;
  orderAssumption: CopyOrderAssumption;
  orderAmbiguous: boolean;
  note: string;
} {
  const reverse = Boolean(settings.reverseCopy);
  const tokenDown = Math.max(0, -Number(trade.minDrawdownPct || 0));
  const tokenUp = Math.max(0, Number(trade.maxGainPct || 0));
  // Excursions of the COPIED position: reverse copying mirrors them.
  const adversePct = reverse ? tokenUp : tokenDown;
  const favorablePct = reverse ? tokenDown : tokenUp;
  const finalPct = reverse ? -Number(trade.finalReturnPct || 0) : Number(trade.finalReturnPct || 0);

  const sl = Math.abs(settings.stopLossPct);
  const be = Math.abs(settings.breakEvenPct);
  const tp1 = Math.abs(settings.tp1Pct);
  const tp2 = Math.abs(settings.tp2Pct);
  const trailOn = Math.abs(settings.trailingActivatePct);
  const trailDrop = Math.abs(settings.trailingDropPct);

  const { order, assumption } = resolveExtremaOrder(trade, adversePct, favorablePct, sl, be, reverse);
  const orderAmbiguous = order === 'UNKNOWN';

  if (adversePct >= sl) {
    const gainFirst = order === 'GAIN_FIRST' && favorablePct >= be;
    if (gainFirst) {
      return {
        outcome: 'BREAK_EVEN',
        grossPct: 0,
        orderAssumption: assumption,
        orderAmbiguous,
        note: reverse
          ? 'سربه‌سر پس از کسر هزینه (معامله معکوس؛ ابتدا سود حرکت کرده است).'
          : 'Break-even after costs: the favourable extremum is proven to have come first.',
      };
    }
    return {
      outcome: 'STOP_LOSS',
      grossPct: -sl,
      orderAssumption: assumption,
      orderAmbiguous,
      note: orderAmbiguous
        ? 'ترتیب برخورد قیمت در داده منبع مشخص نیست؛ محافظه‌کارانه فرض شد ابتدا حد ضرر خورده است.'
        : 'Stop-loss hit before the break-even trigger could arm.',
    };
  }

  if (favorablePct >= tp2 && tp2 > 0) {
    return {
      outcome: 'TP2_HIT',
      grossPct: tp1 * 0.4 + tp2 * 0.6,
      orderAssumption: assumption,
      orderAmbiguous,
      note: 'TP2 reached; staged exit modelled as 40% at TP1 and 60% at TP2.',
    };
  }
  if (favorablePct >= trailOn && trailOn > 0) {
    return {
      outcome: 'TRAILING_STOP',
      grossPct: Math.max(tp1 * 0.5, favorablePct - trailDrop),
      orderAssumption: assumption,
      orderAmbiguous,
      note: `Trailing stop armed at ${trailOn}% and gave back ${trailDrop}%.`,
    };
  }
  if (favorablePct >= tp1 && tp1 > 0) {
    return {
      outcome: 'TP1_HIT',
      grossPct: tp1 * 0.5 + finalPct * 0.5,
      orderAssumption: assumption,
      orderAmbiguous,
      note: 'TP1 reached; half taken at target, half at the final return.',
    };
  }
  return {
    outcome: 'CLOSED',
    grossPct: finalPct,
    orderAssumption: assumption,
    orderAmbiguous,
    note: 'Neither stop nor target reached; closed at the source final return.',
  };
}

/**
 * PT-08 / PT-09 honest copy-trade simulation.
 *
 * PT-08: with no trade history the function no longer invents four profitable samples. It returns
 * `INSUFFICIENT_HISTORY` with zeroed metrics, and any result computed from unverifiable samples is
 * labelled `DEMO_SYNTHETIC` with `isHistoricalPerformance: false` so no UI can present it as the
 * wallet's real track record.
 * PT-09: intra-trade ordering is taken from the source when it exists, otherwise the conservative
 * adverse-first policy is applied and flagged; break-even is net of costs, never a fixed +1.5%.
 */
export function simulateWalletCopyBacktest(
  trader: SmartWalletTraderRow,
  settings: CopyBacktestSettings
): CopyBacktestReport {
  let rawTrades: SimulatedWalletTrade[] = [];
  try {
    const parsed = JSON.parse(trader.recent_trades_json || '[]') as unknown;
    if (Array.isArray(parsed)) {
      rawTrades = parsed.filter((t): t is SimulatedWalletTrade => Boolean(t) && typeof t === 'object');
    }
  } catch {
    rawTrades = [];
  }

  const orderSize = Math.max(5, clampStrictSetting(settings.orderSizeUsd, 25, 5, 1_000_000));
  const slippagePct = clampStrictSetting(settings.slippagePct, 1.0, 0, 25);
  const swapFeePct = clampStrictSetting(settings.swapFeePct, 0.3, 0, 10);
  const gasFeeUsd = Math.max(0, clampStrictSetting(settings.gasFeeUsd, 0.25, 0, 500));
  const roundTripCostPct = (slippagePct + swapFeePct) * 2;

  // QA007/PT-08: evidence is judged per sample by the shared contract in `dex/tx-evidence.ts`.
  const evidenceResults: TxVerificationResult[] = rawTrades.map((t) =>
    verifySourceTradeEvidence(t, {
      walletAddress: String(trader.wallet_address || ''),
      chainId: trader.chain_id,
    })
  );
  const verifiedTrades = rawTrades.filter((_t, i) => evidenceResults[i]?.verified === true);
  const evidenceCodes = summarizeVerificationCodes(evidenceResults);
  // The wallet-level claim is judged with the same evidence, so the report cannot say
  // "historical" about stats whose samples never carried a receipt.
  const walletStatsProvenance = resolveWalletStatsProvenance(trader, {
    sampleCount: rawTrades.length,
    verifiedSampleCount: verifiedTrades.length,
    isCuratedSeed: isCuratedSmartSeedWallet(trader.wallet_address),
  });
  const historySource: CopyBacktestReport['historySource'] =
    rawTrades.length === 0
      ? 'NONE'
      : allSamplesVerified(evidenceResults)
        ? 'ONCHAIN_VERIFIED'
        : 'UNVERIFIED_MODEL';
  const walletStatsVerifiable = walletStatsProvenance === 'HISTORICAL_VERIFIED';
  // QA007/PT-08: the report can no longer contradict itself. Claiming historical performance needs
  // BOTH a receipt behind every sample AND verified wallet-level stats; otherwise it is a demo.
  const isHistoricalPerformance = historySource === 'ONCHAIN_VERIFIED' && walletStatsVerifiable;
  const dataProvenance: CopyStatsProvenance = isHistoricalPerformance
    ? 'HISTORICAL_VERIFIED'
    : 'DEMO_SYNTHETIC';
  const firstFailure = evidenceResults.find((r) => !r.verified) ?? null;

  const baseReport = {
    dataProvenance,
    historySource,
    isHistoricalPerformance,
    walletStatsProvenance,
    walletStatsVerifiable,
    verification: {
      policyVersion: TX_EVIDENCE_POLICY_VERSION,
      receiptRequired: true as const,
      codes: evidenceCodes,
      // QA-008: name every failure in Persian, not just the first one and not as a raw enum.
      codeReasonsFa: verificationCodeReasonsFa(evidenceCodes),
      reasonFa: firstFailure ? firstFailure.reasonFa : null,
    },
    verifiedTradeCount: verifiedTrades.length,
    unverifiedTradeCount: Math.max(0, rawTrades.length - verifiedTrades.length),
    costs: {
      slippagePct,
      swapFeePct,
      roundTripCostPct: Number(roundTripCostPct.toFixed(4)),
      gasFeeUsd,
      totalCostUsd: 0,
    },
    simulatorVersion: COPY_BACKTEST_SIMULATOR_VERSION,
  };

  // PT-08: empty history -> no synthetic trades, no fabricated profit, explicit status.
  if (rawTrades.length === 0) {
    return {
      ...baseReport,
      status: 'INSUFFICIENT_HISTORY',
      dataProvenance: 'INSUFFICIENT_HISTORY',
      isHistoricalPerformance: false,
      tradesSimulated: 0,
      skippedUnsafeCount: 0,
      winRatePct: 0,
      netProfitUsd: 0,
      roiPct: 0,
      maxDrawdownPct: 0,
      samples: [],
      ambiguousOrderCount: 0,
      assumptions: [
        'هیچ معامله ثبت‌شده‌ای برای این کیف‌پول وجود ندارد؛ هیچ عدد سود/رتبه‌ای ساخته نشد.',
        'No trade history exists for this wallet; no profit, ROI or win-rate was fabricated.',
      ],
      warnings: [
        'INSUFFICIENT_HISTORY: this wallet has no verifiable trade history, so no backtest result can be produced.',
        walletStatsProvenance === 'DEMO_SEED'
          ? 'DEMO_SEED: the ROI / win-rate / PnL shown on this wallet card are illustrative demo numbers, not a real track record.'
          : `Wallet stats provenance: ${walletStatsProvenance}.`,
      ],
    };
  }

  let netProfitUsd = 0;
  let wins = 0;
  let skippedUnsafeCount = 0;
  let ambiguousOrderCount = 0;
  let totalCostUsd = 0;
  let peakEquity = 0;
  let maxDrawdownUsd = 0;
  const samples: CopyBacktestSample[] = [];
  const minSafety = clampStrictSetting(settings.minSafetyScore, 60, 0, 100);

  for (const tr of rawTrades) {
    const safety = Number(tr.safetyScore);
    const sourceTxHash = typeof tr.sourceTxHash === 'string' && tr.sourceTxHash.trim() ? tr.sourceTxHash.trim() : null;
    // QA007/PT-08: same contract as the report-level pass, evaluated per sample.
    const evidence = verifySourceTradeEvidence(tr, {
      walletAddress: String(trader.wallet_address || ''),
      chainId: trader.chain_id,
    });
    const verified = evidence.verified;

    if (!Number.isFinite(safety) || safety < minSafety) {
      skippedUnsafeCount++;
      samples.push({
        symbol: String(tr.symbol || 'UNKNOWN'),
        outcome: 'SKIPPED_RUG_GUARD',
        pnlPct: 0,
        pnlUsd: 0,
        grossPct: 0,
        sourceTxHash,
        verified,
        verificationCode: evidence.code,
        verificationCodes: evidence.codes,
        orderAssumption: 'NONE',
        orderAmbiguous: false,
        costPct: 0,
        costUsd: 0,
        note: Number.isFinite(safety)
          ? `Safety score ${safety} below the required ${minSafety}.`
          : 'Safety score missing/invalid -> fail-closed, trade skipped.',
      });
      continue;
    }

    const resolved = resolveCopyBacktestOutcome(tr, {
      tp1Pct: clampStrictSetting(settings.tp1Pct, 30, 0, 500),
      tp2Pct: clampStrictSetting(settings.tp2Pct, 75, 0, 1000),
      stopLossPct: clampStrictSetting(settings.stopLossPct, 20, 0.1, 100),
      trailingActivatePct: clampStrictSetting(settings.trailingActivatePct, 25, 0, 1000),
      trailingDropPct: clampStrictSetting(settings.trailingDropPct, 10, 0, 100),
      breakEvenPct: clampStrictSetting(settings.breakEvenPct, 18, 0, 500),
      reverseCopy: settings.reverseCopy,
      roundTripCostPct,
    });

    if (resolved.orderAmbiguous) ambiguousOrderCount++;
    const netPct = resolved.grossPct - roundTripCostPct;
    const costUsd = (orderSize * roundTripCostPct) / 100 + gasFeeUsd;
    const pnlUsd = (orderSize * netPct) / 100 - gasFeeUsd;

    netProfitUsd += pnlUsd;
    totalCostUsd += costUsd;
    if (pnlUsd > 0) wins++;
    if (netProfitUsd > peakEquity) peakEquity = netProfitUsd;
    const dd = peakEquity - netProfitUsd;
    if (dd > maxDrawdownUsd) maxDrawdownUsd = dd;

    samples.push({
      symbol: String(tr.symbol || 'UNKNOWN'),
      outcome: resolved.outcome,
      pnlPct: Number(netPct.toFixed(2)),
      pnlUsd: Number(pnlUsd.toFixed(2)),
      grossPct: Number(resolved.grossPct.toFixed(2)),
      sourceTxHash,
      verified,
      verificationCode: evidence.code,
      verificationCodes: evidence.codes,
      orderAssumption: resolved.orderAssumption,
      orderAmbiguous: resolved.orderAmbiguous,
      costPct: Number(roundTripCostPct.toFixed(4)),
      costUsd: Number(costUsd.toFixed(2)),
      note: resolved.note,
    });
  }

  const executedCount = samples.filter((s) => s.outcome !== 'SKIPPED_RUG_GUARD').length;
  const totalCapitalUsed = Math.max(orderSize, executedCount * orderSize);

  const assumptions: string[] = [
    `هزینه رفت‌وبرگشت ${roundTripCostPct.toFixed(2)}٪ (اسلیپیج ${slippagePct}٪ + کارمزد صرافی ${swapFeePct}٪ برای هر طرف) به‌علاوه ${gasFeeUsd} دلار گس برای هر معامله کسر شد.`,
    'در برخورد هم‌زمان حد ضرر و حد سود در یک بازه، مسیر نامساعد (حد ضرر) مقدم فرض شد.',
  ];
  if (ambiguousOrderCount > 0) {
    assumptions.push(
      `${ambiguousOrderCount} نمونه ترتیب برخورد قیمت قابل اثبات نداشت؛ محافظه‌کارانه «اول حد ضرر» فرض شد و هرگز به سود سربه‌سر تبدیل نشد.`
    );
  }
  if (!isHistoricalPerformance) {
    assumptions.push(
      'منشأ داده DEMO_SYNTHETIC است: این اعداد بازسازی مدل/دانه نمایشی هستند، نه سابقه معاملاتی راستی‌آزمایی‌شده روی زنجیره.'
    );
  }

  const warnings: string[] = [];
  if (!isHistoricalPerformance) {
    warnings.push(
      'UNVERIFIED_HISTORY: samples are not tied to source transactions; treat every number as a demo simulation, not as this wallet\'s real performance.'
    );
  }
  if (walletStatsProvenance === 'DEMO_SEED') {
    warnings.push(
      'DEMO_SEED wallet: ROI / win-rate / realized PnL on the card are illustrative seeds and must not be shown as a real leaderboard result.'
    );
  }
  if (ambiguousOrderCount > 0) {
    warnings.push(
      `EXTREMA_ORDER_AMBIGUOUS: ${ambiguousOrderCount} sample(s) had no provable price-touch order; conservative stop-first policy applied.`
    );
  }
  // QA007/PT-08: state precisely WHY the history is not verified, with stable machine codes.
  if (Number(evidenceCodes['NO_RECEIPT'] ?? 0) > 0) {
    warnings.push(
      `NO_RECEIPT: ${evidenceCodes['NO_RECEIPT']} sample(s) carried a tx hash but no confirmation receipt; a hash alone is not evidence and was counted as unverified.`
    );
  }
  if (Number(evidenceCodes['TX_HASH_FORMAT_INVALID'] ?? 0) > 0) {
    warnings.push(
      `TX_HASH_FORMAT_INVALID: ${evidenceCodes['TX_HASH_FORMAT_INVALID']} sample(s) had a hash that does not match the claimed chain's format.`
    );
  }
  if (Number(evidenceCodes['WALLET_MISMATCH'] ?? 0) > 0) {
    warnings.push(
      `WALLET_MISMATCH: ${evidenceCodes['WALLET_MISMATCH']} sample(s) belong to a different wallet and were not counted towards this trader's record.`
    );
  }
  if (historySource === 'ONCHAIN_VERIFIED' && !walletStatsVerifiable) {
    warnings.push(
      'WALLET_STATS_UNVERIFIED: every sample carried a receipt, but the wallet-level ROI/win-rate/PnL stats are not verified; the combined result is reported as a demo simulation, not as historical performance.'
    );
  }
  if (settings.reverseCopy) {
    warnings.push(
      'REVERSE_COPY: mirroring a DEX spot wallet is modelled as a sign-flipped spot return; it is NOT an executable short and carries no funding/borrow cost model.'
    );
  }

  return {
    ...baseReport,
    status: isHistoricalPerformance ? 'OK_VERIFIED' : 'OK_UNVERIFIED',
    costs: { ...baseReport.costs, totalCostUsd: Number(totalCostUsd.toFixed(2)) },
    tradesSimulated: executedCount,
    skippedUnsafeCount,
    winRatePct: executedCount ? Number(((wins / executedCount) * 100).toFixed(1)) : 0,
    netProfitUsd: Number(netProfitUsd.toFixed(2)),
    roiPct: Number(((netProfitUsd / totalCapitalUsed) * 100).toFixed(1)),
    maxDrawdownPct: Number(((maxDrawdownUsd / totalCapitalUsed) * 100).toFixed(1)),
    samples,
    ambiguousOrderCount,
    assumptions,
    warnings,
  };
}

export async function ensureUserCopyVault(
  env: Env,
  userId: string
): Promise<{
  id: string;
  evmAddress: string;
  solanaAddress: string;
  tronAddress: string;
  allowanceLimitUsd: number;
  autoWithdrawToTrust: boolean;
}> {
  const existing = await env.DB.prepare(
    `SELECT id, evm_address, solana_address, tron_address, allowance_limit_usd, auto_withdraw_to_trust
     FROM user_copy_vaults WHERE user_id = ? LIMIT 1`
  )
    .bind(userId)
    .first<{
      id: string;
      evm_address: string;
      solana_address: string;
      tron_address: string | null;
      allowance_limit_usd: number;
      auto_withdraw_to_trust: number;
    }>()
    .catch(() => null);

  if (existing) {
    return {
      id: existing.id,
      evmAddress: existing.evm_address,
      solanaAddress: existing.solana_address,
      tronAddress: existing.tron_address || '',
      allowanceLimitUsd: Number(existing.allowance_limit_usd || 500),
      autoWithdrawToTrust: Boolean(existing.auto_withdraw_to_trust),
    };
  }

  // Generate genuine secp256k1 keypair (EVM + TRON) and ed25519 keypair (Solana)
  const evmPriv = crypto.getRandomValues(new Uint8Array(32));
  const evmPubUncompressed = secp256k1.getPublicKey(evmPriv, false).slice(1);
  const evmHash = keccak_256(evmPubUncompressed);
  const evmAddrBytes = evmHash.slice(-20);
  const evmAddress = '0x' + toHex(evmAddrBytes);

  // TRON address = Base58Check(0x41 + 20-byte address)
  const tronPayload = new Uint8Array(21);
  tronPayload[0] = 0x41;
  tronPayload.set(evmAddrBytes, 1);
  const tronChk = sha256(sha256(tronPayload)).slice(0, 4);
  const tronFull = new Uint8Array(25);
  tronFull.set(tronPayload, 0);
  tronFull.set(tronChk, 21);
  const tronAddress = encodeBase58(tronFull);

  // Solana keypair = 32-byte seed + 32-byte ed25519 public key
  const solSeed = crypto.getRandomValues(new Uint8Array(32));
  const solPub = ed25519.getPublicKey(solSeed);
  const solFull = new Uint8Array(64);
  solFull.set(solSeed, 0);
  solFull.set(solPub, 32);
  const solanaAddress = encodeBase58(solPub);
  const solanaSecretBase58 = encodeBase58(solFull);

  const encryptedKeys = await encryptVaultJson(
    {
      evmPrivateKeyHex: toHex(evmPriv),
      solanaSecretBase58,
    },
    env.MASTER_ENCRYPTION_KEY
  );

  const id = randomId('cvault');
  try {
    await env.DB.prepare(
      `INSERT INTO user_copy_vaults (id, user_id, evm_address, solana_address, tron_address, encrypted_keys_json, allowance_limit_usd, auto_withdraw_to_trust, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 500, 1, 1)`
    )
      .bind(id, userId, evmAddress, solanaAddress, tronAddress, encryptedKeys)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/UNIQUE/i.test(msg)) {
      const winner = await env.DB.prepare(
        `SELECT id, evm_address, solana_address, tron_address, allowance_limit_usd, auto_withdraw_to_trust
         FROM user_copy_vaults WHERE user_id = ? LIMIT 1`
      )
        .bind(userId)
        .first<{
          id: string;
          evm_address: string;
          solana_address: string;
          tron_address: string | null;
          allowance_limit_usd: number;
          auto_withdraw_to_trust: number;
        }>();
      if (winner) {
        return {
          id: winner.id,
          evmAddress: winner.evm_address,
          solanaAddress: winner.solana_address,
          tronAddress: winner.tron_address || '',
          allowanceLimitUsd: Number(winner.allowance_limit_usd || 500),
          autoWithdrawToTrust: Boolean(winner.auto_withdraw_to_trust),
        };
      }
    }
    throw err;
  }

  return {
    id,
    evmAddress,
    solanaAddress,
    tronAddress,
    allowanceLimitUsd: 500,
    autoWithdrawToTrust: true,
  };
}

export async function exportUserCopyVaultKeys(
  env: Env,
  userId: string
): Promise<{
  evmAddress: string;
  evmPrivateKeyHex: string;
  solanaAddress: string;
  solanaSecretBase58: string;
  tronAddress: string;
}> {
  await ensureUserCopyVault(env, userId);
  const row = await env.DB.prepare(
    `SELECT evm_address, solana_address, tron_address, encrypted_keys_json
     FROM user_copy_vaults WHERE user_id = ? LIMIT 1`
  )
    .bind(userId)
    .first<{
      evm_address: string;
      solana_address: string;
      tron_address: string | null;
      encrypted_keys_json: string;
    }>();
  if (!row) throw new Error('Vault not found');
  const dec = await decryptVaultJson<{ evmPrivateKeyHex: string; solanaSecretBase58: string }>(
    row.encrypted_keys_json,
    env.MASTER_ENCRYPTION_KEY
  );
  return {
    evmAddress: row.evm_address,
    evmPrivateKeyHex: dec.evmPrivateKeyHex,
    solanaAddress: row.solana_address,
    solanaSecretBase58: dec.solanaSecretBase58,
    tronAddress: row.tron_address || '',
  };
}

export async function executeLiveSolanaVaultJupiterSwap(
  env: Env,
  userId: string,
  outputMint: string,
  usdAmount: number,
  slippageBps: number
): Promise<{ executedOnchain: boolean; txHash: string | null; note: string }> {
  try {
    const keys = await exportUserCopyVaultKeys(env, userId);
    const solBal = await fetchSolanaBalance(keys.solanaAddress);
    if (solBal === null || solBal < 0.015) {
      return {
        executedOnchain: false,
        txHash: null,
        note: `شبیه‌ساز زنده خزانه (موجودی SOL خزانه ${solBal?.toFixed(4) ?? '0'} — برای اجرای واقعی بلاکچین خزانه را شارژ کنید)`,
      };
    }

    // Estimate SOL price in USD via DexScreener WSOL pool
    const solMint = 'So11111111111111111111111111111111111111112';
    const solPools = await getDexTokenPools('solana', solMint).catch(() => []);
    const solPriceUsd = Number(solPools[0]?.priceUsd || 180);
    const desiredSol = usdAmount / Math.max(10, solPriceUsd);
    const maxSpendableSol = Math.max(0, solBal - 0.008); // Keep rent & gas reserve
    const spendSol = Math.min(desiredSol, maxSpendableSol);
    if (spendSol < 0.005) {
      return {
        executedOnchain: false,
        txHash: null,
        note: `شبیه‌ساز زنده خزانه (موجودی SOL آزاد کافی نیست: ${solBal.toFixed(4)} SOL)`,
      };
    }

    const lamports = Math.floor(spendSol * 1e9);
    const qUrl =
      `https://quote-api.jup.ag/v6/quote?inputMint=${solMint}&outputMint=${encodeURIComponent(outputMint)}` +
      `&amount=${lamports}&slippageBps=${Math.max(50, Math.min(4000, Math.round(slippageBps)))}`;
    const qRes = await fetch(qUrl, { signal: AbortSignal.timeout(6000) });
    if (!qRes.ok) {
      return { executedOnchain: false, txHash: null, note: 'خطای استعلام مسیر Jupiter — ثبت در حالت شبیه‌ساز زنده' };
    }
    const quoteResponse = await qRes.json();

    const sRes = await fetch('https://quote-api.jup.ag/v6/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey: keys.solanaAddress,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto',
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!sRes.ok) {
      return { executedOnchain: false, txHash: null, note: 'ساخت تراکنش Jupiter ممکن نشد — ثبت در حالت شبیه‌ساز زنده' };
    }
    const swapJson = (await sRes.json()) as { swapTransaction?: string };
    if (!swapJson.swapTransaction) {
      return { executedOnchain: false, txHash: null, note: 'پاسخ خالی از Jupiter — ثبت شبیه‌ساز زنده' };
    }

    // Sign Solana serialized transaction (supports both legacy & versioned v0 with 1 signer)
    const rawBin = atob(swapJson.swapTransaction);
    const txBytes = new Uint8Array(rawBin.length);
    for (let i = 0; i < rawBin.length; i++) txBytes[i] = rawBin.charCodeAt(i);

    const numSigs = txBytes[0] || 1;
    const msgOffset = 1 + numSigs * 64;
    const messageBytes = txBytes.slice(msgOffset);
    const fullSecret = decodeBase58(keys.solanaSecretBase58);
    const seed32 = fullSecret.slice(0, 32);
    const sig64 = ed25519.sign(messageBytes, seed32);
    txBytes.set(sig64, 1);

    let signedStr = '';
    for (let i = 0; i < txBytes.length; i++) signedStr += String.fromCharCode(txBytes[i]!);
    const signedB64 = btoa(signedStr);

    const helius = await resolveOnchainApiKey(env, 'helius').catch(() => ({ apiKey: null, isActive: false }));
    const rpcEndpoint =
      helius.isActive && helius.apiKey
        ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(helius.apiKey)}`
        : 'https://api.mainnet-beta.solana.com';

    const rpcRes = await fetch(rpcEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'sendTransaction',
        params: [signedB64, { encoding: 'base64', skipPreflight: false, maxRetries: 2 }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    const rpcJson = (await rpcRes.json().catch(() => ({}))) as { result?: string; error?: { message?: string } };
    if (rpcJson.result) {
      return {
        executedOnchain: true,
        txHash: rpcJson.result,
        note: `✅ خرید واقعی آن‌چین با Jupiter انجام شد (${spendSol.toFixed(4)} SOL)`,
      };
    }
    return {
      executedOnchain: false,
      txHash: null,
      note: `ثبت شبیه‌ساز زنده (ارسال RPC: ${rpcJson.error?.message || 'ناموفق'})`,
    };
  } catch (err) {
    return {
      executedOnchain: false,
      txHash: null,
      note: `ثبت شبیه‌ساز زنده (${err instanceof Error ? err.message : 'Vault check'})`,
    };
  }
}

export async function executeLiveEvmVaultSwap(
  env: Env,
  userId: string,
  chainIdName: string,
  tokenAddress: string,
  usdAmount: number,
  slippagePct = 10
): Promise<{ executedOnchain: boolean; txHash: string | null; note: string }> {
  const chainKey = chainIdName.toLowerCase();
  const cfg = EVM_CHAIN_CONFIG[chainKey];
  if (!cfg) {
    return { executedOnchain: false, txHash: null, note: `رصد خودکار خزانه (${chainIdName})` };
  }

  try {
    const keys = await exportUserCopyVaultKeys(env, userId);
    const nativeBal = await fetchEvmNativeBalance(cfg.rpcUrls[0]!, keys.evmAddress);
    const minReserve = chainKey === 'bsc' ? 0.003 : 0.0015;
    if (nativeBal === null || nativeBal <= minReserve * 1.5) {
      return {
        executedOnchain: false,
        txHash: null,
        note: `شبیه‌ساز زنده خزانه (موجودی ${cfg.nativeSymbol} خزانه ${nativeBal?.toFixed(5) ?? '0'} — برای اجرای آن‌چین روی ${chainKey.toUpperCase()} خزانه را شارژ کنید)`,
      };
    }

    const pools = await getDexTokenPools(chainKey, cfg.wrappedNative).catch(() => []);
    const nativeUsd = Number(pools[0]?.priceUsd || (chainKey === 'bsc' ? 600 : 3000));
    const desiredNative = usdAmount / Math.max(10, nativeUsd);
    const spendNative = Math.min(desiredNative, Math.max(0, nativeBal - minReserve));
    if (spendNative <= 0.0005) {
      return {
        executedOnchain: false,
        txHash: null,
        note: `شبیه‌ساز زنده خزانه (موجودی آزاد ${cfg.nativeSymbol} کافی نیست)`,
      };
    }

    const valueWei = BigInt(Math.floor(spendNative * 1e9)) * 1_000_000_000n;
    const oneInchCfg = await resolveOnchainApiKey(env, 'oneinch').catch(() => ({ apiKey: null, isActive: false }));

    let txTo = cfg.v2Router;
    let txData: string | undefined;
    let txValue = valueWei;

    if (oneInchCfg?.isActive && oneInchCfg.apiKey) {
      const swapUrl =
        `https://api.1inch.dev/swap/v6.0/${cfg.chainId}/swap?src=0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE` +
        `&dst=${encodeURIComponent(tokenAddress)}&amount=${valueWei.toString()}&from=${keys.evmAddress}` +
        `&slippage=${Math.max(1, Math.min(49, Math.round(slippagePct)))}&disableEstimate=true`;
      const res = await fetch(swapUrl, {
        headers: { Authorization: `Bearer ${oneInchCfg.apiKey}` },
        signal: AbortSignal.timeout(6000),
      }).catch(() => null);
      if (res?.ok) {
        const j = (await res.json()) as { tx?: { to: string; data: string; value?: string } };
        if (j.tx?.to && j.tx?.data) {
          txTo = j.tx.to;
          txData = j.tx.data;
          if (j.tx.value) txValue = BigInt(j.tx.value);
        }
      }
    }

    if (!txData && cfg.v2Router) {
      txTo = cfg.v2Router;
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
      txData = buildV2SwapExactEthForTokensCalldata(0n, [cfg.wrappedNative, tokenAddress], keys.evmAddress, deadline);
    }

    if (!txTo || !txData) {
      return {
        executedOnchain: false,
        txHash: null,
        note: `مسیر روتر ${chainKey.toUpperCase()} نیاز به کلید فعال 1inch دارد (ثبت ردیابی خزانه)`,
      };
    }

    const sent = await signAndBroadcastEvmTx({
      chainIdName: chainKey,
      privateKeyHex: keys.evmPrivateKeyHex,
      to: txTo,
      valueWei: txValue,
      dataHex: txData,
    });

    return {
      executedOnchain: true,
      txHash: sent.txHash,
      note: `✅ خرید واقعی آن‌چین ${chainKey.toUpperCase()} اجرا شد (${spendNative.toFixed(4)} ${cfg.nativeSymbol})`,
    };
  } catch (err) {
    return {
      executedOnchain: false,
      txHash: null,
      note: `شبیه‌ساز زنده EVM (${err instanceof Error ? err.message : 'Vault check'})`,
    };
  }
}

export async function executeLiveSolanaVaultSellSwap(
  env: Env,
  userId: string,
  inputMint: string,
  sellPercent = 100,
  slippageBps = 1500
): Promise<{ executedOnchain: boolean; txHash: string | null; note: string }> {
  try {
    const keys = await exportUserCopyVaultKeys(env, userId);
    const helius = await resolveOnchainApiKey(env, 'helius').catch(() => ({ apiKey: null, isActive: false }));
    const rpcEndpoint =
      helius.isActive && helius.apiKey
        ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(helius.apiKey)}`
        : 'https://api.mainnet-beta.solana.com';

    const accRes = await fetch(rpcEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getTokenAccountsByOwner',
        params: [keys.solanaAddress, { mint: inputMint }, { encoding: 'jsonParsed' }],
      }),
      signal: AbortSignal.timeout(6000),
    });
    const accJson = (await accRes.json().catch(() => ({}))) as {
      result?: { value?: Array<{ account?: { data?: { parsed?: { info?: { tokenAmount?: { amount?: string } } } } } }> };
    };
    let rawTotal = 0n;
    for (const acc of accJson.result?.value ?? []) {
      const amtStr = acc.account?.data?.parsed?.info?.tokenAmount?.amount;
      if (amtStr) {
        try {
          rawTotal += BigInt(amtStr);
        } catch { /* ignore */ }
      }
    }
    if (rawTotal <= 0n) {
      return { executedOnchain: false, txHash: null, note: 'موجودی توکن سولانا در خزانه برای فروش صفر است' };
    }

    const pct = BigInt(Math.max(1, Math.min(100, Math.round(sellPercent))));
    const sellAmountRaw = pct === 100n ? rawTotal : (rawTotal * pct) / 100n;
    if (sellAmountRaw <= 0n) {
      return { executedOnchain: false, txHash: null, note: 'مقدار فروش توکن سولانا صفر است' };
    }

    const solMint = 'So11111111111111111111111111111111111111112';
    const qUrl =
      `https://quote-api.jup.ag/v6/quote?inputMint=${encodeURIComponent(inputMint)}&outputMint=${solMint}` +
      `&amount=${sellAmountRaw.toString()}&slippageBps=${Math.max(50, Math.min(4000, Math.round(slippageBps)))}`;
    const qRes = await fetch(qUrl, { signal: AbortSignal.timeout(6000) });
    if (!qRes.ok) {
      return { executedOnchain: false, txHash: null, note: 'خطای دریافت مسیر فروش Jupiter' };
    }
    const quoteResponse = await qRes.json();

    const sRes = await fetch('https://quote-api.jup.ag/v6/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey: keys.solanaAddress,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto',
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!sRes.ok) {
      return { executedOnchain: false, txHash: null, note: 'ساخت تراکنش فروش Jupiter ناموفق بود' };
    }
    const swapJson = (await sRes.json()) as { swapTransaction?: string };
    if (!swapJson.swapTransaction) {
      return { executedOnchain: false, txHash: null, note: 'پاسخ خالی از فروش Jupiter' };
    }

    const rawBin = atob(swapJson.swapTransaction);
    const txBytes = new Uint8Array(rawBin.length);
    for (let i = 0; i < rawBin.length; i++) txBytes[i] = rawBin.charCodeAt(i);

    const numSigs = txBytes[0] || 1;
    const msgOffset = 1 + numSigs * 64;
    const messageBytes = txBytes.slice(msgOffset);
    const fullSecret = decodeBase58(keys.solanaSecretBase58);
    const seed32 = fullSecret.slice(0, 32);
    const sig64 = ed25519.sign(messageBytes, seed32);
    txBytes.set(sig64, 1);

    let signedStr = '';
    for (let i = 0; i < txBytes.length; i++) signedStr += String.fromCharCode(txBytes[i]!);
    const signedB64 = btoa(signedStr);

    const rpcRes = await fetch(rpcEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'sendTransaction',
        params: [signedB64, { encoding: 'base64', skipPreflight: false, maxRetries: 2 }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    const rpcJson = (await rpcRes.json().catch(() => ({}))) as { result?: string; error?: { message?: string } };
    if (rpcJson.result) {
      return {
        executedOnchain: true,
        txHash: rpcJson.result,
        note: `✅ فروش واقعی آن‌چین با Jupiter انجام شد (${pct.toString()}%)`,
      };
    }
    return { executedOnchain: false, txHash: null, note: `ارسال فروش RPC ناموفق: ${rpcJson.error?.message || 'error'}` };
  } catch (err) {
    return {
      executedOnchain: false,
      txHash: null,
      note: `خطای فروش سولانا (${err instanceof Error ? err.message : 'Vault sell'})`,
    };
  }
}

export async function executeLiveEvmVaultSellSwap(
  env: Env,
  userId: string,
  chainIdName: string,
  tokenAddress: string,
  sellPercent = 100,
  slippagePct = 10
): Promise<{ executedOnchain: boolean; txHash: string | null; note: string }> {
  const chainKey = chainIdName.toLowerCase();
  const cfg = EVM_CHAIN_CONFIG[chainKey];
  if (!cfg) {
    return { executedOnchain: false, txHash: null, note: `فروش خزانه روی ${chainIdName} پشتیبانی نمی‌شود` };
  }

  try {
    const keys = await exportUserCopyVaultKeys(env, userId);
    const oneInchCfg = await resolveOnchainApiKey(env, 'oneinch').catch(() => ({ apiKey: null, isActive: false }));
    const routerSpender = cfg.v2Router || '0x111111125421cA6dc452d289314280a0f8842A65';

    const { balance, allowance } = await fetchErc20BalanceAndAllowance(
      chainKey,
      tokenAddress,
      keys.evmAddress,
      routerSpender
    );
    if (balance <= 0n) {
      return { executedOnchain: false, txHash: null, note: `موجودی توکن ${chainKey.toUpperCase()} در خزانه صفر است` };
    }

    const pct = BigInt(Math.max(1, Math.min(100, Math.round(sellPercent))));
    const sellRaw = pct === 100n ? balance : (balance * pct) / 100n;
    if (sellRaw <= 0n) {
      return { executedOnchain: false, txHash: null, note: 'مقدار فروش EVM صفر است' };
    }

    let txTo = cfg.v2Router;
    let txData: string | undefined;
    let txValue = 0n;

    if (oneInchCfg?.isActive && oneInchCfg.apiKey) {
      const swapUrl =
        `https://api.1inch.dev/swap/v6.0/${cfg.chainId}/swap?src=${encodeURIComponent(tokenAddress)}` +
        `&dst=0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE&amount=${sellRaw.toString()}&from=${keys.evmAddress}` +
        `&slippage=${Math.max(1, Math.min(49, Math.round(slippagePct)))}&disableEstimate=true`;
      const res = await fetch(swapUrl, {
        headers: { Authorization: `Bearer ${oneInchCfg.apiKey}` },
        signal: AbortSignal.timeout(6000),
      }).catch(() => null);
      if (res?.ok) {
        const j = (await res.json()) as { tx?: { to: string; data: string; value?: string } };
        if (j.tx?.to && j.tx?.data) {
          txTo = j.tx.to;
          txData = j.tx.data;
          if (j.tx.value) txValue = BigInt(j.tx.value);
        }
      }
    }

    if (!txData && cfg.v2Router) {
      if (allowance < sellRaw) {
        const maxUint = (1n << 256n) - 1n;
        await signAndBroadcastEvmTx({
          chainIdName: chainKey,
          privateKeyHex: keys.evmPrivateKeyHex,
          to: tokenAddress,
          valueWei: 0n,
          dataHex: buildErc20ApproveCalldata(cfg.v2Router, maxUint),
          gasLimitOverride: 85_000n,
        });
      }
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
      txTo = cfg.v2Router;
      txData = buildV2SwapExactTokensForEthCalldata(sellRaw, 0n, [tokenAddress, cfg.wrappedNative], keys.evmAddress, deadline);
    }

    if (!txTo || !txData) {
      return { executedOnchain: false, txHash: null, note: `مسیر روتر فروش ${chainKey.toUpperCase()} آماده نبود` };
    }

    const sent = await signAndBroadcastEvmTx({
      chainIdName: chainKey,
      privateKeyHex: keys.evmPrivateKeyHex,
      to: txTo,
      valueWei: txValue,
      dataHex: txData,
    });

    return {
      executedOnchain: true,
      txHash: sent.txHash,
      note: `✅ فروش واقعی آن‌چین ${chainKey.toUpperCase()} اجرا شد (${pct.toString()}%)`,
    };
  } catch (err) {
    return {
      executedOnchain: false,
      txHash: null,
      note: `خطای فروش EVM (${err instanceof Error ? err.message : 'Vault sell'})`,
    };
  }
}

export async function withdrawCopyVaultToTrustWallet(
  env: Env,
  userId: string,
  input: { chainId: string; toAddress: string; amountNative: number }
): Promise<{ ok: boolean; txHash: string; explorerUrl: string; amountSent: number; symbol: string }> {
  const chainKey = input.chainId.toLowerCase().trim();
  const to = input.toAddress.trim();
  const amount = Number(input.amountNative);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('مبلغ برداشت باید بزرگ‌تر از صفر باشد.');
  }

  const keys = await exportUserCopyVaultKeys(env, userId);

  if (chainKey === 'solana') {
    if (!isValidSolana(to)) throw new Error('آدرس مقصد سولانا نامعتبر است.');
    const bal = await fetchSolanaBalance(keys.solanaAddress);
    if (bal === null || bal < amount + 0.001) {
      throw new Error(`موجودی SOL خزانه (${bal?.toFixed(4) ?? '0'}) برای ارسال + کارمزد شبکه کافی نیست.`);
    }

    const helius = await resolveOnchainApiKey(env, 'helius').catch(() => ({ apiKey: null, isActive: false }));
    const rpcUrl =
      helius.isActive && helius.apiKey
        ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(helius.apiKey)}`
        : 'https://api.mainnet-beta.solana.com';

    const bhRes = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLatestBlockhash', params: [{ commitment: 'finalized' }] }),
      signal: AbortSignal.timeout(7000),
    });
    const bhJson = (await bhRes.json().catch(() => ({}))) as { result?: { value?: { blockhash?: string } } };
    const blockhash = bhJson.result?.value?.blockhash;
    if (!blockhash) throw new Error('دریافت بلاک‌هش شبکه سولانا ناموفق بود.');

    const fromPub = decodeBase58(keys.solanaAddress);
    const toPub = decodeBase58(to);
    const sysProg = new Uint8Array(32); // 11111111111111111111111111111111
    const bhBytes = decodeBase58(blockhash);

    const lamports = BigInt(Math.floor(amount * 1e9));
    const ixData = new Uint8Array(12);
    const view = new DataView(ixData.buffer);
    view.setUint32(0, 2, true); // SystemProgram::Transfer
    view.setBigUint64(4, lamports, true);

    const msg = new Uint8Array(3 + 1 + 32 * 3 + 32 + 1 + 1 + 3 + 1 + 12);
    let off = 0;
    msg.set([1, 0, 1], off); off += 3; // header
    msg[off++] = 3; // 3 accounts
    msg.set(fromPub, off); off += 32;
    msg.set(toPub, off); off += 32;
    msg.set(sysProg, off); off += 32;
    msg.set(bhBytes, off); off += 32;
    msg[off++] = 1; // 1 instruction
    msg[off++] = 2; // programId index (sysProg)
    msg[off++] = 2; // 2 account indices
    msg[off++] = 0; // from
    msg[off++] = 1; // to
    msg[off++] = 12; // data len
    msg.set(ixData, off);

    const seed32 = decodeBase58(keys.solanaSecretBase58).slice(0, 32);
    const sig64 = ed25519.sign(msg, seed32);
    const fullTx = new Uint8Array(1 + 64 + msg.length);
    fullTx[0] = 1;
    fullTx.set(sig64, 1);
    fullTx.set(msg, 65);

    let bin = '';
    for (let i = 0; i < fullTx.length; i++) bin += String.fromCharCode(fullTx[i]!);
    const b64 = btoa(bin);

    const sendRes = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'sendTransaction', params: [b64, { encoding: 'base64' }] }),
      signal: AbortSignal.timeout(8000),
    });
    const sendJson = (await sendRes.json().catch(() => ({}))) as { result?: string; error?: { message?: string } };
    if (!sendJson.result) {
      throw new Error(sendJson.error?.message || 'ارسال تراکنش سولانا ناموفق بود.');
    }
    return {
      ok: true,
      txHash: sendJson.result,
      explorerUrl: `https://solscan.io/tx/${sendJson.result}`,
      amountSent: amount,
      symbol: 'SOL',
    };
  }

  const cfg = EVM_CHAIN_CONFIG[chainKey];
  if (!cfg) throw new Error(`شبکه ${chainKey} برای برداشت مستقیم پشتیبانی نمی‌شود.`);
  if (!isValidEvm(to)) throw new Error('آدرس مقصد EVM نامعتبر است (باید با 0x شروع شود).');

  const bal = await fetchEvmNativeBalance(cfg.rpcUrls[0]!, keys.evmAddress);
  const feeBuf = chainKey === 'bsc' ? 0.0005 : 0.0003;
  if (bal === null || bal < amount + feeBuf) {
    throw new Error(`موجودی ${cfg.nativeSymbol} خزانه (${bal?.toFixed(5) ?? '0'}) برای برداشت + گس کافی نیست.`);
  }

  const valueWei = BigInt(Math.floor(amount * 1e9)) * 1_000_000_000n;
  const sent = await signAndBroadcastEvmTx({
    chainIdName: chainKey,
    privateKeyHex: keys.evmPrivateKeyHex,
    to,
    valueWei,
    gasLimitOverride: 21_000n,
  });

  return {
    ok: true,
    txHash: sent.txHash,
    explorerUrl: sent.explorerUrl,
    amountSent: amount,
    symbol: cfg.nativeSymbol,
  };
}

function toFixed32Bytes(decoded: Uint8Array): Uint8Array {
  if (decoded.length === 32) return decoded;
  const out = new Uint8Array(32);
  if (decoded.length > 32) {
    out.set(decoded.slice(decoded.length - 32), 0);
  } else {
    out.set(decoded, 32 - decoded.length);
  }
  return out;
}

export async function estimateSolPriceUsd(): Promise<number> {
  try {
    const solPools = await getDexTokenPools('solana', 'So11111111111111111111111111111111111111112');
    const px = Number(solPools[0]?.priceUsd || 0);
    if (Number.isFinite(px) && px >= 10 && px <= 25_000) return px;
  } catch {
    // fallback below
  }
  return 180;
}

export async function buildUnsignedSolanaTransferTx(
  env: Env,
  params: { fromAddress: string; toAddress: string; amountSol: number }
): Promise<{
  txBase64: string;
  blockhash: string;
  lamports: number;
  amountSol: number;
}> {
  const from = params.fromAddress.trim();
  const to = params.toAddress.trim();
  if (!isValidSolana(from)) throw new Error('آدرس مبدا سولانا نامعتبر است.');
  if (!isValidSolana(to)) throw new Error('آدرس مقصد سولانا نامعتبر است.');
  const cleanSol = Number(Math.max(0.0001, params.amountSol).toFixed(6));
  const lamports = Math.max(100_000, Math.round(cleanSol * 1e9));

  const helius = await resolveOnchainApiKey(env, 'helius').catch(() => ({ apiKey: null, isActive: false }));
  const rpcCandidates = [
    ...(helius.isActive && helius.apiKey
      ? [`https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(helius.apiKey)}`]
      : []),
    'https://api.mainnet-beta.solana.com',
    'https://solana-rpc.publicnode.com',
  ];

  let blockhash = '';
  for (const rpcUrl of rpcCandidates) {
    try {
      const bhRes = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLatestBlockhash', params: [{ commitment: 'finalized' }] }),
        signal: AbortSignal.timeout(5000),
      });
      const bhJson = (await bhRes.json().catch(() => ({}))) as { result?: { value?: { blockhash?: string } } };
      if (bhJson.result?.value?.blockhash) {
        blockhash = bhJson.result.value.blockhash;
        break;
      }
    } catch {
      // try next RPC
    }
  }
  if (!blockhash) {
    throw new Error('دریافت بلاک‌هش شبکه سولانا ناموفق بود.');
  }

  const fromPub = toFixed32Bytes(decodeBase58(from));
  const toPub = toFixed32Bytes(decodeBase58(to));
  const sysProg = new Uint8Array(32); // 11111111111111111111111111111111
  const bhBytes = toFixed32Bytes(decodeBase58(blockhash));

  const ixData = new Uint8Array(12);
  const view = new DataView(ixData.buffer);
  view.setUint32(0, 2, true); // SystemProgram::Transfer
  view.setBigUint64(4, BigInt(lamports), true);

  const msg = new Uint8Array(3 + 1 + 32 * 3 + 32 + 1 + 1 + 3 + 1 + 12);
  let off = 0;
  msg.set([1, 0, 1], off); off += 3;
  msg[off++] = 3;
  msg.set(fromPub, off); off += 32;
  msg.set(toPub, off); off += 32;
  msg.set(sysProg, off); off += 32;
  msg.set(bhBytes, off); off += 32;
  msg[off++] = 1;
  msg[off++] = 2;
  msg[off++] = 2;
  msg[off++] = 0;
  msg[off++] = 1;
  msg[off++] = 12;
  msg.set(ixData, off);

  // Legacy Transaction wire format with 1 empty 64-byte signature slot for wallet signAndSendTransaction
  const fullTx = new Uint8Array(1 + 64 + msg.length);
  fullTx[0] = 1;
  fullTx.set(msg, 65);

  let bin = '';
  for (let i = 0; i < fullTx.length; i++) bin += String.fromCharCode(fullTx[i]!);
  return {
    txBase64: btoa(bin),
    blockhash,
    lamports,
    amountSol: cleanSol,
  };
}

async function evaluateAiGuardForToken(
  env: Env,
  pair: DexTokenEnriched,
  safety: TokenRugSafetyReport,
  traderLabel: string
): Promise<{ approved: boolean; note: string }> {
  const m5Buys = Number(pair.txns?.m5?.buys || 0);
  const m5Sells = Number(pair.txns?.m5?.sells || 0);
  const h1Change = Number(pair.priceChange?.h1 || 0);
  const mcap = Number(pair.marketCap || pair.fdv || 0);

  if (safety.isHoneypot || safety.safetyScore < 42) {
    return { approved: false, note: `AI-Guard: ریسک بالای قرارداد (${safety.flags[0] || 'هشدار ایمنی'})` };
  }
  if (m5Sells > Math.max(8, m5Buys * 2.4) && h1Change < -15) {
    return { approved: false, note: 'AI-Guard: فشار فروش سنگین نهنگ‌ها در ۵ دقیقه اخیر' };
  }

  // Optional LLM quick check if central AI engine is active
  const ensemble = await resolveAIEnsemble(env).catch(() => null);
  const primary = ensemble?.engines?.[0];
  if (!primary) {
    const ratio = m5Buys + m5Sells > 0 ? Math.round((m5Buys / (m5Buys + m5Sells)) * 100) : 55;
    return {
      approved: true,
      note: `AI-Guard تایید کرد (امتیاز ایمنی ${safety.safetyScore}/100 · نسبت خرید ${ratio}% · MC $${Math.round(mcap).toLocaleString()})`,
    };
  }

  try {
    const prompt =
      `Token: ${pair.baseToken.symbol} (${pair.chainId}), Trader: ${traderLabel}, Safety: ${safety.safetyScore}/100, ` +
      `Liq: $${Math.round(safety.liquidityUsd)}, MCap: $${Math.round(mcap)}, 5m Buys/Sells: ${m5Buys}/${m5Sells}, 1h: ${h1Change}%. ` +
      `Flags: ${safety.flags.join('; ') || 'none'}. Reply JSON only: {"ok":true|false,"reason":"short Persian summary"}`;
    const raw = await callBYOAI(
      { ...primary, maxTokens: 140 },
      'You are an ultra-fast on-chain risk filter. Respond ONLY valid JSON {"ok":boolean,"reason":string}.',
      prompt,
      { fastJson: true }
    );
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as { ok?: boolean; reason?: string };
      return {
        approved: parsed.ok !== false,
        note: `AI-Guard: ${parsed.reason || `امتیاز ${safety.safetyScore}/100`}`,
      };
    }
  } catch {
    // non-fatal
  }
  return { approved: true, note: `AI-Guard: تایید با امتیاز ایمنی ${safety.safetyScore}/100` };
}

function parseUtcMs(ts: string | null | undefined): number {
  if (!ts) return NaN;
  const clean = ts.trim();
  if (clean.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(clean)) return Date.parse(clean);
  return Date.parse(`${clean.replace(' ', 'T')}Z`);
}

export async function executeSmartCopySignalForRule(
  env: Env,
  rule: CopyFollowRuleRow,
  signal: {
    chainId: string;
    tokenAddress: string;
    tokenSymbol?: string;
    tokenName?: string;
    side?: 'BUY' | 'SELL';
    traderSizeUsd?: number;
    idempotencyKey?: string;
  }
): Promise<{
  ok: boolean;
  status: string;
  positionId?: string;
  message: string;
  routes?: MultiDappRoute[];
}> {
  return runWithUserExecutionLock(rule.user_id, () =>
    executeSmartCopySignalForRuleLocked(env, rule, signal)
  );
}

async function executeSmartCopySignalForRuleLocked(
  env: Env,
  ruleSnapshot: CopyFollowRuleRow,
  signal: {
    chainId: string;
    tokenAddress: string;
    tokenSymbol?: string;
    tokenName?: string;
    side?: 'BUY' | 'SELL';
    traderSizeUsd?: number;
    idempotencyKey?: string;
  }
): Promise<{
  ok: boolean;
  status: string;
  positionId?: string;
  message: string;
  routes?: MultiDappRoute[];
}> {
  const idemClaim = claimExecutionIdempotency(
    ruleSnapshot.user_id,
    `copy:${ruleSnapshot.id}`,
    signal.idempotencyKey
  );
  if (idemClaim && !idemClaim.claimed) {
    if (idemClaim.inFlight) {
      return {
        ok: false,
        status: 'DUPLICATE_IN_FLIGHT',
        message: 'درخواست تکراری کپی‌ترید هم‌اکنون در حال پردازش است.',
      };
    }
    return idemClaim.cachedResult as {
      ok: boolean;
      status: string;
      positionId?: string;
      message: string;
      routes?: MultiDappRoute[];
    };
  }
  const idemKey = idemClaim?.claimed ? idemClaim.cacheKey : null;

  let result: {
    ok: boolean;
    status: string;
    positionId?: string;
    message: string;
    routes?: MultiDappRoute[];
  };
  try {
    result = await executeSmartCopySignalForRuleLockedInner(env, ruleSnapshot, signal);
  } catch (err) {
    releaseExecutionIdempotency(idemKey);
    throw err;
  }

  if (result.ok) {
    completeExecutionIdempotency(idemKey, result);
  } else {
    releaseExecutionIdempotency(idemKey);
  }
  return result;
}

async function executeSmartCopySignalForRuleLockedInner(
  env: Env,
  ruleSnapshot: CopyFollowRuleRow,
  signal: {
    chainId: string;
    tokenAddress: string;
    tokenSymbol?: string;
    tokenName?: string;
    side?: 'BUY' | 'SELL';
    traderSizeUsd?: number;
    idempotencyKey?: string;
  }
): Promise<{
  ok: boolean;
  status: string;
  positionId?: string;
  message: string;
  routes?: MultiDappRoute[];
}> {
  const rule =
    (await env.DB.prepare(`SELECT * FROM copy_follow_rules WHERE id = ? AND user_id = ? LIMIT 1`)
      .bind(ruleSnapshot.id, ruleSnapshot.user_id)
      .first<CopyFollowRuleRow>()
      .catch(() => null)) ?? ruleSnapshot;

  const side = signal.side || 'BUY';

  // Handle Copy Sells: if trader sold and user enabled copy_sells, close matching open positions at live market price
  if (side === 'SELL' && rule.copy_sells) {
    // QA-010 / QA009-ASSET (P1): this predicate used to select the rows to CLOSE with
    // `LOWER(token_address) = LOWER(?)` and no chain term at all. Two independent defects in one line:
    //   (a) Solana mints are base58 — case IS identity — so `LOWER()` merged the exact QA009-D pair of
    //       DISTINCT addresses into one asset and this loop closed a position the trader never sold;
    //   (b) with no `chain_id` term, the same hex on Ethereum matched a Base signal.
    // `assetSqlMatch` builds the composite (canonical network + address canonicalised by that network's
    // alphabet) and fails CLOSED: an unresolvable chain label matches only an identical label, an absent
    // one matches nothing. It never widens a match, which is the acceptance criterion QA set.
    const sellAssetMatch = assetSqlMatch(
      { chainColumn: 'chain_id', addressColumn: 'token_address' },
      signal.chainId,
      signal.tokenAddress
    );
    const openMatch = await env.DB.prepare(
      `SELECT * FROM copy_positions_v2
       WHERE user_id = ? AND rule_id = ? AND ${sellAssetMatch.sql} AND status = 'OPEN'`
    )
      .bind(rule.user_id, rule.id, ...sellAssetMatch.params)
      .all<CopyPositionV2Row>();

    let closedCount = 0;
    for (const pos of openMatch.results) {
      const pools = await getDexTokenPools(pos.chain_id, pos.token_address).catch(() => []);
      const livePx = Number(pools[0]?.priceUsd || pos.current_price_usd || pos.entry_price_usd);
      await closeCopyPositionV2(env, pos, livePx, 'Copy Sell (فروش همراه تریدر)');
      closedCount++;
    }
    return {
      ok: true,
      status: 'COPY_SELL_EXECUTED',
      message: `${closedCount} پوزیشن همراه با فروش تریدر بسته شد.`,
    };
  }

  const botCfgRow = await env.DB.prepare(
    `SELECT trading_mode, bot_budget_mode, bot_budget_usd, bot_budget_pct, paper_balance, risk_profile_json
     FROM bot_configs WHERE user_id = ? LIMIT 1`
  )
    .bind(rule.user_id)
    .first<CapitalConfigInput>()
    .catch(() => null);
  const userIsPaper = (String(botCfgRow?.trading_mode || 'PAPER')).toUpperCase() === 'PAPER';
  const effectiveExecutionMode: CopyFollowRuleRow['execution_mode'] = userIsPaper ? 'PAPER_SIMULATOR' : rule.execution_mode;

  // 0. Enforce onboarding + account verification + 3% server profit-fee standing before opening LIVE copy trades
  if (!userIsPaper) {
    const onboardingGate = await checkPreTradeOnboardingGate(env.DB, rule.user_id);
    if (!onboardingGate.ok) {
      return {
        ok: false,
        status: onboardingGate.code || 'ONBOARDING_GATE_REQUIRED',
        message: onboardingGate.error || 'ابتدا حالت معاملاتی و قوانین ریسک را در پنل تایید کنید.',
      };
    }
    const liveVer = await enforceLiveVerificationOrFail(env, rule.user_id);
    if (!liveVer.ok) {
      return {
        ok: false,
        status: liveVer.code || 'LIVE_VERIFICATION_REQUIRED',
        message: liveVer.errorFa || 'برای اجرای کپی‌ترید واقعی تایید هویت حساب الزامی است.',
      };
    }
    if (effectiveExecutionMode !== 'TRUST_ONE_CLICK') {
      const feeCheck = await checkLiveFeeEnforcement(env.DB, rule.user_id);
      if (!feeCheck.allowed) {
        return {
          ok: false,
          status: 'FEE_SETTLEMENT_REQUIRED',
          message: feeCheck.reasonFa || 'کپی‌ترید لایو تا تسویه کارمزد ۳٪ معوق قفل شده است (پوزیشن‌های باز همچنان مدیریت می‌شوند).',
        };
      }
    }
  }

  // 1. Check daily loss limit, isolated rule margin & global cross-engine capital budget cap
  if (rule.daily_loss_used_usd >= rule.daily_max_loss_usd) {
    return { ok: false, status: 'DAILY_LOSS_LIMIT', message: 'سقف ضرر روزانه این تریدر پر شده است.' };
  }

  const availableMargin = Math.max(0, Number(rule.allocated_margin_usd) - Number(rule.used_margin_usd));
  let desiredMargin = Number(rule.order_size_usd || 25);
  if (rule.sizing_mode === 'PCT_ALLOCATION') {
    desiredMargin = (Number(rule.allocated_margin_usd) * Number(rule.order_size_pct || 15)) / 100;
  } else if (rule.sizing_mode === 'PROPORTIONAL' && signal.traderSizeUsd) {
    desiredMargin = Math.min(Number(rule.order_size_usd), Math.max(10, signal.traderSizeUsd * 0.05));
  }
  const ruleCappedDesired = Number(Math.min(availableMargin, Math.max(5, desiredMargin)).toFixed(2));

  if (availableMargin < 5 || ruleCappedDesired < 5) {
    return { ok: false, status: 'INSUFFICIENT_RULE_MARGIN', message: 'مارجین آزاد اختصاص‌یافته به این تریدر کافی نیست.' };
  }

  let liveBalanceArg: { free?: number; total?: number } | null = null;
  if (!userIsPaper) {
    const liveWallet = await getTrustWalletLiveTotalUsd(env.DB, rule.user_id, { useFullCache: true }).catch(() => null);
    if (liveWallet && liveWallet.hasWallet && Number(liveWallet.totalUsd) > 0) {
      liveBalanceArg = { free: Number(liveWallet.totalUsd), total: Number(liveWallet.totalUsd) };
    }
  }

  const capSummary = await resolveUserCapitalSummary(
    env.DB,
    rule.user_id,
    botCfgRow ?? { trading_mode: userIsPaper ? 'PAPER' : 'LIVE' },
    liveBalanceArg
  );
  const enforceGlobalBudget = userIsPaper || capSummary.isCapped || liveBalanceArg !== null;
  let globalBudgetCapNote = '';
  desiredMargin = ruleCappedDesired;
  if (enforceGlobalBudget) {
    if (capSummary.remainingBudgetUsd < 5) {
      return {
        ok: false,
        status: 'BOT_BUDGET_CAP_REACHED',
        message: `سقف سرمایه سراسری ربات ($${capSummary.effectiveCapitalUsd.toFixed(2)}) پر شده است (مصرف/رزرو فعلی: $${capSummary.usedMarginUsd.toFixed(2)}، باقی‌مانده: $${capSummary.remainingBudgetUsd.toFixed(2)}).`,
      };
    }
    if (desiredMargin > capSummary.remainingBudgetUsd) {
      desiredMargin = Number(Math.min(desiredMargin, capSummary.remainingBudgetUsd).toFixed(2));
      globalBudgetCapNote = ` | محدودشده به بودجه آزاد مجاز ($${desiredMargin.toFixed(2)} از سقف $${capSummary.effectiveCapitalUsd.toFixed(2)})`;
    }
    if (desiredMargin < 5) {
      return {
        ok: false,
        status: 'BOT_BUDGET_CAP_REACHED',
        message: `بودجه آزاد باقی‌مانده ($${capSummary.remainingBudgetUsd.toFixed(2)}) برای حداقل معامله کپی ($5) کافی نیست.`,
      };
    }
  }

  // 2. Check max open positions for this trader
  const openCntRow = await env.DB.prepare(
    `SELECT COUNT(*) as cnt FROM copy_positions_v2 WHERE rule_id = ? AND status IN ('OPEN', 'PENDING_TRUST_SIGN')`
  )
    .bind(rule.id)
    .first<{ cnt: number }>();
  if (Number(openCntRow?.cnt ?? 0) >= Number(rule.max_open_positions || 4)) {
    return { ok: false, status: 'MAX_OPEN_REACHED', message: 'حداکثر تعداد پوزیشن همزمان این تریدر پر است.' };
  }

  // 3. Only New Positions filter
  if (rule.only_new_positions) {
    // QA-010 / QA009-ASSET: same composite identity as the copy-sell match above. With `LOWER()` alone a
    // case-flipped Solana mint looked "already owned" and a genuinely new token was refused
    // (SKIPPED_DUPLICATE_TOKEN), while an Ethereum row blocked a Base buy of a different asset.
    const dupAssetMatch = assetSqlMatch(
      { chainColumn: 'chain_id', addressColumn: 'token_address' },
      signal.chainId,
      signal.tokenAddress
    );
    const alreadyOwned = await env.DB.prepare(
      `SELECT id FROM copy_positions_v2 WHERE user_id = ? AND ${dupAssetMatch.sql} AND status IN ('OPEN', 'PENDING_TRUST_SIGN') LIMIT 1`
    )
      .bind(rule.user_id, ...dupAssetMatch.params)
      .first();
    if (alreadyOwned) {
      return { ok: false, status: 'SKIPPED_DUPLICATE_TOKEN', message: 'فیلتر فقط پوزیشن جدید: این توکن هم‌اکنون باز است.' };
    }
  }

  // 4. Resolve live pair from DexScreener + Run Rug & Honeypot Scan
  const pools = await getDexTokenPools(signal.chainId, signal.tokenAddress).catch(() => []);
  const pair = pools[0] ?? (await searchDexPairs(signal.tokenAddress).catch(() => []))[0] ?? null;
  const priceUsd = Number(pair?.priceUsd || 0.0001);
  const liqUsd = Number(pair?.liquidity?.usd || 0);
  const mcap = Number(pair?.marketCap || pair?.fdv || 0);
  const tokenSym = signal.tokenSymbol || pair?.baseToken.symbol || 'TOKEN';
  const tokenName = signal.tokenName || pair?.baseToken.name || tokenSym;

  const safety = await runTokenRugAndSafetyScan(env, signal.chainId, signal.tokenAddress, pair);
  const routes = buildMultiDappRoutes(signal.chainId, signal.tokenAddress, pair?.url);
  const primaryLink = buildTrustWalletSwapLinks(signal.chainId, signal.tokenAddress, pair?.url);

  // Market cap & liquidity filters
  if (pair && rule.min_liquidity_usd > 0 && liqUsd < rule.min_liquidity_usd) {
    return { ok: false, status: 'SKIPPED_LOW_LIQ', message: `نقدینگی ($${Math.round(liqUsd)}) کمتر از حداقل مجاز است.` };
  }
  if (pair && mcap > 0 && (mcap < rule.min_mcap_usd || mcap > rule.max_mcap_usd)) {
    return { ok: false, status: 'SKIPPED_MCAP', message: `مارکت‌کپ ($${Math.round(mcap).toLocaleString()}) خارج از محدوده فیلتر است.` };
  }

  // Anti-Rug / Honeypot check
  const posId = randomId('cpos');
  if (safety.isHoneypot || safety.safetyScore < rule.min_safety_score) {
    await env.DB.prepare(
      `INSERT INTO copy_positions_v2 (
         id, user_id, rule_id, trader_kind, trader_id, trader_label, execution_mode, chain_id, dex_name,
         token_address, token_symbol, token_name, direction, margin_usd, entry_price_usd, current_price_usd,
         qty_tokens, remaining_pct, safety_score, ai_guard_note, status, trust_dapp_url
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'SKIPPED_SAFETY', ?)`
    )
      .bind(
        posId,
        rule.user_id,
        rule.id,
        rule.trader_kind,
        rule.trader_id,
        rule.trader_label,
        rule.execution_mode,
        signal.chainId,
        primaryLink.dexName,
        signal.tokenAddress,
        tokenSym,
        tokenName,
        rule.reverse_copy ? 'SHORT' : 'BUY',
        desiredMargin,
        priceUsd,
        priceUsd,
        safety.safetyScore,
        `ضدراگ رد کرد: ${safety.flags[0] || `امتیاز ${safety.safetyScore} < ${rule.min_safety_score}`}`,
        routes[0]?.trustWalletDappUrl || primaryLink.trustWalletDappUrl
      )
      .run();

    return {
      ok: false,
      status: 'SKIPPED_SAFETY',
      positionId: posId,
      message: `فیلتر ضدراگ دلارینو خرید ${tokenSym} را رد کرد (امتیاز ${safety.safetyScore}/100).`,
    };
  }

  // Optional AI-Guard check
  let aiNote = `امتیاز ایمنی ${safety.safetyScore}/100 (${safety.sourcesUsed.join(' + ')})`;
  if (rule.ai_guard_enabled && pair) {
    const aiCheck = await evaluateAiGuardForToken(env, pair, safety, rule.trader_label);
    aiNote = aiCheck.note;
    if (!aiCheck.approved) {
      await env.DB.prepare(
        `INSERT INTO copy_positions_v2 (
           id, user_id, rule_id, trader_kind, trader_id, trader_label, execution_mode, chain_id, dex_name,
           token_address, token_symbol, token_name, direction, margin_usd, entry_price_usd, current_price_usd,
           qty_tokens, remaining_pct, safety_score, ai_guard_note, status, trust_dapp_url
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'SKIPPED_AI', ?)`
      )
        .bind(
          posId,
          rule.user_id,
          rule.id,
          rule.trader_kind,
          rule.trader_id,
          rule.trader_label,
          rule.execution_mode,
          signal.chainId,
          primaryLink.dexName,
          signal.tokenAddress,
          tokenSym,
          tokenName,
          rule.reverse_copy ? 'SHORT' : 'BUY',
          desiredMargin,
          priceUsd,
          priceUsd,
          safety.safetyScore,
          aiNote,
          routes[0]?.trustWalletDappUrl || primaryLink.trustWalletDappUrl
        )
        .run();

      return { ok: false, status: 'SKIPPED_AI', positionId: posId, message: aiNote };
    }
  }

  if (globalBudgetCapNote) {
    aiNote = `${aiNote}${globalBudgetCapNote}`;
  }

  // Re-verify global capital cap immediately before atomic debit & insert to guard against concurrent mutations
  if (enforceGlobalBudget) {
    const preFillCap = await resolveUserCapitalSummary(
      env.DB,
      rule.user_id,
      botCfgRow ?? { trading_mode: userIsPaper ? 'PAPER' : 'LIVE' },
      liveBalanceArg
    );
    if (preFillCap.remainingBudgetUsd < 5) {
      return {
        ok: false,
        status: 'BOT_BUDGET_CAP_REACHED',
        message: `سقف سرمایه سراسری ربات ($${preFillCap.effectiveCapitalUsd.toFixed(2)}) پر شده است (باقی‌مانده: $${preFillCap.remainingBudgetUsd.toFixed(2)}).`,
      };
    }
    if (desiredMargin > preFillCap.remainingBudgetUsd) {
      desiredMargin = Number(Math.min(desiredMargin, preFillCap.remainingBudgetUsd).toFixed(2));
      aiNote = `${aiNote} | تعدیل به سقف آزاد لحظه‌ای ($${desiredMargin.toFixed(2)})`;
    }
    if (desiredMargin < 5) {
      return {
        ok: false,
        status: 'BOT_BUDGET_CAP_REACHED',
        message: `بودجه آزاد باقی‌مانده ($${preFillCap.remainingBudgetUsd.toFixed(2)}) برای حداقل معامله کپی ($5) کافی نیست.`,
      };
    }
  }

  const qtyTokens = priceUsd > 0 ? desiredMargin / priceUsd : 0;
  const isOneClickTrust = !userIsPaper && effectiveExecutionMode === 'TRUST_ONE_CLICK';
  const isPaperCopy = userIsPaper || effectiveExecutionMode === 'PAPER_SIMULATOR';
  const nextStatus: CopyPositionV2Row['status'] = isOneClickTrust ? 'PENDING_TRUST_SIGN' : 'OPEN';
  const normalizedSignalChain = normalizeDexChainId(signal.chainId);
  let txHash: string | null = null;
  let paperDebited = false;

  if (isPaperCopy) {
    const debit = await atomicDebitPaperBalance(env.DB, rule.user_id, desiredMargin);
    if (!debit.ok) {
      return {
        ok: false,
        status: 'INSUFFICIENT_PAPER_BALANCE',
        message: `موجودی آزاد دمو ($${debit.balanceAfter.toFixed(2)}) برای کپی $${desiredMargin.toFixed(2)} کافی نیست.`,
      };
    }
    await recordPaperWalletLedger(env.DB, {
      userId: rule.user_id,
      eventType: 'COPY_OPEN',
      amountUsd: -desiredMargin,
      balanceAfter: debit.balanceAfter,
      note: `کپی‌ترید دمو ${tokenSym} از ${rule.trader_label}`,
    });
    txHash = `paper_copy_${posId}`;
    paperDebited = true;
    aiNote = `${aiNote} | شبیه‌ساز دمو با قیمت لحظه‌ای DexScreener (کسر از موجودی دمو)`;
  } else if (!isOneClickTrust) {
    const chLower = normalizeDexChainId(signal.chainId);
    if (chLower === 'solana' && !rule.reverse_copy) {
      const liveSwap = await executeLiveSolanaVaultJupiterSwap(
        env,
        rule.user_id,
        signal.tokenAddress,
        desiredMargin,
        Number(rule.max_slippage_pct || 15) * 100
      );
      txHash = liveSwap.txHash;
      aiNote = `${aiNote} | ${liveSwap.note}`;
    } else if (!rule.reverse_copy && EVM_CHAIN_CONFIG[chLower]) {
      const evmSwap = await executeLiveEvmVaultSwap(
        env,
        rule.user_id,
        chLower,
        signal.tokenAddress,
        desiredMargin,
        Number(rule.max_slippage_pct || 10)
      );
      txHash = evmSwap.txHash;
      aiNote = `${aiNote} | ${evmSwap.note}`;
    } else {
      aiNote = `${aiNote} | رصد خودکار خزانه با قیمت لحظه‌ای DexScreener`;
    }
  }

  const dappUrl = routes[0]?.trustWalletDappUrl || primaryLink.trustWalletDappUrl;

  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO copy_positions_v2 (
           id, user_id, rule_id, trader_kind, trader_id, trader_label, execution_mode, chain_id, dex_name,
           token_address, token_symbol, token_name, direction, margin_usd, entry_price_usd, current_price_usd,
           qty_tokens, remaining_pct, safety_score, ai_guard_note, status, trust_dapp_url, tx_hash
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 100, ?, ?, ?, ?, ?)`
      ).bind(
        posId,
        rule.user_id,
        rule.id,
        rule.trader_kind || 'SMART_WALLET',
        rule.trader_id,
        rule.trader_label || rule.trader_id || 'Smart Trader',
        effectiveExecutionMode,
        normalizedSignalChain,
        primaryLink.dexName || 'DEX',
        signal.tokenAddress,
        tokenSym || 'TOKEN',
        tokenName || tokenSym || 'Token',
        rule.reverse_copy ? 'SHORT' : 'BUY',
        desiredMargin,
        priceUsd,
        priceUsd,
        qtyTokens,
        safety.safetyScore ?? 75,
        aiNote || '',
        nextStatus,
        dappUrl ?? null,
        txHash ?? null
      ),
      env.DB.prepare(
        `UPDATE copy_follow_rules SET used_margin_usd = used_margin_usd + ?, updated_at = datetime('now') WHERE id = ?`
      ).bind(desiredMargin, rule.id),
    ]);
  } catch (batchErr) {
    if (paperDebited) {
      const refundedBal = await atomicCreditPaperBalance(env.DB, rule.user_id, desiredMargin).catch(() => null);
      if (refundedBal !== null) {
        await recordPaperWalletLedger(env.DB, {
          userId: rule.user_id,
          eventType: 'COPY_OPEN_ROLLBACK',
          amountUsd: desiredMargin,
          balanceAfter: refundedBal,
          note: `برگشت وجه دمو به علت خطای ثبت کپی‌ترید ${tokenSym}`,
        }).catch(() => {});
      }
    }
    throw batchErr;
  }

  // Send in-app notification & Telegram push if user linked Telegram
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, kind, title, body)
     VALUES (?, ?, 'COPY_TRADE', ?, ?)`
  )
    .bind(
      randomId('ntf'),
      rule.user_id,
      isOneClickTrust
        ? `🐋 سیگنال آماده امضا در Trust Wallet: ${tokenSym}`
        : `⚡ کپی‌ترید خودکار انجام شد: ${tokenSym}`,
      `تریدر ${rule.trader_label} روی ${signal.chainId.toUpperCase()} وارد ${tokenSym} شد ($${desiredMargin}). ${aiNote}`
    )
    .run()
    .catch(() => {});

  const tgUser = await env.DB.prepare(
    `SELECT u.telegram_id, bc.notifications_enabled, bc.notification_prefs_json
     FROM users u LEFT JOIN bot_configs bc ON bc.user_id = u.id WHERE u.id = ? LIMIT 1`
  )
    .bind(rule.user_id)
    .first<{ telegram_id: string | null; notifications_enabled: number | null; notification_prefs_json?: string | null }>()
    .catch(() => null);

  const tp1Price = priceUsd > 0 ? Number((priceUsd * (1 + Number(rule.tp1_pct || 25) / 100)).toPrecision(5)) : null;
  const slPrice = priceUsd > 0 ? Number((priceUsd * (1 - Number(rule.stop_loss_pct || 12) / 100)).toPrecision(5)) : null;

  // Record as a first-class Copy-Trade signal (DB + signals radar), while the single formatted Telegram card is sent below with inline execution buttons
  await publishCopyTradeSignal(env, {
    userId: rule.user_id,
    traderName: rule.trader_label,
    traderKind: rule.trader_kind === 'SMART_WALLET' ? 'SMART_WALLET' : 'SITE_TRADER',
    chainId: signal.chainId,
    symbol: tokenSym,
    direction: rule.reverse_copy ? 'SHORT' : 'BUY',
    leverage: 1,
    entryPrice: priceUsd >= 1 ? priceUsd.toFixed(4) : priceUsd.toPrecision(4),
    stopLoss: slPrice,
    tp1: tp1Price,
    traderAmountUsd: signal.traderSizeUsd ?? null,
    userAllocUsd: desiredMargin,
    actionNote: aiNote,
    trustWalletSwapUrl: isOneClickTrust ? dappUrl : undefined,
    skipTelegramSend: true,
  }).catch(() => {});

  const botToken = tgUser?.telegram_id ? await resolveTelegramBotToken(env) : '';
  const copyAllowed =
    tgUser?.notifications_enabled !== 0 &&
    shouldDeliverEngineSignalToUser(tgUser?.notification_prefs_json, {
      engine: 'COPY_TRADE',
      direction: rule.reverse_copy ? 'SHORT' : 'LONG',
    });
  if (tgUser?.telegram_id && botToken && copyAllowed) {
    const tgClient = new TelegramBotClient(botToken);
    const msg =
      `${isOneClickTrust ? '🐋 **سیگنال کپی‌ترید آماده امضا در Trust Wallet**' : '⚡ **کپی‌ترید خودکار انجام شد**'}\n\n` +
      `👤 تریدر: **${rule.trader_label}**\n` +
      `🪙 توکن: **${tokenSym}** (${signal.chainId.toUpperCase()})\n` +
      `💵 مارجین اختصاصی: **$${desiredMargin}** | اسلیپیج مجاز: **${rule.max_slippage_pct}%**\n` +
      `🛡 امنیت ضدراگ: **${safety.safetyScore}/100** (${safety.verdict})\n` +
      `🎯 تنظیمات خروج: TP1 +${rule.tp1_pct}% | TP2 +${rule.tp2_pct}% | SL -${rule.stop_loss_pct}%\n` +
      `🤖 ${aiNote}`;

    const inlineKeyboard = isOneClickTrust
      ? [
          [{ text: `🦊 خرید سریع در ${primaryLink.dexName}`, url: dappUrl }],
          [
            { text: '✅ ثبت شد (تایید ورود)', callback_data: `cpos_act:${posId}:CONFIRM` },
            { text: '❌ رد کردن', callback_data: `cpos_act:${posId}:DISMISS` },
          ],
        ]
      : [
          [{ text: `📊 مشاهده در DexScreener`, url: primaryLink.dexScreenerUrl }],
          [{ text: '💸 فروش اضطراری ۱۰۰٪', callback_data: `cpos_act:${posId}:SELL100` }],
        ];

    await tgClient.sendMessage(tgUser.telegram_id, msg, { inlineKeyboard }).catch(() => {});
  }

  return {
    ok: true,
    status: nextStatus,
    positionId: posId,
    message: isOneClickTrust
      ? `سفارش آماده امضای Trust Wallet برای ${tokenSym} ساخته شد و در وب/تلگرام ارسال گردید.`
      : `پوزیشن ${tokenSym} به مبلغ $${desiredMargin} با موفقیت کپی شد.`,
    routes,
  };
}

export async function closeCopyPositionV2(
  env: Env,
  pos: CopyPositionV2Row,
  exitPriceUsd: number,
  reason: string
): Promise<void> {
  const fresh = await env.DB.prepare(`SELECT * FROM copy_positions_v2 WHERE id = ? LIMIT 1`)
    .bind(pos.id)
    .first<CopyPositionV2Row>()
    .catch(() => null);
  if (!fresh || fresh.status !== 'OPEN') {
    return;
  }

  const isPaper = isPaperCopyPositionRow(fresh);
  let liveSellNote = '';
  if (!isPaper && fresh.direction !== 'SHORT' && fresh.tx_hash && !fresh.tx_hash.startsWith('paper_')) {
    const chLower = normalizeDexChainId(fresh.chain_id);
    if (chLower === 'solana') {
      const sellRes = await executeLiveSolanaVaultSellSwap(env, fresh.user_id, fresh.token_address, 100, 1500).catch(
        () => null
      );
      if (sellRes?.txHash) liveSellNote = ` | SELL TX: ${sellRes.txHash}`;
      else if (sellRes?.note) liveSellNote = ` | ${sellRes.note}`;
    } else if (EVM_CHAIN_CONFIG[chLower]) {
      const sellRes = await executeLiveEvmVaultSellSwap(
        env,
        fresh.user_id,
        chLower,
        fresh.token_address,
        100,
        10
      ).catch(() => null);
      if (sellRes?.txHash) liveSellNote = ` | SELL TX: ${sellRes.txHash}`;
      else if (sellRes?.note) liveSellNote = ` | ${sellRes.note}`;
    }
  }

  const entry = Math.max(1e-12, Number(fresh.entry_price_usd));
  const rawPct = ((exitPriceUsd - entry) / entry) * 100;
  const dirPct = fresh.direction === 'SHORT' ? -rawPct : rawPct;
  const remMargin = Number(fresh.margin_usd) * (Math.max(0, Number(fresh.remaining_pct)) / 100);
  const closingLegPnlUsd = (remMargin * dirPct) / 100;
  const finalUsd = closingLegPnlUsd + Number(fresh.pnl_usd || 0);
  const lossIncrement = finalUsd < 0 ? Math.abs(finalUsd) : 0;

  const closeUpd = await env.DB.prepare(
    `UPDATE copy_positions_v2
     SET current_price_usd = ?, pnl_pct = ?, pnl_usd = ?, remaining_pct = 0, status = 'CLOSED',
         ai_guard_note = COALESCE(ai_guard_note, '') || ' | ' || ?, closed_at = datetime('now')
     WHERE id = ? AND status = 'OPEN'`
  )
    .bind(exitPriceUsd, Number(dirPct.toFixed(2)), Number(finalUsd.toFixed(2)), `${reason}${liveSellNote}`, fresh.id)
    .run();

  if (!closeUpd.meta?.changes || closeUpd.meta.changes < 1) {
    return;
  }

  await env.DB.prepare(
    `UPDATE copy_follow_rules
     SET used_margin_usd = MAX(0, used_margin_usd - ?),
         daily_loss_used_usd = daily_loss_used_usd + ?,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(round2(remMargin), Number(lossIncrement.toFixed(2)), fresh.rule_id)
    .run();

  if (isPaper) {
    // Only credit back remaining margin + this closing leg's PnL (partial TP legs were already credited when executed)
    const creditBack = Math.max(0, remMargin + closingLegPnlUsd);
    const nextBal = await atomicCreditPaperBalance(env.DB, fresh.user_id, creditBack);
    await recordPaperWalletLedger(env.DB, {
      userId: fresh.user_id,
      eventType: 'COPY_CLOSE',
      amountUsd: round2(closingLegPnlUsd),
      balanceAfter: nextBal,
      note: `بستن کپی‌ترید ${fresh.token_symbol} (${reason})`,
    });
  } else {
    await recordProfitShareServerFee(env.DB, {
      userId: fresh.user_id,
      tradeId: fresh.id,
      source: 'COPY_V2_LIVE',
      symbol: fresh.token_symbol,
      mode: 'LIVE',
      realizedPnlUsd: finalUsd,
      tradeAmountUsd: Number(fresh.margin_usd || 0),
    }).catch(() => {});
  }
}

export async function partialCloseCopyPositionV2(
  env: Env,
  pos: CopyPositionV2Row,
  sellShareOfRemainingPct: number,
  exitPriceUsd: number,
  reason: string
): Promise<{
  ok: boolean;
  closedFully: boolean;
  remainingPct: number;
  realizedLegUsd: number;
  status: string;
}> {
  const fresh = await env.DB.prepare(`SELECT * FROM copy_positions_v2 WHERE id = ? LIMIT 1`)
    .bind(pos.id)
    .first<CopyPositionV2Row>()
    .catch(() => null);
  if (!fresh || fresh.status !== 'OPEN') {
    return {
      ok: false,
      closedFully: false,
      remainingPct: Number(fresh?.remaining_pct ?? 0),
      realizedLegUsd: 0,
      status: fresh?.status || 'NOT_FOUND',
    };
  }

  const curRemPct = Math.max(0, Number(fresh.remaining_pct));
  const share = Math.max(1, Math.min(100, sellShareOfRemainingPct));
  const soldInitialPct = Number(((curRemPct * share) / 100).toFixed(1));
  const nextRemPct = Number((curRemPct - soldInitialPct).toFixed(1));

  if (share >= 99 || nextRemPct <= 1) {
    await closeCopyPositionV2(env, fresh, exitPriceUsd, reason);
    return {
      ok: true,
      closedFully: true,
      remainingPct: 0,
      realizedLegUsd: 0,
      status: 'CLOSED',
    };
  }

  const isPaper = isPaperCopyPositionRow(fresh);
  let liveSellNote = '';
  if (!isPaper && fresh.direction !== 'SHORT' && fresh.tx_hash && !fresh.tx_hash.startsWith('paper_')) {
    const chLower = normalizeDexChainId(fresh.chain_id);
    if (chLower === 'solana') {
      const sellRes = await executeLiveSolanaVaultSellSwap(env, fresh.user_id, fresh.token_address, share, 1500).catch(
        () => null
      );
      if (sellRes?.txHash) liveSellNote = ` | PARTIAL TX: ${sellRes.txHash}`;
      else if (sellRes?.note) liveSellNote = ` | ${sellRes.note}`;
    } else if (EVM_CHAIN_CONFIG[chLower]) {
      const sellRes = await executeLiveEvmVaultSellSwap(
        env,
        fresh.user_id,
        chLower,
        fresh.token_address,
        share,
        10
      ).catch(() => null);
      if (sellRes?.txHash) liveSellNote = ` | PARTIAL TX: ${sellRes.txHash}`;
      else if (sellRes?.note) liveSellNote = ` | ${sellRes.note}`;
    }
  }

  const entry = Math.max(1e-12, Number(fresh.entry_price_usd));
  const rawPct = ((exitPriceUsd - entry) / entry) * 100;
  const dirPct = fresh.direction === 'SHORT' ? -rawPct : rawPct;
  const marginFreed = Number(fresh.margin_usd) * (soldInitialPct / 100);
  const legPnlUsd = (marginFreed * dirPct) / 100;
  const updatedPnlUsd = Number(fresh.pnl_usd || 0) + legPnlUsd;

  const upd = await env.DB.prepare(
    `UPDATE copy_positions_v2
     SET current_price_usd = ?, pnl_pct = ?, peak_pnl_pct = MAX(peak_pnl_pct, ?),
         pnl_usd = ?, remaining_pct = ?,
         ai_guard_note = COALESCE(ai_guard_note, '') || ' | ' || ?
     WHERE id = ? AND status = 'OPEN'`
  )
    .bind(
      exitPriceUsd,
      Number(dirPct.toFixed(2)),
      Number(dirPct.toFixed(2)),
      Number(updatedPnlUsd.toFixed(2)),
      nextRemPct,
      `${reason} (${soldInitialPct.toFixed(0)}%)${liveSellNote}`,
      fresh.id
    )
    .run();

  if (!upd.meta?.changes || upd.meta.changes < 1) {
    return { ok: false, closedFully: false, remainingPct: curRemPct, realizedLegUsd: 0, status: 'CONFLICT' };
  }

  await env.DB.prepare(
    `UPDATE copy_follow_rules
     SET used_margin_usd = MAX(0, used_margin_usd - ?), updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(round2(marginFreed), fresh.rule_id)
    .run()
    .catch(() => {});

  if (isPaper) {
    const creditUsd = Math.max(0, marginFreed + legPnlUsd);
    const nextBal = await atomicCreditPaperBalance(env.DB, fresh.user_id, creditUsd);
    await recordPaperWalletLedger(env.DB, {
      userId: fresh.user_id,
      eventType: 'COPY_PARTIAL_TP',
      amountUsd: round2(legPnlUsd),
      balanceAfter: nextBal,
      note: `فروش ${share.toFixed(0)}% کپی‌ترید ${fresh.token_symbol} (${reason})`,
    });
  }

  return {
    ok: true,
    closedFully: false,
    remainingPct: nextRemPct,
    realizedLegUsd: round2(legPnlUsd),
    status: 'OPEN',
  };
}

export async function reconcileCopyPositionsV2(env: Env, userId?: string): Promise<number> {
  const selectCols = `
    SELECT p.*,
           COALESCE(r.tp1_pct, 25) AS tp1_pct,
           COALESCE(r.tp1_sell_pct, 40) AS tp1_sell_pct,
           COALESCE(r.tp2_pct, 60) AS tp2_pct,
           COALESCE(r.tp2_sell_pct, 40) AS tp2_sell_pct,
           COALESCE(r.tp3_pct, 120) AS tp3_pct,
           COALESCE(r.moonbag_pct, 0) AS moonbag_pct,
           COALESCE(r.stop_loss_pct, 15) AS stop_loss_pct,
           COALESCE(r.trailing_activate_pct, 25) AS trailing_activate_pct,
           COALESCE(r.trailing_drop_pct, 10) AS trailing_drop_pct,
           COALESCE(r.break_even_pct, 15) AS break_even_pct,
           COALESCE(r.time_limit_hours, 72) AS time_limit_hours,
           COALESCE(r.dev_sell_auto_exit, 1) AS dev_sell_auto_exit
    FROM copy_positions_v2 p
    LEFT JOIN copy_follow_rules r ON r.id = p.rule_id`;

  const query = userId
    ? `${selectCols} WHERE p.user_id = ? AND p.status = 'OPEN' LIMIT 40`
    : `${selectCols} WHERE p.status = 'OPEN' LIMIT 40`;

  type ReconcileCopyRow = CopyPositionV2Row & {
    tp1_pct: number;
    tp1_sell_pct: number;
    tp2_pct: number;
    tp2_sell_pct: number;
    tp3_pct: number;
    moonbag_pct: number;
    stop_loss_pct: number;
    trailing_activate_pct: number;
    trailing_drop_pct: number;
    break_even_pct: number;
    time_limit_hours: number;
    dev_sell_auto_exit: number;
  };

  const res = await (userId ? env.DB.prepare(query).bind(userId) : env.DB.prepare(query))
    .all<ReconcileCopyRow>()
    .catch(() => ({ results: [] as ReconcileCopyRow[] }));

  if (!res.results.length) return 0;

  let updated = 0;
  for (const pos of res.results) {
    const pools = await getDexTokenPools(pos.chain_id, pos.token_address).catch(() => []);
    const primaryPool = pools[0];
    const fetchedLivePrice = Number(primaryPool?.priceUsd || pos.current_price_usd);
    if (!Number.isFinite(fetchedLivePrice) || fetchedLivePrice <= 0) continue;

    const didUpdate = await runWithUserExecutionLock(pos.user_id, async () => {
      const fresh = await env.DB.prepare(`${selectCols} WHERE p.id = ? AND p.status = 'OPEN' LIMIT 1`)
        .bind(pos.id)
        .first<ReconcileCopyRow>()
        .catch(() => null);
      if (!fresh) return false;

      const livePrice = Number(primaryPool?.priceUsd || fresh.current_price_usd);
      if (!Number.isFinite(livePrice) || livePrice <= 0) return false;

      const entry = Math.max(1e-12, Number(fresh.entry_price_usd));
      const rawPct = ((livePrice - entry) / entry) * 100;
      const pnlPct = fresh.direction === 'SHORT' ? -rawPct : rawPct;
      const peakPct = Math.max(Number(fresh.peak_pnl_pct || 0), pnlPct);

      // Check Dev-Sell / Liquidity Dump Emergency Auto-Exit
      if (fresh.dev_sell_auto_exit && primaryPool) {
        const m5B = Number(primaryPool.txns?.m5?.buys || 0);
        const m5S = Number(primaryPool.txns?.m5?.sells || 0);
        const liqUsd = Number(primaryPool.liquidity?.usd || 0);
        if ((liqUsd > 0 && liqUsd < 2000) || (m5S >= 18 && m5S > m5B * 4.5 && pnlPct < -8)) {
          await closeCopyPositionV2(
            env,
            fresh,
            livePrice,
            'Dev-Sell / Dump Guard Emergency Exit'
          );
          return true;
        }
      }

      // Check Stop Loss or Break-Even (guard break_even_pct > 0 so 0 never triggers immediate SL=0.5%)
      const breakEvenTriggered =
        Boolean(fresh.tp1_hit) || (Number(fresh.break_even_pct) > 0 && peakPct >= Number(fresh.break_even_pct));
      const effectiveSl = breakEvenTriggered ? 0.5 : -Number(fresh.stop_loss_pct || 15);
      if (pnlPct <= effectiveSl) {
        await closeCopyPositionV2(
          env,
          fresh,
          livePrice,
          effectiveSl > 0 ? 'Break-Even Risk-Free Exit' : `Stop Loss (-${fresh.stop_loss_pct}%)`
        );
        return true;
      }

      // Check Trailing Stop (guard trailing_activate_pct > 0)
      if (
        Number(fresh.trailing_activate_pct) > 0 &&
        peakPct >= Number(fresh.trailing_activate_pct) &&
        pnlPct <= peakPct - Number(fresh.trailing_drop_pct || 10)
      ) {
        await closeCopyPositionV2(env, fresh, livePrice, `Trailing Stop (+${pnlPct.toFixed(1)}%)`);
        return true;
      }

      // Check Time Limit (UTC-safe parse)
      const openedMs = parseUtcMs(fresh.opened_at);
      const ageHours = Number.isFinite(openedMs) ? (Date.now() - openedMs) / 3600_000 : 0;
      if (fresh.time_limit_hours > 0 && ageHours >= fresh.time_limit_hours && pnlPct < fresh.tp1_pct) {
        await closeCopyPositionV2(env, fresh, livePrice, `Time Limit (${fresh.time_limit_hours}h)`);
        return true;
      }

      // Tiered TP1 / TP2 / TP3 (preserving Moonbag %)
      let rem = Number(fresh.remaining_pct);
      let realizedUsd = Number(fresh.pnl_usd);
      let tp1Hit = fresh.tp1_hit;
      let tp2Hit = fresh.tp2_hit;
      let tp3Hit = fresh.tp3_hit;
      let soldPctThisTick = 0;
      let realizedThisTick = 0;

      if (!tp1Hit && pnlPct >= fresh.tp1_pct) {
        const sellFrac = Math.min(rem - fresh.moonbag_pct, fresh.tp1_sell_pct);
        if (sellFrac > 0) {
          const legPnl = (fresh.margin_usd * (sellFrac / 100) * pnlPct) / 100;
          realizedUsd += legPnl;
          realizedThisTick += legPnl;
          soldPctThisTick += sellFrac;
          rem -= sellFrac;
        }
        tp1Hit = 1;
      }
      if (!tp2Hit && pnlPct >= fresh.tp2_pct) {
        const sellFrac = Math.min(rem - fresh.moonbag_pct, fresh.tp2_sell_pct);
        if (sellFrac > 0) {
          const legPnl = (fresh.margin_usd * (sellFrac / 100) * pnlPct) / 100;
          realizedUsd += legPnl;
          realizedThisTick += legPnl;
          soldPctThisTick += sellFrac;
          rem -= sellFrac;
        }
        tp2Hit = 1;
      }
      if (!tp3Hit && pnlPct >= fresh.tp3_pct) {
        const sellFrac = Math.max(0, rem - fresh.moonbag_pct);
        if (sellFrac > 0) {
          const legPnl = (fresh.margin_usd * (sellFrac / 100) * pnlPct) / 100;
          realizedUsd += legPnl;
          realizedThisTick += legPnl;
          soldPctThisTick += sellFrac;
          rem -= sellFrac;
        }
        tp3Hit = 1;
        if (rem <= 0.5) {
          await closeCopyPositionV2(env, fresh, livePrice, 'TP3 Full Target');
          return true;
        }
      }

      if (soldPctThisTick > 0) {
        if (!isPaperCopyPositionRow(fresh) && fresh.direction !== 'SHORT' && fresh.tx_hash && !fresh.tx_hash.startsWith('paper_')) {
          const sellSlicePct = Math.max(1, Math.min(100, Math.round((soldPctThisTick / Math.max(1, Number(fresh.remaining_pct))) * 100)));
          const chLower = normalizeDexChainId(fresh.chain_id);
          if (chLower === 'solana') {
            await executeLiveSolanaVaultSellSwap(env, fresh.user_id, fresh.token_address, sellSlicePct, 1500).catch(() => null);
          } else if (EVM_CHAIN_CONFIG[chLower]) {
            await executeLiveEvmVaultSellSwap(env, fresh.user_id, chLower, fresh.token_address, sellSlicePct, 10).catch(() => null);
          }
        }

        const marginFreed = Number(fresh.margin_usd) * (soldPctThisTick / 100);
        await env.DB.prepare(
          `UPDATE copy_follow_rules SET used_margin_usd = MAX(0, used_margin_usd - ?), updated_at = datetime('now') WHERE id = ?`
        )
          .bind(round2(marginFreed), fresh.rule_id)
          .run()
          .catch(() => {});

        if (isPaperCopyPositionRow(fresh)) {
          const nextBal = await atomicCreditPaperBalance(env.DB, fresh.user_id, Math.max(0, marginFreed + realizedThisTick));
          await recordPaperWalletLedger(env.DB, {
            userId: fresh.user_id,
            eventType: 'COPY_PARTIAL_TP',
            amountUsd: round2(realizedThisTick),
            balanceAfter: nextBal,
            note: `سیو سود پله‌ای کپی‌ترید ${fresh.token_symbol} (${soldPctThisTick.toFixed(0)}%)`,
          });
        }
      }

      await env.DB.prepare(
        `UPDATE copy_positions_v2
         SET current_price_usd = ?, pnl_pct = ?, peak_pnl_pct = ?, pnl_usd = ?,
             remaining_pct = ?, tp1_hit = ?, tp2_hit = ?, tp3_hit = ?
         WHERE id = ? AND status = 'OPEN'`
      )
        .bind(
          livePrice,
          Number(pnlPct.toFixed(2)),
          Number(peakPct.toFixed(2)),
          Number(realizedUsd.toFixed(2)),
          Number(rem.toFixed(1)),
          tp1Hit,
          tp2Hit,
          tp3Hit,
          fresh.id
        )
        .run();
      return true;
    });

    if (didUpdate) updated++;
  }

  return updated;
}

const SOLANA_WSOL = 'So11111111111111111111111111111111111111112';
const SOLANA_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOLANA_USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const SOLANA_RPC_ENDPOINTS = [
  'https://api.mainnet-beta.solana.com',
  'https://solana-rpc.publicnode.com',
];
const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const KEYLESS_EVM_RPCS: Record<string, string[]> = {
  bsc: ['https://bsc-dataseed.binance.org', 'https://bsc-rpc.publicnode.com'],
  base: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'],
  arbitrum: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com'],
  ethereum: ['https://ethereum-rpc.publicnode.com', 'https://cloudflare-eth.com'],
  polygon: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon-rpc.com'],
};
const EVM_STABLE_OR_WRAPPED = new Set([
  '0x55d398326f99059ff775485246999027b3197955', // BSC USDT
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', // BSC USDC
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c', // WBNB
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', // WETH
  '0xdac17f958d2ee523a2206206994597c13d831ec7', // ETH USDT
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', // ETH USDC
  '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', // Base USDC
  '0x4200000000000000000000000000000000000006', // Base WETH
  '0xaf88d065e77c8cc2239327c5edb3a432268e5831', // ARB USDC
  '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', // ARB USDT
]);

async function fetchEvmTransferLogFallback(
  chainId: string,
  walletAddress: string
): Promise<{ txHash: string; tokenAddress: string; side: 'BUY' | 'SELL' } | null> {
  const rpcs = KEYLESS_EVM_RPCS[chainId];
  if (!rpcs?.length || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) return null;
  const paddedAddr = `0x000000000000000000000000${walletAddress.slice(2).toLowerCase()}`;

  for (const rpcUrl of rpcs) {
    try {
      const blkRes = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
        signal: AbortSignal.timeout(3500),
      }).catch(() => null);
      if (!blkRes?.ok) continue;
      const blkJson = (await blkRes.json().catch(() => ({}))) as { result?: string };
      const latestBlk = blkJson.result ? parseInt(blkJson.result, 16) : 0;
      if (!latestBlk) continue;
      const fromHex = `0x${Math.max(1, latestBlk - 1200).toString(16)}`;
      const toHex = `0x${latestBlk.toString(16)}`;

      const [inRes, outRes] = await Promise.all([
        fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'eth_getLogs',
            params: [{ fromBlock: fromHex, toBlock: toHex, topics: [ERC20_TRANSFER_TOPIC, null, paddedAddr] }],
          }),
          signal: AbortSignal.timeout(4500),
        }).catch(() => null),
        fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 3,
            method: 'eth_getLogs',
            params: [{ fromBlock: fromHex, toBlock: toHex, topics: [ERC20_TRANSFER_TOPIC, paddedAddr, null] }],
          }),
          signal: AbortSignal.timeout(4500),
        }).catch(() => null),
      ]);

      type RpcLog = { address?: string; transactionHash?: string; blockNumber?: string };
      const inLogs = inRes?.ok ? (((await inRes.json().catch(() => ({}))) as { result?: RpcLog[] }).result || []) : [];
      const outLogs = outRes?.ok ? (((await outRes.json().catch(() => ({}))) as { result?: RpcLog[] }).result || []) : [];

      const candidates: Array<{ blk: number; txHash: string; tokenAddress: string; side: 'BUY' | 'SELL' }> = [];
      for (const l of inLogs) {
        if (l.transactionHash && l.address && !EVM_STABLE_OR_WRAPPED.has(l.address.toLowerCase())) {
          candidates.push({
            blk: l.blockNumber ? parseInt(l.blockNumber, 16) : 0,
            txHash: l.transactionHash,
            tokenAddress: l.address,
            side: 'BUY',
          });
        }
      }
      for (const l of outLogs) {
        if (l.transactionHash && l.address && !EVM_STABLE_OR_WRAPPED.has(l.address.toLowerCase())) {
          candidates.push({
            blk: l.blockNumber ? parseInt(l.blockNumber, 16) : 0,
            txHash: l.transactionHash,
            tokenAddress: l.address,
            side: 'SELL',
          });
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.blk - a.blk);
        const top = candidates[0]!;
        return { txHash: top.txHash, tokenAddress: top.tokenAddress, side: top.side };
      }
      return null;
    } catch {
      continue;
    }
  }
  return null;
}

async function fetchLatestWalletActivity(
  env: Env,
  trader: SmartWalletTraderRow
): Promise<{ txHash: string; tokenAddress: string; tokenSymbol?: string; side: 'BUY' | 'SELL' } | null> {
  const ch = normalizeDexChainId(trader.chain_id || '');
  const addr = trader.wallet_address.trim();

  if (ch === 'solana') {
    // 1) Try Helius Enhanced Transactions if admin configured Helius key
    const helius = await resolveOnchainApiKey(env, 'helius').catch(() => ({ apiKey: null, isActive: false }));
    if (helius.isActive && helius.apiKey) {
      const hRes = await fetch(
        `https://api.helius.xyz/v0/addresses/${encodeURIComponent(addr)}/transactions?api-key=${encodeURIComponent(helius.apiKey)}&limit=5`,
        { signal: AbortSignal.timeout(5000) }
      ).catch(() => null);
      if (hRes?.ok) {
        const txs = (await hRes.json().catch(() => [])) as Array<{
          signature?: string;
          type?: string;
          tokenTransfers?: Array<{ mint?: string; toUserAccount?: string; fromUserAccount?: string }>;
        }>;
        for (const tx of txs) {
          if (!tx.signature) continue;
          const incoming = (tx.tokenTransfers || []).find(
            (t) => t.toUserAccount === addr && t.mint && ![SOLANA_WSOL, SOLANA_USDC, SOLANA_USDT].includes(t.mint)
          );
          if (incoming?.mint) return { txHash: tx.signature, tokenAddress: incoming.mint, side: 'BUY' };
          const outgoing = (tx.tokenTransfers || []).find(
            (t) => t.fromUserAccount === addr && t.mint && ![SOLANA_WSOL, SOLANA_USDC, SOLANA_USDT].includes(t.mint)
          );
          if (outgoing?.mint) return { txHash: tx.signature, tokenAddress: outgoing.mint, side: 'SELL' };
          return { txHash: tx.signature, tokenAddress: '', side: 'BUY' };
        }
      }
    }

    // 2) Keyless Multi-RPC Solana Mainnet fallback (getSignaturesForAddress + getTransaction)
    for (const rpcEndpoint of SOLANA_RPC_ENDPOINTS) {
      const sigRes = await fetch(rpcEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [addr, { limit: 3 }] }),
        signal: AbortSignal.timeout(4500),
      }).catch(() => null);
      if (!sigRes?.ok) continue;
      const sigJson = (await sigRes.json().catch(() => ({}))) as { result?: Array<{ signature?: string; err?: unknown }> };
      const latestSig = (sigJson.result || []).find((s) => s.signature && !s.err)?.signature;
      if (!latestSig) continue;
      if (latestSig === trader.last_seen_tx_hash) return { txHash: latestSig, tokenAddress: '', side: 'BUY' };

      const txRes = await fetch(rpcEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getTransaction',
          params: [latestSig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }],
        }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (!txRes?.ok) return { txHash: latestSig, tokenAddress: '', side: 'BUY' };
      const txJson = (await txRes.json().catch(() => ({}))) as {
        result?: {
          meta?: {
            preTokenBalances?: Array<{ owner?: string; mint?: string; uiTokenAmount?: { uiAmount?: number } }>;
            postTokenBalances?: Array<{ owner?: string; mint?: string; uiTokenAmount?: { uiAmount?: number } }>;
          };
        };
      };
      const post = txJson.result?.meta?.postTokenBalances || [];
      const pre = txJson.result?.meta?.preTokenBalances || [];
      for (const p of post) {
        if (p.owner !== addr || !p.mint || [SOLANA_WSOL, SOLANA_USDC, SOLANA_USDT].includes(p.mint)) continue;
        const beforeAmt = pre.find((b) => b.owner === addr && b.mint === p.mint)?.uiTokenAmount?.uiAmount ?? 0;
        const afterAmt = p.uiTokenAmount?.uiAmount ?? 0;
        if (afterAmt > beforeAmt) return { txHash: latestSig, tokenAddress: p.mint, side: 'BUY' };
        if (afterAmt < beforeAmt) return { txHash: latestSig, tokenAddress: p.mint, side: 'SELL' };
      }
      return { txHash: latestSig, tokenAddress: '', side: 'BUY' };
    }
    return null;
  }

  if (ch === 'tron') {
    const trRes = await fetch(
      `https://apilist.tronscanapi.com/api/transfer/trc20?toAddress=${encodeURIComponent(addr)}&limit=3`,
      { signal: AbortSignal.timeout(4500) }
    ).catch(() => null);
    if (!trRes?.ok) return null;
    const tj = (await trRes.json().catch(() => ({}))) as {
      data?: Array<{ hash?: string; contract_address?: string; tokenName?: string }>;
    };
    const hit = tj.data?.find((d) => d.hash && d.contract_address && d.contract_address !== 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    if (hit?.hash && hit.contract_address) {
      return { txHash: hit.hash, tokenAddress: hit.contract_address, tokenSymbol: hit.tokenName, side: 'BUY' };
    }
    return null;
  }

  if (ch === 'ton') {
    const tonRes = await fetch(
      `https://toncenter.com/api/v2/getTransactions?address=${encodeURIComponent(addr)}&limit=2`,
      { signal: AbortSignal.timeout(4500) }
    ).catch(() => null);
    if (!tonRes?.ok) return null;
    const j = (await tonRes.json().catch(() => ({}))) as {
      result?: Array<{ transaction_id?: { hash?: string } }>;
    };
    const hash = j.result?.[0]?.transaction_id?.hash;
    return hash ? { txHash: hash, tokenAddress: '', side: 'BUY' } : null;
  }

  // EVM chains via Moralis if configured
  const mChain = MORALIS_CHAIN_MAP[ch];
  if (mChain) {
    const moralis = await resolveOnchainApiKey(env, 'moralis').catch(() => ({ apiKey: null, isActive: false }));
    if (moralis.isActive && moralis.apiKey) {
      const mRes = await fetch(
        `https://deep-index.moralis.io/api/v2.2/wallets/${encodeURIComponent(addr)}/history?chain=${mChain}&limit=5`,
        { headers: { 'X-API-Key': moralis.apiKey }, signal: AbortSignal.timeout(5000) }
      ).catch(() => null);
      if (mRes?.ok) {
        const mj = (await mRes.json().catch(() => ({}))) as {
          result?: Array<{
            hash?: string;
            category?: string;
            erc20_transfers?: Array<{ token_symbol?: string; address?: string; to_address?: string; from_address?: string }>;
          }>;
        };
        for (const tx of mj.result || []) {
          if (!tx.hash) continue;
          const buyHit = (tx.erc20_transfers || []).find(
            (e) => e.address && e.to_address?.toLowerCase() === addr.toLowerCase() && !/^(USDT|USDC|WBNB|WETH)$/i.test(e.token_symbol || '')
          );
          if (buyHit?.address) {
            return { txHash: tx.hash, tokenAddress: buyHit.address, tokenSymbol: buyHit.token_symbol, side: 'BUY' };
          }
          const sellHit = (tx.erc20_transfers || []).find(
            (e) => e.address && e.from_address?.toLowerCase() === addr.toLowerCase() && !/^(USDT|USDC|WBNB|WETH)$/i.test(e.token_symbol || '')
          );
          if (sellHit?.address) {
            return { txHash: tx.hash, tokenAddress: sellHit.address, tokenSymbol: sellHit.token_symbol, side: 'SELL' };
          }
          return { txHash: tx.hash, tokenAddress: '', side: 'BUY' };
        }
      }
    }

    // Keyless Blockscout V2 API fallback for EVM chains (ETH, Base, Arbitrum, Optimism, Polygon)
    const BLOCKSCOUT_HOSTS: Record<string, string> = {
      ethereum: 'https://eth.blockscout.com',
      base: 'https://base.blockscout.com',
      optimism: 'https://optimism.blockscout.com',
      arbitrum: 'https://arbitrum.blockscout.com',
      polygon: 'https://polygon.blockscout.com',
    };
    const bsHost = BLOCKSCOUT_HOSTS[ch];
    if (bsHost) {
      const bsRes = await fetch(
        `${bsHost}/api/v2/addresses/${encodeURIComponent(addr)}/token-transfers?type=ERC-20`,
        { signal: AbortSignal.timeout(4500) }
      ).catch(() => null);
      if (bsRes?.ok) {
        const bj = (await bsRes.json().catch(() => ({}))) as {
          items?: Array<{
            tx_hash?: string;
            to?: { hash?: string };
            from?: { hash?: string };
            token?: { address?: string; symbol?: string };
          }>;
        };
        for (const it of (bj.items || []).slice(0, 5)) {
          if (!it.tx_hash || !it.token?.address) continue;
          if (/^(USDT|USDC|WETH|WMATIC|DAI|USDbC)$/i.test(it.token.symbol || '')) continue;
          const isBuy = it.to?.hash?.toLowerCase() === addr.toLowerCase();
          return {
            txHash: it.tx_hash,
            tokenAddress: it.token.address,
            tokenSymbol: it.token.symbol,
            side: isBuy ? 'BUY' : 'SELL',
          };
        }
      }
    }

    // Keyless RPC Transfer Log fallback (covers BSC and any chain when Blockscout/Moralis unavailable)
    const rpcHit = await fetchEvmTransferLogFallback(ch, addr).catch(() => null);
    if (rpcHit) return rpcHit;
  }
  return null;
}

export async function baselineWalletTxIfEmpty(env: Env, traderId: string): Promise<void> {
  const trader = await env.DB.prepare(`SELECT * FROM smart_wallet_traders WHERE id = ? LIMIT 1`)
    .bind(traderId)
    .first<SmartWalletTraderRow>()
    .catch(() => null);
  if (!trader || trader.last_seen_tx_hash) return;
  const latest = await fetchLatestWalletActivity(env, trader).catch(() => null);
  if (latest?.txHash) {
    await env.DB.prepare(
      `UPDATE smart_wallet_traders SET last_seen_tx_hash = ?, last_synced_at = datetime('now') WHERE id = ?`
    )
      .bind(latest.txHash, trader.id)
      .run()
      .catch(() => {});
  }
}

export async function pollWatchedWalletsForNewTrades(
  env: Env
): Promise<{ checked: number; triggered: number; baselined: number }> {
  const watched = await env.DB.prepare(
    `SELECT DISTINCT t.*
     FROM smart_wallet_traders t
     JOIN copy_follow_rules r ON r.trader_id = t.id
     WHERE r.is_active = 1 AND r.trader_kind = 'SMART_WALLET' AND t.is_active = 1
     LIMIT 16`
  )
    .all<SmartWalletTraderRow>()
    .catch(() => ({ results: [] as SmartWalletTraderRow[] }));

  if (!watched.results.length) return { checked: 0, triggered: 0, baselined: 0 };

  let checked = 0;
  let triggered = 0;
  let baselined = 0;

  for (const trader of watched.results) {
    checked++;
    const activity = await fetchLatestWalletActivity(env, trader).catch(() => null);
    if (!activity?.txHash) continue;

    // First sync: record baseline txHash so ONLY trades opened FROM THIS MOMENT ONWARD are copied
    if (!trader.last_seen_tx_hash) {
      await env.DB.prepare(
        `UPDATE smart_wallet_traders SET last_seen_tx_hash = ?, last_synced_at = datetime('now') WHERE id = ?`
      )
        .bind(activity.txHash, trader.id)
        .run()
        .catch(() => {});
      baselined++;
      continue;
    }

    if (activity.txHash === trader.last_seen_tx_hash) continue;

    await env.DB.prepare(
      `UPDATE smart_wallet_traders SET last_seen_tx_hash = ?, last_synced_at = datetime('now') WHERE id = ?`
    )
      .bind(activity.txHash, trader.id)
      .run()
      .catch(() => {});

    if (!activity.tokenAddress) continue;

    const followers = await env.DB.prepare(
      `SELECT * FROM copy_follow_rules
       WHERE trader_id = ? AND trader_kind = 'SMART_WALLET' AND is_active = 1`
    )
      .bind(trader.id)
      .all<CopyFollowRuleRow>()
      .catch(() => ({ results: [] as CopyFollowRuleRow[] }));

    for (const rule of followers.results) {
      const exec = await executeSmartCopySignalForRule(env, rule, {
        chainId: trader.chain_id,
        tokenAddress: activity.tokenAddress,
        tokenSymbol: activity.tokenSymbol,
        side: activity.side,
      }).catch(() => ({ ok: false }));
      if (exec.ok) triggered++;
    }
  }

  return { checked, triggered, baselined };
}

