import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { runFnoScan } from "@/lib/fno.functions";
import { isNseMarketOpen, nseDisplaySessionDate, scannerUnavailableMessage } from "@/lib/scanner-market";

export function useFnoScan() {
  const fn = useServerFn(runFnoScan);
  const [data, setData] = useState<Awaited<ReturnType<typeof runFnoScan>> | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const scan = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setData(null);
    try {
      setData(await fn());
    } catch {
      const now = new Date();
      setData({ stocks: [], scanned: 0, total: 0, at: now.toISOString(), sessionDate: nseDisplaySessionDate(now), marketOpen: isNseMarketOpen(now), error: scannerUnavailableMessage(now) });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [fn]);
  useEffect(() => { scan(); const t = setInterval(scan, 60_000); return () => clearInterval(t); }, [scan]);
  return { data, busy, scan };
}
