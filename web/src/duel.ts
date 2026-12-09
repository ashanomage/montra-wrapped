// Montra Duel. Two wallets, 11 rounds, one walks out. Each round compares one real number from both wallets' snapshots
// (the same data Wrapped uses), stamps the winner, and the verdict crowns whoever took more rounds. The film uses the
// same engine, backdrop and transitions as Wrapped, in 9:16 or 16:9; the win card is a 1600x900 scoreboard for X.
import {
  type Assets, BG, CREAM, DIM, FAINT, type G, GOLD, GOLD_DEEP, GOLD_HI, ICE, ITALIC, MONO, RED, SERIF, type Snapshot,
  clamp, coin, compact, cubic, easeIn, fade, fitSize, fmtDate, foil, font, inOut, lerp, mark, money, quint, rrect, settle, sym, txt, width,
} from "./draw";
import { FILM_SEC, type Layout, PERSONA, type Scene, background, layout, renderFrame } from "./scenes";

// ------------------------------------------------------------------ the rounds

type Kind = "money" | "signed" | "count" | "pct" | "days" | "date";
export type Val = { n: number | null; text: string; token?: string; sub?: string };
export type Round = { id: string; name: string; desc: string; kind: Kind; a: Val; b: Val; win: 0 | 1 | -1 };
export type Duel = { a: Snapshot; b: Snapshot; rounds: Round[]; score: [number, number]; winner: 0 | 1 | -1; tiebreak: boolean; merged: Snapshot };

const ok = (m: any, k: string) => m?.[k]?.status === "ok";
const usd = (v: number) => (Math.abs(v) >= 1e4 ? compact(v) : money(v));
export const fmt = (kind: Kind, n: number | null): string => {
  if (n == null) return "—";
  if (kind === "money") return usd(n);
  if (kind === "signed") return `${n < 0 ? "−" : "+"}${usd(Math.abs(n))}`;
  if (kind === "pct") return `${Math.round(n)}%`;
  if (kind === "days") { const d = Math.max(0, Math.floor(n)); return `${d} ${d === 1 ? "day" : "days"}`; }
  if (kind === "date") return fmtDate(new Date(n).toISOString(), { month: "short", day: "numeric" });
  return Math.round(n).toLocaleString("en-US");
};

/** Who takes a round: the higher number (or the earlier date for OG). No data can't win; equal is a tie. */
const decide = (kind: Kind, a: number | null, b: number | null): 0 | 1 | -1 => {
  if (a == null && b == null) return -1;
  if (a == null) return 1;
  if (b == null) return 0;
  const k = kind === "money" || kind === "signed" ? 100 : kind === "pct" ? 10 : kind === "date" ? 1 / 864e5 : 1;
  const ra = Math.round(a * k), rb = Math.round(b * k);
  if (ra === rb) return -1;
  return kind === "date" ? (ra < rb ? 0 : 1) : ra > rb ? 0 : 1;
};

export function buildDuel(a: Snapshot, b: Snapshot): Duel {
  const side = (s: Snapshot) => {
    const m = s.moments;
    const launched = ok(m, "launches") && m.launches.count > 0;
    const earned = (ok(m, "creatorFees") ? m.creatorFees.totalUsd : 0) + (ok(m, "holderRewards") ? m.holderRewards.totalUsd : 0);
    return {
      volume: { n: m.volume?.usd ?? 0, token: m.topTokens?.tokens?.[0]?.token, sub: m.topTokens?.tokens?.[0] ? `most in $${sym(s, m.topTokens.tokens[0].token)}` : undefined },
      trades: { n: m.tradingYear?.trades ?? 0, sub: `${m.tradingYear?.buys ?? 0} buys · ${m.tradingYear?.sells ?? 0} sells` },
      whale: ok(m, "biggestBuy") ? { n: m.biggestBuy.usd, token: m.biggestBuy.token, sub: `$${sym(s, m.biggestBuy.token)}` } : { n: null },
      winrate: ok(m, "winRate") ? { n: m.winRate.pct, sub: `${m.winRate.won} of ${m.winRate.sold} coins sold in profit` } : { n: null, sub: "never sold" },
      best: ok(m, "biggestWinner") ? { n: m.biggestWinner.realizedUsd, token: m.biggestWinner.token, sub: `$${sym(s, m.biggestWinner.token)}` } : { n: null, sub: "no profitable sell" },
      hold: ok(m, "longestHold") ? { n: m.longestHold.days, token: m.longestHold.token, sub: `$${sym(s, m.longestHold.token)}${m.longestHold.open ? " · still holding" : ""}` } : { n: null },
      builder: launched ? { n: m.launches.detail?.[0]?.athMarketCapUsd ?? m.launches.detail?.[0]?.marketCapUsd ?? 0, token: m.launches.detail?.[0]?.token, sub: `$${sym(s, m.launches.detail?.[0]?.token)} · peak market cap` } : { n: null, sub: "never launched" },
      loyalty: ok(m, "favoriteToken") ? { n: m.favoriteToken.trades, token: m.favoriteToken.token, sub: `trades in $${sym(s, m.favoriteToken.token)}` } : { n: null },
      pnl: ok(m, "realizedPnl") ? { n: m.realizedPnl.usd, sub: "realized this year" } : { n: 0, sub: "never sold · nothing realized" },
      bag: { n: m.collection?.count ?? 0, sub: "coins held right now" },
      earned: { n: earned, sub: earned > 0 ? "holder rewards + creator fees" : "nothing yet" },
      og: ok(m, "debut") ? { n: Date.parse(m.debut.date), token: m.debut.token, sub: `first trade · $${sym(s, m.debut.token)}` } : { n: null },
      launched,
    };
  };
  const A = side(a), B = side(b);
  const builderRound = A.launched || B.launched;
  const defs: [string, string, string, Kind, keyof typeof A][] = [
    ["volume", "Volume", "USD traded in 2026", "money", "volume"],
    ["grinder", "Grinder", "Most trades in 2026", "count", "trades"],
    ["whale", "Whale", "Biggest single buy", "money", "whale"],
    ["winrate", "Win rate", "Share of sold coins sold in profit", "pct", "winrate"],
    ["best", "Best trade", "Biggest realized profit on one coin", "money", "best"],
    ["hold", "Diamond hands", "Longest single hold", "days", "hold"],
    builderRound ? ["builder", "Builder", "Biggest launch by all-time-high market cap", "money", "builder"] : ["loyalty", "Loyalty", "Most trades in one coin", "count", "loyalty"],
    ["pnl", "P/L", "Realized profit or loss this year", "signed", "pnl"],
    ["bag", "Bag size", "Coins held right now", "count", "bag"],
    ["earned", "Paid by the house", "Holder rewards + creator fees earned", "money", "earned"],
    ["og", "OG", "Earlier first trade on Montra", "date", "og"],
  ];
  const rounds: Round[] = defs.map(([id, name, desc, kind, key]) => {
    const va = A[key] as any, vb = B[key] as any;
    const mk = (v: any): Val => ({ n: v.n ?? null, text: fmt(kind, v.n ?? null), token: v.token, sub: v.sub });
    return { id, name, desc, kind, a: mk(va), b: mk(vb), win: decide(kind, va.n ?? null, vb.n ?? null) };
  });
  const score: [number, number] = [rounds.filter((r) => r.win === 0).length, rounds.filter((r) => r.win === 1).length];
  let winner: 0 | 1 | -1 = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
  let tiebreak = false;
  if (winner === -1) {
    const pa = a.moments.realizedPnl?.usd ?? 0, pb = b.moments.realizedPnl?.usd ?? 0;
    if (Math.round(pa * 100) !== Math.round(pb * 100)) { winner = pa > pb ? 0 : 1; tiebreak = true; }
  }
  const merged = {
    identity: { ...a.identity, display: `MONTRA DUEL · ${a.identity.year}` },
    tokens: { ...b.tokens, ...a.tokens },
    moments: {},
    persona: a.persona,
  };
  return { a, b, rounds, score, winner, tiebreak, merged };
}

