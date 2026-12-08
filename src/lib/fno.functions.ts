import { createServerFn } from "@tanstack/react-start";
import type { Candle, MSignal } from "./breakout";
import { isNseMarketOpen, nseDisplaySessionDate, scannerUnavailableMessage } from "./scanner-market";

export type FnoRow = {
  symbol: string; ltp: number; dayHigh: number; dayLow: number; fromLowPct: number; fromHighPct: number;
  volRatio: number | null; updated: number; candles: Candle[]; threeBuy: MSignal[]; threeSell: MSignal[];
};

export const runFnoScan = createServerFn({ method: "GET" }).handler(async () => {
  const { fnoScan } = await import("./fno.server");
  try { return await fnoScan(); }
  catch (e) {
    console.error("F&O scanner live quote request failed", e);
    const now = new Date();
    return { stocks: [] as FnoRow[], scanned: 0, total: 0, at: now.toISOString(), sessionDate: nseDisplaySessionDate(now), marketOpen: isNseMarketOpen(now), error: scannerUnavailableMessage(now) };
  }
});
