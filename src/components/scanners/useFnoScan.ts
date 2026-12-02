import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { runFnoScan } from "@/lib/fno.functions";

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
      setData({ stocks: [], scanned: 0, total: 0, at: new Date().toISOString(), error: "Fresh live quotes are unavailable. No previous results are shown." });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [fn]);
  useEffect(() => { scan(); const t = setInterval(scan, 60_000); return () => clearInterval(t); }, [scan]);
  return { data, busy, scan };
}
