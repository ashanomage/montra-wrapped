// Montra Wrapped snapshot builder, browser edition. Same rules as wrapped/worker/snapshot.py (RULES.md):
// one swap row = one trade; quote -> token = buy, token -> quote = sell, token -> token = buy of the out token;
// value = USD at execution; realized P/L by average cost; ranking omitted (no verifiable cohort).
// Reads only Montra's public, key-less API (CORS open). No wallet connection, no signature.

export const API = "https://api.montramarkets.xyz";
export const TEMPLATE_VERSION = "wrapped-1.0.0";
const QUOTE_SYMBOLS = new Set(["WHYPE", "HYPE", "USDC", "USDT", "USDE", "USDT0", "KNTQ"]);

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Snapshot = any;
export type Progress = (step: string, detail?: string) => void;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with retries on rate limits (429/503 honour retry-after) and network errors. */
const get = async (path: string, tries = 5): Promise<any> => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(API + path);
      if (r.ok) return await r.json();
      if ((r.status === 429 || r.status === 503) && i < tries - 1) {
        const ra = Number(r.headers.get("retry-after"));
        await sleep((Number.isFinite(ra) && ra > 0 ? ra : 2 + 2 * i) * 1000);
        continue;
      }
      throw new Error(`Montra API ${r.status} on ${path.split("?")[0]}`);
    } catch (e) {
      if (i >= tries - 1 || (e as Error).message.startsWith("Montra API")) throw e;
      await sleep((2 + 2 * i) * 1000);
    }
  }
};

const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
const r2 = (x: number) => Math.round(x * 100) / 100;
const units = (amount: string | number, decimals = 18) => Number(amount) / 10 ** decimals;

export const isAddress = (w: string) => /^0x[0-9a-fA-F]{40}$/.test(w.trim());

const hash = async (s: string) => {
  const b = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 12);
};

const cacheKey = (w: string, y: number) => `mw:${TEMPLATE_VERSION}:${w}:${y}`;
const store: Storage | null = typeof sessionStorage !== "undefined" ? sessionStorage : null;

