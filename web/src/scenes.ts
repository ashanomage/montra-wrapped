// Montra Wrapped v4 · the film. One template, two framings: every scene lays itself out from the canvas size, so the
// same code draws 9:16 (phones), 16:9 (desktop) and the live view at any window size. Type is set large: a hero
// number is about a fifth of the short side. The wallet's numbers, dates and token logos are the only things that change.
import {
  type Assets, BG, CREAM, DIM, FAINT, type G, GOLD, GOLD_DEEP, GOLD_HI, ICE, INK, ITALIC, MONO, RED, SERIF, type Snapshot, TEAL,
  clamp, coin, compact, cubic, easeIn, fade, fitSize, fmtDate, foil, foilText, font, inOut, lerp, mark, markPath, money, quint, rise, rrect,
  runs, seeded, settle, sym, txt, width,
} from "./draw";

export const FPS = 30;
export const FILM_SEC = 30;
export const TR = 0.55; // transition length

export type Layout = { W: number; H: number; u: number; land: boolean; x: number; w: number; top: number; vx: number; vy: number; vs: number };
export const layout = (W: number, H: number): Layout => {
  const land = W / H >= 1.05;
  const u = Math.min(W, H) / 1080;
  return land
    ? { W, H, u, land, x: 0.075 * W, w: 0.4 * W, top: 0.235 * H, vx: 0.735 * W, vy: 0.53 * H, vs: Math.min(0.42 * W, 0.76 * H) }
    : { W, H, u, land, x: 0.085 * W, w: 0.83 * W, top: 0.13 * H, vx: 0.5 * W, vy: 0.655 * H, vs: Math.min(0.85 * W, 0.46 * H) };
};

type C = { g: G; L: Layout; A: Assets; snap: Snapshot; t: number; T: number; n: number; total: number };
export type Hit = [at: number, name: string, gain: number];
export type Scene = { id: string; label: string; sfx: Hit[]; glow?: number; draw: (c: C) => void };

const clock = (iso: string) => `${new Date(iso).toISOString().slice(11, 16)} UTC`;

export const PERSONA: Record<string, [string, string]> = {
  trader: ["the Trader", "In and out, every day the house was open."],
  launcher: ["the Builder", "You didn't just trade the house. You built in it."],
  holder: ["the Believer", "You bought in and stayed."],
  newcomer: ["the Newcomer", "Your first steps in the house."],
};

// ------------------------------------------------------------------ shared pieces

const rows = (L: Layout) => { const u = L.u; const lead = L.top + 130 * u; const hero = lead + 215 * u; return { kicker: L.top, lead, hero, sub: hero + 100 * u, below: hero + 190 * u }; };

const kicker = (c: C, label: string) => {
  const { g, L, t } = c; const u = L.u;
  const k = fade(t, 0.05, 0.45);
  const num = String(c.n).padStart(2, "0");
  const f = font(30 * u, MONO, 600);
  txt(g, num, L.x, L.top, f, GOLD, { alpha: k, track: 5 * u });
  const nw = width(g, num, f, 5 * u);
  g.save(); g.globalAlpha *= k; g.fillStyle = GOLD; g.fillRect(L.x + nw + 16 * u, L.top - 12 * u, 64 * u * quint((t - 0.1) / 0.5), 3 * u); g.restore();
  const lx = L.x + nw + 100 * u;
  txt(g, label.toUpperCase(), lx, L.top, font(fitSize(g, label.toUpperCase(), MONO, 28 * u, L.x + L.w - lx - 40 * u * 7 / 28, 500), MONO, 500), DIM, { alpha: k, track: 6 * u });
};

const lead = (c: C, s: string, y: number, at = 0.08, size = 80, color = DIM) => {
  const { g, L } = c;
  rise(g, s, L.x, y, fitSize(g, s, SERIF, size * L.u, L.w), SERIF, color, settle(c.t, at, 8));
};

const hero = (c: C, s: string, y: number, at = 0.2, size = 210, fam = SERIF, gold = false, color = ICE) => {
  const { g, L } = c;
  const px = fitSize(g, s, fam, size * L.u, L.w);
  const k = settle(c.t, at, 8);
  if (!gold) return rise(g, s, L.x, y, px, fam, color, k);
  g.save(); g.beginPath(); g.rect(-1e5, y - px * 1.05, 2e5, px * 1.4); g.clip();
  g.translate(0, (1 - k) * px * 1.15);
  foilText(g, s, L.x, y, px, fam, c.T);
  g.restore();
};

/** Caption line: in the text column on 16:9, under the visual on 9:16. */
const captionAt = (c: C, lines = 1) => { const { L } = c; const r = rows(L); return L.land ? r.below + 20 * L.u : Math.min(L.H - 150 * L.u * lines, L.vy + L.vs / 2 + 70 * L.u); };

const odo = (g: G, v: number, x: number, y: number, size: number, color: string | CanvasGradient, align: "left" | "center" = "left", prefix = "$") => {
  const total = Math.max(0, v);
  const digits = Math.max(1, String(Math.round(total)).length);
  const f = font(size, SERIF);
  const cw = width(g, "0", f) * 1.02;
  const comma = width(g, ",", f);
  const pre = prefix ? width(g, prefix, f) + size * 0.03 : 0;
  let wsum = pre + digits * cw + Math.floor((digits - 1) / 3) * comma;
  let cx = align === "center" ? x - wsum / 2 : x;
  if (prefix) { txt(g, prefix, cx, y, f, color); cx += pre; }
  g.save();
  g.beginPath(); g.rect(cx - size, y - size * 0.92, wsum + size * 2, size * 1.12); g.clip();
  for (let k = digits - 1; k >= 0; k--) {
    const base = total / 10 ** k;
    const d = Math.floor(base) % 10;
    const whole = Math.floor(total), frac = total - whole;
    const fr = k === 0 ? frac : whole % 10 ** k === 10 ** k - 1 ? frac : 0; // carries only while every lower digit rolls over
    const lead0 = k > 0 && total < 10 ** k;
    const a = lead0 ? 0.16 : 1;
    txt(g, String(d), cx + cw / 2, y - fr * size, f, color, { align: "center", alpha: a });
    txt(g, String((d + 1) % 10), cx + cw / 2, y + (1 - fr) * size, f, color, { align: "center", alpha: a });
    cx += cw;
    if (k > 0 && k % 3 === 0) { txt(g, ",", cx, y, f, color, { alpha: a }); cx += comma; }
  }
  g.restore();
  wsum = 0;
};

/** Gold motes rising through the frame: the house is full of light. */
const motes = (g: G, L: Layout, T: number, n = 60, alpha = 1) => {
  const u = L.u;
  for (let i = 0; i < n; i++) {
    const sp = 10 + seeded(i * 3.1) * 34;
    const x = seeded(i * 7.7) * L.W + Math.sin(T * 0.4 + i) * 14 * u;
    const y = L.H - ((seeded(i * 1.3) * L.H + T * sp * u) % (L.H + 40 * u)) + 20 * u;
    const r = (1.2 + seeded(i * 5.3) * 2.8) * u;
    const a = (0.18 + 0.5 * seeded(i * 9.1)) * (0.6 + 0.4 * Math.sin(T * 1.7 + i * 2.1)) * alpha;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = `rgba(244,213,138,${a.toFixed(3)})`; g.fill();
  }
};

// ------------------------------------------------------------------ background + chrome

type Plate = { plates: [CanvasImageSource, CanvasImageSource]; over: CanvasImageSource; iw: number };
const bgCache = new Map<string, Plate>();
const mkCanvas = (w: number, h: number): OffscreenCanvas | HTMLCanvasElement => {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
};

/** The static parts of the backdrop are painted once per frame size: two plates (sky + Montra's valley engraving, dim
 * and lit) wider than the frame so they can pan between scenes, and one overlay (light shaft + vignette). */
const plateFor = (L: Layout, A: Assets): Plate => {
  const key = `${L.W}x${L.H}:${A.valley ? 1 : 0}`;
  let p = bgCache.get(key);
  if (p) return p;
  const { W, H } = L;
  const iw = Math.ceil(A.valley ? Math.max(W * 1.2, (L.land ? 0.62 : 0.36) * H * (A.valley.width / A.valley.height)) : W * 1.2);
  const plate = (alpha: number) => {
    const c = mkCanvas(iw, H); const g = c.getContext("2d") as G;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#0a1312"); sky.addColorStop(0.55, "#070908"); sky.addColorStop(1, BG);
    g.fillStyle = sky; g.fillRect(0, 0, iw, H);
    if (A.valley) {
      const ih = iw * (A.valley.height / A.valley.width);
      const y = H - ih * (L.land ? 0.92 : 0.96);
      g.globalAlpha = alpha; g.drawImage(A.valley, 0, y, iw, ih); g.globalAlpha = 1;
      const ft = g.createLinearGradient(0, y, 0, y + ih * 0.55);
      ft.addColorStop(0, "rgba(7,9,8,1)"); ft.addColorStop(1, "rgba(7,9,8,0)");
      g.fillStyle = ft; g.fillRect(0, y - 2, iw, ih * 0.55 + 2);
      const fb = g.createLinearGradient(0, H - ih * 0.35, 0, H);
      fb.addColorStop(0, "rgba(5,5,5,0)"); fb.addColorStop(1, "rgba(5,5,5,0.9)");
      g.fillStyle = fb; g.fillRect(0, H - ih * 0.35, iw, ih * 0.35);
    }
    return c;
  };
  const over = mkCanvas(W, H); const g = over.getContext("2d") as G;
  const lx = L.land ? L.vx : W / 2;
  const beam = g.createRadialGradient(lx, -H * 0.1, 0, lx, -H * 0.1, H * 0.95);
  beam.addColorStop(0, "rgba(214,178,106,0.14)"); beam.addColorStop(1, "rgba(214,178,106,0)");
  g.fillStyle = beam; g.fillRect(0, 0, W, H);
  const vig = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.hypot(W, H) * 0.62);
  vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(0,0,0,0.6)");
  g.fillStyle = vig; g.fillRect(0, 0, W, H);
  p = { plates: [plate(0.16), plate(0.5)], over, iw };
  if (bgCache.size > 3) bgCache.delete(bgCache.keys().next().value!);
  bgCache.set(key, p);
  return p;
};

export const background = (g: G, L: Layout, A: Assets, T: number, pan: number, glow: number) => {
  const p = plateFor(L, A);
  const x = -(p.iw - L.W) * clamp(pan);
  g.drawImage(p.plates[0], x, 0);
  if (glow > 0.01) { g.globalAlpha = clamp(glow); g.drawImage(p.plates[1], x, 0); g.globalAlpha = 1; }
  motes(g, L, T, L.land ? 70 : 55);
  g.drawImage(p.over, 0, 0);
};

