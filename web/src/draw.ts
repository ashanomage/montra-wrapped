// Montra Wrapped v4 · drawing kit. Plain Canvas 2D, no DOM: the same code draws the live film on the page and the
// export frames in a worker, so the saved video is exactly what was watched.
/* eslint-disable @typescript-eslint/no-explicit-any */
export type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Img = CanvasImageSource & { width: number; height: number };
export type Assets = { valley: Img | null; logos: Map<string, Img | null> };
export type Snapshot = any;

export const BG = "#050505";
export const GOLD = "#D6B26A";
export const GOLD_HI = "#F4D58A";
export const GOLD_DEEP = "#8E6A2A";
export const CREAM = "#ECE6DA";
export const ICE = "#F2F2F2";
export const INK = "#16130F";
export const TEAL = "#1B3A36";
export const RED = "#E5483A";
export const DIM = "rgba(242,242,242,0.62)";
export const FAINT = "rgba(242,242,242,0.38)";
export const SERIF = '"Instrument Serif", Georgia, serif';
export const ITALIC = '"Instrument Serif Italic", Georgia, serif';
export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const SANS = '"Inter", system-ui, sans-serif';

export const MARK_D = "M259.159 89.329L354.471 0.00139487L449.783 0.00490694V157.868L304.024 157.866L449.783 273.104V341.64H331.06L259.159 217.222V341.64H190.623V217.222L118.726 341.604L0.00271331 341.64V273.104L145.755 157.866H0L0.00271331 0.00212551L95.3128 0L190.623 89.329V0.0181332H259.159V89.329Z";
let MARK: Path2D | null = null;
export const markPath = () => (MARK ??= new Path2D(MARK_D));

// ------------------------------------------------------------------ time

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const quint = (x: number) => 1 - (1 - clamp(x)) ** 5;
export const cubic = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const inOut = (x: number) => { const k = clamp(x); return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; };
export const easeIn = (x: number) => clamp(x) ** 3;
/** Critically damped spring from 0 to 1 starting at `at` (no overshoot: Montra things settle, never bounce). */
export const settle = (t: number, at: number, w = 9) => { const x = t - at; return x <= 0 ? 0 : 1 - (1 + w * x) * Math.exp(-w * x); };
export const fade = (t: number, at: number, d = 0.35) => cubic((t - at) / d);
export const seeded = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------ formatting

export const money = (v: number, d = 0) => "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const compact = (v: number) => (Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e4 ? `$${(v / 1e3).toFixed(1)}K` : money(v));
export const sym = (snap: Snapshot, a?: string) => (a ? snap.tokens?.[a]?.symbol ?? "?" : "?");
export const fmtDate = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });

// ------------------------------------------------------------------ type

export type TextOpts = { align?: CanvasTextAlign; alpha?: number; track?: number; baseline?: CanvasTextBaseline };
export const font = (size: number, fam: string, weight = 400) => `${weight} ${Math.round(size)}px ${fam}`;

export const txt = (g: G, s: string, x: number, y: number, f: string, fill: string | CanvasGradient, o: TextOpts = {}) => {
  if ((o.alpha ?? 1) <= 0) return;
  g.save();
  g.globalAlpha *= o.alpha ?? 1;
  g.font = f;
  g.fillStyle = fill;
  g.textAlign = o.align ?? "left";
  g.textBaseline = o.baseline ?? "alphabetic";
  if (o.track) (g as any).letterSpacing = `${o.track}px`;
  g.fillText(s, x, y);
  g.restore();
};

export const width = (g: G, s: string, f: string, track = 0) => { g.save(); g.font = f; if (track) (g as any).letterSpacing = `${track}px`; const w = g.measureText(s).width; g.restore(); return w; };

/** Largest size (up to `size`) at which `s` fits `maxW`. */
export const fitSize = (g: G, s: string, fam: string, size: number, maxW: number, weight = 400) => {
  g.save();
  g.font = font(size, fam, weight);
  const w = g.measureText(s).width;
  g.restore();
  return w > maxW ? Math.max(12, size * (maxW / w)) : size;
};

/** A line that rises out of a mask (the headline move). `k` is 0..1. */
export const rise = (g: G, s: string, x: number, y: number, size: number, fam: string, fill: string | CanvasGradient, k: number, o: TextOpts = {}) => {
  if (k <= 0) return;
  g.save();
  g.beginPath();
  g.rect(-1e5, y - size * 1.05, 2e5, size * 1.3);
  g.clip();
  txt(g, s, x, y + (1 - k) * size * 1.15, font(size, fam), fill, o);
  g.restore();
};

/** Mixed runs on one line: [text, family, color][]; returns the drawn width. */
export const runs = (g: G, parts: [string, string, string | CanvasGradient][], x: number, y: number, size: number, align: "left" | "center" = "left", alpha = 1) => {
  const ws = parts.map(([s, f]) => width(g, s, font(size, f)));
  const total = ws.reduce((a, b) => a + b, 0);
  let cx = align === "center" ? x - total / 2 : x;
  parts.forEach(([s, f, c], i) => { txt(g, s, cx, y, font(size, f), c, { alpha }); cx += ws[i]; });
  return total;
};