// ------------------------------------------------------------------ look

const SIDE = [
  { name: "GOLD CORNER", ink: GOLD_HI, deep: GOLD_DEEP, rgb: "214,178,106" },
  { name: "SILVER CORNER", ink: "#E4EAF0", deep: "#6E7A86", rgb: "196,206,216" },
] as const;

const silver = (g: G, x0: number, y0: number, x1: number, y1: number, t = 0) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const s = (((t * 0.08) % 1) + 1) % 1;
  [[0, "#7C8792"], [0.3, "#F4F7FA"], [0.52, "#A9B3BD"], [0.75, "#FFFFFF"], [1, "#77828D"]].forEach(([p, c]) => gr.addColorStop(clamp((p as number) * 0.8 + s * 0.2), c as string));
  return gr;
};
const metal = (i: number) => (i === 0 ? foil : silver);

type Box = { x: number; y: number; w: number; h: number };
const geo = (L: Layout) => {
  const { W, H, u } = L;
  if (L.land) {
    return { head: H * 0.115, name: H * 0.235, desc: H * 0.29, score: H * 0.235, panels: [{ x: W * 0.06, y: H * 0.36, w: W * 0.4, h: H * 0.52 }, { x: W * 0.54, y: H * 0.36, w: W * 0.4, h: H * 0.52 }] as Box[], vs: { x: W / 2, y: H * 0.62 }, u };
  }
  return { head: H * 0.1, name: H * 0.17, desc: H * 0.205, score: H * 0.17, panels: [{ x: W * 0.07, y: H * 0.255, w: W * 0.86, h: H * 0.315 }, { x: W * 0.07, y: H * 0.625, w: W * 0.86, h: H * 0.315 }] as Box[], vs: { x: W / 2, y: H * 0.597 }, u };
};

/** A panel: dark glass with the corner's metal hairline; the winner gets a lit edge and corner brackets. */
const panel = (g: G, b: Box, i: number, u: number, lit: number, dim: number) => {
  const sd = SIDE[i];
  g.save();
  g.globalAlpha *= 1 - dim * 0.55;
  const bg = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  bg.addColorStop(0, `rgba(${sd.rgb},${0.1 + 0.08 * lit})`); bg.addColorStop(0.5, "rgba(12,11,10,0.9)"); bg.addColorStop(1, "rgba(8,8,8,0.94)");
  rrect(g, b.x, b.y, b.w, b.h, 26 * u); g.fillStyle = bg; g.fill();
  g.lineWidth = (1.5 + 1.5 * lit) * u; g.strokeStyle = `rgba(${sd.rgb},${0.3 + 0.6 * lit})`; g.stroke();
  if (lit > 0) {
    // a soft halo made of widening strokes (no blur)
    for (let k = 1; k <= 4; k++) { rrect(g, b.x - k * 4 * u, b.y - k * 4 * u, b.w + k * 8 * u, b.h + k * 8 * u, (26 + k * 4) * u); g.strokeStyle = `rgba(${sd.rgb},${(0.16 / k) * lit})`; g.lineWidth = 3 * u; g.stroke(); }
    const c = 34 * u * lit, m = 14 * u;
    g.strokeStyle = sd.ink; g.lineWidth = 4 * u; g.lineCap = "round";
    [[b.x + m, b.y + m, 1, 1], [b.x + b.w - m, b.y + m, -1, 1], [b.x + m, b.y + b.h - m, 1, -1], [b.x + b.w - m, b.y + b.h - m, -1, -1]].forEach(([x, y, sx, sy]) => {
      g.beginPath(); g.moveTo(x, y + sy * c); g.lineTo(x, y); g.lineTo(x + sx * c, y); g.stroke();
    });
  }
  g.restore();
};

/** The rubber stamp that lands on the round's winner. */
const stamp = (g: G, x: number, y: number, text: string, u: number, k: number, ink: string, rot = -0.14, size = 1) => {
  if (k <= 0) return;
  g.save();
  g.translate(x, y); g.rotate(rot);
  const sc = lerp(2.4, 1, k) * size; g.scale(sc, sc);
  g.globalAlpha *= clamp(k * 1.8) * 0.95;
  const f = font(54 * u, MONO, 800);
  const w = width(g, text, f, 10 * u) + 56 * u, h = 92 * u;
  rrect(g, -w / 2, -h / 2, w, h, 12 * u); g.strokeStyle = ink; g.lineWidth = 6 * u; g.stroke();
  rrect(g, -w / 2 + 10 * u, -h / 2 + 10 * u, w - 20 * u, h - 20 * u, 6 * u); g.lineWidth = 2 * u; g.stroke();
  txt(g, text, 0, 19 * u, f, ink, { align: "center", track: 10 * u });
  g.restore();
};

/** The VS seal between the corners. */
const vsSeal = (g: G, x: number, y: number, r: number, t: number, T: number, u: number) => {
  const k = settle(t, 0, 11);
  if (k <= 0) return;
  g.save(); g.translate(x, y); g.rotate(0.06 * Math.sin(T * 0.9)); const s = lerp(1.9, 1, k); g.scale(s, s);
  g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; const rr = r * (1 + 0.05 * Math.sin(i * 2.9)); if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = foil(g, -r, -r, r, r, T * 0.3); g.fill();
  g.beginPath(); g.arc(0, 0, r * 0.76, 0, Math.PI * 2); g.strokeStyle = "rgba(90,64,24,0.55)"; g.lineWidth = 3 * u; g.stroke();
  txt(g, "VS", 0, r * 0.3, font(r * 0.9, SERIF), "rgba(40,28,10,0.9)", { align: "center" });
  g.restore();
};

const cornerLabel = (g: G, b: Box, i: number, d: Duel, u: number, alpha: number) => {
  const s = [d.a, d.b][i];
  txt(g, SIDE[i].name, b.x + 34 * u, b.y + 58 * u, font(22 * u, MONO, 600), SIDE[i].ink, { alpha, track: 6 * u });
  txt(g, s.identity.display, b.x + b.w - 34 * u, b.y + 58 * u, font(24 * u, MONO, 500), DIM, { align: "right", alpha, track: 2 * u });
};

const scoreLine = (g: G, L: Layout, s: [number, number], u: number, alpha: number, bump: [number, number]) => {
  const y = geo(L).score;
  const cx = L.land ? L.W - L.x : L.W - 60 * u;
  const f = font(54 * u, SERIF);
  const right = `${s[1]}`;
  const rw = width(g, right, f);
  const dash = "–";
  const dw = width(g, ` ${dash} `, f);
  g.save(); g.globalAlpha *= alpha;
  txt(g, right, cx, y + 14 * u, f, silver(g, cx - rw, y - 40 * u, cx, y), { align: "right" });
  txt(g, ` ${dash} `, cx - rw, y + 14 * u, f, FAINT, { align: "right" });
  const lx = cx - rw - dw;
  g.save(); g.translate(lx, y); const sc = 1 + 0.25 * bump[0]; g.scale(sc, sc);
  txt(g, `${s[0]}`, 0, 14 * u, f, foil(g, -60 * u, -40 * u, 0, 0), { align: "right" });
  g.restore();
  txt(g, "SCORE", cx, y - 46 * u, font(18 * u, MONO, 600), FAINT, { align: "right", track: 6 * u });
  g.restore();
  void bump;
};

// ------------------------------------------------------------------ motion (from the MotionVideo Moves library)

/** Scale punch: lands oversized, undershoots to 0.96, springs to 1. Returns 0 before it lands. */
const punch = (t: number, at: number) => {
  const x = t - at;
  if (x < 0) return 0;
  if (x < 0.13) return lerp(1.35, 0.96, easeIn(x / 0.13));
  const y = x - 0.13;
  return 1 - 0.04 * Math.exp(-y * 12) * Math.cos(y * 24);
};

