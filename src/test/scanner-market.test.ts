import { describe, expect, it } from "vitest";
import { isCurrentNseSession, isDisplayableNseSession, isNseMarketOpen, nseDisplaySessionDate, scannerUnavailableMessage } from "@/lib/scanner-market";
import { BUNDLED_NSE_FNO_SYMBOLS } from "@/lib/scanner-fno-universe";
import { BUNDLED_NSE_EQUITY_SYMBOLS } from "@/lib/scanner-universe";
import { filterCashRangeRows, partitionScannerUniverse, scanRows } from "@/lib/scanner.server";

describe("NSE live scanner session", () => {
  it("opens from 09:15 until 15:30 IST on weekdays", () => {
    expect(isNseMarketOpen(new Date("2026-12-02T03:45:00.000Z"))).toBe(true);
    expect(isNseMarketOpen(new Date("2026-12-02T09:59:00.000Z"))).toBe(true);
    expect(isNseMarketOpen(new Date("2026-12-02T10:00:00.000Z"))).toBe(false);
  });

  it("does not show results outside weekday market hours", () => {
    expect(isNseMarketOpen(new Date("2026-12-02T03:44:00.000Z"))).toBe(false);
    expect(isNseMarketOpen(new Date("2026-12-05T05:00:00.000Z"))).toBe(false);
    expect(scannerUnavailableMessage(new Date("2026-12-02T10:00:00.000Z"))).toContain("latest session");
  });

  it("keeps the same session's data displayable after the market closes", () => {
    const afterClose = new Date("2026-12-02T10:00:00.000Z");
    expect(nseDisplaySessionDate(afterClose)).toBe("2026-12-02");
    expect(isDisplayableNseSession(Date.parse("2026-12-02T09:55:00.000Z") / 1000, afterClose)).toBe(true);
    expect(isDisplayableNseSession(Date.parse("2026-12-01T10:00:00.000Z") / 1000, afterClose)).toBe(false);
  });

  it("uses the latest weekday session on weekends and before the next open", () => {
    expect(nseDisplaySessionDate(new Date("2026-12-05T05:00:00.000Z"))).toBe("2026-12-04");
    expect(nseDisplaySessionDate(new Date("2026-12-07T03:00:00.000Z"))).toBe("2026-12-04");
    expect(isDisplayableNseSession(Date.parse("2026-12-04T09:55:00.000Z") / 1000, new Date("2026-12-05T05:00:00.000Z"))).toBe(true);
  });

  it("accepts only quotes from the current India trading date", () => {
    const now = new Date("2026-12-02T05:00:00.000Z");
    expect(isCurrentNseSession(Date.parse("2026-12-02T04:55:00.000Z") / 1000, now)).toBe(true);
    expect(isCurrentNseSession(Date.parse("2026-12-01T10:00:00.000Z") / 1000, now)).toBe(false);
    expect(isCurrentNseSession(0, now)).toBe(false);
  });

  it("partitions a bundled NSE list without needing a database", () => {
    expect(BUNDLED_NSE_EQUITY_SYMBOLS).toHaveLength(2640);
    expect(BUNDLED_NSE_FNO_SYMBOLS).toHaveLength(218);
    const universe = partitionScannerUniverse(["CASH", "FNO"], ["FNO", "NEWFNO"]);
    expect(universe).toEqual({ symbols: ["CASH"], fnoSymbols: ["FNO", "NEWFNO"], fnoCount: 2 });
  });

  it("includes cash stocks at or above the manual Low-to-Up percentage", () => {
    const now = new Date("2026-12-18T10:00:00.000Z");
    const quote = (symbol: string, price: number) => ({
      symbol: `${symbol}.NS`, regularMarketTime: Date.parse("2026-12-18T09:55:00.000Z") / 1000,
      regularMarketPrice: price, regularMarketOpen: 100, regularMarketVolume: 1000,
      averageDailyVolume10Day: 1000, regularMarketDayLow: 100, regularMarketDayHigh: 110,
    });
    const rows = scanRows([quote("TWO", 102), quote("THREE", 103), quote("BELOW", 101.9)], now);
    expect(filterCashRangeRows(rows, 2, 50).lowToUp.map((row) => row.symbol)).toEqual(["THREE", "TWO"]);
    expect(rows.find((row) => row.symbol === "TWO")?.lowToUpPct).toBe(2);
  });

  it("includes cash stocks at or above the manual High-to-Down percentage", () => {
    const now = new Date("2026-12-18T10:00:00.000Z");
    const quote = (symbol: string, price: number) => ({
      symbol: `${symbol}.NS`, regularMarketTime: Date.parse("2026-12-18T09:55:00.000Z") / 1000,
      regularMarketPrice: price, regularMarketOpen: 100, regularMarketVolume: 1000,
      averageDailyVolume10Day: 1000, regularMarketDayLow: 90, regularMarketDayHigh: 100,
    });
    const rows = scanRows([quote("TWO", 98), quote("THREE", 97), quote("BELOW", 98.1)], now);
    expect(filterCashRangeRows(rows, 50, 2).highToDown.map((row) => row.symbol)).toEqual(["THREE", "TWO"]);
    expect(rows.find((row) => row.symbol === "THREE")?.highToDownPct).toBe(3);
  });
});