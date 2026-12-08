// Montra Wrapped v3 · card faces. Each moment of the year is printed on a 1000x1500 card face: black glass, engraved
// guilloché, gold-foil type, the token's real logo. Faces animate over their first seconds (counters roll, charts draw,
// stamps land) and are drawn per frame into a canvas that the compositor pins onto the card in the Blender clip.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Snapshot = any;
export const FW = 1000;
export const FH = 1500;
const GOLD = "#D6B26A";
const CREAM = "#ECE6DA";
const DIMC = "rgba(236,230,218,0.62)";
const RED = "#E5483A";
const SERIF = '"Instrument Serif", Georgia, serif';
const ITALIC = '"Instrument Serif Italic", Georgia, serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';
const SANS = '"Inter", system-ui, sans-serif';

export type FaceKind = "title" | "debut" | "trades" | "volume" | "favorite" | "buy" | "pod" | "fan0" | "fanCard" | "winner" | "pnl" | "hold" | "launch" | "fees" | "rewards" | "persona";
export type Face = { kind: FaceKind; n: number; total: number; arg?: any };

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const quint = (x: number) => 1 - (1 - clamp(x)) ** 5;
const cubic = (x: number) => 1 - (1 - clamp(x)) ** 3;
const money = (v: number, d = 0) => "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const compact = (v: number) => (Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : money(v));
const sym = (snap: Snapshot, a?: string) => (a ? snap.tokens?.[a]?.symbol ?? "?" : "?");
const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

// ------------------------------------------------------------------ shared art (made once)

let GUILLOCHE: HTMLCanvasElement | null = null;
const guilloche = () => {
  if (GUILLOCHE) return GUILLOCHE;
  const c = document.createElement("canvas");
  c.width = FW; c.height = FH;
  const g = c.getContext("2d")!;
  const cx = FW / 2, cy = FH * 0.43;
  for (let ring = 0; ring < 26; ring++) {
    const r0 = 120 + ring * 15;
    g.beginPath();
    for (let i = 0; i <= 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      const r = r0 + 22 * Math.sin(a * 12 + ring * 0.35) + 9 * Math.sin(a * 31);
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a) * 1.08;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.strokeStyle = `rgba(214,178,106,${0.06 + (ring % 3) * 0.025})`;
    g.lineWidth = 1;
    g.stroke();
  }
  g.strokeStyle = "rgba(214,178,106,0.028)";
  for (let i = 0; i < 70; i++) { const x = i * 34 - FH; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + FH, FH); g.stroke(); }
  GUILLOCHE = c;
  return c;
};

const foil = (g: CanvasRenderingContext2D, x0 = 0, y0 = 0, x1 = FW, y1 = FH) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, "#96703A"); gr.addColorStop(0.28, "#F8E2A6"); gr.addColorStop(0.5, "#C99B4C"); gr.addColorStop(0.72, "#FCE7AE"); gr.addColorStop(1, "#8C6A32");
  return gr;
};

const text = (g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, fill: string | CanvasGradient, align: CanvasTextAlign = "center", alpha = 1, track = 0) => {
  g.save();
  g.globalAlpha *= alpha;
  g.font = font;
  g.fillStyle = fill;
  g.textAlign = align;
  g.textBaseline = "alphabetic";
  if (track) (g as any).letterSpacing = `${track}px`;
  g.fillText(s, x, y);
  g.restore();
};

/** Shrinks a font size until the text fits the width. */
const fit = (g: CanvasRenderingContext2D, s: string, family: string, size: number, maxW: number) => {
  let px = size;
  g.font = `${px}px ${family}`;
  while (g.measureText(s).width > maxW && px > 20) { px -= 4; g.font = `${px}px ${family}`; }
  return `${px}px ${family}`;
};

const images = new Map<string, HTMLImageElement | null>();
/** Preloads token logos (same-origin blob URLs); a missing one becomes a monogram. */
export const loadLogos = async (snap: Snapshot) => {
  await Promise.all(Object.entries(snap.tokens ?? {}).map(([a, t]: [string, any]) => new Promise<void>((res) => {
    if (!t.logo) { images.set(a, null); return res(); }
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => { images.set(a, im); res(); };
    im.onerror = () => { images.set(a, null); res(); };
    im.src = t.logo;
  })));
};