/** Radial burst: short rays fly out from an impact point and detach (about 0.35 s). */
const burst = (g: G, x: number, y: number, t: number, at: number, u: number, ink: string, reach = 1, n = 12) => {
  const p = (t - at) / 0.36;
  if (p <= 0 || p >= 1) return;
  const e = 1 - (1 - p) ** 4;
  g.save(); g.strokeStyle = ink; g.lineCap = "round"; g.lineWidth = 4 * u; g.globalAlpha *= 1 - p;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.sin(i * 7.3) * 0.1;
    const r1 = (30 + 110 * e) * u * reach, r0 = (20 + 110 * Math.max(0, e - 0.25)) * u * reach;
    g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.stroke();
  }
  g.beginPath(); g.arc(x, y, 90 * e * u * reach, 0, Math.PI * 2); g.lineWidth = 2 * u; g.stroke();
  g.restore();
};

/** Light sweep: one angled band of light crosses a panel after it settles (0.8 s). */
const sweep = (g: G, b: Box, r: number, t: number, at: number, u: number) => {
  const p = (t - at) / 0.8;
  if (p <= 0 || p >= 1) return;
  const e = inOut(p);
  g.save();
  rrect(g, b.x, b.y, b.w, b.h, r); g.clip();
  g.globalCompositeOperation = "lighter";
  const bw = b.w * 0.16;
  g.translate(b.x - b.w * 0.3 + e * b.w * 1.6, b.y + b.h / 2); g.rotate(0.44);
  const gr = g.createLinearGradient(-bw / 2, 0, bw / 2, 0);
  gr.addColorStop(0, "rgba(255,240,200,0)"); gr.addColorStop(0.5, "rgba(255,240,200,0.32)"); gr.addColorStop(1, "rgba(255,240,200,0)");
  g.fillStyle = gr; g.fillRect(-bw / 2, -b.h * 2, bw, b.h * 4);
  g.restore();
  void u;
};

/** Staggered letter reveal: each character rises into place a beat after the one before. */
const letters = (g: G, s: string, x: number, y: number, size: number, fam: string, fill: string | CanvasGradient, t: number, at: number, align: "left" | "center" = "left", stagger = 0.028) => {
  const f = font(size, fam);
  g.save(); g.font = f;
  const total = g.measureText(s).width;
  let cx = align === "center" ? x - total / 2 : x;
  g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = fill;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const w = g.measureText(s.slice(0, i + 1)).width - g.measureText(s.slice(0, i)).width;
    const k = cubic((t - at - i * stagger) / 0.32);
    if (k > 0) { g.globalAlpha = k; g.fillText(ch, cx, y + (1 - k) * size * 0.45); }
    cx += w;
  }
  g.restore();
};

/** A fighter's medallion: their most-traded coin set in a gold or silver ring (the Montra mark if there is none). */
const medallion = (g: G, A: Assets, snap: Snapshot, token: string | undefined, x: number, y: number, r: number, i: number, T: number, k = 1, dim = 0) => {
  if (k <= 0) return;
  g.save(); g.globalAlpha *= clamp(k * 1.4);
  g.translate(x, y); const sc = lerp(0.6, 1, k); g.scale(sc, sc);
  g.beginPath(); g.arc(r * 0.06, r * 0.12, r * 1.18, 0, Math.PI * 2); g.fillStyle = "rgba(0,0,0,0.45)"; g.fill();
  g.beginPath(); g.arc(0, 0, r * 1.18, 0, Math.PI * 2); g.fillStyle = metal(i)(g, -r, -r, r, r, T * 0.4); g.fill();
  // engraved ticks around the ring
  g.strokeStyle = "rgba(30,22,10,0.35)"; g.lineWidth = Math.max(1, r * 0.014);
  for (let j = 0; j < 60; j++) { const a = (j / 60) * Math.PI * 2; const r0 = r * (j % 5 ? 1.1 : 1.06); g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15); g.stroke(); }
  g.beginPath(); g.arc(0, 0, r * 1.03, 0, Math.PI * 2); g.fillStyle = "#0b0a09"; g.fill();
  if (token) coin(g, A, snap, token, 0, 0, r, 0);
  else { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = "#121110"; g.fill(); mark(g, 0, 0, r * 1.05, metal(i)(g, -r, -r, r, r, T)); }
  if (dim > 0) { g.beginPath(); g.arc(0, 0, r * 1.2, 0, Math.PI * 2); g.fillStyle = `rgba(5,5,5,${0.55 * dim})`; g.fill(); }
  g.restore();
};

const topCoin = (s: Snapshot) => s.moments.topTokens?.tokens?.[0]?.token ?? s.moments.favoriteToken?.token;

/** The size used for a round's bar: dates become "how early", everything else its magnitude. */
const mag = (r: Round, v: Val) => (v.n == null ? 0 : r.kind === "date" ? Math.max(1, Date.parse(r.a.n != null && r.b.n != null ? new Date(Math.max(r.a.n, r.b.n) + 864e5).toISOString() : new Date().toISOString()) - v.n) : Math.abs(v.n));

/** One tale-of-the-tape row: values at the outer edges, mirrored bars meeting at the round name. */
const tapeRow = (g: G, A: Assets, d: Duel, r: Round, idx: number, box: Box, cy: number, u: number, k: number, T: number, labelW: number) => {
  if (k <= 0) return;
  const cx = box.x + box.w / 2;
  const pad = 22 * u, valW = Math.min(170 * u, box.w * 0.2), iconR = 13 * u;
  const barMax = box.w / 2 - labelW / 2 - pad - valW - 30 * u;
  const ma = mag(r, r.a), mb = mag(r, r.b), mx = Math.max(ma, mb, 1e-9);
  g.save(); g.globalAlpha *= clamp(k * 1.5);
  txt(g, String(idx + 1).padStart(2, "0"), cx, cy - 13 * u, font(12 * u, MONO, 600), FAINT, { align: "center", track: 3 * u });
  const lf = font(fitSize(g, r.name.toUpperCase(), MONO, 17 * u, labelW - 10 * u, 600), MONO, 600);
  txt(g, r.name.toUpperCase(), cx, cy + 9 * u, lf, r.win === -1 ? GOLD : CREAM, { align: "center", track: 2 * u });
  ([0, 1] as const).forEach((side) => {
    const v = side ? r.b : r.a;
    const won = r.win === side;
    const dir = side ? 1 : -1;
    const len = barMax * ((side ? mb : ma) / mx) * quint(k);
    const x0 = cx + dir * (labelW / 2);
    const bh = 9 * u;
    g.save();
    rrect(g, Math.min(x0, x0 + dir * len), cy - bh / 2, Math.max(1, len), bh, bh / 2);
    g.fillStyle = won ? metal(side)(g, x0, cy, x0 + dir * barMax, cy, T) : r.kind === "signed" && (v.n ?? 0) < 0 ? "rgba(229,72,58,0.35)" : "rgba(242,242,242,0.16)";
    g.fill();
    g.restore();
    const vx = side ? box.x + box.w - pad : box.x + pad;
    const vf = font(fitSize(g, v.text, MONO, 22 * u, valW - (v.token ? iconR * 2 + 8 * u : 0), 600), MONO, 600);
    const ink = won ? SIDE[side].ink : r.kind === "signed" && (v.n ?? 0) < 0 ? "#F07A6E" : "rgba(242,242,242,0.42)";
    txt(g, v.text, vx, cy + 8 * u, vf, ink, { align: side ? "right" : "left" });
    if (v.token && v.n != null) {
      const tw = width(g, v.text, vf);
      const ix = side ? vx - tw - 10 * u - iconR : vx + tw + 10 * u + iconR;
      coin(g, A, side ? d.b : d.a, v.token, ix, cy, iconR, 0, won ? 1 : 0.55);
    }
  });
  g.restore();
};

// ------------------------------------------------------------------ round art: each round shows its own object, with real logos

type Art = (g: G, A: Assets, s: Snapshot, v: Val, box: Box, t: number, T: number, u: number, i: 0 | 1, rel: number) => void;

