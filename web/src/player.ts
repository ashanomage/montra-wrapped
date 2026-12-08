// Montra Wrapped v4 · live player. Draws the film on a full-screen canvas at the window's own shape (9:16 on a phone,
// 16:9 on a desktop, anything between), so nothing is letterboxed. Story mode: tap to go on (auto after a few seconds),
// each change opens with a gold seam. Film mode: the fixed 30 s cut, clocked by the soundtrack.
import type { Assets, G, Snapshot } from "./draw";
import { FILM_SEC, type Scene, TR, type View, filmView, layout, renderFrame } from "./scenes";

export const AUTO = 7; // seconds a scene stays before moving on by itself

export class LivePlayer {
  g: G;
  raf = 0;
  mode: "story" | "film" = "story";
  // story state
  i = 0;
  start = 0; // clock time scene i began (its intro starts here)
  trans: { from: number; fromStart: number; to: number; at: number; kind: number } | null = null;
  paused = false;
  pausedAt = 0;
  base = performance.now() / 1000;
  // film state
  starts: number[] = [];
  filmScenes: Scene[] = [];
  filmClock: (() => number) | null = null;
  onScene: (i: number) => void = () => {};
  onProgress: (k: number) => void = () => {};
  onEnd: () => void = () => {};
  private ended = false;
  private W = 0;
  private H = 0;

  constructor(public canvas: HTMLCanvasElement, public A: Assets, public snap: Snapshot, public scenes: Scene[]) {
    this.g = canvas.getContext("2d", { alpha: false })!;
  }

  private now() { return performance.now() / 1000; }
  private clock() { return (this.paused ? this.pausedAt : this.now()) - this.base; }

  private fit() {
    const r = this.canvas.getBoundingClientRect();
    // device pixels, capped so phones stay smooth (about 2.4 MP)
    let dpr = Math.min(2, devicePixelRatio || 1);
    const cap = 2.4e6;
    if (r.width * r.height * dpr * dpr > cap) dpr = Math.sqrt(cap / (r.width * r.height));
    const W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
    if (W !== this.W || H !== this.H) { this.canvas.width = this.W = W; this.canvas.height = this.H = H; }
  }

  playStory(from = 0) {
    this.mode = "story";
    this.ended = false;
    this.i = from;
    this.start = this.clock();
    this.trans = null;
    this.onScene(from);
    this.loop();
  }

  playFilm(starts: number[], scenes: Scene[], clock: () => number) {
    this.mode = "film";
    this.ended = false;
    this.starts = starts;
    this.filmScenes = scenes;
    this.filmClock = clock;
    this.loop();
  }

  private go(to: number) {
    const now = this.clock();
    if (this.trans) { this.i = this.trans.to; this.start = this.trans.at; this.trans = null; }
    if (to < 0 || to >= this.scenes.length || to === this.i) return;
    this.trans = { from: this.i, fromStart: this.start, to, at: now, kind: to > this.i ? this.i % 2 : 1 };
    this.onScene(to);
  }
  next() {
    if (this.mode !== "story") return;
    const cur = this.trans ? this.trans.to : this.i;
    if (cur >= this.scenes.length - 1) { this.finish(); return; }
    this.go(cur + 1);
  }
  prev() {
    if (this.mode !== "story") return;
    const cur = this.trans ? this.trans.to : this.i;
    if (cur > 0) this.go(cur - 1);
  }
  pause(p: boolean) {
    if (p === this.paused) return;
    if (p) { this.pausedAt = this.now(); this.paused = true; }
    else { this.base += this.now() - this.pausedAt; this.paused = false; }
  }
  private finish() { if (this.ended) return; this.ended = true; this.onEnd(); }

  private frame = () => {
    this.raf = requestAnimationFrame(this.frame);
    this.fit();
    const L = layout(this.W, this.H);
    if (this.mode === "film" && this.filmClock) {
      const T = Math.max(0, this.filmClock());
      if (T >= FILM_SEC) { this.finish(); return; }
      renderFrame(this.g, L, this.A, this.snap, this.filmScenes, filmView(this.starts, T), T, true);
      this.onProgress(T / FILM_SEC);
      return;
    }
    const now = this.clock();
    let v: View;
    if (this.trans) {
      const p = (now - this.trans.at) / TR;
      if (p >= 1) { this.i = this.trans.to; this.start = this.trans.at; this.trans = null; v = { i: this.i, t: now - this.start }; }
      else v = { i: this.trans.from, t: now - this.trans.fromStart, j: this.trans.to, tj: now - this.trans.at, p, kind: this.trans.kind };
    } else v = { i: this.i, t: now - this.start };
    renderFrame(this.g, L, this.A, this.snap, this.scenes, v, now, true);
    const local = this.trans ? 0 : now - this.start;
    this.onProgress(Math.min(1, local / AUTO));
    if (!this.trans && !this.paused && local >= AUTO) this.next();
  };

  private loop() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.frame); }
  stop() { cancelAnimationFrame(this.raf); }
}