const coin = (g: CanvasRenderingContext2D, snap: Snapshot, addr: string | undefined, cx: number, cy: number, d: number, k = 1) => {
  if (k <= 0) return;
  g.save();
  g.globalAlpha *= clamp(k * 1.5);
  const s = 0.6 + 0.4 * quint(k);
  g.translate(cx, cy); g.scale(s, s);
  const r = d / 2;
  g.beginPath(); g.arc(0, 0, r + 18, 0, Math.PI * 2); g.fillStyle = foil(g, -r, -r, r, r); g.fill();
  g.beginPath(); g.arc(0, 0, r + 4, 0, Math.PI * 2); g.fillStyle = "#0c0b0a"; g.fill();
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
  const im = addr ? images.get(addr) : null;
  if (im) g.drawImage(im, -r, -r, d, d);
  else {
    const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
    gr.addColorStop(0, "#2f5a53"); gr.addColorStop(1, "#13302c");
    g.fillStyle = gr; g.fillRect(-r, -r, d, d);
    const m = (sym(snap, addr).replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "?").toUpperCase();
    text(g, m, 0, r * 0.32, `${r * 0.95}px ${SERIF}`, foil(g, -r, -r, r, r));
  }
  g.restore();
};

const base = (g: CanvasRenderingContext2D, n: number, label: string, snap: Snapshot) => {
  const bg = g.createLinearGradient(0, 0, 0, FH);
  bg.addColorStop(0, "#0e0d0c"); bg.addColorStop(1, "#060606");
  g.fillStyle = bg; g.fillRect(0, 0, FW, FH);
  g.drawImage(guilloche(), 0, 0);
  for (const [inset, a] of [[34, 0.6], [46, 0.28]] as const) {
    g.save(); g.globalAlpha = a; g.strokeStyle = GOLD; g.lineWidth = 2;
    g.beginPath(); (g as any).roundRect(inset, inset, FW - inset * 2, FH - inset * 2, 40); g.stroke(); g.restore();
  }
  text(g, "MONTRA WRAPPED", 90, 112, `500 26px ${MONO}`, foil(g), "left", 1, 3);
  text(g, String(snap.identity.year), FW - 90, 112, `500 26px ${MONO}`, foil(g), "right", 1, 3);
  if (label) text(g, `${String(n).padStart(2, "0")}  —  ${label}`, 90, 168, `500 24px ${MONO}`, foil(g), "left", 1, 3);
  g.save(); g.globalAlpha = 0.35; g.strokeStyle = GOLD; g.beginPath(); g.moveTo(90, 1300); g.lineTo(FW - 90, 1300); g.stroke(); g.restore();
  text(g, snap.identity.display, 90, 1360, `500 26px ${MONO}`, DIMC, "left");
  text(g, "ELYSIUM", FW - 90, 1360, `500 26px ${MONO}`, GOLD, "right", 0.85, 3);
};

const counter = (v: number, t: number, at = 0.2, dur = 1.1) => v * quint((t - at) / dur);

// ------------------------------------------------------------------ faces