const ART: Record<string, Art> = {
  // a skyline: one bar per trade, gold buys and cream sells
  volume: (g, _A, s, _v, b, t, T, u, i) => {
    const ser: [number, number][] = s.moments.volume?.series ?? [];
    const sides: number[] = s.moments.tradingYear?.sides ?? [];
    let bars = ser.map(([, c], j) => ({ v: c - (ser[j - 1]?.[1] ?? 0), side: sides[j] ?? 1 }));
    if (bars.length > 36) { const k = Math.ceil(bars.length / 36); bars = Array.from({ length: Math.ceil(bars.length / k) }, (_, j) => { const gg = bars.slice(j * k, j * k + k); return { v: gg.reduce((a, x) => a + x.v, 0), side: gg.filter((x) => x.side).length * 2 >= gg.length ? 1 : 0 }; }); }
    const n = Math.max(1, bars.length), mx = Math.max(...bars.map((x) => x.v), 1);
    const base = b.y + b.h * 0.86, bw = (b.w / n) * 0.62, prog = quint((t - 0.15) / 1.0) * n;
    g.fillStyle = "rgba(214,178,106,0.1)"; g.beginPath(); g.moveTo(b.x, base); g.lineTo(b.x + b.w, base); g.lineTo(b.x + b.w * 0.85, base - b.h * 0.1); g.lineTo(b.x + b.w * 0.15, base - b.h * 0.1); g.closePath(); g.fill();
    bars.forEach((x, j) => {
      const k = clamp(prog - j); if (k <= 0) return;
      const h = Math.max(3 * u, (x.v / mx) * b.h * 0.72) * quint(k);
      g.fillStyle = x.side ? metal(i)(g, 0, base - b.h * 0.7, 0, base, T) : "rgba(236,230,218,0.75)";
      g.fillRect(b.x + (j + 0.2) * (b.w / n), base - h, bw, h);
    });
    g.fillStyle = SIDE[i].ink; g.globalAlpha = 0.6; g.fillRect(b.x, base, b.w * clamp(prog / n), 2 * u); g.globalAlpha = 1;
  },
  // the dot board: one dot per trade
  trades: (g, _A, s, _v, b, t, _T, u, i) => {
    const sides: number[] = (s.moments.tradingYear?.sides ?? []).slice(0, 120);
    const cols = Math.max(4, Math.ceil(Math.sqrt(sides.length * (b.w / b.h))));
    const pitch = Math.min(b.w / cols, 34 * u), rowsN = Math.ceil(sides.length / cols);
    const x0 = b.x + (b.w - cols * pitch) / 2 + pitch / 2, y0 = b.y + (b.h - rowsN * pitch) / 2 + pitch / 2;
    sides.forEach((sd, j) => {
      const k = cubic((t - 0.15 - j * Math.min(0.02, 0.9 / sides.length)) / 0.25); if (k <= 0) return;
      g.beginPath(); g.arc(x0 + (j % cols) * pitch, y0 + Math.floor(j / cols) * pitch, pitch * 0.34 * k, 0, Math.PI * 2);
      g.fillStyle = sd ? SIDE[i].ink : "rgba(236,230,218,0.55)"; g.fill();
    });
  },
  // the coin they bought biggest, sized by the buy against the other corner's
  whale: (g, A, s, v, b, t, T, u, i, rel) => {
    if (!v.token || v.n == null) return emptyArt(g, b, u);
    const r = Math.min(b.w, b.h) * 0.36 * (0.45 + 0.55 * Math.sqrt(rel));
    const k = settle(t, 0.2, 8);
    const cy = b.y + b.h * 0.48 - (1 - k) * b.h * 0.6;
    g.save(); g.globalAlpha *= 0.25 * k; g.beginPath(); g.ellipse(b.x + b.w / 2, b.y + b.h * 0.9, r, r * 0.18, 0, 0, Math.PI * 2); g.fillStyle = SIDE[i].ink; g.fill(); g.restore();
    coin(g, A, s, v.token, b.x + b.w / 2, cy, r, (1 - quint((t - 0.1) / 1.2)) * Math.PI * 6 + 0.12 * Math.sin(T * 1.4), k);
  },
  // a donut: share of sold coins sold in profit
  winrate: (g, _A, s, v, b, t, T, u, i) => {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = Math.min(b.w, b.h) * 0.36;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.strokeStyle = "rgba(242,242,242,0.1)"; g.lineWidth = r * 0.24; g.stroke();
    if (v.n == null) return;
    const sold = s.moments.winRate?.sold ?? 0, won = s.moments.winRate?.won ?? 0;
    const k = quint((t - 0.2) / 0.9);
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (v.n / 100) * k); g.strokeStyle = metal(i)(g, cx - r, cy - r, cx + r, cy + r, T); g.lineWidth = r * 0.24; g.lineCap = "butt"; g.stroke();
    for (let j = 0; j < sold; j++) { const a = -Math.PI / 2 + (j / sold) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); g.lineTo(cx + Math.cos(a) * r * 1.18, cy + Math.sin(a) * r * 1.18); g.strokeStyle = "rgba(5,5,5,0.7)"; g.lineWidth = 2 * u; g.stroke(); }
    txt(g, `${won}/${sold}`, cx, cy + 14 * u, font(40 * u, SERIF), ICE, { align: "center", alpha: fade(t, 0.6) });
  },
  // cost vs proceeds on their best coin
  best: (g, A, s, v, b, t, T, u, i) => {
    const w = s.moments.biggestWinner;
    if (!w || w.status !== "ok") return emptyArt(g, b, u);
    const mx = Math.max(w.costUsd, w.proceedsUsd, 1), base = b.y + b.h * 0.86, bw = b.w * 0.26, k = quint((t - 0.2) / 0.9);
    [[w.costUsd, "COST", "rgba(236,230,218,0.6)"], [w.proceedsUsd, "SOLD", ""]].forEach(([val, lab, col], j) => {
      const h = ((val as number) / mx) * b.h * 0.56 * k, x = b.x + b.w * (0.18 + j * 0.38);
      g.fillStyle = (col as string) || metal(i)(g, 0, base - h, 0, base, T); g.fillRect(x, base - h, bw, h);
      txt(g, lab as string, x + bw / 2, base + 26 * u, font(16 * u, MONO, 600), FAINT, { align: "center", track: 4 * u });
    });
    coin(g, A, s, v.token, b.x + b.w * 0.75, b.y + b.h * 0.2, Math.min(b.w, b.h) * 0.14, (1 - settle(t, 0.3, 7)) * Math.PI * 4, fade(t, 0.3));
  },
  // a calendar of days held
  hold: (g, A, s, v, b, t, _T, u, i) => {
    if (v.n == null) return emptyArt(g, b, u);
    const days = Math.min(42, Math.max(1, Math.floor(v.n)));
    const cell = Math.min(b.w / 7, (b.h * 0.78) / 6);
    const x0 = b.x + (b.w - 7 * cell) / 2 + cell / 2, y0 = b.y + b.h * 0.2 + cell / 2;
    const fill = quint((t - 0.2) / 1.0) * days;
    for (let j = 0; j < Math.ceil(days / 7) * 7; j++) {
      const on = j < fill && j < days;
      g.beginPath(); g.arc(x0 + (j % 7) * cell, y0 + Math.floor(j / 7) * cell, cell * (on ? 0.3 : 0.16), 0, Math.PI * 2);
      g.fillStyle = on ? SIDE[i].ink : j < days ? "rgba(242,242,242,0.14)" : "rgba(242,242,242,0.04)"; g.fill();
    }
    if (v.token) coin(g, A, s, v.token, b.x + b.w / 2, b.y + b.h * 0.06, Math.min(b.w, b.h) * 0.1, 0, fade(t, 0.3));
  },
  // the launch: their coin rides a column of light up to its peak
  builder: (g, A, s, v, b, t, T, u, i, rel) => {
    if (!v.token || v.n == null) return emptyArt(g, b, u, "never launched");
    const k = quint((t - 0.15) / 1.1);
    const cx = b.x + b.w / 2, pad = b.y + b.h * 0.9, peakY = lerp(pad - b.h * 0.25, b.y + b.h * 0.12, Math.sqrt(rel));
    const cy = lerp(pad - 30 * u, peakY, k);
    const beam = g.createLinearGradient(0, cy, 0, pad); beam.addColorStop(0, `rgba(${SIDE[i].rgb},0.45)`); beam.addColorStop(1, `rgba(${SIDE[i].rgb},0.02)`);
    g.fillStyle = beam; g.beginPath(); g.moveTo(cx - 18 * u, cy); g.lineTo(cx + 18 * u, cy); g.lineTo(cx + 70 * u, pad); g.lineTo(cx - 70 * u, pad); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(cx, pad, 80 * u, 18 * u, 0, 0, Math.PI * 2); g.strokeStyle = SIDE[i].ink; g.lineWidth = 2 * u; g.stroke();
    coin(g, A, s, v.token, cx, cy, Math.min(b.w, b.h) * 0.13, k * Math.PI * 5 + 0.1 * Math.sin(T * 1.5));
  },
  // loyalty: an orbit of trades around their favourite coin
  loyalty: (g, A, s, v, b, t, T, u, i) => {
    if (!v.token || v.n == null) return emptyArt(g, b, u);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w * 0.44, ry = b.h * 0.16, n = Math.min(40, v.n);
    const dots = (front: boolean) => { for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2 + T * 0.5; if ((Math.sin(a) > 0) !== front) continue; const on = t > 0.4 + j * Math.min(0.05, 0.8 / n); g.beginPath(); g.arc(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, (on ? 7 : 4) * u, 0, Math.PI * 2); g.fillStyle = on ? SIDE[i].ink : "rgba(242,242,242,0.2)"; g.fill(); } };
    dots(false);
    coin(g, A, s, v.token, cx, cy, Math.min(b.w, b.h) * 0.24, (1 - quint((t - 0.1) / 1.2)) * Math.PI * 6);
    dots(true);
  },
  // P/L: an arrow that climbs or drops
  pnl: (g, _A, _s, v, b, t, T, u, i) => {
    const n = v.n ?? 0, up = n >= 0, k = quint((t - 0.2) / 0.9);
    const cx = b.x + b.w / 2, mid = b.y + b.h / 2, len = b.h * 0.34 * (n === 0 ? 0.15 : 1) * k, dir = up ? -1 : 1;
    const col = n === 0 ? "rgba(242,242,242,0.35)" : up ? metal(i)(g, cx - 40 * u, mid - len, cx + 40 * u, mid, T) : "#E5483A";
    g.fillStyle = col; g.fillRect(cx - 16 * u, Math.min(mid, mid + dir * len), 32 * u, Math.abs(len));
    g.beginPath(); g.moveTo(cx - 52 * u, mid + dir * len); g.lineTo(cx + 52 * u, mid + dir * len); g.lineTo(cx, mid + dir * (len + 64 * u)); g.closePath(); g.fill();
    g.fillStyle = "rgba(242,242,242,0.2)"; g.fillRect(b.x + b.w * 0.15, mid, b.w * 0.7, 2 * u);
  },
  // the bag: a ring of the coins they still hold
  bag: (g, A, s, v, b, t, T, u) => {
    const feat: string[] = (s.moments.collection?.featured ?? []).slice(0, 8);
    if (!feat.length) return emptyArt(g, b, u, "empty bag");
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = Math.min(b.w, b.h) * 0.34;
    feat.forEach((tk, j) => {
      const k = settle(t, 0.15 + j * 0.08, 9); if (k <= 0) return;
      const a = j === 0 ? 0 : ((j - 1) / Math.max(1, feat.length - 1)) * Math.PI * 2 - Math.PI / 2 + T * 0.15;
      const rr = j === 0 ? 0 : R * lerp(1.5, 1, k);
      coin(g, A, s, tk, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, (j === 0 ? 0.42 : 0.24) * R * lerp(0.4, 1, k), (1 - k) * Math.PI * 3, k * 1.4);
    });
    void v;
  },
  // paid by the house: stacks of gold
  earned: (g, _A, _s, v, b, t, T, u, i, rel) => {
    if (!v.n) return emptyArt(g, b, u, "nothing yet");
    const cols = 4, cw = b.w / cols, base = b.y + b.h * 0.88, rx = cw * 0.36, ry = rx * 0.32, ch = 9 * u;
    const hs = [0.7, 1, 0.85, 0.55], k = quint((t - 0.2) / 1.1);
    for (let c = 0; c < cols; c++) {
      const n = Math.max(1, Math.round(hs[c] * k * (6 + 22 * Math.sqrt(rel))));
      const x = b.x + cw * (c + 0.5);
      for (let j = 0; j < n; j++) {
        const y = base - j * ch;
        g.fillStyle = j % 2 ? (i ? "#5f6a75" : "#7a5a22") : SIDE[i].deep; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.fillRect(x - rx, y - ch, rx * 2, ch);
        g.fillStyle = metal(i)(g, x - rx, y - ch - ry, x + rx, y - ch + ry, T + c); g.beginPath(); g.ellipse(x, y - ch, rx, ry, 0, 0, Math.PI * 2); g.fill();
      }
    }
  },
  // OG: their admission ticket, stamped with the day they arrived
  og: (g, A, s, v, b, t, _T, u, i) => {
    if (v.n == null) return emptyArt(g, b, u);
    const k = settle(t, 0.15, 8);
    const tw = b.w * 0.96, th = tw * 0.52, x0 = b.x + (b.w - tw) / 2, y0 = b.y + (b.h - th) / 2 + (1 - k) * b.h * 0.5;
    g.save(); g.globalAlpha *= clamp(k * 1.5);
    g.translate(x0 + tw / 2, y0 + th / 2); g.rotate(-0.05); g.translate(-(x0 + tw / 2), -(y0 + th / 2));
    rrect(g, x0, y0, tw, th, 14 * u); g.fillStyle = "#EFE8DA"; g.fill();
    g.fillStyle = i ? "#C4CED8" : GOLD; g.fillRect(x0, y0, tw * 0.17, th);
    g.save(); g.translate(x0 + tw * 0.085, y0 + th / 2); g.rotate(-Math.PI / 2); txt(g, "ADMIT ONE", 0, 7 * u, font(Math.min(18 * u, th * 0.12), MONO, 700), "#16130F", { align: "center", track: 3 * u }); g.restore();
    if (v.token) coin(g, A, s, v.token, x0 + tw * 0.33, y0 + th * 0.52, th * 0.2);
    txt(g, `$${sym(s, v.token)}`, x0 + tw * 0.47, y0 + th * 0.58, font(fitSize(g, `$${sym(s, v.token)}`, SERIF, th * 0.2, tw * 0.3), SERIF), "#16130F");
    const sk = settle(t, 0.9, 12);
    if (sk > 0) { g.save(); g.translate(x0 + tw * 0.83, y0 + th * 0.48); g.rotate(-0.25); const sc = lerp(2, 1, sk); g.scale(sc, sc); g.globalAlpha *= 0.85 * clamp(sk * 1.6); g.strokeStyle = GOLD_DEEP; g.lineWidth = 3 * u; g.beginPath(); g.arc(0, 0, th * 0.26, 0, Math.PI * 2); g.stroke(); txt(g, v.text.toUpperCase(), 0, th * 0.06, font(th * 0.14, SERIF), GOLD_DEEP, { align: "center" }); g.restore(); }
    g.restore();
  },
};
const emptyArt = (g: G, b: Box, u: number, label = "") => {
  g.save(); g.setLineDash([6 * u, 8 * u]); g.strokeStyle = "rgba(242,242,242,0.12)"; g.lineWidth = 2 * u;
  g.beginPath(); g.arc(b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.3, 0, Math.PI * 2); g.stroke(); g.restore();
  if (label) txt(g, label.toUpperCase(), b.x + b.w / 2, b.y + b.h / 2 + 6 * u, font(16 * u, MONO, 600), FAINT, { align: "center", track: 4 * u });
};
const ART_FOR: Record<string, string> = { volume: "volume", grinder: "trades", whale: "whale", winrate: "winrate", best: "best", hold: "hold", builder: "builder", loyalty: "loyalty", pnl: "pnl", bag: "bag", earned: "earned", og: "og" };

