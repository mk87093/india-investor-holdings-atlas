<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Market data is fetched server-side: shareholding/quarterly results scraped from screener.in public pages (`src/lib/screener.server.ts`, low concurrency + 429 retry, in-memory cache), price/result dates from Yahoo Finance's unofficial API (`src/lib/yahoo.server.ts`). Why: no keyed provider available; both are free but rate-limited and may block.
- The `stocks` table remains the source for holdings, stock details and scheduled refreshes; scanners use bundled NSE/F&O lists, best-effort exchange refresh, local sector labels and a shared Asia/Kolkata session check, never the table or saved quote snapshots. During market hours use only today's quotes; after hours show only the latest completed session with its date. Why: scanners stay database-independent without presenting older signals as live.
- All scanner pages render breadth through ScannerNav; cash screening and breadth share a cached, in-flight-coalesced quote snapshot, with breadth computed before momentum filters and missing quote coverage explicit. Why: consistent counts without duplicate full-universe provider requests.
- Dashboard navigation is mounted once in the root layout above Outlet, with all section links visible and exact active states. Why: every selected section keeps the same navigation above its data.
- Reversal presentation lives in ReversalBoard, with sector labels from local scanner metadata; preserve the existing F&O scan and ranking logic. Why: database outages must not block scan presentation or change its signals.
- Reversal's Three.js scene initializes through a dynamic import inside a browser effect, uses shared layout limits in reversal-layout.ts, and opens the selected ranked row's existing candles in a chart dialog; horizontal scrolling preserves legible box sizes on narrow screens. Why: WebGL stays outside SSR, charts reuse scanner data, and presentation cannot alter trading signals.
- Market news uses an allowlisted RSS/Atom source registry and server-side fetch with a six-connection pool, five-minute coalesced cache and explicit source failures; official central-bank feeds stay in separate categories. Why: public publisher feeds need no private keys, avoid browser CORS, and must not silently imply complete coverage.
- Global markets use an allowlisted instrument registry, server-side Yahoo quotes with chart fallback, coalesced short-lived caching and per-quote timestamps/stale labels. Why: public quotes are best-effort and must never be represented as guaranteed tick-by-tick data.