// ------------------------------------------------------------------ materials

export const foil = (g: G, x0: number, y0: number, x1: number, y1: number, shift = 0) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const s = ((shift % 1) + 1) % 1;
  const stops: [number, string][] = [[0, "#96703A"], [0.28, "#F8E2A6"], [0.5, "#C99B4C"], [0.72, "#FCE7AE"], [1, "#8C6A32"]];
  stops.forEach(([p, c]) => gr.addColorStop(clamp(p * 0.8 + s * 0.2), c));
  return gr;
};

export const rrect = (g: G, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  const rr = Math.min(r, w / 2, h / 2);
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
};

/** The Montra mark, `w` wide, centred on (cx, cy). */
export const mark = (g: G, cx: number, cy: number, w: number, fill: string | CanvasGradient, alpha = 1) => {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  const s = w / 450;
  g.translate(cx - (450 * s) / 2, cy - (342 * s) / 2);
  g.scale(s, s);
  g.fillStyle = fill;
  g.fill(markPath());
  g.restore();
};

/** A token as a minted coin: foil rim with reeding, the real logo (or a monogram), optional spin about the vertical axis. */
export const coin = (g: G, A: Assets, snap: Snapshot, addr: string | undefined, cx: number, cy: number, r: number, spin = 0, alpha = 1) => {
  if (alpha <= 0 || r <= 0) return;
  g.save();
  g.globalAlpha *= clamp(alpha);
  const c = Math.cos(spin), s = Math.sin(spin);
  const sx = Math.max(0.02, Math.abs(c));
  // the edge: stacked rims give the coin its thickness while it turns
  const th = r * 0.13 * s;
  if (Math.abs(th) > 0.5) {
    const n = Math.ceil(Math.abs(th) / 1.5);
    for (let i = n; i >= 0; i--) {
      g.beginPath();
      g.ellipse(cx + (th * i) / n, cy, r * sx, r, 0, 0, Math.PI * 2);
      g.fillStyle = i % 3 === 0 ? GOLD_DEEP : "#7a5a22";
      g.fill();
    }
  }
  g.translate(cx, cy);
  g.scale(sx, 1);
  // drop shadow (offset disc, no blur)
  g.beginPath(); g.arc(r * 0.05, r * 0.09, r, 0, Math.PI * 2); g.fillStyle = "rgba(0,0,0,0.35)"; g.fill();
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = foil(g, -r, -r, r, r, spin * 0.15); g.fill();
  // reeded edge
  g.strokeStyle = "rgba(90,64,24,0.55)";
  g.lineWidth = Math.max(1, r * 0.012);
  for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  g.beginPath(); g.arc(0, 0, r * 0.88, 0, Math.PI * 2); g.fillStyle = "#0b0a09"; g.fill();
  const ir = r * 0.84;
  if (c >= 0) {
    g.save();
    g.beginPath(); g.arc(0, 0, ir, 0, Math.PI * 2); g.clip();
    const im = addr ? A.logos.get(addr) : null;
    if (im) g.drawImage(im, -ir, -ir, ir * 2, ir * 2);
    else {
      const gr = g.createRadialGradient(-ir * 0.3, -ir * 0.3, 0, 0, 0, ir);
      gr.addColorStop(0, "#2f5a53"); gr.addColorStop(1, "#13302c");
      g.fillStyle = gr; g.fillRect(-ir, -ir, ir * 2, ir * 2);
      const m = sym(snap, addr).replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
      txt(g, m, 0, ir * 0.3, font(ir * 0.86, SERIF), CREAM, { align: "center" });
    }
    // glass sheen across the face
    const sh = g.createLinearGradient(-ir, -ir, ir, ir);
    sh.addColorStop(0, "rgba(255,255,255,0.16)"); sh.addColorStop(0.35, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,0.18)");
    g.fillStyle = sh; g.fillRect(-ir, -ir, ir * 2, ir * 2);
    g.restore();
  } else {
    // the reverse: struck gold with the Montra mark
    g.beginPath(); g.arc(0, 0, ir, 0, Math.PI * 2); g.fillStyle = foil(g, ir, -ir, -ir, ir); g.fill();
    mark(g, 0, 0, ir * 1.1, "rgba(90,64,24,0.75)");
  }
  g.restore();
};

/** Text that will be filled with moving foil (used for the one gold word on a screen). */
export const foilText = (g: G, s: string, x: number, y: number, size: number, fam: string, t: number, o: TextOpts = {}) => {
  const w = width(g, s, font(size, fam), o.track);
  const x0 = o.align === "center" ? x - w / 2 : o.align === "right" ? x - w : x;
  txt(g, s, x, y, font(size, fam), foil(g, x0 - w * 0.2, y - size, x0 + w * 1.2, y, t * 0.08), o);
};