export const chrome = (g: G, L: Layout, snap: Snapshot, n: number, total: number, alpha = 1, live = false) => {
  const { W, H, u } = L;
  const y = (L.land ? 74 : 92) * u;
  const x = L.land ? L.x : 60 * u;
  mark(g, x + 21 * u, y - 11 * u, 42 * u, ICE, alpha);
  runs(g, [["montra ", SERIF, ICE], ["wrapped", ITALIC, GOLD_HI]], x + 56 * u, y, 36 * u, "left", alpha);
  if (!live) txt(g, snap.identity.display, W - x, y - 2 * u, font(24 * u, MONO, 500), DIM, { align: "right", alpha, track: 2 * u });
  const fy = H - (L.land ? 54 : 70) * u;
  txt(g, "MONTRAMARKETS.XYZ", x, fy, font(20 * u, MONO, 500), FAINT, { alpha, track: 5 * u });
  if (n > 0) txt(g, `${String(n).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, W - x, fy, font(22 * u, MONO, 600), GOLD, { align: "right", alpha: alpha * 0.8, track: 4 * u });
};

// ------------------------------------------------------------------ 00 title

let MARK_PTS: [number, number][] | null = null;
const markPoints = (g: G) => {
  if (MARK_PTS) return MARK_PTS;
  const p = markPath(); const pts: [number, number][] = [];
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  for (let y = 6; y < 342; y += 15) for (let x = 6; x < 450; x += 15) if (g.isPointInPath(p, x, y)) pts.push([x, y]);
  g.restore();
  return (MARK_PTS = pts);
};

const title: Scene = {
  id: "title", label: "Wrapped", glow: 1,
  sfx: [[0, "leak-whoosh", 0.3], [0.45, "shatter-shimmer", 0.2], [1.1, "brass-chime-1", 0.25]],
  draw: (c) => {
    const { g, L, t, T, snap } = c; const u = L.u * (L.land ? 0.78 : 1);
    const cx = L.W / 2, my = L.H * (L.land ? 0.3 : 0.33);
    const mw = 250 * u;
    // the vault dial behind the mark
    const dk = fade(t, 0.1, 0.8);
    g.save(); g.translate(cx, my); g.rotate(T * 0.12);
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2; const long = i % 10 === 0;
      const r0 = 250 * u, r1 = r0 + (long ? 26 : 12) * u;
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.strokeStyle = `rgba(214,178,106,${(long ? 0.55 : 0.25) * dk})`; g.lineWidth = (long ? 3 : 1.5) * u; g.stroke();
    }
    g.restore();
    g.beginPath(); g.arc(cx, my, 228 * u, 0, Math.PI * 2 * quint((t - 0.15) / 1.1)); g.strokeStyle = `rgba(214,178,106,${0.45 * dk})`; g.lineWidth = 2 * u; g.stroke();
    // the mark assembles from gold dust
    const pts = markPoints(g); const s = mw / 450;
    const solid = fade(t, 1.15, 0.5);
    pts.forEach(([px, py], i) => {
      const e = inOut((t - 0.05 - seeded(i) * 0.45) / 0.8);
      if (e <= 0) return;
      const tx = cx - mw / 2 + px * s, ty = my - (342 * s) / 2 + py * s;
      const ang = seeded(i * 3) * Math.PI * 2, rr = (500 + seeded(i * 5) * 700) * u;
      const x = lerp(cx + Math.cos(ang) * rr, tx, e), y = lerp(my + Math.sin(ang) * rr, ty, e);
      g.beginPath(); g.arc(x, y, (3.4 + (1 - e) * 2) * u, 0, Math.PI * 2);
      g.fillStyle = `rgba(244,213,138,${(0.35 + 0.65 * e) * (1 - solid)})`; g.fill();
    });
    mark(g, cx, my, mw, foil(g, cx - mw / 2, my - mw / 2, cx + mw / 2, my + mw / 2, T * 0.1), solid);
    // the words
    const wy = my + 290 * u;
    rise(g, "montra", cx, wy, 150 * u, SERIF, ICE, settle(t, 0.55, 8), { align: "center" });
    g.save(); g.beginPath(); g.rect(0, wy + 10 * u, L.W, 170 * u); g.clip();
    g.translate(0, (1 - settle(t, 0.7, 8)) * 170 * u);
    foilText(g, "wrapped", cx, wy + 140 * u, 150 * u, ITALIC, T, { align: "center" });
    g.restore();
    const k3 = fade(t, 1.0, 0.5);
    txt(g, String(snap.identity.year), cx, wy + 235 * u, font(44 * u, MONO, 500), GOLD, { align: "center", alpha: k3, track: 26 * u });
    txt(g, "YOUR YEAR ON MONTRA", cx, wy + 320 * u, font(26 * u, MONO, 500), DIM, { align: "center", alpha: fade(t, 1.2, 0.5), track: 8 * u });
    // the wallet, in a pill
    const pk = fade(t, 1.35, 0.5);
    const ws = snap.identity.display; const f = font(28 * u, MONO, 500);
    const pw = width(g, ws, f, 2 * u) + 60 * u, ph = 62 * u, py = wy + 360 * u;
    g.save(); g.globalAlpha *= pk; rrect(g, cx - pw / 2, py, pw, ph, ph / 2); g.strokeStyle = "rgba(214,178,106,0.55)"; g.lineWidth = 2 * u; g.stroke(); g.restore();
    txt(g, ws, cx, py + ph / 2 + 10 * u, f, CREAM, { align: "center", alpha: pk, track: 2 * u });
  },
};

// ------------------------------------------------------------------ 01 debut: an admission ticket, stamped

const debut: Scene = {
  id: "debut", label: "Your debut",
  sfx: [[0.4, "paper-thud", 0.35], [1.1, "stone-clunk", 0.3]],
  draw: (c) => {
    const { g, L, t, snap, A } = c; const u = L.u; const d = snap.moments.debut; const r = rows(L);
    kicker(c, "Your debut");
    lead(c, "It started on", r.lead);
    hero(c, fmtDate(d.date, { month: "long", day: "numeric" }), r.hero);
    txt(g, String(new Date(d.date).getUTCFullYear()), L.x, r.sub, font(44 * u, MONO, 500), GOLD, { alpha: fade(t, 0.45), track: 22 * u });
    // the ticket
    const tw = L.vs * (L.land ? 1.02 : 1.0), th = tw * 0.5;
    const k = settle(t, 0.35, 7);
    const cx = L.vx, cy = L.vy - (L.land ? 0 : L.vs * 0.08);
    if (k > 0) {
      g.save();
      g.translate(cx, cy + (1 - k) * L.H * 0.5);
      g.rotate((-4 + (1 - k) * 18) * Math.PI / 180);
      g.scale(1, lerp(0.55, 1, k));
      const x0 = -tw / 2, y0 = -th / 2, s = tw / 900;
      g.fillStyle = "rgba(0,0,0,0.45)"; rrect(g, x0 + 10 * s, y0 + 22 * s, tw, th, 26 * s); g.fill();
      const paper = g.createLinearGradient(x0, y0, x0 + tw, y0 + th);
      paper.addColorStop(0, "#F5EFE3"); paper.addColorStop(0.6, CREAM); paper.addColorStop(1, "#D9CFBB");
      g.fillStyle = paper; rrect(g, x0, y0, tw, th, 26 * s); g.fill();
      // guilloché rosette engraved in the paper
      g.save(); rrect(g, x0, y0, tw, th, 26 * s); g.clip();
      for (let ring = 0; ring < 14; ring++) {
        g.beginPath();
        for (let i = 0; i <= 240; i++) { const a = (i / 240) * Math.PI * 2; const rr = (90 + ring * 13 + 9 * Math.sin(a * 10 + ring * 0.5)) * s; const px = x0 + tw * 0.62 + Math.cos(a) * rr * 1.6, py = y0 + th * 0.55 + Math.sin(a) * rr; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
        g.strokeStyle = "rgba(142,106,42,0.10)"; g.lineWidth = 1.2 * s; g.stroke();
      }
      g.fillStyle = GOLD; g.fillRect(x0, y0, 170 * s, th);
      g.restore();
      g.save(); g.translate(x0 + 85 * s, y0 + th / 2); g.rotate(-Math.PI / 2);
      txt(g, "ADMIT ONE", 0, 12 * s, font(36 * s, MONO, 700), INK, { align: "center", track: 10 * s });
      g.restore();
      g.setLineDash([12 * s, 10 * s]); g.strokeStyle = "rgba(22,19,15,0.35)"; g.lineWidth = 4 * s;
      g.beginPath(); g.moveTo(x0 + 172 * s, y0 + 26 * s); g.lineTo(x0 + 172 * s, y0 + th - 26 * s); g.stroke(); g.setLineDash([]);
      // notches
      g.fillStyle = "#070908";
      g.beginPath(); g.arc(x0 + 172 * s, y0, 24 * s, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x0 + 172 * s, y0 + th, 24 * s, 0, Math.PI * 2); g.fill();
      mark(g, x0 + 250 * s, y0 + 62 * s, 50 * s, INK);
      txt(g, "THE HOUSE OF ALL LAUNCHES", x0 + 292 * s, y0 + 72 * s, font(20 * s, MONO, 600), INK, { track: 3 * s });
      txt(g, `YOUR FIRST ${d.side === "sell" ? "SELL" : "BUY"}`, x0 + 226 * s, y0 + 150 * s, font(26 * s, MONO, 600), "rgba(22,19,15,0.6)", { track: 5 * s });
      coin(g, A, snap, d.token, x0 + 318 * s, y0 + 262 * s, 88 * s, 0);
      const sy = `$${sym(snap, d.token)}`;
      txt(g, sy, x0 + 430 * s, y0 + 268 * s, font(fitSize(g, sy, SERIF, 100 * s, 280 * s), SERIF), INK);
      if (d.usd) txt(g, money(d.usd, 2), x0 + 432 * s, y0 + 328 * s, font(44 * s, MONO, 600), GOLD_DEEP);
      txt(g, `${snap.identity.display} · ELYSIUM · ${clock(d.date)}`, x0 + 226 * s, y0 + th - 34 * s, font(21 * s, MONO, 500), "rgba(22,19,15,0.55)", { track: 3 * s });
      // the stamp
      const sk = settle(t, 1.05, 11);
      if (sk > 0) {
        g.save(); g.translate(x0 + tw - 106 * s, y0 + 150 * s); g.rotate(-0.25); const sc = lerp(2.1, 1, sk); g.scale(sc, sc);
        g.globalAlpha *= 0.85 * clamp(sk * 1.6);
        g.strokeStyle = GOLD_DEEP; g.lineWidth = 5 * s; g.beginPath(); g.arc(0, 0, 82 * s, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 2 * s; g.beginPath(); g.arc(0, 0, 71 * s, 0, Math.PI * 2); g.stroke();
        txt(g, "DEBUT", 0, -30 * s, font(18 * s, MONO, 700), GOLD_DEEP, { align: "center", track: 6 * s });
        txt(g, fmtDate(d.date, { month: "short", day: "2-digit" }).toUpperCase(), 0, 17 * s, font(46 * s, SERIF), GOLD_DEEP, { align: "center" });
        txt(g, String(new Date(d.date).getUTCFullYear()), 0, 48 * s, font(18 * s, MONO, 700), GOLD_DEEP, { align: "center", track: 6 * s });
        g.restore();
      }
      g.restore();
    }
    const cy2 = captionAt(c);
    runs(g, [["Your first ticket into ", SERIF, CREAM], ["the house.", ITALIC, GOLD_HI]], L.land ? L.x : L.W / 2, L.land ? cy2 : L.vy + L.vs * 0.3, 60 * u, L.land ? "left" : "center", fade(t, 1.25, 0.45));
  },
};

// ------------------------------------------------------------------ 02 trading year: a dot-matrix board built by a swarm

const FONT5x7: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"], "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"], "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"], "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"], "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"], "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};

const trades: Scene = {
  id: "trades", label: "Your trading year",
  sfx: [[0.1, "scan-sweep", 0.25], [0.85, "number-hit", 0.3]],
  draw: (c) => {
    const { g, L, t } = c; const u = L.u; const y = c.snap.moments.tradingYear; const r = rows(L);
    kicker(c, "Your trading year");
    lead(c, "This year you made", r.lead);
    // the number as a dot-matrix board
    const s = String(y.trades); const cols = s.length * 6 - 1;
    const pitch = Math.min(40 * u, L.w / cols);
    const top = r.lead + 70 * u;
    const buyShare = y.trades ? y.buys / y.trades : 0;
    let i = 0;
    s.split("").forEach((ch, di) => FONT5x7[ch]?.forEach((row, rr) => row.split("").forEach((bit, cc) => {
      const x = L.x + (di * 6 + cc) * pitch + pitch / 2, yy = top + rr * pitch + pitch / 2;
      i++;
      if (bit !== "1") { g.beginPath(); g.arc(x, yy, pitch * 0.32, 0, Math.PI * 2); g.fillStyle = "rgba(242,242,242,0.06)"; g.fill(); return; }
      const e = inOut((t - 0.12 - seeded(i * 3) * 0.45) / 0.75);
      if (e <= 0) return;
      const sx = L.x + seeded(i * 7 + 1) * L.w, sy = L.H + seeded(i * 5 + 2) * 300 * u;
      const arc = Math.sin(e * Math.PI) * (seeded(i) - 0.5) * 260 * u;
      g.beginPath(); g.arc(lerp(sx, x, e) + arc, lerp(sy, yy, e), pitch * (0.38 + (1 - e) * 0.2), 0, Math.PI * 2);
      g.fillStyle = seeded(i * 11 + 4) < buyShare ? GOLD_HI : CREAM; g.globalAlpha = 0.3 + 0.7 * e; g.fill(); g.globalAlpha = 1;
    })));
    runs(g, [["trades ", SERIF, ICE], ["this year", ITALIC, GOLD_HI]], L.x, top + 7 * pitch + 95 * u, 84 * u, "left", fade(t, 0.8, 0.4));
    // buys and sells
    const box = L.land ? { x: L.vx - L.vs / 2, y: L.vy - L.vs * 0.28, w: L.vs } : { x: L.x, y: Math.max(top + 7 * pitch + 190 * u, L.vy - L.vs * 0.3), w: L.w };
    const sk = quint((t - 1.0) / 0.7);
    const k = fade(t, 0.95, 0.4);
    txt(g, String(y.buys), box.x, box.y + 150 * u, font(170 * u, SERIF), GOLD_HI, { alpha: k });
    txt(g, "BUYS", box.x, box.y + 205 * u, font(28 * u, MONO, 600), GOLD, { alpha: k, track: 8 * u });
    txt(g, String(y.sells), box.x + box.w, box.y + 150 * u, font(170 * u, SERIF), CREAM, { alpha: k, align: "right" });
    txt(g, "SELLS", box.x + box.w, box.y + 205 * u, font(28 * u, MONO, 600), DIM, { alpha: k, align: "right", track: 8 * u });
    const by = box.y + 250 * u, bh = 64 * u;
    g.save(); g.globalAlpha *= k;
    rrect(g, box.x, by, box.w, bh, bh / 2); g.fillStyle = "rgba(242,242,242,0.07)"; g.fill();
    g.save(); rrect(g, box.x, by, box.w, bh, bh / 2); g.clip();
    g.fillStyle = foil(g, box.x, by, box.x + box.w, by + bh, c.T); g.fillRect(box.x, by, box.w * buyShare * sk, bh);
    g.fillStyle = CREAM; g.fillRect(box.x + box.w - box.w * (1 - buyShare) * sk, by, box.w * (1 - buyShare) * sk, bh);
    g.restore(); g.restore();
    // the tape: every trade, in order
    const sides: number[] = y.sides ?? [];
    const ty = by + bh + 70 * u, cw = 120 * u, gap = 14 * u;
    const tapeW = sides.length * (cw + gap) - gap;
    const shift = tapeW <= box.w ? -(box.w - tapeW) / 2 : (t - 1.1) * 150 * u;
    const tk = fade(t, 1.15, 0.4);
    sides.forEach((sd, j) => {
      const x = box.x + box.w - j * (cw + gap) + shift - cw;
      if (x < box.x - cw || x > box.x + box.w) return;
      const edge = clamp(Math.min(x - box.x, box.x + box.w - (x + cw)) / (90 * u));
      g.save(); g.globalAlpha *= tk * edge;
      rrect(g, x, ty, cw, 56 * u, 14 * u); g.strokeStyle = sd ? GOLD : "rgba(236,230,218,0.6)"; g.lineWidth = 2 * u; g.stroke();
      txt(g, sd ? "BUY" : "SELL", x + cw / 2, ty + 38 * u, font(24 * u, MONO, 600), sd ? GOLD_HI : CREAM, { align: "center", track: 3 * u });
      g.restore();
    });
    txt(g, "EVERY TRADE, IN ORDER", box.x + box.w / 2, ty + 120 * u, font(22 * u, MONO, 500), FAINT, { align: "center", alpha: tk, track: 7 * u });
  },
};

// ------------------------------------------------------------------ 03 volume: odometer + a skyline of every trade

const volume: Scene = {
  id: "volume", label: "Your volume",
  sfx: [[0.2, "odometer", 0.3], [1.55, "number-hit", 0.3]],
  draw: (c) => {
    const { g, L, t } = c; const u = L.u; const v = c.snap.moments.volume; const r = rows(L);
    kicker(c, "Your volume");
    lead(c, "You moved", r.lead);
    const ser: [number, number][] = v.series ?? [];
    const sides: number[] = c.snap.moments.tradingYear?.sides ?? [];
    let bars = ser.map(([, cu], i) => ({ usd: cu - (ser[i - 1]?.[1] ?? 0), side: sides[i] ?? 1 }));
    if (bars.length > 80) {
      const k = Math.ceil(bars.length / 80);
      bars = Array.from({ length: Math.ceil(bars.length / k) }, (_, j) => { const gg = bars.slice(j * k, j * k + k); return { usd: gg.reduce((s, b) => s + b.usd, 0), side: gg.filter((b) => b.side).length * 2 >= gg.length ? 1 : 0 }; });
    }
    const n = Math.max(1, bars.length);
    const sum = bars.reduce((s, b) => s + b.usd, 0) || 1;
    const prog = quint((t - 0.25) / 1.3) * n;
    const cum = bars.reduce((a, b, i) => a + b.usd * clamp(prog - i), 0);
    const total = Math.round(v.usd);
    const shown = prog >= n - 0.001 ? total : Math.min(total, (cum / sum) * total);
    const landed = t > 1.55;
    const size = fitSize(g, money(total), SERIF, 210 * u, L.w * 0.96);
    g.save(); g.globalAlpha *= fade(t, 0.15, 0.3);
    odo(g, shown, L.x, r.hero, size, landed ? foil(g, L.x, r.hero - size, L.x + L.w, r.hero, c.T) : ICE);
    g.restore();
    txt(g, "IN VOLUME ON MONTRA · USD AT EXECUTION", L.x, r.sub - 10 * u, font(fitSize(g, "IN VOLUME ON MONTRA · USD AT EXECUTION", MONO, 26 * u, L.w, 500), MONO, 500), DIM, { alpha: fade(t, 0.45), track: 4 * u });
    // the floor in perspective, a bar per trade standing on it
    const cx = L.vx, base = L.vy + L.vs * 0.33, half = L.vs * 0.5;
    const NY = base + L.vs * 0.12, FY = base - L.vs * 0.28;
    const at = (uu: number, d: number) => ({ x: lerp(lerp(cx - half, cx - half * 0.55, d), lerp(cx + half, cx + half * 0.55, d), uu), y: lerp(NY, FY, d) });
    const fk = fade(t, 0.1, 0.5);
    g.save(); g.globalAlpha *= fk;
    const fl = g.createLinearGradient(0, FY, 0, NY); fl.addColorStop(0, "rgba(214,178,106,0)"); fl.addColorStop(1, "rgba(214,178,106,0.12)");
    g.beginPath(); const p0 = at(0, 0), p1 = at(1, 0), p2 = at(1, 1), p3 = at(0, 1); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.lineTo(p2.x, p2.y); g.lineTo(p3.x, p3.y); g.closePath(); g.fillStyle = fl; g.fill();
    g.strokeStyle = "rgba(214,178,106,0.18)"; g.lineWidth = 1.5 * u;
    for (let i = 0; i <= 8; i++) { const a = at(i / 8, 0), b = at(i / 8, 1); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    for (let i = 0; i <= 6; i++) { const d = (i / 6) ** 1.3; const a = at(0, d), b = at(1, d); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    g.restore();
    const depth = 0.42;
    const by = at(0, depth).y, bx0 = at(0, depth).x, bx1 = at(1, depth).x;
    const mx = Math.max(...bars.map((b) => b.usd), 1);
    const bw = Math.max(3 * u, ((bx1 - bx0) / n) * 0.62);
    const gG = g.createLinearGradient(0, by - L.vs * 0.62, 0, by); gG.addColorStop(0, GOLD_HI); gG.addColorStop(0.45, GOLD); gG.addColorStop(1, GOLD_DEEP);
    const gC = g.createLinearGradient(0, by - L.vs * 0.62, 0, by); gC.addColorStop(0, "#fff"); gC.addColorStop(0.5, CREAM); gC.addColorStop(1, "#8d877c");
    bars.forEach((b, i) => {
      const k = clamp(prog - i); if (k <= 0) return;
      const x = lerp(bx0, bx1, (i + 0.2) / n);
      const hh = Math.max(5 * u, (b.usd / mx) * L.vs * (L.land ? 0.5 : 0.6)) * quint(k);
      g.fillStyle = b.side ? gG : gC; g.fillRect(x, by - hh, bw, hh);
      // reflection on the floor
      g.globalAlpha = 0.14; g.fillRect(x, by + 2 * u, bw, hh * 0.25); g.globalAlpha = 1;
    });
    g.fillStyle = GOLD; g.globalAlpha = 0.75 * fk; g.fillRect(bx0, by, (bx1 - bx0) * clamp(prog / n), 4 * u); g.globalAlpha = 1;
    const lk = fade(t, 1.0, 0.4); const ly = NY + 60 * u;
    const first = ser.length ? fmtDate(new Date(ser[0][0] < 1e12 ? ser[0][0] * 1000 : ser[0][0]).toISOString(), { month: "short", day: "2-digit" }).toUpperCase() : "";
    txt(g, first, cx - half, ly, font(24 * u, MONO, 500), DIM, { alpha: lk, track: 3 * u });
    txt(g, "A BAR FOR EVERY TRADE", cx, ly, font(24 * u, MONO, 500), DIM, { alpha: lk, align: "center", track: 3 * u });
    txt(g, "NOW", cx + half, ly, font(24 * u, MONO, 500), DIM, { alpha: lk, align: "right", track: 3 * u });
  },
};

// ------------------------------------------------------------------ 04 favorite: a coin spins in inside its orbit of trades

const favorite: Scene = {
  id: "favorite", label: "Your favorite",
  sfx: [[0, "spin-up", 0.3], [0.95, "coin-1", 0.3]],
  draw: (c) => {
    const { g, L, t, T, snap, A } = c; const u = L.u; const f = snap.moments.favoriteToken; const r = rows(L);
    kicker(c, "Your favorite");
    lead(c, "The one you kept coming back to", r.lead, 0.08, 68);
    hero(c, `$${sym(snap, f.token)}`, r.hero, 0.85);
    runs(g, [["traded ", SERIF, CREAM], [`${f.trades} times`, ITALIC, GOLD_HI], [", more than any other", SERIF, CREAM]], L.x, r.sub, fitSize(g, `traded ${f.trades} times, more than any other`, SERIF, 58 * u, L.w), "left", fade(t, 1.05, 0.4));
    const cx = L.vx, cy = L.vy + (L.land ? 0 : L.vs * 0.02);
    const fall = quint(t / 0.9);
    const yy = cy - (1 - fall) * L.H * 0.7;
    const R = L.vs * 0.27;
    const spin = Math.PI * 8 * (1 - quint((t - 0.05) / 1.5)) + 0.18 * Math.sin(T * 1.3);
    const n = Math.min(f.trades, 48);
    const orbit = (front: boolean) => {
      const rx = L.vs * 0.47, ry = L.vs * 0.13;
      g.save(); g.globalAlpha *= fade(t, 0.35, 0.5);
      g.beginPath(); g.ellipse(cx, yy + R * 0.15, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
      g.strokeStyle = "rgba(214,178,106,0.35)"; g.lineWidth = 2.5 * u; g.stroke();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + T * 0.35; const sa = Math.sin(a);
        if ((sa > 0) !== front) continue;
        const on = t > 0.7 + i * Math.min(0.06, 0.8 / n);
        const dr = (on ? 13 : 7) * u * (0.75 + 0.25 * sa);
        g.beginPath(); g.arc(cx + Math.cos(a) * rx, yy + R * 0.15 + sa * ry, dr, 0, Math.PI * 2);
        g.fillStyle = on ? GOLD_HI : "rgba(242,242,242,0.22)"; g.fill();
      }
      g.restore();
    };
    orbit(false);
    // the coin's own shadow on the light below it
    const sh = g.createRadialGradient(cx, cy + R * 1.25, 0, cx, cy + R * 1.25, R * 1.1);
    sh.addColorStop(0, `rgba(214,178,106,${0.18 * fall})`); sh.addColorStop(1, "rgba(214,178,106,0)");
    g.fillStyle = sh; g.fillRect(cx - R * 1.2, cy + R * 0.9, R * 2.4, R * 0.7);
    coin(g, A, snap, f.token, cx, yy, R, spin);
    orbit(true);
  },
};

// ------------------------------------------------------------------ 05 biggest buy: a receipt prints

const buy: Scene = {
  id: "buy", label: "Your biggest buy",
  sfx: [[0.15, "printer", 0.35], [1.35, "number-hit", 0.25]],
  draw: (c) => {
    const { g, L, t, snap, A } = c; const u = L.u; const b = snap.moments.biggestBuy; const r = rows(L);
    kicker(c, "Your biggest buy");
    lead(c, "One buy. Your biggest.", r.lead);
    hero(c, money(b.usd, 2), r.hero, 0.25, 200, SERIF, true);
    txt(g, `$${sym(snap, b.token)} · ${fmtDate(b.date, { month: "long", day: "numeric" })}`, L.x, r.sub, font(fitSize(g, `$${sym(snap, b.token)} · ${fmtDate(b.date, { month: "long", day: "numeric" })}`, SERIF, 60 * u, L.w), SERIF), CREAM, { alpha: fade(t, 0.5) });
    // the printer
    const pw = L.vs * (L.land ? 0.74 : 0.7), s = pw / 600;
    const slotY = L.vy - L.vs * 0.47;
    const fullH = L.vs * 0.92;
    const printed = cubic((t - 0.15) / 1.2);
    const sx = L.vx - pw * 0.6, sw = pw * 1.2;
    g.save(); g.globalAlpha *= fade(t, 0, 0.3);
    // paper first (it comes out from under the slot)
    g.save(); g.beginPath(); g.rect(sx - 50 * u, slotY + 20 * s, sw + 100 * u, fullH + 80 * s); g.clip();
    const top = slotY - fullH + printed * fullH + 20 * s;
    const x0 = L.vx - pw / 2;
    g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(x0 + 10 * s, top + 16 * s, pw, fullH);
    g.fillStyle = "#F4EEE2"; g.beginPath(); g.moveTo(x0, top); g.lineTo(x0 + pw, top); g.lineTo(x0 + pw, top + fullH - 14 * s);
    for (let i = 20; i >= 0; i--) g.lineTo(x0 + (pw * i) / 20, top + fullH - (i % 2 ? 0 : 14 * s));
    g.closePath(); g.fill();
    const cx = L.vx; let y = top + 60 * s;
    mark(g, cx, y, 56 * s, INK); y += 64 * s;
    txt(g, "MONTRA", cx, y, font(30 * s, MONO, 700), INK, { align: "center", track: 8 * s }); y += 32 * s;
    txt(g, "THE HOUSE OF ALL LAUNCHES", cx, y, font(18 * s, MONO, 500), "rgba(22,19,15,0.55)", { align: "center", track: 4 * s }); y += 58 * s;
    txt(g, `BIGGEST BUY OF ${snap.identity.year}`, cx, y, font(24 * s, MONO, 700), INK, { align: "center", track: 5 * s }); y += 40 * s;
    g.strokeStyle = "rgba(22,19,15,0.35)"; g.setLineDash([8 * s, 8 * s]); g.lineWidth = 2 * s; g.beginPath(); g.moveTo(x0 + 40 * s, y); g.lineTo(x0 + pw - 40 * s, y); g.stroke(); g.setLineDash([]); y += 80 * s;
    coin(g, A, snap, b.token, x0 + 100 * s, y - 16 * s, 48 * s);
    const ss = `$${sym(snap, b.token)}`;
    txt(g, ss, x0 + 168 * s, y, font(fitSize(g, ss, SERIF, 66 * s, pw - 210 * s), SERIF), INK); y += 70 * s;
    const row = (k: string, val: string) => { txt(g, k, x0 + 44 * s, y, font(24 * s, MONO, 500), "rgba(22,19,15,0.6)", { track: 3 * s }); txt(g, val, x0 + pw - 44 * s, y, font(24 * s, MONO, 600), INK, { align: "right" }); y += 40 * s; };
    row("DATE", fmtDate(b.date, { month: "short", day: "2-digit", year: "numeric" }).toUpperCase());
    row("TIME", clock(b.date));
    row("SIDE", "BUY");
    row("TX", `${(b.tx ?? "").slice(0, 6)}…${(b.tx ?? "").slice(-4)}`);
    y += 14 * s;
    g.strokeStyle = "rgba(22,19,15,0.35)"; g.setLineDash([8 * s, 8 * s]); g.beginPath(); g.moveTo(x0 + 40 * s, y); g.lineTo(x0 + pw - 40 * s, y); g.stroke(); g.setLineDash([]); y += 76 * s;
    txt(g, "TOTAL", x0 + 44 * s, y, font(28 * s, MONO, 700), INK, { track: 4 * s });
    txt(g, money(b.usd, 2), x0 + pw - 44 * s, y + 6 * s, font(fitSize(g, money(b.usd, 2), SERIF, 76 * s, pw * 0.6), SERIF), GOLD_DEEP, { align: "right" }); y += 50 * s;
    // barcode from the tx hash
    const hex = (b.tx ?? "0x").slice(2) || "0";
    let bx = x0 + 60 * s;
    for (let i = 0; i < 64 && bx < x0 + pw - 60 * s; i++) { const v = parseInt(hex[i % hex.length], 16) || 1; const w = (1 + (v % 3)) * 3 * s; g.fillStyle = INK; g.fillRect(bx, y, w, 70 * s); bx += w + (2 + (v % 2) * 3) * s; }
    g.restore();
    // the slot on top of the paper
    rrect(g, sx, slotY - 34 * s, sw, 64 * s, 20 * s); g.fillStyle = "#121110"; g.fill();
    g.strokeStyle = "rgba(214,178,106,0.6)"; g.lineWidth = 2 * u; g.stroke();
    g.fillStyle = "#020202"; g.fillRect(sx + 30 * s, slotY + 10 * s, sw - 60 * s, 10 * s);
    mark(g, sx + 50 * s, slotY - 4 * s, 30 * s, GOLD);
    txt(g, "PRINTING", sx + sw - 34 * s, slotY + 4 * s, font(18 * s, MONO, 600), printed < 1 ? GOLD_HI : DIM, { align: "right", track: 5 * s });
    g.restore();
  },
};

// ------------------------------------------------------------------ 06 top tokens: the podium, with medals

const medalColors = [["#8E6A2A", "#F8E2A6", "#C99B4C"], ["#6d7378", "#f2f4f6", "#a9b0b6"], ["#6b3f1f", "#f0b98a", "#a8683a"]];

/** The podium has three cuts: traders by volume traded, holders by time held, creators by their launches' all-time high. */
type PodiumKind = "volume" | "holds" | "launches";
export type PodItem = { token: string; value: string; label: string };
export const podiumItems = (snap: Snapshot, kind: PodiumKind): PodItem[] => {
  const m = snap.moments;
  if (kind === "launches") return (m.launches.detail ?? []).slice(0, 3).map((d: any) => ({ token: d.token, value: compact(d.athMarketCapUsd ?? d.marketCapUsd ?? 0), label: "PEAK MCAP" }));
  if (kind === "holds") return (m.topHolds?.tokens ?? []).slice(0, 3).map((h: any) => { const d = Math.max(1, Math.floor(h.days)); return { token: h.token, value: `${d} ${d === 1 ? "day" : "days"}`, label: h.open ? "STILL HOLDING" : "HELD" }; });
  return (m.topTokens.tokens ?? []).slice(0, 3).map((x: any) => ({ token: x.token, value: compact(x.usd), label: "VOLUME" }));
};
const PODIUM_COPY: Record<PodiumKind, { kicker: string; head: [string, string]; sub: string }> = {
  volume: { kicker: "Your top tokens", head: ["Where you ", "lived"], sub: "BY VOLUME YOU TRADED" },
  holds: { kicker: "Your diamond hands", head: ["What you ", "held onto"], sub: "BY TIME HELD" },
  launches: { kicker: "Your top launches", head: ["Your biggest ", "launches"], sub: "BY ALL-TIME-HIGH MARKET CAP" },
};

const podiumScene = (kind: PodiumKind): Scene => ({
  id: "podium", label: PODIUM_COPY[kind].kicker,
  sfx: [[0.2, "stone-clunk", 0.3], [0.38, "stone-clunk", 0.25], [0.56, "stone-clunk", 0.22], [0.95, "coin-1", 0.3], [1.05, "coin-2", 0.25], [1.15, "coin-3", 0.22]],
  draw: (c) => {
    const { g, L, t, T, snap, A } = c; const u = L.u; const toks = podiumItems(snap, kind); const r = rows(L);
    const copy = PODIUM_COPY[kind];
    kicker(c, copy.kicker);
    const hs = fitSize(g, copy.head.join(""), SERIF, 150 * u, L.w);
    g.save(); g.beginPath(); g.rect(0, r.lead + 40 * u, L.W, hs * 1.4); g.clip();
    g.translate(0, (1 - settle(t, 0.08, 8)) * hs * 1.2);
    runs(g, [[copy.head[0], SERIF, ICE], [copy.head[1], ITALIC, foil(g, L.x, 0, L.x + L.w, 0, T)]], L.x, r.lead + 40 * u + hs, hs);
    g.restore();
    txt(g, `TOP ${toks.length} ${copy.sub}`, L.x, r.lead + hs + 120 * u, font(fitSize(g, `TOP ${toks.length} ${copy.sub}`, MONO, 28 * u, L.w, 500), MONO, 500), DIM, { alpha: fade(t, 0.35), track: 7 * u });
    // stage
    const base = L.vy + L.vs * 0.3;
    const bw = L.vs * 0.29, dep = L.vs * 0.07;
    const heights = [0.42, 0.3, 0.22].map((h) => h * L.vs);
    const order = toks.length >= 3 ? [1, 0, 2] : [1, 0];
    const xs = toks.length >= 3 ? [-1, 0, 1] : [-0.55, 0.55];
    // spotlight on the winner
    const sp = g.createLinearGradient(0, L.vy - L.vs * 0.7, 0, base);
    sp.addColorStop(0, "rgba(244,213,138,0)"); sp.addColorStop(1, `rgba(244,213,138,${0.1 * fade(t, 0.6, 0.6)})`);
    g.fillStyle = sp; g.beginPath(); g.moveTo(L.vx - bw * 0.2, L.vy - L.vs * 0.7); g.lineTo(L.vx + bw * 0.2, L.vy - L.vs * 0.7); g.lineTo(L.vx + bw * 0.8, base - heights[0]); g.lineTo(L.vx - bw * 0.8, base - heights[0]); g.closePath(); g.fill();
    const glow = g.createRadialGradient(L.vx, base, 0, L.vx, base, L.vs * 0.6);
    glow.addColorStop(0, "rgba(214,178,106,0.16)"); glow.addColorStop(1, "rgba(214,178,106,0)");
    g.fillStyle = glow; g.fillRect(L.vx - L.vs * 0.7, base - L.vs * 0.2, L.vs * 1.4, L.vs * 0.4);
    order.forEach((rank, j) => {
      const tk = toks[rank]; if (!tk) return;
      const x = L.vx + xs[j] * (bw + 14 * u) - bw / 2;
      const k = settle(t, 0.2 + (2 - rank) * 0.18, 8);
      const h = heights[rank] * k;
      if (h <= 1) return;
      const y = base - h;
      g.save(); g.beginPath(); g.rect(x - 10 * u, 0, bw + dep + 20 * u, base + 2); g.clip();
      // side and top faces (shallow 3D), then the front in dark marble
      g.fillStyle = "#0a0908"; g.beginPath(); g.moveTo(x + bw, y); g.lineTo(x + bw + dep, y - dep * 0.6); g.lineTo(x + bw + dep, base - dep * 0.6); g.lineTo(x + bw, base); g.closePath(); g.fill();
      const tg = g.createLinearGradient(x, y - dep * 0.6, x, y); tg.addColorStop(0, "#2b2825"); tg.addColorStop(1, "#1a1816");
      g.fillStyle = tg; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dep, y - dep * 0.6); g.lineTo(x + bw + dep, y - dep * 0.6); g.lineTo(x + bw, y); g.closePath(); g.fill();
      const fg = g.createLinearGradient(x, y, x + bw, base); fg.addColorStop(0, "#1d1b19"); fg.addColorStop(0.5, "#121110"); fg.addColorStop(1, "#0b0a09");
      g.fillStyle = fg; g.fillRect(x, y, bw, base - y);
      // marble veins
      g.strokeStyle = "rgba(236,230,218,0.05)"; g.lineWidth = 1.5 * u;
      for (let v = 0; v < 4; v++) { g.beginPath(); g.moveTo(x, y + (0.2 + v * 0.22) * (base - y)); g.bezierCurveTo(x + bw * 0.3, y + (0.1 + v * 0.25) * (base - y), x + bw * 0.6, y + (0.35 + v * 0.18) * (base - y), x + bw, y + (0.25 + v * 0.2) * (base - y)); g.stroke(); }
      g.fillStyle = foil(g, x, y, x + bw, y, T); g.fillRect(x, y, bw, 3 * u);
      g.restore();
      // medal on its ribbon, hanging from the top edge
      const mk = fade(t, 0.7 + (2 - rank) * 0.1, 0.4);
      const mr = Math.min(bw * 0.27, 0.075 * L.vs);
      const mx = x + bw / 2, my = y + mr + 40 * u;
      if (my + mr < base && mk > 0) {
        const sw = Math.sin(T * 1.6 + rank) * 0.04;
        g.save(); g.globalAlpha *= mk; g.translate(mx, y); g.rotate(sw); g.translate(-mx, -y);
        const rw = mr * 0.55;
        [[-1, TEAL], [1, "#21463f"]].forEach(([sd, col]) => { g.fillStyle = col as string; g.beginPath(); g.moveTo(mx + (sd as number) * mr * 0.9, y); g.lineTo(mx + (sd as number) * mr * 0.9 + (sd as number) * rw * 0.6, y); g.lineTo(mx + (sd as number) * rw * 0.2, my - mr * 0.6); g.lineTo(mx - (sd as number) * rw * 0.4, my - mr * 0.6); g.closePath(); g.fill(); });
        g.fillStyle = GOLD; g.fillRect(mx - 2 * u, y, 4 * u, my - mr - y + mr * 0.4);
        const [d0, d1, d2] = medalColors[rank];
        const mg = g.createLinearGradient(mx - mr, my - mr, mx + mr, my + mr); mg.addColorStop(0, d0); mg.addColorStop(0.35, d1); mg.addColorStop(0.65, d2); mg.addColorStop(1, d0);
        g.beginPath(); g.arc(mx + 3 * u, my + 5 * u, mr, 0, Math.PI * 2); g.fillStyle = "rgba(0,0,0,0.4)"; g.fill();
        g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fillStyle = mg; g.fill();
        g.beginPath(); g.arc(mx, my, mr * 0.78, 0, Math.PI * 2); g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2 * u; g.stroke();
        txt(g, String(rank + 1), mx, my + mr * 0.36, font(mr * 1.05, SERIF), "rgba(30,22,10,0.85)", { align: "center" });
        g.restore();
      }
      // the coin drops onto the top
      const ck = settle(t, 0.85 + (2 - rank) * 0.1, 9);
      if (ck > 0) {
        const cr = Math.min(bw * 0.36, L.vs * 0.1) * (rank === 0 ? 1.15 : 1);
        coin(g, A, snap, tk.token, x + bw / 2 + dep / 2, base - heights[rank] - dep * 0.3 - cr - (1 - ck) * L.vs * 0.5, cr, (1 - ck) * Math.PI * 2, clamp(ck * 2));
      }
      // labels under the stage
      const lk = fade(t, 1.0 + (2 - rank) * 0.08, 0.4);
      const ls = `$${sym(snap, tk.token)}`;
      txt(g, ls, x + bw / 2, base + 62 * u, font(fitSize(g, ls, SERIF, 50 * u, bw + 10 * u), SERIF), ICE, { align: "center", alpha: lk });
      txt(g, tk.value, x + bw / 2, base + 104 * u, font(fitSize(g, tk.value, MONO, 30 * u, bw, 600), MONO, 600), GOLD, { align: "center", alpha: lk });
      txt(g, tk.label, x + bw / 2, base + 140 * u, font(fitSize(g, tk.label, MONO, 18 * u, bw, 500), MONO, 500), DIM, { align: "center", alpha: lk, track: 4 * u });
    });
    g.fillStyle = "rgba(214,178,106,0.35)"; g.fillRect(L.vx - L.vs * 0.55, base, L.vs * 1.1 * fade(t, 0.1, 0.5), 2 * u);
  },
});

// ------------------------------------------------------------------ 07 collection: rings of coins (and holder rewards)

const collection: Scene = {
  id: "collection", label: "Your collection",
  sfx: [[0.25, "coin-trickle", 0.3], [1.2, "glass-ting", 0.2]],
  draw: (c) => {
    const { g, L, t, T, snap, A } = c; const u = L.u; const col = snap.moments.collection; const r = rows(L);
    const hr = snap.moments.holderRewards;
    kicker(c, "Your collection");
    const big = String(col.count);
    const bs = fitSize(g, big, SERIF, 280 * u, L.w * 0.5);
    rise(g, big, L.x, r.lead + bs * 0.78, bs, SERIF, ICE, settle(t, 0.1, 8));
    const nw = width(g, big, font(bs, SERIF));
    const tw2 = col.count === 1 ? "token " : "tokens ";
    runs(g, [[tw2, SERIF, ICE], ["in your bag", ITALIC, GOLD_HI]], L.x + nw + 30 * u, r.lead + bs * 0.78, fitSize(g, `${tw2}in your bag`, SERIF, 72 * u, L.w - nw - 30 * u), "left", fade(t, 0.35, 0.4));
    if (hr?.status === "ok" && hr.totalUsd > 0) {
      const y = r.lead + bs * 0.78 + 150 * u;
      g.save(); g.globalAlpha *= fade(t, 1.0, 0.4);
      foilText(g, `+${money(hr.totalUsd, 2)}`, L.x, y, fitSize(g, `+${money(hr.totalUsd, 2)}`, SERIF, 110 * u, L.w), SERIF, T);
      g.restore();
      txt(g, `PAID TO YOU AS A HOLDER · ${hr.tokens} TOKENS`, L.x, y + 56 * u, font(fitSize(g, `PAID TO YOU AS A HOLDER · ${hr.tokens} TOKENS`, MONO, 26 * u, L.w, 500), MONO, 500), DIM, { alpha: fade(t, 1.1, 0.4), track: 4 * u });
    }
    const feat: string[] = (col.featured ?? []).slice(0, 13);
    const cx = L.vx, cy = L.vy + (L.land ? 0 : L.vs * 0.08);
    const ringR = [0, L.vs * 0.25, L.vs * 0.44];
    const rings = [[feat[0]], feat.slice(1, 7), feat.slice(7, 13)];
    ringR.forEach((rr, ri) => { if (!ri || !rings[ri].length) return; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2 * quint((t - 0.1 - ri * 0.1) / 0.9)); g.strokeStyle = "rgba(214,178,106,0.22)"; g.lineWidth = 1.5 * u; g.stroke(); });
    let idx = 0;
    rings.forEach((ring, ri) => ring.forEach((addr, j) => {
      if (!addr) return;
      const dir = ri % 2 ? 1 : -1;
      const a = (j / Math.max(1, ring.length)) * Math.PI * 2 - Math.PI / 2 + dir * T * 0.12 + ri * 0.4;
      const k = settle(t, 0.15 + idx++ * 0.07, 9);
      if (k <= 0) return;
      const R = [L.vs * 0.14, L.vs * 0.085, L.vs * 0.07][ri];
      const rr = ringR[ri] * lerp(1.6, 1, k);
      coin(g, A, snap, addr, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, R * lerp(0.4, 1, k), (1 - k) * Math.PI * 3, k * 1.4);
    }));
    const more = col.count - feat.length;
    if (more > 0) {
      const mk = fade(t, 1.2, 0.4); const ty = cy + L.vs * 0.44 + L.vs * 0.07 + 70 * u;
      txt(g, `+${more} MORE`, cx, Math.min(ty, L.H - 110 * u), font(26 * u, MONO, 600), GOLD, { align: "center", alpha: mk, track: 6 * u });
    }
  },
};

// ------------------------------------------------------------------ 08 biggest winner: the ledger

const winner: Scene = {
  id: "winner", label: "Your biggest winner",
  sfx: [[0.3, "type-short", 0.25], [0.95, "number-hit", 0.3]],
  draw: (c) => {
    const { g, L, t, snap, A } = c; const u = L.u; const r = rows(L);
    const w = snap.moments.biggestWinner; const p = snap.moments.realizedPnl;
    const hasW = w?.status === "ok";
    kicker(c, hasW ? "Your biggest winner" : "Your realized P/L");
    if (hasW) {
      const s = `$${sym(snap, w.token)}`;
      const ls = fitSize(g, `${s} paid you back`, SERIF, 80 * u, L.w);
      g.save(); g.beginPath(); g.rect(0, r.lead - ls * 1.05, L.W, ls * 1.4); g.clip(); g.translate(0, (1 - settle(t, 0.08, 8)) * ls * 1.2);
      runs(g, [[`${s} `, SERIF, ICE], ["paid you back", ITALIC, GOLD_HI]], L.x, r.lead, ls);
      g.restore();
      hero(c, `+${money(w.realizedUsd, 2)}`, r.hero, 0.25, 200, SERIF, true);
    } else {
      lead(c, "Your realized result", r.lead);
      hero(c, `${p.usd < 0 ? "−" : "+"}${money(p.usd, 2)}`, r.hero, 0.25, 200, SERIF, p.usd >= 0, p.usd < 0 ? "#F07A6E" : ICE);
    }
    // the ledger panel
    const pw = L.land ? L.vs : L.w, ph = L.vs * (hasW ? (L.land ? 0.82 : 0.78) : 0.56);
    const px = L.land ? L.vx - pw / 2 : L.x, py = L.land ? L.vy - ph / 2 : L.vy - ph / 2 + L.vs * 0.04;
    const k = settle(t, 0.3, 8);
    g.save(); g.globalAlpha *= clamp(k * 1.5); g.translate(0, (1 - k) * 80 * u);
    rrect(g, px, py, pw, ph, 28 * u); g.fillStyle = "rgba(14,13,12,0.92)"; g.fill();
    g.strokeStyle = "rgba(214,178,106,0.4)"; g.lineWidth = 2 * u; g.stroke();
    let y = py + 70 * u;
    const ix = px + 50 * u, iw = pw - 100 * u;
    if (hasW) {
      coin(g, A, snap, w.token, ix + 50 * u, y + 10 * u, 50 * u, (1 - settle(t, 0.35, 7)) * Math.PI * 2);
      txt(g, `$${sym(snap, w.token)}`, ix + 120 * u, y + 28 * u, font(fitSize(g, `$${sym(snap, w.token)}`, SERIF, 64 * u, iw - 130 * u), SERIF), ICE);
      y += 120 * u;
      const lines: [string, string, string][] = [["COST", money(w.costUsd, 2), CREAM], ["PROCEEDS", money(w.proceedsUsd, 2), CREAM], ["REALIZED", `+${money(w.realizedUsd, 2)}`, GOLD_HI]];
      lines.forEach(([kk, v, col], i) => {
        const lk = fade(t, 0.5 + i * 0.18, 0.3);
        txt(g, kk, ix, y, font(26 * u, MONO, 500), DIM, { alpha: lk, track: 6 * u });
        txt(g, v, ix + iw, y + 4 * u, font(fitSize(g, v, MONO, 46 * u, iw * 0.6, 600), MONO, 600), col, { align: "right", alpha: lk });
        y += 34 * u;
        g.fillStyle = i === 1 ? "rgba(214,178,106,0.6)" : "rgba(242,242,242,0.08)"; g.globalAlpha = lk; g.fillRect(ix, y, iw, (i === 1 ? 3 : 1.5) * u); g.globalAlpha = 1;
        y += 66 * u;
      });
    }
    if (!hasW && p?.status === "ok") {
      y += 20 * u;
      const lines: [string, string, string][] = [["SOLD FOR", money(p.proceedsUsd ?? 0, 2), CREAM], ["COST OF WHAT WAS SOLD", money(p.costUsd ?? 0, 2), CREAM], ["REALIZED", `${p.usd < 0 ? "−" : "+"}${money(p.usd, 2)}`, p.usd < 0 ? RED : GOLD_HI]];
      lines.forEach(([kk, v, col], i) => {
        const lk = fade(t, 0.5 + i * 0.18, 0.3);
        txt(g, kk, ix, y, font(fitSize(g, kk, MONO, 26 * u, iw * 0.45, 500), MONO, 500), DIM, { alpha: lk, track: 5 * u });
        txt(g, v, ix + iw, y + 4 * u, font(fitSize(g, v, MONO, 46 * u, iw * 0.5, 600), MONO, 600), col, { align: "right", alpha: lk });
        y += 34 * u;
        g.fillStyle = i === 1 ? "rgba(214,178,106,0.6)" : "rgba(242,242,242,0.08)"; g.globalAlpha = lk; g.fillRect(ix, y, iw, (i === 1 ? 3 : 1.5) * u); g.globalAlpha = 1;
        y += 80 * u;
      });
      txt(g, "AVERAGE COST, USD AT EXECUTION" + (p.basisIncomplete ? " · SOME COSTS UNKNOWN" : ""), ix, py + ph - 50 * u, font(fitSize(g, "AVERAGE COST, USD AT EXECUTION · SOME COSTS UNKNOWN", MONO, 22 * u, iw, 500), MONO, 500), FAINT, { alpha: fade(t, 1.1), track: 2 * u });
    }
    if (hasW && p?.status === "ok") {
      const pk = fade(t, hasW ? 1.1 : 0.5, 0.4);
      y = Math.max(y, py + ph * 0.55);
      txt(g, "WHOLE YEAR · REALIZED P/L", ix, y, font(24 * u, MONO, 500), DIM, { alpha: pk, track: 5 * u }); y += 90 * u;
      const v = `${p.usd < 0 ? "−" : "+"}${money(p.usd, 2)}`;
      txt(g, v, ix, y, font(fitSize(g, v, SERIF, 96 * u, iw), SERIF), p.usd < 0 ? RED : GOLD_HI, { alpha: pk }); y += 50 * u;
      txt(g, `${money(p.proceedsUsd ?? 0)} SOLD · ${money(p.costUsd ?? 0)} COST${p.basisIncomplete ? " · SOME COSTS UNKNOWN" : ""}`, ix, y, font(fitSize(g, `${money(p.proceedsUsd ?? 0)} SOLD · ${money(p.costUsd ?? 0)} COST · SOME COSTS UNKNOWN`, MONO, 22 * u, iw, 500), MONO, 500), FAINT, { alpha: pk, track: 2 * u });
    }
    g.restore();
  },
};

// ------------------------------------------------------------------ 09 longest hold: a calendar of days and a rail

const hold: Scene = {
  id: "hold", label: "Your longest hold",
  sfx: [[0.1, "hourglass", 0.3], [1.3, "toggle", 0.2]],
  draw: (c) => {
    const { g, L, t, T, snap, A } = c; const u = L.u; const h = snap.moments.longestHold; const r = rows(L);
    kicker(c, "Your longest hold");
    lead(c, `You held $${sym(snap, h.token)} for`, r.lead, 0.08, 76);
    const days = Math.max(1, Math.floor(h.days));
    const shown = Math.round(days * quint((t - 0.2) / 1.1));
    const ns = fitSize(g, "8".repeat(String(days).length), SERIF, 230 * u, L.w * 0.55);
    rise(g, String(shown), L.x, r.hero + 20 * u, ns, SERIF, ICE, settle(t, 0.2, 8));
    const nw = Math.max(width(g, String(shown), font(ns, SERIF)), width(g, String(days), font(ns, SERIF)));
    rise(g, days === 1 ? "day" : "days", L.x + nw + 24 * u, r.hero + 20 * u, 110 * u, ITALIC, GOLD_HI, settle(t, 0.35, 8));
    txt(g, `SINCE ${fmtDate(h.since, { month: "short", day: "2-digit" }).toUpperCase()}${h.open ? " · STILL HOLDING" : ""}`, L.x, r.sub + 30 * u, font(28 * u, MONO, 500), GOLD, { alpha: fade(t, 0.5), track: 6 * u });
    // the calendar: a dot for every day held
    const per = 7, off = (new Date(h.since).getUTCDay() + 6) % 7, shownDays = Math.min(days, 70 - off), rowsN = Math.ceil((shownDays + off) / per);
    const cell = Math.min(L.vs / 8.2, (L.vs * 0.55) / Math.max(rowsN, 1));
    const gx = L.vx - (per * cell) / 2 + cell / 2, gy = L.vy - L.vs * 0.42 + cell / 2;
    const fill = quint((t - 0.25) / 1.1) * shownDays;
    ["M", "T", "W", "T", "F", "S", "S"].forEach((d, i) => txt(g, d, gx + i * cell, gy - cell * 0.7, font(20 * u, MONO, 600), FAINT, { align: "center", alpha: fade(t, 0.2) }));
    for (let q = 0; q < rowsN * per; q++) {
      const i = q - off;
      const x = gx + (q % per) * cell, y = gy + Math.floor(q / per) * cell;
      const on = i >= 0 && i < shownDays && i < fill;
      g.beginPath(); g.arc(x, y, cell * (on ? 0.32 : 0.2), 0, Math.PI * 2);
      g.fillStyle = on ? (i === Math.floor(fill) - 1 ? GOLD_HI : GOLD) : i >= 0 && i < shownDays ? "rgba(242,242,242,0.12)" : "rgba(242,242,242,0.04)"; g.fill();
    }
    // the rail
    const ry = gy + rowsN * cell + L.vs * 0.12;
    const rx0 = L.vx - L.vs * 0.48, rx1 = L.vx + L.vs * 0.48;
    const k = quint((t - 0.3) / 1.2);
    g.fillStyle = "rgba(242,242,242,0.15)"; g.fillRect(rx0, ry - 2 * u, rx1 - rx0, 4 * u);
    g.fillStyle = foil(g, rx0, ry, rx1, ry, T); g.fillRect(rx0, ry - 3 * u, (rx1 - rx0) * k, 6 * u);
    for (let i = 0; i <= 10; i++) { const x = lerp(rx0, rx1, i / 10); g.fillStyle = "rgba(242,242,242,0.3)"; g.fillRect(x - 1 * u, ry + 12 * u, 2 * u, (i % 5 ? 12 : 22) * u); }
    coin(g, A, snap, h.token, lerp(rx0, rx1, k), ry - 62 * u, 52 * u, k * Math.PI * 4);
    txt(g, fmtDate(h.since, { month: "short", day: "2-digit" }).toUpperCase(), rx0, ry + 76 * u, font(24 * u, MONO, 500), DIM, { alpha: fade(t, 0.4), track: 3 * u });
    txt(g, h.open ? "TODAY" : "SOLD", rx1, ry + 76 * u, font(24 * u, MONO, 600), GOLD, { align: "right", alpha: fade(t, 0.4), track: 3 * u });
  },
};

// ------------------------------------------------------------------ launch: the coin rises on a column of light to its peak

const launch: Scene = {
  id: "launch", label: "You launched",
  sfx: [[0.1, "launch-thump", 0.4], [1.25, "number-hit", 0.3]],
  draw: (c) => {
    const { g, L, t, T, snap, A } = c; const u = L.u; const m = snap.moments.launches; const r = rows(L);
    const d = m.detail?.[0] ?? { token: m.tokens[0] };
    const peak = d.athMarketCapUsd ?? d.marketCapUsd ?? 0;
    kicker(c, m.count > 1 ? `You launched ${m.count} tokens` : "You launched");
    lead(c, m.count > 1 ? "Your biggest launch" : "You launched", r.lead);
    hero(c, `$${sym(snap, d.token)}`, r.hero, 0.2, 210, SERIF, true);
    // the numbers: in the column on 16:9, under the launch on 9:16
    const stats: [string, string][] = [["PEAK MARKET CAP", compact(peak)]];
    if (d.holders != null) stats.push(["HOLDERS NOW", Number(d.holders).toLocaleString("en-US")]);
    if (d.launchedAt) stats.push(["LAUNCHED", fmtDate(d.launchedAt, { month: "short", day: "numeric" })]);
    const rowH = (L.land ? 96 : 112) * u;
    const sy0 = L.land ? r.sub + 10 * u : L.vy + L.vs * 0.17;
    stats.forEach(([kk, v], i) => {
      const sk = fade(t, 1.0 + i * 0.12, 0.4);
      const y = sy0 + i * rowH;
      g.fillStyle = "rgba(214,178,106,0.25)"; g.globalAlpha = sk; g.fillRect(L.x, y, L.w, 1.5 * u); g.globalAlpha = 1;
      txt(g, kk, L.x, y + rowH * 0.62, font(26 * u, MONO, 500), DIM, { alpha: sk, track: 5 * u });
      txt(g, v, L.x + L.w, y + rowH * 0.72, font(fitSize(g, v, SERIF, (i ? 66 : 80) * u, L.w * 0.5), SERIF), i ? ICE : GOLD_HI, { alpha: sk, align: "right" });
    });
    // the pad, the beam, the gauge
    const cx = L.land ? L.vx - L.vs * 0.08 : L.vx - L.vs * 0.12;
    const padY = L.land ? L.vy + L.vs * 0.42 : L.vy + L.vs * 0.06;
    const topY = L.land ? L.vy - L.vs * 0.36 : L.vy - L.vs * 0.48;
    const k = quint((t - 0.15) / 1.2);
    const coinY = lerp(padY - 70 * u, topY + 70 * u, k);
    const beam = g.createLinearGradient(0, coinY, 0, padY);
    beam.addColorStop(0, `rgba(244,213,138,${0.45 * fade(t, 0.1, 0.3)})`); beam.addColorStop(1, "rgba(244,213,138,0.02)");
    g.fillStyle = beam; g.beginPath(); g.moveTo(cx - 34 * u, coinY); g.lineTo(cx + 34 * u, coinY); g.lineTo(cx + 110 * u, padY); g.lineTo(cx - 110 * u, padY); g.closePath(); g.fill();
    for (let i = 0; i < 3; i++) {
      const p = ((t * 0.9 + i / 3) % 1);
      g.beginPath(); g.ellipse(cx, padY, (60 + p * 260) * u, (14 + p * 60) * u, 0, 0, Math.PI * 2);
      g.strokeStyle = `rgba(214,178,106,${(0.5 * (1 - p) * fade(t, 0.1, 0.3)).toFixed(3)})`; g.lineWidth = 2 * u; g.stroke();
    }
    g.fillStyle = "#121110"; g.beginPath(); g.ellipse(cx, padY, 130 * u, 30 * u, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 2.5 * u; g.stroke();
    coin(g, A, snap, d.token, cx, coinY, 78 * u, k * Math.PI * 6 + 0.1 * Math.sin(T * 1.5));
    // gauge with a marker at the peak
    const gx = cx + L.vs * (L.land ? 0.42 : 0.5);
    const gk = fade(t, 0.3, 0.4);
    g.save(); g.globalAlpha *= gk;
    g.fillStyle = "rgba(242,242,242,0.18)"; g.fillRect(gx, topY, 3 * u, padY - topY);
    for (let i = 0; i <= 20; i++) { const y = lerp(padY, topY, i / 20); g.fillRect(gx - (i % 5 ? 10 : 22) * u, y, (i % 5 ? 10 : 22) * u, 2 * u); }
    g.fillStyle = foil(g, gx, padY, gx, topY, T); g.fillRect(gx - 1 * u, coinY, 5 * u, padY - coinY);
    g.restore();
    const pk = fade(t, 1.15, 0.4);
    txt(g, "PEAK", gx + 22 * u, topY + 60 * u, font(22 * u, MONO, 600), GOLD, { alpha: pk, track: 5 * u });
    txt(g, compact(peak), gx + 22 * u, topY + 112 * u, font(52 * u, SERIF), ICE, { alpha: pk });
  },
};

// ------------------------------------------------------------------ creator fees: stacks of gold rise

const fees: Scene = {
  id: "fees", label: "Your creator fees",
  sfx: [[0.2, "coin-drop", 0.3], [0.5, "coin-trickle", 0.25], [1.5, "number-hit", 0.3]],
  draw: (c) => {
    const { g, L, t, T, snap, A } = c; const u = L.u; const f = snap.moments.creatorFees; const r = rows(L);
    kicker(c, "Your creator fees");
    lead(c, "Your launches paid you", r.lead);
    const total = f.totalUsd;
    const fk2 = quint((t - 0.2) / 1.3);
    const shown = fk2 > 0.998 ? Math.round(total) : total * fk2;
    const size = fitSize(g, money(total), SERIF, 210 * u, L.w * 0.96);
    g.save(); g.globalAlpha *= fade(t, 0.15, 0.3);
    odo(g, shown, L.x, r.hero, size, t > 1.5 ? foil(g, L.x, r.hero - size, L.x + L.w, r.hero, T) : ICE);
    g.restore();
    const top = f.top?.[0];
    const claimed = f.top?.reduce((s: number, x: any) => s + (x.claimedUsd ?? 0), 0) ?? 0;
    txt(g, `${claimed ? `${money(claimed, 2)} CLAIMED · ` : ""}LIFETIME, SINCE EACH LAUNCH`, L.x, r.sub - 10 * u, font(fitSize(g, `${money(claimed, 2)} CLAIMED · LIFETIME, SINCE EACH LAUNCH`, MONO, 26 * u, L.w, 500), MONO, 500), DIM, { alpha: fade(t, 0.5), track: 3 * u });
    // the stacks
    const cols = 5, cw = L.vs / cols, base = L.vy + L.vs * 0.38;
    const hs = [0.62, 0.86, 1, 0.74, 0.5];
    const coinH = 16 * u, rx = cw * 0.38, ry = rx * 0.32;
    const k = quint((t - 0.2) / 1.3);
    for (let i = 0; i < cols; i++) {
      const x = L.vx - L.vs / 2 + cw * (i + 0.5);
      const n = Math.max(1, Math.round(hs[i] * k * 22));
      for (let j = 0; j < n; j++) {
        const y = base - j * coinH;
        g.fillStyle = j % 2 ? "#7a5a22" : GOLD_DEEP; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
        g.fillRect(x - rx, y - coinH, rx * 2, coinH);
        g.fillStyle = foil(g, x - rx, y - coinH - ry, x + rx, y - coinH + ry, T + i); g.beginPath(); g.ellipse(x, y - coinH, rx, ry, 0, 0, Math.PI * 2); g.fill();
        if (j === n - 1) mark(g, x, y - coinH, rx * 0.8, "rgba(90,64,24,0.6)");
      }
    }
    // the token that earned the most, in front
    if (top) {
      const ck = settle(t, 0.6, 8);
      const cy = base + 90 * u;
      coin(g, A, snap, top.token, L.vx - L.vs * 0.3, cy - (1 - ck) * 200 * u, 60 * u, (1 - ck) * Math.PI * 3, ck);
      txt(g, `$${sym(snap, top.token)}`, L.vx - L.vs * 0.3 + 90 * u, cy + 4 * u, font(48 * u, SERIF), ICE, { alpha: fade(t, 0.9) });
      txt(g, money(top.usd, 2), L.vx - L.vs * 0.3 + 90 * u, cy + 46 * u, font(28 * u, MONO, 600), GOLD, { alpha: fade(t, 1.0) });
    }
  },
};

// ------------------------------------------------------------------ holder rewards (when there is no collection to show them with)

const rewards: Scene = {
  id: "rewards", label: "Your holder rewards",
  sfx: [[0.2, "coin-trickle", 0.3], [1.2, "number-hit", 0.25]],
  draw: (c) => {
    const { g, L, t, snap, A } = c; const u = L.u; const h = snap.moments.holderRewards; const r = rows(L);
    kicker(c, "Your holder rewards");
    lead(c, "Holding paid you", r.lead);
    hero(c, `+${money(h.totalUsd, 2)}`, r.hero, 0.2, 210, SERIF, true);
    txt(g, `ACROSS ${h.tokens} TOKENS · VALUED AT TODAY'S PRICE`, L.x, r.sub - 10 * u, font(fitSize(g, `ACROSS ${h.tokens} TOKENS · VALUED AT TODAY'S PRICE`, MONO, 26 * u, L.w, 500), MONO, 500), DIM, { alpha: fade(t, 0.5), track: 3 * u });
    const top: any[] = h.top ?? [];
    const mx = Math.max(...top.map((x) => x.usd), 1);
    const rowH = L.vs * 0.26, x0 = L.vx - L.vs / 2, y0 = L.vy - (top.length * rowH) / 2 + rowH / 2;
    top.slice(0, 3).forEach((x, i) => {
      const k = settle(t, 0.4 + i * 0.15, 8);
      const y = y0 + i * rowH;
      g.save(); g.globalAlpha *= clamp(k * 1.5); g.translate((1 - k) * 120 * u, 0);
      coin(g, A, snap, x.token, x0 + 60 * u, y, 58 * u);
      txt(g, `$${sym(snap, x.token)}`, x0 + 145 * u, y - 10 * u, font(fitSize(g, `$${sym(snap, x.token)}`, SERIF, 58 * u, L.vs * 0.5), SERIF), ICE);
      txt(g, money(x.usd, 2), x0 + L.vs, y - 10 * u, font(46 * u, SERIF), GOLD_HI, { align: "right" });
      g.fillStyle = "rgba(242,242,242,0.08)"; g.fillRect(x0 + 145 * u, y + 28 * u, L.vs - 145 * u, 10 * u);
      g.fillStyle = foil(g, x0, y, x0 + L.vs, y, c.T); g.fillRect(x0 + 145 * u, y + 28 * u, (L.vs - 145 * u) * (x.usd / mx) * quint((t - 0.6 - i * 0.15) / 0.8), 10 * u);
      g.restore();
    });
  },
};

// ------------------------------------------------------------------ the end: sealed, then who you were

export const highlights = (snap: Snapshot): [string, string][] => {
  const m = snap.moments;
  const out: [string, string][] = [];
  if (m.launches?.status === "ok") out.push([`PEAK CAP · $${sym(snap, m.launches.detail?.[0]?.token ?? m.launches.tokens[0])}`, compact(m.launches.detail?.[0]?.athMarketCapUsd ?? m.launches.detail?.[0]?.marketCapUsd ?? 0)]);
  if (m.creatorFees?.status === "ok") out.push(["CREATOR FEES", compact(m.creatorFees.totalUsd)]);
  if (m.tradingYear?.trades) out.push(["TRADES", String(m.tradingYear.trades)]);
  if (m.volume?.usd) out.push(["VOLUME", compact(m.volume.usd)]);
  if (m.biggestWinner?.status === "ok") out.push([`BEST TRADE · $${sym(snap, m.biggestWinner.token)}`, "+" + compact(m.biggestWinner.realizedUsd)]);
  if (m.collection?.count) out.push(["TOKENS HELD", String(m.collection.count)]);
  return out.slice(0, 3);
};

const outro: Scene = {
  id: "outro", label: "You were", glow: 0.85,
  sfx: [[0.05, "seal", 0.45], [0.25, "sting-final", 0.3]],
  draw: (c) => {
    const { g, L, t, T, snap } = c; const u = L.u; const cx = L.W / 2;
    const [name, line] = PERSONA[snap.persona] ?? PERSONA.trader;
    // the ribbon wraps the frame, the seal presses into it
    const sealY = L.H * (L.land ? 0.15 : 0.14);
    const rk = inOut((t - 0.05) / 0.6);
    g.fillStyle = foil(g, 0, sealY - 20 * u, L.W, sealY + 20 * u, T);
    g.fillRect(cx - (L.W / 2) * rk, sealY - 14 * u, L.W * rk, 28 * u);
    g.fillStyle = "rgba(90,64,24,0.5)"; g.fillRect(cx - (L.W / 2) * rk, sealY - 2 * u, L.W * rk, 4 * u);
    const sk = settle(t, 0.15, 10);
    if (sk > 0) {
      const sc = lerp(1.8, 1, sk), R = 74 * u * sc;
      g.save(); g.globalAlpha *= clamp(sk * 2);
      g.beginPath();
      for (let i = 0; i <= 36; i++) { const a = (i / 36) * Math.PI * 2; const rr = R * (1 + 0.06 * Math.sin(i * 2.7)); if (i) g.lineTo(cx + Math.cos(a) * rr, sealY + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, sealY + Math.sin(a) * rr); }
      g.closePath(); g.fillStyle = foil(g, cx - R, sealY - R, cx + R, sealY + R, T * 0.5); g.fill();
      g.beginPath(); g.arc(cx, sealY, R * 0.74, 0, Math.PI * 2); g.strokeStyle = "rgba(90,64,24,0.55)"; g.lineWidth = 3 * u; g.stroke();
      mark(g, cx, sealY, R * 0.9, "rgba(90,64,24,0.8)");
      g.restore();
    }
    const y1 = L.H * (L.land ? 0.31 : 0.27);
    if (L.land) runs(g, [[`That's your ${snap.identity.year}, `, SERIF, CREAM], ["wrapped.", ITALIC, GOLD_HI]], cx, y1, 84 * u, "center", fade(t, 0.3, 0.45));
    else {
      txt(g, `That's your ${snap.identity.year},`, cx, y1, font(84 * u, SERIF), CREAM, { align: "center", alpha: fade(t, 0.3, 0.45) });
      foilText(g, "wrapped.", cx, y1 + 120 * u, 130 * u, ITALIC, T, { align: "center", alpha: fade(t, 0.4, 0.45) });
    }
    const y2 = L.H * (L.land ? 0.42 : 0.44);
    txt(g, "You were", cx, y2, font(60 * u, SERIF), DIM, { align: "center", alpha: fade(t, 0.8, 0.4) });
    const ns = fitSize(g, name, ITALIC, (L.land ? 140 : 180) * u, L.W * 0.86);
    g.save(); g.beginPath(); g.rect(0, y2 + 20 * u, L.W, ns * 1.3); g.clip(); g.translate(0, (1 - settle(t, 0.9, 8)) * ns * 1.2);
    foilText(g, name, cx, y2 + 20 * u + ns * 0.95, ns, ITALIC, T, { align: "center" });
    g.restore();
    txt(g, line, cx, y2 + ns + (L.land ? 75 : 90) * u, font(fitSize(g, line, SERIF, 50 * u, L.W * 0.84), SERIF), CREAM, { align: "center", alpha: fade(t, 1.2, 0.4) });
    const hs = highlights(snap);
    const sy = L.H * (L.land ? 0.765 : 0.7);
    if (L.land) {
      const cw = Math.min(520 * u, (L.W * 0.84) / hs.length);
      hs.forEach(([k, v], i) => {
        const x = cx + (i - (hs.length - 1) / 2) * cw; const a = fade(t, 1.4 + i * 0.12, 0.4);
        txt(g, v, x, sy, font(fitSize(g, v, SERIF, 96 * u, cw - 30 * u), SERIF), GOLD_HI, { align: "center", alpha: a });
        txt(g, k, x, sy + 46 * u, font(fitSize(g, k, MONO, 22 * u, cw - 30 * u, 500), MONO, 500), DIM, { align: "center", alpha: a, track: 4 * u });
        if (i) { g.fillStyle = "rgba(214,178,106,0.3)"; g.globalAlpha = a; g.fillRect(x - cw / 2, sy - 80 * u, 1.5 * u, 130 * u); g.globalAlpha = 1; }
      });
    } else {
      hs.forEach(([k, v], i) => {
        const y = sy + i * 132 * u; const a = fade(t, 1.4 + i * 0.12, 0.4);
        g.fillStyle = "rgba(214,178,106,0.25)"; g.globalAlpha = a; g.fillRect(L.x, y - 92 * u, L.w, 1.5 * u); g.globalAlpha = 1;
        txt(g, k, L.x, y - 20 * u, font(fitSize(g, k, MONO, 24 * u, L.w * 0.5, 500), MONO, 500), DIM, { alpha: a, track: 4 * u });
        txt(g, v, L.x + L.w, y, font(fitSize(g, v, SERIF, 92 * u, L.w * 0.5), SERIF), GOLD_HI, { align: "right", alpha: a });
      });
    }
    const fk = fade(t, 1.8, 0.5);
    if (L.land) {
      const fy = L.H - 52 * u; const s2 = "montramarkets.xyz  ·  @MontraXYZ"; const sw = width(g, s2, font(24 * u, MONO, 500), 3 * u);
      mark(g, cx - sw / 2 - 30 * u, fy - 9 * u, 38 * u, ICE, fk);
      txt(g, s2, cx + 18 * u, fy, font(24 * u, MONO, 500), CREAM, { align: "center", alpha: fk, track: 3 * u });
    } else {
      const fy = L.H - 170 * u;
      mark(g, cx, fy - 40 * u, 54 * u, ICE, fk);
      txt(g, "montramarkets.xyz  ·  @MontraXYZ", cx, fy + 30 * u, font(26 * u, MONO, 500), CREAM, { align: "center", alpha: fk, track: 3 * u });
    }
  },
};

