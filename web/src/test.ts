// Dev check: renders scene stills. ?s=sample-trader&w=1080&h=1920&scene=debut&t=2  (scene=all: a sheet of every scene)
import type { Assets } from "./draw";
import { buildScenes, layout, renderFrame } from "./scenes";

const q = new URLSearchParams(location.search);
const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

(async () => {
  await document.fonts.ready;
  await Promise.all(['"Instrument Serif"', '"Instrument Serif Italic"', '"JetBrains Mono"', '"Inter"'].map((f) => document.fonts.load(`40px ${f}`)));
  const snap = q.get("wallet") ? await (await import("../../web/src/snapshot")).buildSnapshot(q.get("wallet")!, 2026) : await (await fetch(`assets/samples/${q.get("s") ?? "sample-trader"}.json`)).json();
  (window as any).__snap = snap;
  const logos = new Map();
  await Promise.all(Object.entries(snap.tokens).map(async ([a, t]: [string, any]) => logos.set(a, t.logoAsset ? await loadImg(`assets/logos/${t.logoAsset}`) : t.logo ? await loadImg(t.logo) : null)));
  const A: Assets = { valley: await loadImg("assets/valley.jpg"), logos };
  const W = +(q.get("w") ?? 1080), H = +(q.get("h") ?? 1920);
  const scenes = buildScenes(snap);
  const T = +(q.get("t") ?? 2.2);
  const which = q.get("scene") ?? "all";
  if (q.get("export") || q.get("duelw")) return;
  const list = which === "all" ? scenes.map((_, i) => i) : [scenes.findIndex((s) => s.id === which)];
  const tp = q.get("tp"); // transition preview: tp=0.5 renders scene i → i+1 at that progress
  for (const i of list) {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    c.style.width = which === "all" ? `${W > H ? 480 : 270}px` : `${W / 2}px`;
    c.title = scenes[i].id;
    const g = c.getContext("2d")!;
    const L = layout(W, H);
    if (tp != null && i + 1 < scenes.length) renderFrame(g, L, A, snap, scenes, { i, t: T, j: i + 1, tj: +tp * 0.55, p: +tp, kind: i % 2 }, T);
    else renderFrame(g, L, A, snap, scenes, { i, t: T }, T);
    document.body.appendChild(c);
  }
  (window as any).__done = true;
})();

// ?export=16:9|9:16 — full export of the sample, for checking files (window.__blob when done)
import { filmMix } from "./audio";
import { exportVideo } from "./exporter";
import { filmPlan } from "./scenes";
if (q.get("export")) (async () => {
  await document.fonts.ready;
  await Promise.all(['"Instrument Serif"', '"Instrument Serif Italic"', '"JetBrains Mono"', '"Inter"'].map((f) => document.fonts.load(`40px ${f}`)));
  const snap = await (await fetch(`assets/samples/${q.get("s") ?? "sample-trader"}.json`)).json();
  const logos = new Map();
  await Promise.all(Object.entries(snap.tokens).map(async ([a, t]: [string, any]) => logos.set(a, t.logoAsset ? await loadImg(`assets/logos/${t.logoAsset}`) : null)));
  const A: Assets = { valley: await loadImg("assets/valley.jpg"), logos };
  const { scenes, starts } = filmPlan(buildScenes(snap));
  const mix = await filmMix(scenes, starts);
  const t0 = performance.now();
  let blob: Blob;
  if (q.get("wasmaac")) {
    (globalThis as any).__forceWasmAac = true;
    const { encodeFilm } = await import("./encode");
    const [W, H] = q.get("export") === "16:9" ? [1920, 1080] : [1080, 1920];
    blob = new Blob([await encodeFilm({ snap, A, W, H, left: mix.left, right: mix.right, rate: mix.rate }, () => {}, () => false)], { type: "video/mp4" });
  } else blob = await exportVideo(snap, A, q.get("export") as any, mix, (p) => { (window as any).__pct = p.pct; }, new AbortController().signal);
  (window as any).__sec = (performance.now() - t0) / 1000;
  (window as any).__blob = blob;
})().catch((e) => { (window as any).__err = String(e); });

// ?duelw=0xA,0xB  [&card=1]  [&w=&h=&t=]: duel stills (live snapshots)
import { buildDuel, drawDuelCard, duelPlan, duelScenes } from "./duel";
if (q.get("duelw")) (async () => {
  await document.fonts.ready;
  await Promise.all(['"Instrument Serif"', '"Instrument Serif Italic"', '"JetBrains Mono"', '"Inter"'].map((f) => document.fonts.load(`40px ${f}`)));
  const { buildSnapshot } = await import("../../web/src/snapshot");
  const [wa, wb] = q.get("duelw")!.split(",");
  const [sa, sb] = await Promise.all([buildSnapshot(wa, 2026), buildSnapshot(wb, 2026)]);
  const d = buildDuel(sa, sb);
  (window as any).__duel = d;
  const logos = new Map();
  await Promise.all(Object.entries(d.merged.tokens).map(async ([a, t]: [string, any]) => logos.set(a, t.logo ? await loadImg(t.logo) : null)));
  const A: Assets = { valley: await loadImg("assets/valley.jpg"), logos };
  if (q.get("card")) {
    const c = document.createElement("canvas"); c.width = 1600; c.height = 900; c.title = "card"; c.style.width = "800px";
    drawDuelCard(c.getContext("2d")!, A, d); document.body.appendChild(c);
  } else {
    const W = +(q.get("w") ?? 1080), H = +(q.get("h") ?? 1920), T = +(q.get("t") ?? 2.4);
    const scenes = duelPlan(duelScenes(d)).scenes;
    scenes.forEach((sc, i) => {
      const c = document.createElement("canvas"); c.width = W; c.height = H; c.title = sc.id; c.style.width = `${W > H ? 480 : 270}px`;
      renderFrame(c.getContext("2d")!, layout(W, H), A, d.merged, scenes, { i, t: sc.id === "faceoff" ? Math.max(T, 2.2) : sc.id === "verdict" ? Math.max(T, 3.2) : T }, T);
      document.body.appendChild(c);
    });
  }
  (window as any).__done = true;
})().catch((e) => { console.error(e); (window as any).__done = true; });