export async function buildSnapshot(walletIn: string, year: number, progress: Progress = () => {}): Promise<Snapshot> {
  const wallet = walletIn.trim().toLowerCase();
  const cached = store?.getItem(cacheKey(wallet, year));
  if (cached) {
    const c = JSON.parse(cached);
    if (Date.now() - c.at < 10 * 60 * 1000) return c.snap;
  }
  progress("config", "Opening the house");
  const cfg = await get("/api/config");
  const protocol = new Set<string>();
  for (const v of Object.values(cfg.contracts ?? {})) {
    if (typeof v === "string") protocol.add(v.toLowerCase());
    else if (Array.isArray(v)) v.forEach((x) => typeof x === "string" && protocol.add(x.toLowerCase()));
  }
  const quotes = new Set<string>((cfg.quotes ?? []).map((q: any) => q.address.toLowerCase()));
  const isQuote = (a: string, s?: string) => quotes.has(a) || QUOTE_SYMBOLS.has((s ?? "").toUpperCase());
  if (protocol.has(wallet)) return { error: "protocol_contract", message: "That address is one of Montra's own contracts, not a trader's wallet." };

  const swaps: any[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    progress("swaps", `Reading your trades · ${swaps.length} so far`);
    const d: any = await get(`/api/wallets/${wallet}/swaps?limit=100${cursor ? `&cursor=${cursor}` : ""}`);
    swaps.push(...(d.swaps ?? []));
    cursor = d.next ?? null;
    pages++;
  } while (cursor && pages <= 400);
  swaps.sort((a, b) => a.at - b.at);
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const snapMs = Date.now();

  const tokens: Record<string, any> = {};
  const tok = (a: string, sym: string) => {
    const k = a.toLowerCase();
    tokens[k] ??= { chain: "elysium", address: k, symbol: sym, name: null, logo: null, logoAsset: null };
    return tokens[k];
  };

  type Tr = { at: number; side: "buy" | "sell"; token: string; qty: number; usd: number | null; tx: string };
  const trades: Tr[] = [];
  for (const s of swaps) {
    const ia = s.in.address.toLowerCase();
    const oa = s.out.address.toLowerCase();
    const iq = isQuote(ia, s.in.symbol);
    const oq = isQuote(oa, s.out.symbol);
    let side: "buy" | "sell";
    let t: any;
    if (iq && !oq) { side = "buy"; t = s.out; }
    else if (oq && !iq) { side = "sell"; t = s.in; }
    else if (iq && oq) continue;
    else { side = "buy"; t = s.out; }
    const k = tok(t.address, t.symbol);
    trades.push({ at: s.at, side, token: k.address, qty: units(t.amount, t.decimals ?? 18), usd: s.usd ?? null, tx: s.txHash });
  }
  progress("compute", "Counting your year");
  const yr = trades.filter((t) => t.at >= start && t.at < end);
  const m: Record<string, any> = {};
  m.debut = trades.length ? { status: "ok", date: iso(trades[0].at), token: trades[0].token, side: trades[0].side, usd: trades[0].usd } : { status: "none" };
  const buys = yr.filter((t) => t.side === "buy");
  const sells = yr.filter((t) => t.side === "sell");
  m.tradingYear = { status: yr.length ? "ok" : "zero", trades: yr.length, buys: buys.length, sells: sells.length, sides: yr.map((t) => (t.side === "buy" ? 1 : 0)) };
  const valued = yr.filter((t) => t.usd != null);
  let cum = 0;
  const series = valued.map((t) => { cum += t.usd as number; return [t.at, r2(cum)]; });
  m.volume = { status: yr.length ? "ok" : "zero", usd: r2(valued.reduce((s, t) => s + (t.usd as number), 0)), currency: "USD", unvaluedTrades: yr.length - valued.length, series };
  const cnt: Record<string, number> = {};
  const vol: Record<string, number> = {};
  for (const t of yr) { cnt[t.token] = (cnt[t.token] ?? 0) + 1; vol[t.token] = (vol[t.token] ?? 0) + (t.usd ?? 0); }
  const favs = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || vol[b] - vol[a]);
  m.favoriteToken = favs.length ? { status: "ok", token: favs[0], trades: cnt[favs[0]] } : { status: "none" };
  const bb = [...buys].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0))[0];
  m.biggestBuy = bb && bb.usd ? { status: "ok", token: bb.token, usd: bb.usd, currency: "USD", date: iso(bb.at), tx: bb.tx } : { status: "none" };
  const top = Object.keys(vol).sort((a, b) => vol[b] - vol[a]).slice(0, 3);
  m.topTokens = { status: top.length ? "ok" : "none", tokens: top.map((a) => ({ token: a, usd: r2(vol[a]), trades: cnt[a] })) };

  type Pos = { qty: number; cost: number; real: number; proceeds: number; costSold: number; incomplete: boolean; firstBuy: number | null; lastSell: number | null };
  const pos: Record<string, Pos> = {};
  for (const t of trades) {
    const p = (pos[t.token] ??= { qty: 0, cost: 0, real: 0, proceeds: 0, costSold: 0, incomplete: false, firstBuy: null, lastSell: null });
    if (t.side === "buy") { p.qty += t.qty; p.cost += t.usd ?? 0; p.firstBuy ??= t.at; }
    else {
      const matched = Math.min(t.qty, p.qty);
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      const c = avg * matched;
      if (t.qty > p.qty + 1e-9) p.incomplete = true;
      const proceeds = (t.usd ?? 0) * (t.qty ? matched / t.qty : 0);
      if (t.at >= start && t.at < end) { p.real += proceeds - c; p.proceeds += proceeds; p.costSold += c; }
      p.qty -= matched; p.cost -= c; p.lastSell = t.at;
    }
  }
  const win = Object.entries(pos).filter(([, p]) => p.real > 0).sort((a, b) => b[1].real - a[1].real)[0];
  m.biggestWinner = win ? { status: "ok", token: win[0], realizedUsd: r2(win[1].real), costUsd: r2(win[1].costSold), proceedsUsd: r2(win[1].proceeds), feesNote: "execution values include pool fees; hook fees not itemised", basisIncomplete: win[1].incomplete } : { status: "none" };
  const P = Object.values(pos);
  m.realizedPnl = { status: sells.length ? "ok" : "zero", usd: r2(P.reduce((s, p) => s + p.real, 0)), proceedsUsd: r2(P.reduce((s, p) => s + p.proceeds, 0)), costUsd: r2(P.reduce((s, p) => s + p.costSold, 0)), basisIncomplete: P.some((p) => p.incomplete), method: "average cost, USD at execution" };

  progress("holdings", "Opening your bag");
  const hold = await get(`/api/wallets/${wallet}/holdings?limit=100`);
  const held: any[] = hold.holdings ?? [];
  for (const h of held) { const k = tok(h.address, h.symbol); k.name = h.name ?? null; k.logo = h.imageUrl ?? null; }
  const heldSet = new Set(held.map((h) => h.address.toLowerCase()));
  m.collection = { status: held.length ? "ok" : "zero", count: hold.total ?? held.length, snapshot: iso(snapMs), featured: held.slice(0, 10).map((h) => h.address.toLowerCase()) };
  let best: [string, number, boolean] | null = null;
  for (const [a, p] of Object.entries(pos)) {
    if (p.firstBuy == null) continue;
    const still = heldSet.has(a);
    const d = (still ? snapMs : p.lastSell ?? snapMs) - p.firstBuy;
    if (!best || d > best[1]) best = [a, d, still];
  }
  m.longestHold = best ? { status: "ok", token: best[0], days: Math.round((best[1] / 864e5) * 10) / 10, open: best[2], since: iso(pos[best[0]].firstBuy as number) } : { status: "none" };
  m.ranking = { status: "unavailable", reason: "Montra's public API has no wallet leaderboard; a cohort index is needed to verify a percentile." };

  progress("launches", "Checking what you launched");
  const usdOf = (amount: any, q: any) => { try { return units(amount ?? 0, q?.decimals ?? 18) * (q?.usd ?? 0); } catch { return 0; } };
  const [la, lanesR, earnedR] = await Promise.all([get(`/api/wallets/${wallet}/launches?limit=100`), get(`/api/wallets/${wallet}/lanes?limit=100`), get(`/api/wallets/${wallet}/earned?limit=100`)]);
  const allL: any[] = la.tokens ?? [];
  for (const t of allL) { const k = tok(t.address, t.symbol); k.name = t.name ?? null; k.logo = t.imageUrl ?? null; }
  const yl = allL.filter((t) => (t.launchedAt ?? 0) >= start && (t.launchedAt ?? 0) < end);
  // peak market cap (all-time high), not today's: highest daily price x that day's quote USD x circulating supply
  const peakCap = async (t: any): Promise<number | null> => {
    try {
      const [card, cs] = await Promise.all([get(`/api/tokens/${t.address}`), get(`/api/tokens/${t.address}/candles?interval=1d&limit=1000`)]);
      const c = card.token ?? card;
      const circ = (Number(BigInt(c.supply ?? 0) - BigInt(c.burned ?? 0)) / 1e18) || 0;
      const peak = Math.max(0, ...(cs.candles ?? []).map((k: any) => Number(k.high) * (k.quoteUsd ?? 0)));
      const best = Math.max(peak * circ, c.marketCapUsd ?? 0);
      return best > 0 ? r2(best) : null;
    } catch { return null; }
  };
  const detail = await Promise.all(yl.slice(0, 8).map(async (t) => ({ token: t.address.toLowerCase(), athMarketCapUsd: await peakCap(t), marketCapUsd: t.marketCapUsd ?? null, holders: t.holders ?? null, launchedAt: t.launchedAt ? iso(t.launchedAt) : null })));
  detail.sort((a, b) => (b.athMarketCapUsd ?? b.marketCapUsd ?? 0) - (a.athMarketCapUsd ?? a.marketCapUsd ?? 0));
  m.launches = { status: yl.length ? "ok" : "zero", count: yl.length, tokens: detail.map((d) => d.token), detail, note: "top launch = highest peak market cap; holders as of now" };
  const fees = (lanesR.tokens ?? []).map((t: any) => {
    const k = tok(t.address, t.symbol); k.name = t.name ?? null; k.logo = t.imageUrl ?? null;
    return { token: t.address.toLowerCase(), usd: r2(usdOf(t.stats?.creatorFees, t.quote)), claimedUsd: r2(usdOf(t.stats?.creatorClaimed, t.quote)) };
  }).sort((a: any, b: any) => b.usd - a.usd);
  m.creatorFees = { status: fees.length && fees[0].usd > 0 ? "ok" : "zero", totalUsd: r2(fees.reduce((s: number, f: any) => s + f.usd, 0)), top: fees.slice(0, 3), scope: "lifetime, since each launch", pricing: "fees earned in the quote token, valued at today's quote price" };
  const rw = (earnedR.tokens ?? []).map((t: any) => {
    const k = tok(t.address, t.symbol); k.name = t.name ?? null; k.logo = t.imageUrl ?? null;
    let amt = 0;
    try { amt = Number(BigInt(t.pushed ?? 0) + BigInt(t.claimed ?? 0)); } catch { amt = Number(t.pushed ?? 0) + Number(t.claimed ?? 0); }
    return { token: t.address.toLowerCase(), usd: r2(usdOf(amt, t.quote)) };
  }).sort((a: any, b: any) => b.usd - a.usd);
  m.holderRewards = { status: rw.length && rw[0].usd > 0 ? "ok" : "zero", totalUsd: r2(rw.reduce((s: number, r: any) => s + r.usd, 0)), tokens: rw.filter((r: any) => r.usd > 0).length, top: rw.filter((r: any) => r.usd > 0).slice(0, 3), pricing: "rewards in the quote token, valued at today's quote price" };

  // token identity only for what the recap shows (fast first playback)
  progress("tokens", "Polishing the coins");
  const ref = new Set<string>();
  for (const k of ["debut", "favoriteToken", "biggestBuy", "biggestWinner", "longestHold"]) if (m[k].token) ref.add(m[k].token);
  m.topTokens.tokens.forEach((t: any) => ref.add(t.token));
  m.collection.featured.forEach((a: string) => ref.add(a));
  m.creatorFees.top.forEach((f: any) => ref.add(f.token));
  m.holderRewards.top.forEach((r: any) => ref.add(r.token));
  m.launches.tokens.forEach((a: string) => ref.add(a));
  const shown: Record<string, any> = {};
  await Promise.all([...ref].map(async (a) => {
    const k = tokens[a] ?? tok(a, "?");
    if (k.name == null || k.logo == null) {
      try { const d = await get(`/api/tokens/${a}`); const c = d.token ?? d; k.name = c.name ?? k.symbol; k.logo = c.imageUrl ?? null; k.symbol = k.symbol === "?" ? c.symbol ?? "?" : k.symbol; }
      catch { k.name ??= k.symbol; }
    }
    shown[a] = k;
  }));

  const persona = m.launches.count > 0 ? "launcher" : yr.length >= 25 ? "trader" : held.length ? "holder" : "newcomer";
  const snap: Snapshot = {
    schema: "montra-wrapped-snapshot/1",
    templateVersion: TEMPLATE_VERSION,
    identity: { wallet, display: wallet.slice(0, 6) + "…" + wallet.slice(-4), chain: "elysium", chainId: cfg.chainId, year, periodStart: iso(start), periodEnd: iso(Math.min(end, snapMs)), timezone: "UTC", balanceSnapshot: iso(snapMs), currency: "USD" },
    persona,
    moments: m,
    tokens: shown,
    quality: { source: API, swapsFetched: swaps.length, pages, coverage: `${trades.length ? iso(trades[0].at) : null} to ${iso(snapMs)}`, notes: ["Values are USD at execution as priced by Montra's indexer.", "Ranking omitted: no verifiable cohort."] },
    brand: { site: "https://montramarkets.xyz", x: "@MontraXYZ" },
  };
  snap.id = await hash(JSON.stringify([wallet, year, TEMPLATE_VERSION, swaps.length, m]));
  if (!yr.length) snap.empty = true;
  try { store?.setItem(cacheKey(wallet, year), JSON.stringify({ at: Date.now(), snap })); } catch { /* quota */ }
  return snap;
}