// ------------------------------------------------------------------ running order

const ok = (m: any, k: string) => m?.[k]?.status === "ok";

export function buildScenes(snap: Snapshot): Scene[] {
  const m = snap.moments;
  const list: Scene[] = [];
  const add = (s: Scene, cond: boolean) => { if (cond) list.push(s); };
  const launcher = snap.persona === "launcher";
  const hasColl = ok(m, "collection") && (m.collection.featured?.length ?? 0) > 0;
  if (launcher) { add(launch, ok(m, "launches")); add(fees, ok(m, "creatorFees") && m.creatorFees.totalUsd > 0); }
  add(debut, ok(m, "debut"));
  add(trades, (m.tradingYear?.trades ?? 0) > 0);
  add(volume, ok(m, "volume") && (m.volume.series?.length ?? 0) > 0);
  add(favorite, ok(m, "favoriteToken"));
  add(buy, ok(m, "biggestBuy"));
  const podKind: PodiumKind = launcher && (m.launches?.detail?.length ?? 0) >= 2 ? "launches" : snap.persona === "holder" && (m.topHolds?.tokens?.length ?? 0) >= 2 ? "holds" : "volume";
  add(podiumScene(podKind), podiumItems(snap, podKind).length >= 2);
  add(collection, hasColl);
  add(winner, ok(m, "biggestWinner") || ok(m, "realizedPnl"));
  add(hold, ok(m, "longestHold"));
  if (!launcher) { add(launch, ok(m, "launches")); add(fees, ok(m, "creatorFees") && m.creatorFees.totalUsd > 0); }
  add(rewards, ok(m, "holderRewards") && m.holderRewards.totalUsd > 0 && !hasColl);
  return [title, ...list, outro];
}

