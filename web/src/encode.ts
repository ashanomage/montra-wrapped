// Montra Wrapped v4 · the export. Redraws the film frame by frame with the same scene code the viewer watched (the
// template: only this wallet's numbers, dates and logos change), encodes with the device's hardware encoder and muxes
// the soundtrack. Runs in a worker when it can, so it keeps going with the tab in the background.
import * as mb from "mediabunny";
import { registerAacEncoder } from "@mediabunny/aac-encoder";
import type { Assets, G, Snapshot } from "./draw";
import { FILM_SEC, FPS, buildScenes, filmPlan, filmView, layout, renderFrame } from "./scenes";
import { buildDuel, duelPlan, duelScenes } from "./duel";

export type EncodeIn = { snap: Snapshot; A: Assets; W: number; H: number; left: Float32Array; right: Float32Array; rate: number; duel?: { a: Snapshot; b: Snapshot } };
export type Progress = { pct: number; eta: number | null };

const yieldNow = () => new Promise<void>((r) => {
  if (typeof MessageChannel !== "undefined") { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); } else setTimeout(r, 0);
});

export async function encodeFilm(job: EncodeIn, onProgress: (p: Progress) => void, aborted: () => boolean): Promise<ArrayBuffer> {
  const { W, H } = job;
  const canvas: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d", { alpha: false }) as G;
  const bitrate = 8_000_000;
  const vOk = await mb.canEncodeVideo("avc", { width: W, height: H, bitrate });
  if (!vOk) throw new Error("This browser can't make MP4 video. Try Chrome, Edge or Safari 17+.");
  const out = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const video = new mb.CanvasSource(canvas as any, { codec: "avc", bitrate, latencyMode: "quality", keyFrameInterval: 2 } as mb.VideoEncodingConfig);
  out.addVideoTrack(video, { frameRate: FPS });
  // AAC plays everywhere (iPhone Photos, X, WhatsApp). Browsers that can't encode it natively get Mediabunny's WASM AAC
  // encoder, so a saved video never ends up silent or in a codec phones won't play.
  const aacCfg = { numberOfChannels: 2, sampleRate: job.rate, bitrate: 192000 };
  let acodec: "aac" | "opus" = "aac";
  if ((globalThis as any).__forceWasmAac || !(await mb.canEncodeAudio("aac", aacCfg).catch(() => false))) {
    registerAacEncoder();
    if (!(await mb.canEncodeAudio("aac", aacCfg).catch(() => false))) acodec = "opus";
  }
  (globalThis as any).__audioCodec = acodec;
  const audio = new mb.AudioSampleSource({ codec: acodec, bitrate: 192000 });
  out.addAudioTrack(audio);
  await out.start();

  // soundtrack first, one second at a time
  const n = job.left.length;
  for (let s = 0; s < n; s += job.rate) {
    const len = Math.min(job.rate, n - s);
    const data = new Float32Array(len * 2);
    data.set(job.left.subarray(s, s + len), 0);
    data.set(job.right.subarray(s, s + len), len);
    const sample = new mb.AudioSample({ data, format: "f32-planar", numberOfChannels: 2, sampleRate: job.rate, timestamp: s / job.rate });
    await audio.add(sample);
    sample.close();
  }
  audio.close();

  // the same template either way: a wallet's Wrapped, or a Duel between two wallets
  let snap = job.snap;
  let plan: { scenes: ReturnType<typeof buildScenes>; starts: number[] };
  if (job.duel) { const d = buildDuel(job.duel.a, job.duel.b); snap = d.merged; plan = duelPlan(duelScenes(d)); }
  else plan = filmPlan(buildScenes(job.snap));
  const { scenes, starts } = plan;
  const L = layout(W, H);
  const total = FILM_SEC * FPS;
  const t0 = performance.now();
  const pts: [number, number][] = [];
  for (let f = 0; f < total; f++) {
    if (aborted()) throw new DOMException("cancelled", "AbortError");
    const T = f / FPS;
    renderFrame(g, L, job.A, snap, scenes, filmView(starts, T), T);
    await video.add(T, 1 / FPS);
    if (f % 10 === 9) {
      const pct = (f + 1) / total;
      const now = performance.now() / 1000;
      pts.push([now, pct]);
      while (pts.length > 2 && now - pts[0][0] > 5) pts.shift();
      const rate = pts.length > 1 ? (pct - pts[0][1]) / Math.max(0.25, now - pts[0][0]) : 0;
      onProgress({ pct: pct * 0.98, eta: rate > 0 ? (1 - pct) / rate + 0.6 : null });
      await yieldNow();
    }
  }
  video.close();
  await out.finalize();
  onProgress({ pct: 1, eta: 0 });
  (globalThis as any).__exportSec = Math.round((performance.now() - t0) / 100) / 10;
  return (out.target as mb.BufferTarget).buffer as ArrayBuffer;
}
