// Montra Wrapped v4 · sound. Story: the score loop under the tap-through, each scene's effects as it opens. Film: the
// 30 s score with every scene's effects mixed at their times into one track (one file plays reliably on phones and goes
// into the MP4 as is).
import { FILM_SEC, type Scene } from "./scenes";

export const asset = (p: string) => new URL(`assets/${p}?v=${(globalThis as any).__BUILD ?? "v4"}`, document.baseURI).href;
const WHOOSH = 0.16;
// 0.1 s of silence (WAV), for the iPhone unmute loop
const SILENCE = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA";
const names = (scenes: Scene[]) => [...new Set(["pre-whoosh", ...scenes.flatMap((s) => s.sfx.map((h) => h[1]))])];

const decoded = new Map<string, Promise<AudioBuffer>>();
const load = (ctx: BaseAudioContext, url: string) => {
  let p = decoded.get(url);
  if (!p) { p = fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)); decoded.set(url, p); }
  return p;
};

/** Live sound. Create it inside the Unwrap tap so phones allow audio. */
export class StorySound {
  ctx: AudioContext;
  bus: GainNode;
  bed: AudioBufferSourceNode | null = null;
  bufs = new Map<string, AudioBuffer>();
  muted = false;
  playing: AudioBufferSourceNode[] = [];
  private unmute: HTMLAudioElement | null = null;
  constructor() {
    // iPhone: Web Audio follows the ring/silent switch unless the page says it is playback (like a music app)
    try { const as = (navigator as any).audioSession; if (as) as.type = "playback"; } catch { /* older Safari */ }
    this.ctx = new AudioContext();
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0.9;
    this.bus.connect(this.ctx.destination);
    this.ctx.resume().catch(() => {});
    // iOS: a silent buffer started inside the gesture unlocks output for good
    try { const b = this.ctx.createBuffer(1, 1, 22050); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(); } catch { /* */ }
    // older iPhones: a silent <audio> loop started in the tap moves the whole page to the playback category
    if (!(navigator as any).audioSession && /iPad|iPhone|iPod/.test(navigator.userAgent)) {
      try { const a = new Audio(SILENCE); a.loop = true; (a as any).playsInline = true; a.volume = 0.01; a.play().catch(() => {}); this.unmute = a; } catch { /* */ }
    }
    // phones suspend or interrupt audio (full screen, a call, switching apps): wake it on the next touch or return
    const wake = () => this.wake();
    addEventListener("pointerdown", wake, true);
    addEventListener("touchend", wake, true);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
  }
  wake() {
    const st = this.ctx.state as string;
    if (st !== "running" && st !== "closed") this.ctx.resume().catch(() => {});
    if (this.unmute?.paused) this.unmute.play().catch(() => {});
  }
  async preload(scenes: Scene[]) {
    await Promise.all([...names(scenes).map((n) => load(this.ctx, asset(`audio/sfx/${n}.mp3`)).then((b) => this.bufs.set(n, b)).catch(() => {})),
      load(this.ctx, asset("audio/vault/loop.mp3")).then((b) => this.bufs.set("_loop", b)).catch(() => {})]);
  }
  private play(name: string, at: number, gain: number) {
    const b = this.bufs.get(name);
    if (!b) return;
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(g).connect(this.bus);
    s.start(this.ctx.currentTime + Math.max(0, at));
    this.playing.push(s);
    s.onended = () => { this.playing = this.playing.filter((x) => x !== s); };
  }
  startBed() {
    const b = this.bufs.get("_loop");
    this.wake();
    if (!b || this.bed) return;
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0.5;
    s.connect(g).connect(this.bus);
    s.start();
    this.bed = s;
  }
  scene(s: Scene, withWhoosh: boolean) {
    if (withWhoosh) this.play("pre-whoosh", 0, WHOOSH);
    for (const [at, name, gain] of s.sfx) this.play(name, at, gain);
  }
  hush() { this.playing.forEach((s) => { try { s.stop(); } catch { /* */ } }); this.playing = []; }
  mute(m: boolean) { this.muted = m; this.bus.gain.value = m ? 0 : 0.9; }
  stopBed() { try { this.bed?.stop(); } catch { /* */ } this.bed = null; }
}

export type Mix = { url: string; left: Float32Array; right: Float32Array; rate: number };

/** The film soundtrack for this wallet: score + every scene's effects, mastered. */
export async function filmMix(scenes: Scene[], starts: number[]): Promise<Mix> {
  const SR = 48000;
  const ctx = new OfflineAudioContext(2, SR * FILM_SEC, SR);
  const master = ctx.createGain(); master.gain.value = 1.2;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(ctx.destination);
  const play = (b: AudioBuffer, at: number, gain: number) => { const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = gain; s.connect(g).connect(master); s.start(Math.max(0, at)); };
  const jobs: Promise<void>[] = [load(ctx, asset("audio/vault/score30.mp3")).then((b) => play(b, 0, 0.85))];
  scenes.forEach((sc, i) => {
    const end = starts[i + 1] ?? FILM_SEC;
    if (i > 0) jobs.push(load(ctx, asset("audio/sfx/pre-whoosh.mp3")).then((b) => play(b, starts[i] - 0.05, WHOOSH)).catch(() => {}));
    for (const [at, name, gain] of sc.sfx) if (starts[i] + at < end) jobs.push(load(ctx, asset(`audio/sfx/${name}.mp3`)).then((b) => play(b, starts[i] + at, gain)).catch(() => {}));
  });
  await Promise.all(jobs);
  const buf = await ctx.startRendering();
  const left = buf.getChannelData(0).slice(), right = buf.getChannelData(1).slice();
  return { url: URL.createObjectURL(wav(buf)), left, right, rate: SR };
}

const wav = (buf: AudioBuffer): Blob => {
  const ch = [buf.getChannelData(0), buf.getChannelData(1)];
  const n = buf.length;
  const out = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); out.setUint32(4, 36 + n * 4, true); str(8, "WAVE"); str(12, "fmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, buf.sampleRate, true);
  out.setUint32(28, buf.sampleRate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, "data"); out.setUint32(40, n * 4, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) { const v = Math.max(-1, Math.min(1, ch[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([out], { type: "audio/wav" });
};