// ------------------------------------------------------------------ scenes

const faceoff = (d: Duel): Scene => ({
  id: "faceoff", label: "Face-off", glow: 0.6,
  sfx: [[0.05, "leak-whoosh", 0.3], [0.78, "stone-clunk", 0.45], [0.82, "shatter-shimmer", 0.22], [1.6, "brass-chime-1", 0.2]],
  draw: ({ g, L, t, T, A }) => {
    const u = L.u; const G0 = geo(L);
    const x0 = L.land ? L.x : 60 * u;
    txt(g, "MONTRA DUEL", x0, G0.head, font(30 * u, MONO, 600), GOLD, { alpha: fade(t, 0.05), track: 12 * u });
    const tag = "11 rounds. One wallet walks out.";
    const ts = fitSize(g, tag, SERIF, (L.land ? 76 : 84) * u, L.W - 120 * u);
    letters(g, tag, x0, G0.name, ts, SERIF, ICE, t, 0.12, "left", 0.012);
    [d.a, d.b].forEach((s, i) => {
      const b = G0.panels[i];
      const k = settle(t, 0.1 + i * 0.12, 7);
      const off = (1 - k) * (L.land ? (i ? 1 : -1) * L.W * 0.5 : (i ? 1 : -1) * L.H * 0.5);
      g.save(); L.land ? g.translate(off, 0) : g.translate(0, off);
      panel(g, b, i, u, 0.45, 0);
      cornerLabel(g, b, i, d, u, 1);
      // the fighter: their most-traded coin, with their next two stacked behind
      const mr = Math.min(b.h * 0.2, b.w * 0.13);
      const mx = b.x + 44 * u + mr * 1.2, my = b.y + b.h * 0.47;
      const tops: string[] = (s.moments.topTokens?.tokens ?? []).map((x: any) => x.token);
      tops.slice(1, 3).forEach((tk, j) => coin(g, A, s, tk, mx + mr * (0.95 + j * 0.42), my + mr * (0.72 - j * 0.1), mr * 0.36, 0, fade(t, 0.7 + j * 0.1)));
      medallion(g, A, s, topCoin(s), mx, my, mr, i, T, settle(t, 0.35 + i * 0.12, 9));
      const tx = mx + mr * 1.9, tw = b.x + b.w - 40 * u - tx;
      const [pname] = PERSONA[s.persona] ?? PERSONA.trader;
      const ws = s.identity.display;
      const sz = fitSize(g, ws, SERIF, 104 * u, tw);
      letters(g, ws, tx, my + sz * 0.1, sz, SERIF, metal(i)(g, tx, my - sz, tx + tw, my, T), t, 0.45 + i * 0.12, "left");
      txt(g, pname, tx, my + sz * 0.1 + 58 * u, font(48 * u, ITALIC), CREAM, { alpha: fade(t, 0.7) });
      const m = s.moments;
      const stats: [string, string][] = [["TRADES", String(m.tradingYear?.trades ?? 0)], ["VOLUME", usd(m.volume?.usd ?? 0)], ["HOLDING", String(m.collection?.count ?? 0)]];
      const cw = (b.w - 80 * u) / 3;
      g.fillStyle = `rgba(${SIDE[i].rgb},0.18)`; g.fillRect(b.x + 40 * u, b.y + b.h - 128 * u, b.w - 80 * u, 1.5 * u);
      stats.forEach(([lab, v], j) => {
        const x = b.x + 40 * u + cw * (j + 0.5), y = b.y + b.h - 64 * u;
        txt(g, v, x, y, font(fitSize(g, v, SERIF, 52 * u, cw - 20 * u), SERIF), ICE, { align: "center", alpha: fade(t, 0.8 + j * 0.08) });
        txt(g, lab, x, y + 32 * u, font(17 * u, MONO, 600), FAINT, { align: "center", alpha: fade(t, 0.8 + j * 0.08), track: 5 * u });
      });
      g.restore();
      sweep(g, b, 26 * u, t, 1.35 + i * 0.15, u);
    });
    const cx = L.W / 2;
    const fl = Math.max(0, 1 - Math.abs(t - 0.8) / 0.25);
    if (fl > 0) { g.fillStyle = `rgba(248,226,166,${(0.85 * fl).toFixed(3)})`; if (L.land) g.fillRect(cx - 2 * u, 0, 4 * u, L.H); else g.fillRect(0, G0.vs.y - 2 * u, L.W, 4 * u); }
    burst(g, G0.vs.x, G0.vs.y, t, 0.8, u, GOLD_HI, 1.4, 14);
    vsSeal(g, G0.vs.x, G0.vs.y, 74 * u, t - 0.75, T, u);
  },
});