export function drawFace(g: CanvasRenderingContext2D, f: Face, snap: Snapshot, t: number) {
  g.clearRect(0, 0, FW, FH);
  const m = snap.moments;
  const k = (at: number, dur = 0.5) => cubic((t - at) / dur);
  switch (f.kind) {
    case "title": {
      base(g, 0, "", snap);
      text(g, "montra", FW / 2, 640, `190px ${SERIF}`, foil(g), "center", k(0.1));
      text(g, "wrapped", FW / 2, 830, `210px ${ITALIC}`, foil(g), "center", k(0.3));
      text(g, String(snap.identity.year), FW / 2, 980, `500 60px ${MONO}`, CREAM, "center", k(0.5), 22);
      text(g, `${f.total} moments inside`, FW / 2, 1100, `44px ${ITALIC}`, DIMC, "center", k(0.7));
      break;
    }
    case "debut": {
      const d = m.debut;
      base(g, f.n, "YOUR DEBUT", snap);
      text(g, "It started on", FW / 2, 330, `64px ${ITALIC}`, DIMC, "center", k(0.05));
      text(g, fmtDate(d.date, { month: "long", day: "numeric" }), FW / 2, 500, fit(g, fmtDate(d.date, { month: "long", day: "numeric" }), SERIF, 170, 820), foil(g), "center", k(0.15));
      text(g, String(new Date(d.date).getUTCFullYear()), FW / 2, 580, `500 40px ${MONO}`, CREAM, "center", k(0.25), 18);
      // ticket stub with perforation
      g.save(); g.globalAlpha = k(0.35); g.setLineDash([10, 12]); g.strokeStyle = "rgba(214,178,106,0.5)"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(110, 680); g.lineTo(FW - 110, 680); g.stroke(); g.restore();
      coin(g, snap, d.token, FW / 2, 880, 300, k(0.45, 0.6));
      text(g, `$${sym(snap, d.token)}`, FW / 2, 1130, fit(g, `$${sym(snap, d.token)}`, SERIF, 100, 800), foil(g), "center", k(0.6));
      text(g, `YOUR FIRST ${d.side === "sell" ? "SELL" : "BUY"}${d.usd ? " · " + money(d.usd, 2) : ""}`, FW / 2, 1200, `500 28px ${MONO}`, CREAM, "center", k(0.7), 4);
      // the DEBUT stamp lands last
      const st = clamp((t - 1.0) / 0.25);
      if (st > 0) {
        g.save(); g.translate(790, 330); g.rotate(-0.25); const sc = 1.8 - 0.8 * quint(st); g.scale(sc, sc); g.globalAlpha = 0.85 * st;
        g.strokeStyle = GOLD; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 105, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke();
        text(g, "DEBUT", 0, -18, `700 24px ${MONO}`, GOLD, "center", 1, 6);
        text(g, fmtDate(d.date, { month: "short", day: "2-digit" }).toUpperCase(), 0, 34, `52px ${SERIF}`, GOLD);
        g.restore();
      }
      break;
    }
    case "trades": {
      const y = m.tradingYear;
      base(g, f.n, "YOUR TRADING YEAR", snap);
      text(g, Math.round(counter(y.trades, t)).toLocaleString("en-US"), FW / 2, 560, `300px ${SERIF}`, foil(g), "center");
      text(g, "trades this year", FW / 2, 650, `64px ${ITALIC}`, CREAM, "center", k(0.3));
      const share = y.trades ? y.buys / y.trades : 0;
      const s = quint((t - 0.6) / 0.8);
      g.save(); g.fillStyle = "rgba(236,230,218,0.08)"; g.beginPath(); (g as any).roundRect(110, 740, 780, 80, 40); g.fill();
      g.beginPath(); (g as any).roundRect(110, 740, 780, 80, 40); g.clip();
      g.fillStyle = foil(g, 110, 0, 890, 0); g.fillRect(110, 740, 780 * share * s, 80);
      g.fillStyle = CREAM; g.fillRect(890 - 780 * (1 - share) * s, 740, 780 * (1 - share) * s, 80); g.restore();
      text(g, `${y.buys} BUYS`, 140, 792, `700 28px ${MONO}`, "#120e06", "left", s, 3);
      text(g, `${y.sells} SELLS`, 860, 792, `700 28px ${MONO}`, "#120e06", "right", s, 3);
      // the tape: every trade in order, one capsule each (gold = buy, cream = sell), up to 120
      const sides: number[] = y.sides ?? [];
      const per = Math.max(1, Math.ceil(sides.length / 120));
      const cells = Math.ceil(sides.length / per);
      const cols = 20, cw = 780 / cols;
      for (let i = 0; i < cells; i++) {
        const a = clamp((t - 0.9 - i * 0.01) / 0.25);
        if (a <= 0) continue;
        const row = Math.floor(i / cols), col = i % cols;
        g.save(); g.globalAlpha = a; g.fillStyle = sides[i * per] ? "#E9C77F" : CREAM;
        g.beginPath(); (g as any).roundRect(110 + col * cw + 4, 890 + row * 46, cw - 8, 30, 15); g.fill(); g.restore();
      }
      text(g, "EVERY TRADE, IN ORDER", FW / 2, 1250, `500 24px ${MONO}`, DIMC, "center", k(1.2), 6);
      break;
    }
    case "volume": {
      const v = m.volume;
      base(g, f.n, "YOUR VOLUME", snap);
      text(g, "You moved", FW / 2, 300, `64px ${ITALIC}`, DIMC, "center", k(0.05));
      text(g, money(Math.round(counter(v.usd, t, 0.15, 1.4))), FW / 2, 470, fit(g, money(v.usd), SERIF, 190, 860), foil(g));
      text(g, "IN VOLUME · USD AT EXECUTION", FW / 2, 540, `500 24px ${MONO}`, CREAM, "center", k(0.3), 5);
      // cumulative curve, drawn left to right with a gold area under it
      const ser: [number, number][] = v.series ?? [];
      if (ser.length > 1) {
        const x0 = 110, x1 = 890, y0 = 1180, y1 = 690;
        const t0 = ser[0][0], tn = ser[ser.length - 1][0], mx = ser[ser.length - 1][1] || 1;
        const p = quint((t - 0.3) / 1.6);
        const pts = ser.map(([a, c]) => [x0 + ((a - t0) / Math.max(1, tn - t0)) * (x1 - x0), y0 - (c / mx) * (y0 - y1)] as [number, number]);
        const nShow = Math.max(2, Math.ceil(p * pts.length));
        const sh = pts.slice(0, nShow);
        g.save();
        for (let i = 0; i <= 4; i++) { g.strokeStyle = "rgba(214,178,106,0.12)"; g.beginPath(); g.moveTo(x0, y1 + (i * (y0 - y1)) / 4); g.lineTo(x1, y1 + (i * (y0 - y1)) / 4); g.stroke(); }
        const area = g.createLinearGradient(0, y1, 0, y0); area.addColorStop(0, "rgba(214,178,106,0.38)"); area.addColorStop(1, "rgba(214,178,106,0)");
        g.beginPath(); g.moveTo(sh[0][0], y0); sh.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(sh[sh.length - 1][0], y0); g.closePath(); g.fillStyle = area; g.fill();
        g.beginPath(); sh.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = "#F4D58A"; g.lineWidth = 6; g.lineJoin = "round"; g.stroke();
        const [hx, hy] = sh[sh.length - 1]; g.beginPath(); g.arc(hx, hy, 12, 0, Math.PI * 2); g.fillStyle = CREAM; g.fill();
        g.restore();
        text(g, fmtDate(new Date(ser[0][0]).toISOString(), { month: "short", day: "2-digit" }).toUpperCase(), x0, 1230, `500 22px ${MONO}`, DIMC, "left", k(0.5), 3);
        text(g, "NOW", x1, 1230, `500 22px ${MONO}`, DIMC, "right", k(0.5), 3);
      }
      break;
    }
    case "favorite": {
      const fv = m.favoriteToken;
      base(g, f.n, "YOUR FAVORITE", snap);
      coin(g, snap, fv.token, FW / 2, 540, 420, k(0.05, 0.7));
      text(g, `$${sym(snap, fv.token)}`, FW / 2, 1010, fit(g, `$${sym(snap, fv.token)}`, SERIF, 120, 820), foil(g), "center", k(0.45));
      text(g, `traded ${fv.trades} times, more than any other`, FW / 2, 1110, fit(g, `traded ${fv.trades} times, more than any other`, ITALIC, 50, 820), CREAM, "center", k(0.6));
      // orbit of ticks, one per trade
      const n = Math.min(fv.trades, 48);
      for (let i = 0; i < n; i++) {
        const on = t > 0.8 + i * Math.min(0.08, 0.8 / n);
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        g.save(); g.globalAlpha = on ? 1 : 0.25; g.fillStyle = on ? "#F4D58A" : CREAM;
        g.beginPath(); g.arc(FW / 2 + Math.cos(a) * 262, 540 + Math.sin(a) * 262, on ? 9 : 5, 0, Math.PI * 2); g.fill(); g.restore();
      }
      break;
    }
    case "buy": {
      const b = m.biggestBuy;
      base(g, f.n, "YOUR BIGGEST BUY", snap);
      coin(g, snap, b.token, FW / 2, 420, 240, k(0.05, 0.6));
      text(g, `$${sym(snap, b.token)}`, FW / 2, 650, fit(g, `$${sym(snap, b.token)}`, SERIF, 96, 820), foil(g), "center", k(0.3));
      const rows: [string, string][] = [["DATE", fmtDate(b.date, { month: "short", day: "numeric", year: "numeric" }).toUpperCase()], ["TIME", new Date(b.date).toISOString().slice(11, 16) + " UTC"], ["SIDE", "BUY"], ["TX", b.tx ? `${b.tx.slice(0, 8)}…${b.tx.slice(-6)}` : "—"]];
      rows.forEach(([a, v2], i) => { const al = k(0.45 + i * 0.1, 0.3); text(g, a, 130, 760 + i * 60, `500 26px ${MONO}`, DIMC, "left", al, 4); text(g, v2, 870, 760 + i * 60, `500 26px ${MONO}`, CREAM, "right", al); });
      g.save(); g.globalAlpha = k(0.9); g.setLineDash([8, 10]); g.strokeStyle = "rgba(214,178,106,0.5)"; g.beginPath(); g.moveTo(130, 1010); g.lineTo(870, 1010); g.stroke(); g.restore();
      text(g, "TOTAL", 130, 1110, `700 30px ${MONO}`, GOLD, "left", k(1.0), 5);
      text(g, money(counter(b.usd, t, 1.0, 0.7), 2), 870, 1115, fit(g, money(b.usd, 2), SERIF, 110, 560), foil(g), "right", k(1.0));
      // barcode from the transaction hash
      const tx: string = b.tx ?? "";
      let x = 250;
      for (const ch of tx.slice(2, 60)) { const w = 2 + (parseInt(ch, 16) % 4) * 2; g.fillStyle = `rgba(236,230,218,${0.8 * k(1.2)})`; g.fillRect(x, 1180, w, 70); x += w + 3; if (x > 760) break; }
      break;
    }
    case "pod": {
      const i: number = f.arg;
      const tt = m.topTokens.tokens[i];
      base(g, f.n, `TOP TOKEN #${i + 1}`, snap);
      if (!tt) break;
      text(g, String(i + 1), FW / 2, 300, `150px ${SERIF}`, foil(g), "center", k(0.05));
      coin(g, snap, tt.token, FW / 2, 600, 380, k(0.15, 0.6));
      text(g, `$${sym(snap, tt.token)}`, FW / 2, 1000, fit(g, `$${sym(snap, tt.token)}`, SERIF, 110, 820), foil(g), "center", k(0.35));
      text(g, money(counter(tt.usd, t, 0.4, 0.9)), FW / 2, 1120, `84px ${SERIF}`, CREAM, "center", k(0.4));
      text(g, `${tt.trades} TRADES · VOLUME`, FW / 2, 1190, `500 26px ${MONO}`, DIMC, "center", k(0.5), 4);
      break;
    }
    case "fan0": {
      const c = m.collection, hr = m.holderRewards;
      base(g, f.n, "YOUR COLLECTION", snap);
      text(g, String(Math.round(counter(c.count, t, 0.1, 0.8))), FW / 2, 640, `360px ${SERIF}`, foil(g));
      text(g, c.count === 1 ? "token in your bag" : "tokens in your bag", FW / 2, 760, `64px ${ITALIC}`, CREAM, "center", k(0.3));
      if (hr?.status === "ok") {
        text(g, `+${money(hr.totalUsd, 2)}`, FW / 2, 1000, `110px ${SERIF}`, foil(g), "center", k(0.7));
        text(g, `HOLDER REWARDS · ${hr.tokens} TOKENS PAID YOU`, FW / 2, 1075, `500 24px ${MONO}`, DIMC, "center", k(0.8), 3);
      }
      text(g, `held at ${new Date(c.snapshot).toUTCString().slice(5, 16)}`, FW / 2, 1200, `36px ${ITALIC}`, DIMC, "center", k(0.9));
      break;
    }
    case "fanCard": {
      const addr: string = f.arg;
      base(g, 0, "", snap);
      coin(g, snap, addr, FW / 2, 640, 520, 1);
      text(g, `$${sym(snap, addr)}`, FW / 2, 1110, fit(g, `$${sym(snap, addr)}`, SERIF, 130, 820), foil(g));
      text(g, "HELD", FW / 2, 1200, `500 32px ${MONO}`, GOLD, "center", 1, 10);
      break;
    }
    case "winner": {
      const w = m.biggestWinner;
      base(g, f.n, "YOUR BIGGEST WINNER", snap);
      coin(g, snap, w.token, FW / 2, 400, 260, k(0.05, 0.6));
      text(g, `$${sym(snap, w.token)} paid you back`, FW / 2, 640, fit(g, `$${sym(snap, w.token)} paid you back`, SERIF, 84, 820), foil(g), "center", k(0.25));
      const rows: [string, number, boolean][] = [["COST", w.costUsd, false], ["PROCEEDS", w.proceedsUsd, false], ["REALIZED", w.realizedUsd, true]];
      rows.forEach(([lbl, val, big], i) => {
        const at = 0.5 + i * 0.3, y = 800 + i * 150;
        g.save(); g.globalAlpha = k(at, 0.3); g.strokeStyle = big ? GOLD : "rgba(236,230,218,0.2)"; g.lineWidth = big ? 3 : 1; g.beginPath(); g.moveTo(130, y - 70); g.lineTo(870, y - 70); g.stroke(); g.restore();
        text(g, lbl, 130, y, `600 28px ${MONO}`, big ? GOLD : DIMC, "left", k(at, 0.3), 5);
        text(g, (big ? "+" : "") + money(counter(val, t, at, 0.6), 2), 870, y + (big ? 10 : 0), `${big ? 110 : 70}px ${SERIF}`, big ? foil(g) : CREAM, "right", k(at, 0.3));
      });
      text(g, `AVERAGE COST · USD AT EXECUTION${w.basisIncomplete ? " · SOME BASIS UNKNOWN" : ""}`, FW / 2, 1230, `500 20px ${MONO}`, DIMC, "center", k(1.4), 2);
      break;
    }
    case "pnl": {
      const p = m.realizedPnl;
      base(g, f.n, "YOUR REALIZED P/L", snap);
      const neg = p.usd < 0;
      text(g, "This year you realized", FW / 2, 360, `64px ${ITALIC}`, DIMC, "center", k(0.05));
      text(g, (neg ? "−" : "+") + money(counter(Math.abs(p.usd), t, 0.2, 1.2), 2), FW / 2, 600, fit(g, (neg ? "−" : "+") + money(p.usd, 2), SERIF, 170, 860), neg ? RED : foil(g), "center", k(0.15));
      [["SOLD FOR", p.proceedsUsd], ["COST OF WHAT YOU SOLD", p.costUsd]].forEach(([l, v2], i) => {
        text(g, l as string, 130, 820 + i * 110, `500 26px ${MONO}`, DIMC, "left", k(0.7 + i * 0.15), 4);
        text(g, money(v2 as number, 2), 870, 820 + i * 110, `64px ${SERIF}`, CREAM, "right", k(0.7 + i * 0.15));
      });
      text(g, p.basisIncomplete ? "Some cost basis unknown (tokens received by transfer)." : "Average cost, USD at execution.", FW / 2, 1150, `36px ${ITALIC}`, DIMC, "center", k(1.0));
      break;
    }
    case "hold": {
      const h = m.longestHold;
      base(g, f.n, "YOUR LONGEST HOLD", snap);
      coin(g, snap, h.token, FW / 2, 380, 220, k(0.05, 0.6));
      text(g, `You held $${sym(snap, h.token)} for`, FW / 2, 600, fit(g, `You held $${sym(snap, h.token)} for`, ITALIC, 64, 820), DIMC, "center", k(0.2));
      const shown = Math.floor(counter(h.days, t, 0.3, 1.3));
      text(g, `${shown} ${shown === 1 ? "day" : "days"}`, FW / 2, 820, `200px ${SERIF}`, foil(g));
      // rail of days with week ticks, filling gold as the count runs
      const x0 = 120, x1 = 880, yR = 960, days = Math.max(1, Math.floor(h.days));
      const p = clamp(counter(1, t, 0.3, 1.3));
      g.fillStyle = "rgba(236,230,218,0.15)"; g.fillRect(x0, yR, x1 - x0, 6);
      g.fillStyle = foil(g, x0, 0, x1, 0); g.fillRect(x0, yR, (x1 - x0) * p, 6);
      for (let d = 0; d <= days; d += Math.max(1, Math.ceil(days / 60))) {
        const x = x0 + (d / days) * (x1 - x0); const wk = d % 7 === 0;
        g.fillStyle = x <= x0 + (x1 - x0) * p ? "#F4D58A" : "rgba(236,230,218,0.3)"; g.fillRect(x - 1.5, yR - (wk ? 26 : 12), 3, wk ? 26 : 12);
      }
      text(g, h.open ? "and counting." : "before you let go.", FW / 2, 1100, `64px ${ITALIC}`, CREAM, "center", k(1.5));
      text(g, `SINCE ${fmtDate(h.since, { month: "short", day: "numeric", year: "numeric" }).toUpperCase()}`, FW / 2, 1190, `500 24px ${MONO}`, DIMC, "center", k(1.6), 4);
      break;
    }
    case "launch": {
      const L = m.launches;
      const top = L.detail?.[0] ?? { token: L.tokens[0] };
      base(g, f.n, "YOU LAUNCHED", snap);
      coin(g, snap, top.token, FW / 2, 450, 340, k(0.05, 0.7));
      text(g, `$${sym(snap, top.token)}`, FW / 2, 760, fit(g, `$${sym(snap, top.token)}`, SERIF, 130, 820), foil(g), "center", k(0.3));
      const cap = top.athMarketCapUsd ?? top.marketCapUsd ?? 0;
      text(g, top.athMarketCapUsd ? "PEAK MARKET CAP" : "MARKET CAP NOW", FW / 2, 860, `500 26px ${MONO}`, DIMC, "center", k(0.5), 5);
      text(g, money(counter(cap, t, 0.55, 1.2)), FW / 2, 980, fit(g, money(cap), SERIF, 120, 820), CREAM, "center", k(0.55));
      if (top.holders != null) text(g, `${top.holders.toLocaleString("en-US")} HOLDERS NOW`, FW / 2, 1060, `500 26px ${MONO}`, GOLD, "center", k(0.9), 4);
      if (top.launchedAt) text(g, `launched ${fmtDate(top.launchedAt, { month: "long", day: "numeric", year: "numeric" })}`, FW / 2, 1160, `40px ${ITALIC}`, DIMC, "center", k(1.0));
      if (L.count > 1) text(g, `+ ${L.count - 1} more launch${L.count > 2 ? "es" : ""}`, FW / 2, 1230, `500 24px ${MONO}`, DIMC, "center", k(1.1), 3);
      break;
    }
    case "fees": {
      const fe = m.creatorFees;
      base(g, f.n, "YOUR CREATOR FEES", snap);
      text(g, "Your launches paid you", FW / 2, 340, `60px ${ITALIC}`, DIMC, "center", k(0.05));
      text(g, money(Math.round(counter(fe.totalUsd, t, 0.15, 1.3))), FW / 2, 540, fit(g, money(fe.totalUsd), SERIF, 190, 860), foil(g));
      const claimed = (fe.top ?? []).reduce((s: number, x: any) => s + (x.claimedUsd ?? 0), 0);
      const share = fe.totalUsd ? claimed / fe.totalUsd : 0;
      const s = quint((t - 0.7) / 0.8);
      g.fillStyle = "rgba(236,230,218,0.1)"; g.fillRect(130, 660, 740, 24);
      g.fillStyle = foil(g, 130, 0, 870, 0); g.fillRect(130, 660, 740 * share * s, 24);
      text(g, `${compact(claimed)} CLAIMED`, 130, 740, `500 24px ${MONO}`, GOLD, "left", s, 3);
      text(g, "SINCE LAUNCH · TODAY'S PRICE", 870, 740, `500 22px ${MONO}`, DIMC, "right", s, 2);
      const top = fe.top?.[0];
      if (top) { coin(g, snap, top.token, FW / 2, 950, 220, k(0.9, 0.6)); text(g, `top earner $${sym(snap, top.token)}`, FW / 2, 1160, `48px ${ITALIC}`, CREAM, "center", k(1.1)); }
      break;
    }
    case "rewards": {
      const hr = m.holderRewards;
      base(g, f.n, "YOUR HOLDER REWARDS", snap);
      text(g, "Holding paid you", FW / 2, 340, `60px ${ITALIC}`, DIMC, "center", k(0.05));
      text(g, "+" + money(counter(hr.totalUsd, t, 0.15, 1.2), 2), FW / 2, 540, fit(g, "+" + money(hr.totalUsd, 2), SERIF, 180, 860), foil(g));
      (hr.top ?? []).slice(0, 3).forEach((x: any, i: number) => {
        const y = 760 + i * 150, al = k(0.6 + i * 0.15, 0.4);
        coin(g, snap, x.token, 200, y, 100, al);
        text(g, `$${sym(snap, x.token)}`, 290, y + 18, fit(g, `$${sym(snap, x.token)}`, SERIF, 64, 380), CREAM, "left", al);
        text(g, money(x.usd, 2), 870, y + 18, `60px ${SERIF}`, foil(g), "right", al);
      });
      text(g, `${hr.tokens} TOKENS · VALUED AT TODAY'S PRICE`, FW / 2, 1230, `500 22px ${MONO}`, DIMC, "center", k(1.2), 3);
      break;
    }
    case "persona": {
      const [name, line] = PERSONA[snap.persona] ?? PERSONA.trader;
      base(g, 0, "", snap);
      text(g, "This year you were", FW / 2, 420, `64px ${ITALIC}`, DIMC, "center", k(0.05));
      text(g, name, FW / 2, 640, fit(g, name, ITALIC, 200, 860), foil(g), "center", k(0.2));
      text(g, line, FW / 2, 740, fit(g, line, SERIF, 46, 820), CREAM, "center", k(0.45));
      highlights(snap).forEach(([l, v2], i) => {
        const al = k(0.7 + i * 0.15, 0.4);
        text(g, v2, FW / 2, 900 + i * 120, fit(g, v2, SERIF, 84, 820), foil(g), "center", al);
        text(g, l, FW / 2, 940 + i * 120, `500 22px ${MONO}`, DIMC, "center", al, 4);
      });
      break;
    }
  }
}