/** Film timing: the title and the end card get fixed time, the moments share the rest; low-priority ones drop if crowded. */
export function filmPlan(all: Scene[]): { scenes: Scene[]; starts: number[] } {
  const DROP = ["rewards", "hold", "buy", "trades"];
  let scenes = [...all];
  const TITLE = 2.6, END = 4.2, MIN = 2.05;
  while (scenes.length > 2 && (FILM_SEC - TITLE - END) / (scenes.length - 2) < MIN) {
    const d = DROP.find((id) => scenes.some((s) => s.id === id));
    if (!d) break;
    scenes = scenes.filter((s) => s.id !== d);
  }
  const each = (FILM_SEC - TITLE - END) / Math.max(1, scenes.length - 2);
  const starts: number[] = [];
  let at = 0;
  scenes.forEach((s, i) => { starts.push(at); at += i === 0 ? TITLE : each; });
  return { scenes, starts };
}

// ------------------------------------------------------------------ one frame

export type View = { i: number; t: number; j?: number; tj?: number; p?: number; kind?: number };

/** Where the film is at time T: the scene, its local time, and the transition into the next scene if one is running. */
export const filmView = (starts: number[], T: number): View => {
  let i = 0;
  while (i + 1 < starts.length && T >= starts[i + 1]) i++;
  if (i > 0 && T < starts[i] + TR) return { i: i - 1, t: T - starts[i - 1], j: i, tj: T - starts[i], p: (T - starts[i]) / TR, kind: (i - 1) % 2 };
  return { i, t: T - starts[i] };
};

