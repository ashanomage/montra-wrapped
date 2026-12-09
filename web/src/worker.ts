// Montra Wrapped v4 · export worker: draws and encodes the film off the main thread (keeps going in a background tab).
import type { Assets } from "./draw";
import { encodeFilm } from "./encode";

type Msg = { duel?: { a: any; b: any }; snap: any; valley: ImageBitmap | null; logos: [string, ImageBitmap | null][]; fonts: [string, ArrayBuffer][]; W: number; H: number; left: Float32Array; right: Float32Array; rate: number };
let cancelled = false;

self.onmessage = async (e: MessageEvent) => {
  if (e.data === "cancel") { cancelled = true; return; }
  const m = e.data as Msg;
  try {
    const fs = (self as any).fonts as FontFaceSet | undefined;
    if (!fs || typeof OffscreenCanvas === "undefined" || !new OffscreenCanvas(2, 2).getContext("2d")) { postMessage({ type: "unsupported" }); return; }
    for (const [fam, buf] of m.fonts) { const f = new FontFace(fam, buf); await f.load(); fs.add(f); }
    const A: Assets = { valley: m.valley, logos: new Map(m.logos) };
    const buf = await encodeFilm({ snap: m.snap, A, W: m.W, H: m.H, left: m.left, right: m.right, rate: m.rate, duel: m.duel }, (p) => postMessage({ type: "progress", ...p }), () => cancelled);
    postMessage({ type: "done", buf, sec: (self as any).__exportSec }, { transfer: [buf] });
  } catch (err) {
    postMessage({ type: (err as Error).name === "AbortError" ? "cancelled" : "error", message: (err as Error).message });
  }
};
