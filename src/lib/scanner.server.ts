import { fetchQuotesRaw } from "./yahoo.server";
import type { ScanRow } from "./scanner.functions";
import { BUNDLED_NSE_EQUITY_SYMBOLS } from "./scanner-universe";
import { BUNDLED_NSE_FNO_SYMBOLS } from "./scanner-fno-universe";
import { isDisplayableNseSession } from "./scanner-market";

const NSE_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
type Universe = { symbols: string[]; fnoSymbols: string[]; fnoCount: number; at: number };
let uni: Universe | null = null;
let uniPending: Promise<Universe> | null = null;

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === undefined) continue;
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value.trim());
  return values;
}

async function exchangeEquitySymbols(): Promise<string[]> {
  const response = await fetch("https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv", { headers: { "User-Agent": NSE_UA } });
  if (!response.ok) throw new Error(`NSE equity list failed [${response.status}]`);
  const lines = (await response.text()).split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0] ?? "").map((value) => value.replace(/^\uFEFF/, "").toUpperCase());
  const symbolIndex = header.indexOf("SYMBOL");
  const seriesIndex = header.indexOf("SERIES");
  if (symbolIndex < 0) throw new Error("NSE equity list has no symbol column");
  const symbols = lines.slice(1).flatMap((line) => {
    const values = parseCsvLine(line);
    const symbol = values[symbolIndex]?.trim().toUpperCase();
    const series = seriesIndex < 0 ? "EQ" : values[seriesIndex]?.trim().toUpperCase();
    return symbol && series === "EQ" && /^[A-Z0-9&-]+$/.test(symbol) ? [symbol] : [];
  });
  if (!symbols.length) throw new Error("NSE equity list was empty");
  return [...new Set(symbols)];
}

async function exchangeFnoSymbols(): Promise<string[]> {
  const response = await fetch("https://nsearchives.nseindia.com/content/fo/fo_mktlots.csv", { headers: { "User-Agent": NSE_UA } });
  if (!response.ok) throw new Error(`NSE F&O list failed [${response.status}]`);
  const rows = (await response.text()).split(/\r?\n/).map(parseCsvLine);
  const marker = rows.findIndex((row) => row[0]?.includes("Derivatives on Individual Securities"));
  if (marker < 0) throw new Error("NSE F&O security section was missing");
  const symbols = rows.slice(marker + 1).flatMap((row) => {
    const symbol = row[1]?.trim().toUpperCase();
    return symbol && /^[A-Z0-9&-]+$/.test(symbol) && symbol !== "SYMBOL" ? [symbol] : [];
  });
  if (!symbols.length) throw new Error("NSE F&O list was empty");
  return [...new Set(symbols)];
}

export function partitionScannerUniverse(equities: readonly string[], fno: readonly string[]) {
  const all = [...new Set([...equities, ...fno])];
  const fnoSet = new Set(fno);
  const fnoSymbols = all.filter((symbol) => fnoSet.has(symbol));
  return {
    symbols: all.filter((symbol) => !fnoSet.has(symbol)),
    fnoSymbols,
    fnoCount: fnoSymbols.length,
  };
}

export async function loadUniverse(): Promise<Universe> {
  if (uni && Date.now() - uni.at < 6 * 3600_000) return uni;
  if (uniPending) return uniPending;

  uniPending = (async () => {
    const [equityResult, fnoResult] = await Promise.allSettled([exchangeEquitySymbols(), exchangeFnoSymbols()]);
    const equities = equityResult.status === "fulfilled" ? equityResult.value : [...BUNDLED_NSE_EQUITY_SYMBOLS];
    const fno = fnoResult.status === "fulfilled" ? fnoResult.value : [...BUNDLED_NSE_FNO_SYMBOLS];
    if (equityResult.status === "rejected") console.warn("NSE equity refresh unavailable; using bundled list.");
    if (fnoResult.status === "rejected") console.warn("NSE F&O refresh unavailable; using bundled list.");
    const partition = partitionScannerUniverse(equities, fno);
    uni = { ...partition, at: Date.now() };
    return uni;
  })();

  try {
    return await uniPending;
  } finally {
    uniPending = null;
  }
}

export async function quoteBatch(symbols: string[]): Promise<ScanRow[]> {
  const res = await fetchQuotesRaw(symbols);
  return scanRows(res);
}

export function scanRows(res: any[], now = new Date()): ScanRow[] {
  const out: ScanRow[] = [];
  for (const q of res) {
    if (!isDisplayableNseSession(Number(q.regularMarketTime), now)) continue;
    const price = q.regularMarketPrice, open = q.regularMarketOpen, vol = q.regularMarketVolume;
    const avg = q.averageDailyVolume10Day || q.averageDailyVolume3Month;
    if (!price || !open || !vol || !avg) continue;
    out.push({
      symbol: String(q.symbol).replace(/\.NS$/, ""),
      name: q.longName ?? q.shortName ?? q.symbol,
      price, open,
      changeFromOpen: ((price - open) / open) * 100,
      changePct: q.regularMarketChangePercent ?? 0,
      volume: vol, avgVolume: avg, volRatio: vol / avg,
      turnoverCr: (price * vol) / 1e7,
      dayLow: typeof q.regularMarketDayLow === "number" && q.regularMarketDayLow > 0 ? q.regularMarketDayLow : null,
      dayHigh: typeof q.regularMarketDayHigh === "number" && q.regularMarketDayHigh > 0 ? q.regularMarketDayHigh : null,
      lowToUpPct: typeof q.regularMarketDayLow === "number" && q.regularMarketDayLow > 0 ? ((price - q.regularMarketDayLow) / q.regularMarketDayLow) * 100 : null,
      highToDownPct: typeof q.regularMarketDayHigh === "number" && q.regularMarketDayHigh > 0 ? ((q.regularMarketDayHigh - price) / q.regularMarketDayHigh) * 100 : null,
    });
  }
  return out;
}

export function filterCashRangeRows(rows: ScanRow[], minLowToUpPct: number, minHighToDownPct: number) {
  return {
    lowToUp: rows
      .filter((row) => row.lowToUpPct !== null && row.lowToUpPct >= minLowToUpPct)
      .sort((a, b) => (b.lowToUpPct ?? 0) - (a.lowToUpPct ?? 0)),
    highToDown: rows
      .filter((row) => row.highToDownPct !== null && row.highToDownPct >= minHighToDownPct)
      .sort((a, b) => (b.highToDownPct ?? 0) - (a.highToDownPct ?? 0)),
  };
}