const roundScene = (d: Duel, idx: number, before: [number, number]): Scene => {
  const r = d.rounds[idx];
  const tie = r.win === -1;
  return {
    id: `round-${r.id}`, label: r.name,
    sfx: [[0.12, "odometer", 0.16], [1.1, tie ? "glass-ting" : "stone-clunk", tie ? 0.3 : 0.42], [1.14, "coin-1", 0.18]],
    draw: ({ g, L, t, T, A }) => {
      const u = L.u; const G0 = geo(L);
      const x0 = L.land ? L.x : 60 * u;
      const num = `ROUND ${String(idx + 1).padStart(2, "0")} / ${String(d.rounds.length).padStart(2, "0")}`;
      txt(g, num, x0, G0.head, font(28 * u, MONO, 600), GOLD, { alpha: fade(t, 0.02, 0.25), track: 8 * u });
      const ns = fitSize(g, r.name, SERIF, (L.land ? 110 : 128) * u, L.W * (L.land ? 0.62 : 0.78));
      letters(g, r.name, x0, G0.name, ns, SERIF, ICE, t, 0.04, "left", 0.022);
      txt(g, r.desc.toUpperCase(), x0, G0.desc, font(fitSize(g, r.desc.toUpperCase(), MONO, 24 * u, L.W - 120 * u, 500), MONO, 500), DIM, { alpha: fade(t, 0.2), track: 4 * u });
      const decided = t >= 1.1;
      const sc: [number, number] = [before[0] + (decided && r.win === 0 ? 1 : 0), before[1] + (decided && r.win === 1 ? 1 : 0)];
      const bump: [number, number] = [r.win === 0 ? Math.max(0, 1 - Math.abs(t - 1.2) / 0.25) : 0, r.win === 1 ? Math.max(0, 1 - Math.abs(t - 1.2) / 0.25) : 0];
      scoreLine(g, L, sc, u, fade(t, 0.05), bump);
      // the tug bar: both sides pull from the middle, the loser's half dims once it's decided
      const bx0 = x0, bx1 = L.W - x0, by = G0.desc + (L.land ? 34 : 42) * u, half = (bx1 - bx0) / 2, mid = (bx0 + bx1) / 2;
      const ma = mag(r, r.a), mb = mag(r, r.b), mx = Math.max(ma, mb, 1e-9);
      const gk = quint((t - 0.2) / 0.8), dk = cubic((t - 1.1) / 0.3);
      g.fillStyle = "rgba(242,242,242,0.07)"; rrect(g, bx0, by - 5 * u, bx1 - bx0, 10 * u, 5 * u); g.fill();
      ([0, 1] as const).forEach((side) => {
        const len = half * ((side ? mb : ma) / mx) * gk;
        if (len <= 0) return;
        g.save(); g.globalAlpha *= r.win === 1 - side ? 1 - 0.7 * dk : 1;
        rrect(g, side ? mid : mid - len, by - 5 * u, len, 10 * u, 5 * u);
        g.fillStyle = metal(side)(g, mid - half, by, mid + half, by, T); g.fill();
        g.restore();
      });
      g.fillStyle = "rgba(5,5,5,0.9)"; g.fillRect(mid - 2 * u, by - 9 * u, 4 * u, 18 * u);
      [r.a, r.b].forEach((v, i) => {
        const b = G0.panels[i];
        const won = r.win === i, lost = r.win === 1 - i;
        const slide = (1 - settle(t, 0.02 + i * 0.06, 10)) * 70 * u * (i ? 1 : -1);
        g.save(); L.land ? g.translate(slide, 0) : g.translate(0, slide * 0.6);
        panel(g, b, i, u, won ? dk : 0, lost ? dk : 0);
        g.save(); g.globalAlpha *= lost ? 1 - 0.55 * dk : 1;
        cornerLabel(g, b, i, d, u, fade(t, 0.05, 0.2));
        const shown = v.n == null ? "—" : r.kind === "date" ? v.text : fmt(r.kind, v.n * quint((t - 0.15) / 0.9));
        const leftW = b.w * 0.56;
        const sz = fitSize(g, v.text.length >= shown.length ? v.text : shown, SERIF, (L.land ? 120 : 140) * u, leftW - 70 * u);
        const vy = b.y + b.h * 0.56;
        const hasCoin = false;
        const cxv = b.x + leftW / 2 + 10 * u;
        const art = { x: b.x + leftW + 10 * u, y: b.y + 86 * u, w: b.w - leftW - 44 * u, h: b.h - 120 * u };
        const ma = mag(r, r.a), mb = mag(r, r.b), rel = (i ? mb : ma) / Math.max(ma, mb, 1e-9);
        ART[ART_FOR[r.id]]?.(g, A, i === 0 ? d.a : d.b, v, art, t, T, u, i as 0 | 1, rel);
        const ink = won && decided ? metal(i)(g, b.x, vy - sz, b.x + b.w, vy, T) : v.n == null ? FAINT : ICE;
        const pz = won ? punch(t, 1.1) || 1 : 1;
        g.save(); g.translate(cxv, vy - sz * 0.33); g.scale(pz, pz); g.translate(-cxv, -(vy - sz * 0.33));
        txt(g, shown, cxv, vy + (1 - settle(t, 0.1, 9)) * 40 * u, font(sz, SERIF), ink, { align: "center", alpha: fade(t, 0.1, 0.25) });
        g.restore();
        if (hasCoin) {
          const tw = width(g, v.text, font(sz, SERIF));
          coin(g, A, i === 0 ? d.a : d.b, v.token, cxv - tw / 2 - 70 * u, vy - sz * 0.33, 50 * u, (1 - settle(t, 0.2, 7)) * Math.PI * 3, fade(t, 0.2));
        }
        if (v.sub) txt(g, v.sub, cxv, b.y + b.h - 50 * u, font(fitSize(g, v.sub, SERIF, 36 * u, leftW - 60 * u), SERIF), CREAM, { align: "center", alpha: fade(t, 0.45) * (v.n == null ? 0.6 : 1) });
        g.restore();
        g.restore();
        if (won) {
          sweep(g, b, 26 * u, t, 1.3, u);
          const sx = b.x + b.w * 0.56 - 90 * u, sy = b.y + b.h * 0.27;
          burst(g, sx, sy, t, 1.1, u, SIDE[i as 0 | 1].ink, 1, 12);
          stamp(g, sx, sy, "WIN", u, settle(t, 1.1, 13), SIDE[i as 0 | 1].ink, -0.14, 0.8);
        }
      });
      if (tie) { stamp(g, G0.vs.x, G0.vs.y, "TIE", u, settle(t, 1.1, 13), CREAM, 0.05); burst(g, G0.vs.x, G0.vs.y, t, 1.1, u, CREAM, 1); }
      else vsSeal(g, G0.vs.x, G0.vs.y, 54 * u, 1, T, u);
    },
  };
};

