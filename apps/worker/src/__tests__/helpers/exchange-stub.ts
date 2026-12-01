/**
 * Hermetic exchange stubs for route tests (shared by every suite that boots the worker).
 *
 * WHY THIS IS A SHARED HELPER
 *   V11.9.3 removed the synthetic Math.sin candle fallback from `fetchPublicKlines`, so the
 *   market routes only talk to real exchanges. Route tests that do not stub HTTP therefore
 *   depend on Binance/Bybit egress and third-party uptime — and every release bundle that
 *   re-ships the test file silently drops the stub, which turns CI red for reasons that have
 *   nothing to do with our code. Keeping the stub here means one import fixes a suite forever.
 *
 * USAGE
 *   import { installExchangeFetchStub, realFetch } from './helpers/exchange-stub.js';
 *   beforeAll(() => { installExchangeFetchStub(); });
 *   afterAll(() => { globalThis.fetch = realFetch; });
 */
import type { Candle } from '@dollarino/core';

/** The real fetch, captured before any test replaces it. */
export const realFetch = globalThis.fetch;

export function makeSyntheticCandles(count = 240, stepMs = 900_000): Candle[] {
  const out: Candle[] = [];
  const startTs = Date.UTC(2026, 0, 1);
  let price = 60000;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 8) * 420 + Math.cos(i / 17) * 280 + (i % 9 === 0 ? 180 : -35);
    const open = price;
    const close = Math.max(1000, open + wave * 0.28);
    const high = Math.max(open, close) + Math.abs(Math.sin(i * 1.3)) * 180 + 40;
    const low = Math.min(open, close) - Math.abs(Math.cos(i * 1.7)) * 180 - 40;
    const volume = 120 + (i % 15) * 45 + Math.abs(wave) * 0.5;
    out.push({
      timestamp: startTs + i * stepMs,
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume: Number(volume.toFixed(2)),
    });
    price = close;
  }
  return out;
}

/**
 * V11.9.3 removed the synthetic Math.sin candle fallback from
 * `fetchPublicKlines` (real exchanges only). These route tests used to reach the public
 * Binance/Bybit endpoints, so they only passed on machines with exchange egress and an
 * open network. We now stub the exchange HTTP calls with deterministic candles so the
 * suite is hermetic and tests our code, not third-party uptime.
 */
export const TIMEFRAME_MS: Record<string, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '30m': 1_800_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
};

export function intervalToMs(interval: string): number {
  return TIMEFRAME_MS[interval] ?? 900_000;
}

export function buildStubKlines(count: number, stepMs: number): Array<[number, string, string, string, string, string, number]> {
  const candles = makeSyntheticCandles(count, stepMs);
  return candles.map((c) => [c.timestamp, String(c.open), String(c.high), String(c.low), String(c.close), String(c.volume), c.timestamp + stepMs] as [
    number,
    string,
    string,
    string,
    string,
    string,
    number,
  ]);
}

export function installExchangeFetchStub() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsed = new URL(url);

    // Binance USDT-M / Spot klines
    if (parsed.pathname.endsWith('/klines')) {
      const interval = parsed.searchParams.get('interval') ?? '15m';
      const limit = Number(parsed.searchParams.get('limit') ?? 500);
      return new Response(JSON.stringify(buildStubKlines(limit, intervalToMs(interval))), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    // Toobit (proxy path) klines
    if (parsed.pathname.endsWith('/quote/v1/klines')) {
      const interval = parsed.searchParams.get('interval') ?? '15m';
      const limit = Number(parsed.searchParams.get('limit') ?? 500);
      return new Response(JSON.stringify(buildStubKlines(limit, intervalToMs(interval))), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    // Single ticker price endpoints
    if (parsed.pathname.includes('/ticker/price') || parsed.pathname.endsWith('/tickers')) {
      return new Response(JSON.stringify({ price: '62000', data: [{ lastPrice: '62000' }], result: { list: [{ lastPrice: '62000' }] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    // Anything else: deterministic empty-but-valid payload so cascades fall through.
    return new Response(JSON.stringify({ data: [], result: { list: [] } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
}
