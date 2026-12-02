import { marketBreadth } from "./breadth";
import { loadUniverse } from "./scanner.server";
import { fetchQuotesRaw } from "./yahoo.server";
import { isCurrentNseSession, isNseMarketOpen, scannerUnavailableMessage } from "./scanner-market";

async function buildSnapshot() {
  const universe = await loadUniverse();
  const startedAt = new Date();
  if (!isNseMarketOpen(startedAt)) {
    return {
      fno: marketBreadth(universe.fnoSymbols, []), cash: marketBreadth(universe.symbols, []),
      cashQuotes: [], fnoExcluded: universe.fnoCount, at: startedAt.toISOString(), error: scannerUnavailableMessage(startedAt),
    };
  }
  const symbols = [...universe.fnoSymbols, ...universe.symbols];
  const batches: string[][] = [];
  for (let i = 0; i < symbols.length; i += 150) batches.push(symbols.slice(i, i + 150));
  const quotes: any[] = [];
  let index = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (index < batches.length) {
      const batch = batches[index++];
      if (!batch) continue;
      try { quotes.push(...await fetchQuotesRaw(batch)); }
      catch (error) { console.error("Market quote batch unavailable", error); }
    }
  }));
  const completedAt = new Date();
  const freshQuotes = isNseMarketOpen(completedAt)
    ? quotes.filter((quote) => isCurrentNseSession(Number(quote.regularMarketTime), completedAt))
    : [];
  const fno = marketBreadth(universe.fnoSymbols, freshQuotes);
  const cash = marketBreadth(universe.symbols, freshQuotes);
  const cashMembers = new Set(universe.symbols);
  return {
    fno, cash, cashQuotes: freshQuotes.filter((quote) => cashMembers.has(String(quote.symbol).replace(/\.NS$/, ""))),
    fnoExcluded: universe.fnoCount, at: completedAt.toISOString(),
    error: freshQuotes.length === 0 ? scannerUnavailableMessage(completedAt) : null,
  };
}

type Snapshot = Awaited<ReturnType<typeof buildSnapshot>>;
let pending: Promise<Snapshot> | null = null;

export async function quoteSnapshot(): Promise<Snapshot> {
  if (pending) return pending;
  pending = buildSnapshot();
  try { return await pending; }
  finally { pending = null; }
}