// ------------------------------------------------------------------ the end card (the film's last scene and the X card)

/** Draws the verdict: the winner's medallion and name, the punched-in score, and the tale of the tape for all
 * 11 rounds. Animated by t in the film; with card=true it adds a masthead and is drawn settled. */
function drawEnd(g: G, L: Layout, A: Assets, d: Duel, t: number, T: number, card: boolean) {
  const u = L.u, W = L.W, H = L.H;
  const w = d.winner;
  const lead: 0 | 1 = w === 1 ? 1 : 0;
  const sides = [d.a, d.b];
  const winS = sides[lead], loseS = sides[1 - lead];
  const ink = metal(lead);
  if (card) {
    const my = (L.land ? 74 : 92) * u, mx0 = L.land ? L.x : 60 * u;
    mark(g, mx0 + 21 * u, my - 11 * u, 42 * u, ICE);
    txt(g, "montra", mx0 + 56 * u, my, font(36 * u, SERIF), ICE);
    txt(g, "duel", mx0 + 56 * u + width(g, "montra ", font(36 * u, SERIF)), my, font(36 * u, ITALIC), GOLD_HI);
    txt(g, `${d.a.identity.year} · ${d.rounds.length} ROUNDS`, W - mx0, my - 2 * u, font(20 * u, MONO, 600), FAINT, { align: "right", track: 5 * u });
  }
  const head = w === -1 ? "DRAW" : d.tiebreak ? "WINNER · ON P/L TIEBREAK" : "WINNER";
  const name = w === -1 ? `${d.a.identity.display} · ${d.b.identity.display}` : winS.identity.display;
  const [pn] = PERSONA[winS.persona] ?? PERSONA.trader;
  const hi = Math.max(...d.score), lo = Math.min(...d.score);
  const scoreTxt = `${hi}–${lo}`;
  const tied = d.rounds.length - d.score[0] - d.score[1];
  let tape: Box;
  if (L.land) {
    const lx = W * 0.06, top = H * 0.16;
    const mr = H * 0.095;
    const mcx = lx + mr * 1.2, mcy = top + H * 0.11;
    medallion(g, A, winS, w === -1 ? undefined : topCoin(winS), mcx, mcy, mr, lead, T, settle(t, 0.05, 9));
    if (w !== -1) burst(g, mcx, mcy, t, 0.2, u, SIDE[lead].ink, 1.3, 14);
    const tx = mcx + mr * 1.5, tw = W * 0.44 - tx;
    txt(g, head, tx, mcy - mr * 0.45, font(22 * u, MONO, 700), SIDE[lead].ink, { alpha: fade(t, 0.3), track: 9 * u });
    const ns = fitSize(g, name, SERIF, 86 * u, tw);
    letters(g, name, tx, mcy + ns * 0.32, ns, SERIF, ink(g, tx, mcy - ns, tx + tw, mcy, T), t, 0.35);
    if (w !== -1) txt(g, pn, tx, mcy + ns * 0.32 + 50 * u, font(42 * u, ITALIC), CREAM, { alpha: fade(t, 0.65) });
    const ss = 290 * u, sx = lx, sy = H * 0.68;
    const pz = punch(t, 0.8);
    if (pz > 0) { g.save(); g.translate(sx, sy - ss * 0.35); g.scale(pz, pz); txt(g, scoreTxt, 0, ss * 0.35, font(ss, SERIF), ink(g, 0, -ss, ss * 1.6, 0, T)); g.restore(); }
    burst(g, sx + ss * 0.8, sy - ss * 0.35, t, 0.93, u, SIDE[lead].ink, 1.8, 16);
    txt(g, `ROUNDS WON${tied ? ` · ${tied} TIED` : ""}`, sx + 6 * u, sy + 46 * u, font(18 * u, MONO, 600), FAINT, { alpha: fade(t, 1.0), track: 6 * u });
    const ly = H * 0.81;
    if (w !== -1) {
      medallion(g, A, loseS, topCoin(loseS), lx + 30 * u, ly - 12 * u, 26 * u, (1 - lead) as 0 | 1, T, fade(t, 1.45), 1);
      txt(g, `over ${loseS.identity.display}`, lx + 74 * u, ly, font(36 * u, SERIF), DIM, { alpha: fade(t, 1.45) });
      const ow = width(g, `over ${loseS.identity.display}  `, font(36 * u, SERIF));
      txt(g, "wasted.", lx + 74 * u + ow, ly, font(40 * u, ITALIC), CREAM, { alpha: fade(t, 1.6) });
    } else txt(g, "Dead even. Run it back.", lx, ly, font(40 * u, ITALIC), CREAM, { alpha: fade(t, 1.45) });
    txt(g, "Think you can beat them?", lx, H * 0.885, font(34 * u, ITALIC), GOLD_HI, { alpha: fade(t, 1.9) });
    txt(g, "MONTRA-WRAPPED.PAGES.DEV", lx + width(g, "Think you can beat them?  ", font(34 * u, ITALIC)), H * 0.885 - 2 * u, font(17 * u, MONO, 600), FAINT, { alpha: fade(t, 1.9), track: 4 * u });
    tape = { x: W * 0.49, y: H * 0.15, w: W * 0.455, h: H * 0.77 };
  } else {
    const cx = W / 2, top = H * 0.12;
    const mr = 92 * u, mcy = top + mr * 1.15;
    medallion(g, A, winS, w === -1 ? undefined : topCoin(winS), cx, mcy, mr, lead, T, settle(t, 0.05, 9));
    if (w !== -1) burst(g, cx, mcy, t, 0.2, u, SIDE[lead].ink, 1.4, 14);
    txt(g, head, cx, mcy + mr * 1.6, font(24 * u, MONO, 700), SIDE[lead].ink, { align: "center", alpha: fade(t, 0.3), track: 10 * u });
    const ns = fitSize(g, name, SERIF, 104 * u, W * 0.86);
    letters(g, name, cx, mcy + mr * 1.6 + ns * 0.95, ns, SERIF, ink(g, cx - W * 0.4, 0, cx + W * 0.4, 0, T), t, 0.35, "center");
    const py = mcy + mr * 1.6 + ns * 0.95;
    if (w !== -1) txt(g, pn, cx, py + 58 * u, font(48 * u, ITALIC), CREAM, { align: "center", alpha: fade(t, 0.65) });
    const ss = 230 * u, sy = py + 58 * u + ss * 0.95;
    const pz = punch(t, 0.8);
    if (pz > 0) { g.save(); g.translate(cx, sy - ss * 0.35); g.scale(pz, pz); txt(g, scoreTxt, 0, ss * 0.35, font(ss, SERIF), ink(g, -ss, -ss, ss, 0, T), { align: "center" }); g.restore(); }
    burst(g, cx, sy - ss * 0.35, t, 0.93, u, SIDE[lead].ink, 2, 16);
    txt(g, `ROUNDS WON${tied ? ` · ${tied} TIED` : ""}`, cx, sy + 44 * u, font(19 * u, MONO, 600), FAINT, { align: "center", alpha: fade(t, 1.0), track: 6 * u });
    tape = { x: W * 0.05, y: sy + 80 * u, w: W * 0.9, h: H * 0.86 - (sy + 80 * u) };
    const ly = H * 0.895;
    if (w !== -1) {
      const s1 = `over ${loseS.identity.display}  `, f1 = font(36 * u, SERIF), f2 = font(42 * u, ITALIC);
      const tw = 60 * u + width(g, s1, f1) + width(g, "wasted.", f2), lx = cx - tw / 2;
      medallion(g, A, loseS, topCoin(loseS), lx + 22 * u, ly - 12 * u, 22 * u, (1 - lead) as 0 | 1, T, fade(t, 1.45), 1);
      txt(g, s1, lx + 60 * u, ly, f1, DIM, { alpha: fade(t, 1.45) });
      txt(g, "wasted.", lx + 60 * u + width(g, s1, f1), ly, f2, CREAM, { alpha: fade(t, 1.6) });
    } else txt(g, "Dead even. Run it back.", cx, ly, font(42 * u, ITALIC), CREAM, { align: "center", alpha: fade(t, 1.45) });
    txt(g, "Think you can beat them?  montra-wrapped.pages.dev", cx, H * 0.935, font(fitSize(g, "Think you can beat them?  montra-wrapped.pages.dev", ITALIC, 32 * u, W * 0.9), ITALIC), GOLD_HI, { align: "center", alpha: fade(t, 1.9) });
  }
  // the tale of the tape
  const tk = fade(t, 0.85, 0.3);
  g.save(); g.globalAlpha *= tk;
  rrect(g, tape.x, tape.y, tape.w, tape.h, 22 * u); g.fillStyle = "rgba(10,10,9,0.86)"; g.fill();
  g.strokeStyle = "rgba(214,178,106,0.32)"; g.lineWidth = 1.5 * u; g.stroke();
  const hy = tape.y + 46 * u;
  txt(g, d.a.identity.display, tape.x + 22 * u, hy, font(18 * u, MONO, 600), SIDE[0].ink, { track: 1 * u });
  txt(g, d.b.identity.display, tape.x + tape.w - 22 * u, hy, font(18 * u, MONO, 600), SIDE[1].ink, { align: "right", track: 1 * u });
  txt(g, "TALE OF THE TAPE", tape.x + tape.w / 2, hy, font(16 * u, MONO, 700), FAINT, { align: "center", track: 5 * u });
  g.fillStyle = "rgba(214,178,106,0.25)"; g.fillRect(tape.x + 22 * u, hy + 18 * u, tape.w - 44 * u, 1.2 * u);
  g.restore();
  const rowsTop = hy + 30 * u, rh = (tape.y + tape.h - 14 * u - rowsTop) / d.rounds.length;
  const labelW = Math.min(230 * u, tape.w * 0.26);
  d.rounds.forEach((r, i) => {
    const cy = rowsTop + rh * (i + 0.5);
    if (i) { g.fillStyle = `rgba(242,242,242,${(0.05 * tk).toFixed(3)})`; g.fillRect(tape.x + 22 * u, rowsTop + rh * i, tape.w - 44 * u, 1 * u); }
    tapeRow(g, A, d, r, i, tape, cy, u, cubic((t - 0.95 - i * 0.07) / 0.4), T, labelW);
  });
  if (!card) sweep(g, tape, 22 * u, t, 2.0, u);
  void RED; void BG; void GOLD_DEEP;
}