export const PERSONA: Record<string, [string, string]> = {
  trader: ["the Trader", "In and out, every day the house was open."],
  launcher: ["the Builder", "You didn't just trade the house. You built in it."],
  holder: ["the Believer", "You bought in and stayed."],
  newcomer: ["the Newcomer", "Your first steps in the house."],
};

export const highlights = (snap: Snapshot): [string, string][] => {
  const m = snap.moments;
  const out: [string, string][] = [];
  if (m.launches?.status === "ok") out.push([`PEAK CAP · $${sym(snap, m.launches.detail?.[0]?.token ?? m.launches.tokens[0])}`, compact(m.launches.detail?.[0]?.athMarketCapUsd ?? m.launches.detail?.[0]?.marketCapUsd ?? 0)]);
  if (m.creatorFees?.status === "ok") out.push(["CREATOR FEES", money(m.creatorFees.totalUsd)]);
  if (m.tradingYear?.trades) out.push([`${m.tradingYear.trades} TRADES`, compact(m.volume.usd) + " volume"]);
  if (m.biggestWinner?.status === "ok") out.push([`BEST TRADE · $${sym(snap, m.biggestWinner.token)}`, "+" + money(m.biggestWinner.realizedUsd)]);
  if (m.collection?.count) out.push(["TOKENS HELD", String(m.collection.count)]);
  return out.slice(0, 3);
};

export { compact, money, sym };