export function renderFrame(g: G, L: Layout, A: Assets, snap: Snapshot, scenes: Scene[], v: View, T: number, live = false) {
  const total = scenes.length - 2;
  const panOf = (i: number) => i / Math.max(1, scenes.length - 1);
  const draw = (idx: number, t: number) => scenes[idx].draw({ g, L, A, snap, t, T, n: idx, total });
  const glowOf = (idx: number) => scenes[idx].glow ?? 0;
  if (v.j == null || v.p == null) {
    background(g, L, A, T, panOf(v.i), glowOf(v.i));
    draw(v.i, v.t);
    chrome(g, L, snap, v.i > 0 && v.i <= total ? v.i : 0, total, 1, live);
    return;
  }
  const p = clamp(v.p), e = inOut(p);
  const pan = lerp(panOf(v.i), panOf(v.j), e), glow = lerp(glowOf(v.i), glowOf(v.j), e);
  background(g, L, A, T, pan, glow);
  // the outgoing scene lifts away
  g.save();
  g.globalAlpha = 1 - easeIn(clamp(p * 1.25));
  const sc = 1 + 0.05 * e;
  g.translate(L.W / 2, L.H / 2); g.scale(sc, sc); g.translate(-L.W / 2, -L.H / 2 - (v.kind ? 60 * L.u * e : 0));
  draw(v.i, v.t);
  g.restore();
  // the next one opens out of a seam of gold light: doors (vertical) or a rising sheet (horizontal)
  g.save();
  g.beginPath();
  let edges: [number, number, number, number][] = [];
  if (v.kind === 0) {
    const hw = (L.W / 2) * e;
    g.rect(L.W / 2 - hw, 0, hw * 2, L.H);
    edges = [[L.W / 2 - hw, 0, 0, L.H], [L.W / 2 + hw, 0, 0, L.H]];
  } else {
    const y = L.H * (1 - e);
    g.rect(0, y, L.W, L.H - y);
    edges = [[0, y, L.W, 0]];
  }
  g.clip();
  background(g, L, A, T, pan, glow);
  g.globalAlpha = clamp(p * 2.2);
  const s2 = 1.06 - 0.06 * e;
  g.translate(L.W / 2, L.H / 2); g.scale(s2, s2); g.translate(-L.W / 2, -L.H / 2 + (v.kind ? (1 - e) * 120 * L.u : 0));
  draw(v.j, v.tj ?? 0);
  g.restore();
  const la = Math.sin(p * Math.PI);
  edges.forEach(([x, y, w, h]) => {
    const thick = 4 * L.u;
    g.fillStyle = `rgba(248,226,166,${(0.95 * la).toFixed(3)})`;
    if (w) g.fillRect(0, y - thick / 2, L.W, thick); else g.fillRect(x - thick / 2, 0, thick, L.H);
    g.fillStyle = `rgba(214,178,106,${(0.18 * la).toFixed(3)})`;
    if (w) g.fillRect(0, y - thick * 6, L.W, thick * 12); else g.fillRect(x - thick * 6, 0, thick * 12, L.H);
  });
  chrome(g, L, snap, v.j > 0 && v.j <= total ? v.j : 0, total, 1, live);
}

export const BGC = BG;
