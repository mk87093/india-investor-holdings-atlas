import { lastDay, mithunSignals, type Candle } from "./breakout";
import type { FnoRow } from "./fno.functions";
import { loadUniverse } from "./scanner.server";
import { isCurrentNseSession, isNseMarketOpen, scannerUnavailableMessage } from "./scanner-market";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
type FnoScanResult = { stocks: FnoRow[]; scanned: number; total: number; at: string; error: string | null };
let pendingScan: Promise<FnoScanResult> | null = null;

async function candles(symbol: string, now: Date): Promise<Candle[]> {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol + ".NS")}?interval=5m&range=1d`, { headers: { "User-Agent": UA } });
  if (!r.ok) return [];
  const j: any = await r.json();
  const res = j?.chart?.result?.[0];
  const q = res?.indicators?.quote?.[0] ?? {};
  const out: Candle[] = [];
  (res?.timestamp ?? []).forEach((time: number, i: number) => {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (isCurrentNseSession(time, now) && [o, h, l, c].every((v) => typeof v === "number")) {
      out.push({ time: time + 19800, open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
    }
  });
  return lastDay(out);
}

function row(symbol: string, c: Candle[]): FnoRow | null {
  if (c.length < 2) return null;
  const ltp = c.at(-1)!.close;
  const dayHigh = Math.max(...c.map((x) => x.high)), dayLow = Math.min(...c.map((x) => x.low));
  const vols = c.map((x) => x.volume).filter((v) => v > 0);
  const avg = vols.length ? vols.reduce((a, b) => a + b, 0) / vols.length : 0;
  const recent = c.slice(-6).map((x) => x.volume);
  const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
  return {
    symbol, ltp, dayHigh, dayLow,
    fromLowPct: ((ltp - dayLow) / dayLow) * 100, fromHighPct: ((dayHigh - ltp) / dayHigh) * 100,
    volRatio: avg ? recentAvg / avg : null, updated: c.at(-1)!.time, candles: c,
    threeBuy: mithunSignals(c, "BUY"), threeSell: mithunSignals(c, "SELL"),
  };
}

async function freshFnoScan(): Promise<FnoScanResult> {
  const startedAt = new Date();
  if (!isNseMarketOpen(startedAt)) {
    return { stocks: [], scanned: 0, total: 0, at: startedAt.toISOString(), error: scannerUnavailableMessage(startedAt) };
  }
  const { fnoSymbols } = await loadUniverse();
  const stocks: FnoRow[] = [];
  let index = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (index < fnoSymbols.length) {
      const symbol = fnoSymbols[index];
      index += 1;
      if (!symbol) continue;
      try {
        const result = row(symbol, await candles(symbol, startedAt));
        if (result) stocks.push(result);
      } catch {
        // A failed symbol is omitted rather than replaced with an earlier quote.
      }
    }
  }));
  const completedAt = new Date();
  if (!isNseMarketOpen(completedAt)) {
    return { stocks: [], scanned: 0, total: fnoSymbols.length, at: completedAt.toISOString(), error: scannerUnavailableMessage(completedAt) };
  }
  const error = stocks.length === 0
    ? scannerUnavailableMessage(completedAt)
    : stocks.length < fnoSymbols.length
      ? `Fresh quotes received for ${stocks.length} of ${fnoSymbols.length} F&O stocks. Unavailable stocks are omitted.`
      : null;
  return { stocks, scanned: stocks.length, total: fnoSymbols.length, at: completedAt.toISOString(), error };
}

export async function fnoScan(): Promise<FnoScanResult> {
  if (pendingScan) return pendingScan;
  pendingScan = freshFnoScan();
  try {
    return await pendingScan;
  } finally {
    pendingScan = null;
  }
}