const verdict = (d: Duel): Scene => ({
  id: "verdict", label: "Verdict", glow: 0.5,
  sfx: [[0.02, "seal", 0.45], [0.18, "sting-final", 0.35], [0.8, "number-hit", 0.35], [1.0, "coin-trickle", 0.2], [1.5, "paper-thud", 0.25]],
  draw: ({ g, L, t, T, A }) => drawEnd(g, L, A, d, t, T, false),
});

export function duelScenes(d: Duel): Scene[] {
  const out: Scene[] = [faceoff(d)];
  const run: [number, number] = [0, 0];
  d.rounds.forEach((r, i) => { out.push(roundScene(d, i, [run[0], run[1]])); if (r.win === 0) run[0]++; if (r.win === 1) run[1]++; });
  out.push(verdict(d));
  return out;
}

/** 30 s: 3.2 s face-off, 11 rounds at about 2 s, the rest for the verdict. */
export function duelPlan(scenes: Scene[]): { scenes: Scene[]; starts: number[] } {
  const FACE = 3.2, VERDICT = 5.2;
  const each = (FILM_SEC - FACE - VERDICT) / (scenes.length - 2);
  const starts = scenes.map((_, i) => (i === 0 ? 0 : FACE + (i - 1) * each));
  return { scenes, starts };
}

// ------------------------------------------------------------------ the cards: 1600x900 for X, 1080x1920 for Stories

export function drawDuelCard(g: G, A: Assets, d: Duel, W = 1600, H = 900) {
  const L = layout(W, H);
  background(g, L, A, 4, 0.35, 0.3);
  const sh = g.createLinearGradient(0, 0, 0, H);
  sh.addColorStop(0, "rgba(5,5,5,0.35)"); sh.addColorStop(1, "rgba(5,5,5,0.55)");
  g.fillStyle = sh; g.fillRect(0, 0, W, H);
  drawEnd(g, L, A, d, 10, 3.3, true);
}

export function duelCardBlob(A: Assets, d: Duel, story = false): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = story ? 1080 : 1600; c.height = story ? 1920 : 900;
  drawDuelCard(c.getContext("2d")!, A, d, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
}

export { renderFrame };
