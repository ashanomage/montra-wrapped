// Montra Wrapped v4 · export front: hands the job to the worker (or does it here if the browser can't), reports progress.
import type { Assets } from "./draw";
import type { Mix } from "./audio";
import { type Progress, encodeFilm } from "./encode";

export type Aspect = "9:16" | "16:9";
export const SIZE: Record<Aspect, [number, number]> = { "9:16": [1080, 1920], "16:9": [1920, 1080] };
const FONTS: [string, string][] = [["Instrument Serif", "InstrumentSerif-Regular.ttf"], ["Instrument Serif Italic", "InstrumentSerif-Italic.ttf"], ["JetBrains Mono", "JetBrainsMono.ttf"], ["Inter", "Inter.ttf"]];
let fontBufs: Promise<[string, ArrayBuffer][]> | null = null;

export async function exportVideo(snap: any, A: Assets, aspect: Aspect, mix: Mix, onProgress: (p: Progress) => void, signal: AbortSignal, duel?: { a: any; b: any }): Promise<Blob> {
  const [W, H] = SIZE[aspect];
  const viaWorker = async (): Promise<Blob | null> => {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") return null;
    fontBufs ??= Promise.all(FONTS.map(async ([f, file]) => [f, await (await fetch(new URL(`assets/fonts/${file}`, document.baseURI))).arrayBuffer()] as [string, ArrayBuffer]));
    const fonts = (await fontBufs).map(([f, b]) => [f, b.slice(0)] as [string, ArrayBuffer]);
    const bmp = async (im: any) => (im ? createImageBitmap(im).catch(() => null) : null);
    const valley = await bmp(A.valley);
    const logos = await Promise.all([...A.logos].map(async ([a, im]) => [a, await bmp(im)] as [string, ImageBitmap | null]));
    const w = new Worker(new URL("worker.js", document.baseURI), { type: "module" });
    return new Promise<Blob | null>((resolve, reject) => {
      const stop = () => { w.postMessage("cancel"); };
      signal.addEventListener("abort", stop);
      w.onmessage = (e) => {
        const d = e.data;
        if (d.type === "progress") onProgress({ pct: d.pct, eta: d.eta });
        else if (d.type === "done") { (window as any).__exportSec = d.sec; w.terminate(); resolve(new Blob([d.buf], { type: "video/mp4" })); }
        else if (d.type === "unsupported") { w.terminate(); resolve(null); }
        else if (d.type === "cancelled") { w.terminate(); reject(new DOMException("cancelled", "AbortError")); }
        else { console.warn("worker export failed, retrying on the page:", d.message); w.terminate(); resolve(null); }
      };
      w.onerror = () => { w.terminate(); resolve(null); };
      const left = mix.left.slice(), right = mix.right.slice();
      const transfer: Transferable[] = [left.buffer, right.buffer, ...fonts.map((f) => f[1]), ...(valley ? [valley] : []), ...logos.flatMap(([, b]) => (b ? [b] : []))];
      w.postMessage({ snap, duel, valley, logos, fonts, W, H, left, right, rate: mix.rate }, transfer);
    });
  };
  const viaWorkerResult = await viaWorker().catch((e) => { if ((e as Error).name === "AbortError") throw e; return null; });
  if (viaWorkerResult) return viaWorkerResult;
  (window as any).__exportPath = "main";
  const buf = await encodeFilm({ snap, A, W, H, left: mix.left, right: mix.right, rate: mix.rate, duel }, onProgress, () => signal.aborted);
  return new Blob([buf], { type: "video/mp4" });
}
