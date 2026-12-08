import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReversalScene } from "@/components/scanners/ReversalScene";
import { ScannerNav } from "@/components/scanners/ScannerNav";
import { useFnoScan } from "@/components/scanners/useFnoScan";
import { useMemo } from "react";
import { rankReversals } from "@/lib/reversal-layout";
import { SCANNER_SECTOR_BY_SYMBOL } from "@/lib/scanner-sector-map";
import { formatNseSessionDate } from "@/lib/scanner-market";

export const Route = createFileRoute("/reversal")({
  head: () => ({
    meta: [
      { title: "F&O Reversal Screener — Day Low/High Reversals" },
      { name: "description", content: "NSE F&O stocks ranked by % up from day low and % down from day high, with volume confirmation and 5-min charts." },
      { property: "og:title", content: "F&O Reversal Screener" },
      { property: "og:description", content: "F&O stocks sequenced by reversal from day low/high with volume signals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

function Page() {
  const { data, busy, scan } = useFnoScan();
  const s = data?.stocks ?? [];
  const up = useMemo(() => rankReversals(data?.stocks ?? [], true), [data]);
  const dn = useMemo(() => rankReversals(data?.stocks ?? [], false), [data]);
  return (
    <main className="reversal-terminal min-h-screen"><div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <ScannerNav />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div><div className="mb-2 flex items-center gap-2 font-mono text-xs text-muted-foreground"><Activity className="size-4 text-gain" />NSE / F&O</div><h1 className="text-2xl font-bold">F&O Reversal Screener</h1></div>
        <Button onClick={scan} disabled={busy} variant="outline"><RefreshCw className={busy ? "animate-spin motion-reduce:animate-none" : ""} />{busy ? "Scanning..." : "Scan now"}</Button>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        {data && <span>Scanned {data.scanned}/{data.total} · {new Date(data.at).toLocaleTimeString("en-IN")}</span>}
        {data && !data.marketOpen && data.scanned > 0 && <span>Market closed · Session data {formatNseSessionDate(data.sessionDate)}</span>}

      </div>
      {data?.error && <p className="rounded-md border border-loss/50 bg-loss/10 p-3 text-sm">{data.error}</p>}
      {s.length > 0 && <ReversalScene up={up} down={dn} sectors={SCANNER_SECTOR_BY_SYMBOL} />}
      {!data && <p className="text-sm text-muted-foreground">Scanning ~200 F&O stocks...</p>}
    </div></main>
  );
}
