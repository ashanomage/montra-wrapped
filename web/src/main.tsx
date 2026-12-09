// Montra Wrapped v4. Paste a wallet → the page dissolves into gold dust and the year takes the whole screen → tap
// through it like a story (9:16 on a phone, 16:9 on a desktop, full bleed) → the 30 s film plays full screen → Your
// Wrapped: pick 9:16 or 16:9, save the video (auto-download), save the card, post on X.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import { type Snapshot, buildSnapshot, isAddress } from "./snapshot";
import { type Mix, StorySound, asset, filmMix } from "./audio";
import { type Assets, compact, money, sym } from "./draw";
import { type Aspect, SIZE, exportVideo } from "./exporter";
import { LivePlayer } from "./player";
import { FILM_SEC, PERSONA, type Scene, buildScenes, filmPlan, layout, renderFrame } from "./scenes";
import { takeover } from "./takeover";
import { type Duel, buildDuel, duelCardBlob, duelPlan, duelScenes, drawDuelCard } from "./duel";
import "./style.css";

const BUILD = "v4-1";
(globalThis as any).__BUILD = BUILD;
const SAMPLES = [
  { label: "a trader", wallet: "0x80bffee5c265061934b16fdfb1638d8d232061da" },
  { label: "a launcher", wallet: "0x2c21fd672225925fa9d12351de512b9415568d74" },
  { label: "a holder", wallet: "0xc028a98477319006bd0eab0d436893310eab65cb" },
];
const MARK = "M259.159 89.329L354.471 0.00139487L449.783 0.00490694V157.868L304.024 157.866L449.783 273.104V341.64H331.06L259.159 217.222V341.64H190.623V217.222L118.726 341.604L0.00271331 341.64V273.104L145.755 157.866H0L0.00271331 0.00212551L95.3128 0L190.623 89.329V0.0181332H259.159V89.329Z";
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const touch = () => matchMedia("(pointer: coarse)").matches;
const deviceAspect = (): Aspect => (innerWidth >= innerHeight ? "16:9" : "9:16");

type Loaded = { snap: Snapshot; A: Assets; scenes: Scene[]; film: { scenes: Scene[]; starts: number[] }; mix: Mix; sound: StorySound; duel?: Duel };
type Phase = { kind: "landing" } | { kind: "loading"; label: string; pct: number } | ({ kind: "story" } & Loaded) | ({ kind: "film" } & Loaded) | ({ kind: "done" } & Loaded) | { kind: "error"; message: string };

const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

/** Logos come from Montra's API; fetched as blobs so the canvas stays clean (exportable), monogram if one fails. */
const loadLogos = async (snap: Snapshot) => {
  const logos = new Map<string, HTMLImageElement | null>();
  await Promise.all(Object.entries(snap.tokens ?? {}).map(async ([a, t]: [string, any]) => {
    let im: HTMLImageElement | null = null;
    if (t.logo) {
      try {
        const r = await fetch(t.logo, { mode: "cors" });
        const b = await r.blob();
        if (r.ok && b.type.startsWith("image/")) im = await loadImg(URL.createObjectURL(b));
      } catch { /* monogram */ }
    }
    logos.set(a, im);
  }));
  return logos;
};

const fontsReady = () => Promise.all(['"Instrument Serif"', '"Instrument Serif Italic"', '"JetBrains Mono"', '"Inter"'].map((f) => document.fonts.load(`40px ${f}`))).then(() => document.fonts.ready);

const download = (blob: Blob, name: string) => {
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10 * 60000);
};
const save = async (blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> => {
  const file = new File([blob], name, { type: blob.type });
  if (touch() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  download(blob, name);
  return "downloaded";
};

const enterFullscreen = () => { const el = document.documentElement as any; try { (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el, { navigationUI: "hide" })?.catch?.(() => {}); } catch { /* not allowed: full bleed anyway */ } };
const exitFullscreen = () => { const d = document as any; if (d.fullscreenElement || d.webkitFullscreenElement) { try { (d.exitFullscreen ?? d.webkitExitFullscreen)?.call(d)?.catch?.(() => {}); } catch { /* */ } } };

// ------------------------------------------------------------------ export jobs (one per framing, one at a time)

type Job = { state: "idle" | "queued" | "busy" | "done" | "error"; pct: number; eta: number | null; at: number; blob?: Blob; error?: string; want?: boolean; auto?: boolean };
const blank = (): Job => ({ state: "idle", pct: 0, eta: null, at: 0 });
const jobs = { map: { "9:16": blank(), "16:9": blank() } as Record<Aspect, Job>, subs: new Set<() => void>(), running: null as Aspect | null, ctl: null as AbortController | null, l: null as Loaded | null };
const setJob = (a: Aspect, j: Partial<Job>) => { jobs.map[a] = { ...jobs.map[a], ...j, at: Date.now() }; jobs.subs.forEach((f) => f()); };
const useJobs = () => { const [, f] = useState(0); useEffect(() => { const s = () => f((x) => x + 1); jobs.subs.add(s); return () => { jobs.subs.delete(s); }; }, []); return jobs.map; };
const fileName = (snap: Snapshot, a: Aspect) => {
  const shape = a === "9:16" ? "story" : "wide";
  const d = jobs.l?.duel;
  return d ? `montra-duel-${d.a.identity.wallet.slice(2, 8)}-vs-${d.b.identity.wallet.slice(2, 8)}-${shape}.mp4` : `montra-wrapped-${snap.identity.year}-${snap.identity.wallet.slice(2, 8)}-${shape}.mp4`;
};

const pump = () => {
  const l = jobs.l;
  if (!l || jobs.running) return;
  const next = (["9:16", "16:9"] as Aspect[]).find((a) => jobs.map[a].state === "queued");
  if (!next) return;
  jobs.running = next;
  const ctl = new AbortController(); jobs.ctl = ctl;
  setJob(next, { state: "busy", pct: 0, eta: null });
  const t0 = performance.now();
  exportVideo(l.snap, l.A, next, l.mix, (p) => setJob(next, { pct: p.pct, eta: p.eta }), ctl.signal, l.duel ? { a: l.duel.a, b: l.duel.b } : undefined)
    .then((blob) => {
      (window as any).__exportBlob = blob;
      (window as any).__wrappedTiming = { ...(window as any).__wrappedTiming, [`export_${next}`]: Math.round((performance.now() - t0) / 100) / 10 };
      const j = jobs.map[next];
      const auto = !!j.want && !isIOS();
      if (auto) download(blob, fileName(l.snap, next));
      setJob(next, { state: "done", pct: 1, eta: 0, blob, auto: auto || j.auto });
    })
    .catch((e) => { if ((e as Error).name !== "AbortError") setJob(next, { state: "error", error: (e as Error).message }); else setJob(next, blank()); })
    .finally(() => { jobs.running = null; jobs.ctl = null; pump(); });
};
const queue = (a: Aspect, want = false) => {
  const j = jobs.map[a];
  if (want) setJob(a, { want: true });
  if (j.state === "idle" || j.state === "error") { setJob(a, { state: "queued", pct: 0, eta: null, error: undefined }); pump(); }
};
const resetJobs = () => { jobs.ctl?.abort(); jobs.map = { "9:16": blank(), "16:9": blank() }; jobs.running = null; jobs.l = null; jobs.subs.forEach((f) => f()); };

// ------------------------------------------------------------------ story + film (full screen, full bleed)

const Theater = ({ l, mode, onFilm, onDone }: { l: Loaded; mode: "story" | "film"; onFilm: () => void; onDone: () => void }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<LivePlayer | null>(null);
  const filmSrc = useRef<AudioBufferSourceNode | null>(null);
  const bars = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(0);
  const [muted, setMuted] = useState(l.sound.muted);
  const [paused, setPaused] = useState(false);
  const down = useRef(0);
  const list = mode === "story" ? l.scenes : l.film.scenes;
  useEffect(() => {
    const p = new LivePlayer(canvas.current!, l.A, l.snap, l.scenes);
    player.current = p;
    p.onProgress = (k) => {
      const el = bars.current; if (!el) return;
      if (mode === "film") { (el.firstElementChild as HTMLElement).style.width = `${k * 100}%`; return; }
      const cur = el.querySelector<HTMLElement>(`[data-i="${p.trans ? p.trans.to : p.i}"] div`);
      if (cur) cur.style.width = `${k * 100}%`;
    };
    if (mode === "story") {
      l.sound.startBed();
      p.onScene = (i) => { setScene(i); l.sound.hush(); l.sound.scene(l.scenes[i], i > 0); };
      p.onEnd = () => onFilm();
      p.playStory(0);
    } else {
      l.sound.stopBed(); l.sound.hush();
      const ctx = l.sound.ctx;
      const buf = ctx.createBuffer(2, l.mix.left.length, l.mix.rate);
      buf.copyToChannel(l.mix.left as Float32Array<ArrayBuffer>, 0); buf.copyToChannel(l.mix.right as Float32Array<ArrayBuffer>, 1);
      const s = ctx.createBufferSource(); s.buffer = buf; s.connect(l.sound.bus);
      l.sound.wake();
      const at = ctx.currentTime + 0.08; s.start(at); filmSrc.current = s;
      const p0 = performance.now() / 1000 + 0.08;
      const clock = () => (ctx.state === "running" ? ctx.currentTime - at : performance.now() / 1000 - p0);
      p.onEnd = () => onDone();
      p.playFilm(l.film.starts, l.film.scenes, clock);
    }
    return () => { p.stop(); try { filmSrc.current?.stop(); } catch { /* */ } };
  }, [l, mode, onFilm, onDone]);
  const onDown = () => { l.sound.wake(); down.current = performance.now(); setTimeout(() => { if (down.current && performance.now() - down.current >= 260 && mode === "story") { setPaused(true); player.current?.pause(true); } }, 270); };
  const onUp = (e: React.PointerEvent) => {
    const held = performance.now() - down.current; down.current = 0;
    if (paused) { setPaused(false); player.current?.pause(false); return; }
    if (held > 260 || mode !== "story") return;
    if (e.clientX / innerWidth < 0.28) player.current?.prev(); else player.current?.next();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onDone(); return; }
      if (mode !== "story") return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") { e.preventDefault(); player.current?.next(); }
      if (e.key === "ArrowLeft") player.current?.prev();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [mode, onDone]);
  return (
    <div className="theater" onPointerDown={onDown} onPointerUp={onUp} onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} className="film-canvas" aria-label={`Montra Wrapped: ${list[scene]?.label ?? ""}`} />
      <div className="chrome" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        {mode === "story" ? (
          <div className="bars" ref={bars}>{l.scenes.map((s, i) => <div key={s.id + i} data-i={i} className="bar"><div style={{ width: i < scene ? "100%" : "0%" }} /></div>)}</div>
        ) : <div className="bars film" ref={bars}><div /></div>}
        <div className="tools">
          <span className="tag">{mode === "story" ? `${scene + 1} / ${l.scenes.length}` : `Your film · 0:${FILM_SEC}`}</span>
          <span>
            <button aria-label={muted ? "Sound on" : "Sound off"} onClick={() => { const m = !muted; setMuted(m); l.sound.mute(m); }}>{muted ? "Sound off" : "Sound on"}</button>
            <button onClick={() => (mode === "story" ? onFilm() : onDone())}>{mode === "story" ? "Watch film ›" : "Skip ›"}</button>
          </span>
        </div>
      </div>
      {mode === "story" ? <p className="hint">{touch() ? "Tap for next · hold to pause" : "Click or → for next · ← back · hold to pause"}</p> : null}
      {paused ? <div className="paused">Paused</div> : null}
    </div>
  );
};

// ------------------------------------------------------------------ Your Wrapped (save screen)

const still = (l: Loaded, a: Aspect, scale = 0.5): string => {
  const [W, H] = SIZE[a];
  const c = document.createElement("canvas"); c.width = W * scale; c.height = H * scale;
  const g = c.getContext("2d")!;
  const idx = l.scenes.length - 1;
  renderFrame(g, layout(c.width, c.height), l.A, l.snap, l.scenes, { i: idx, t: 9 }, 9);
  return c.toDataURL("image/jpeg", 0.88);
};

const shareCard = (l: Loaded): Promise<Blob> => {
  const c = document.createElement("canvas"); c.width = 1600; c.height = 900;
  const g = c.getContext("2d")!;
  renderFrame(g, layout(1600, 900), l.A, l.snap, l.scenes, { i: l.scenes.length - 1, t: 9 }, 9);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
};

const Done = ({ l, onReplay, onFilm, onReset, onDuel }: { l: Loaded; onReplay: () => void; onFilm: () => void; onReset: () => void; onDuel?: () => void }) => {
  const { snap } = l;
  const map = useJobs();
  const [aspect, setAspect] = useState<Aspect>(() => deviceAspect());
  const job = map[aspect];
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { queue(aspect); }, [aspect]);
  useEffect(() => { if (job.state !== "busy") return; const id = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(id); }, [job.state]);
  const busyAny = map["9:16"].state === "busy" || map["16:9"].state === "busy";
  useEffect(() => {
    if (!busyAny) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    addEventListener("beforeunload", warn); return () => removeEventListener("beforeunload", warn);
  }, [busyAny]);
  useEffect(() => setSaved(null), [aspect]);
  const posters = useMemo(() => ({ "9:16": still(l, "9:16", 0.4), "16:9": still(l, "16:9", 0.4) }), [l]);
  const link = `${location.origin}${location.pathname}?w=${snap.identity.wallet}&y=${snap.identity.year}`;
  const [name, line] = PERSONA[snap.persona] ?? PERSONA.trader;
  const m = snap.moments;
  const facts: string[] = [];
  if (m.launches?.status === "ok") facts.push(`Launched $${sym(snap, m.launches.tokens[0])} (peak ${compact(m.launches.detail?.[0]?.athMarketCapUsd ?? m.launches.detail?.[0]?.marketCapUsd ?? 0)} market cap)`);
  if (m.creatorFees?.status === "ok") facts.push(`${money(m.creatorFees.totalUsd)} in creator fees`);
  if (m.tradingYear?.trades) facts.push(`${m.tradingYear.trades} trades · ${compact(m.volume.usd)} volume`);
  const [post, setPost] = useState(`My ${snap.identity.year} on @MontraXYZ, wrapped: I was ${name}.\n${facts.slice(0, 3).join(" · ")}\n\nGet yours: ${link}`);
  const ready = job.state === "done" && !!job.blob;
  const pct = Math.round(job.pct * 100);
  const left = job.eta == null ? null : Math.max(1, job.eta - (Date.now() - job.at) / 1000);
  const eta = left == null ? "working out the time left" : left < 60 ? `about ${Math.ceil(left)} s left` : `about ${Math.floor(left / 60)} min ${String(Math.round(left % 60)).padStart(2, "0")} s left`;
  const fileUrl = useMemo(() => (job.blob ? URL.createObjectURL(job.blob) : null), [job.blob]);
  const name2 = fileName(snap, aspect);
  const onVideo = async () => {
    if (ready) { const how = await save(job.blob!, name2); setSaved(how === "cancelled" ? null : how); return; }
    queue(aspect, true);
  };
  const asked = !!job.want;
  const label = ready ? (saved || job.auto ? "Saved · save again" : asked && isIOS() ? "Ready · tap to save" : "Save video") : job.state === "error" ? "Try again" : job.state === "busy" ? `Rendering · ${pct}%` : job.state === "queued" ? "Waiting…" : "Save video";
  const [W, H] = SIZE[aspect];
  const sub = ready ? `MP4 · ${W}×${H} · ready` : job.state === "error" ? (job.error ?? "something went wrong") : job.state === "busy" ? `${eta}${asked ? (isIOS() ? " · tap again when ready" : " · downloads by itself") : ""}` : `MP4 · ${W}×${H}`;
  return (
    <section className="yours" data-enter>
      <div className={`wrap grid ${aspect === "16:9" ? "wide" : ""}`}>
        <div className="result">
          <p className="eyebrow"><span className="dot" />{snap.identity.display} · {snap.identity.year}</p>
          <h1 className="persona">You were <em>{name}.</em></h1>
          <p className="lede">{line}</p>
          <div className="seg" role="radiogroup" aria-label="Video shape">
            {(["9:16", "16:9"] as Aspect[]).map((a) => (
              <button key={a} role="radio" aria-checked={aspect === a} className={aspect === a ? "on" : ""} onClick={() => setAspect(a)}>
                <i className={`shape s${a.replace(":", "")}`} aria-hidden /><b>{a}</b><small>{a === "9:16" ? "Stories, TikTok, Reels" : "X, YouTube, desktop"}</small>
                {map[a].state === "done" ? <em>ready</em> : null}
              </button>
            ))}
          </div>
          <div className="actions">
            <button className={`btn primary ${job.state}${ready && asked && !saved && !job.auto && isIOS() ? " pulse" : ""}`} onClick={job.state === "error" ? () => queue(aspect, true) : onVideo} disabled={job.state === "busy" && asked}>
              <span className="bar" style={{ width: job.state === "busy" ? `${job.pct * 100}%` : "0%" }} />
              <span className="t">{label}</span><small>{sub}</small>
            </button>
            <button className="btn" onClick={async () => save(await shareCard(l), name2.replace(/-(story|wide)\.mp4$/, "-card.png"))}><span className="t">Save card</span><small>PNG · 1600×900 for X</small></button>
          </div>
          {job.state === "busy" || job.state === "queued" ? <p className="keep"><span className="dot" />Keep this tab open until your video is ready. Switching tabs or minimising is fine; closing the browser stops it.</p> : null}
          {ready && fileUrl ? <p className="open">Didn't save? <a href={fileUrl} target="_blank" rel="noopener" download={name2}>Open the video</a>{touch() ? " and use Share, then Save Video." : "."}</p> : null}
          <label className="post"><span className="label">Your post</span><textarea value={post} onChange={(e) => setPost(e.target.value)} rows={4} /></label>
          <div className="actions">
            <a className="btn x" href={`https://x.com/intent/post?text=${encodeURIComponent(post)}`} target="_blank" rel="noopener"><span className="t">Post on X</span><small>you post it; attach the video or card</small></a>
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); }}><span className="t">{copied ? "Link copied" : "Copy recap link"}</span><small>{snap.identity.display}</small></button>
          </div>
          <div className="again-row">
            <button className="again" onClick={onReplay}>Replay the story</button>
            <button className="again" onClick={onFilm}>Watch the film</button>
            <button className="again" onClick={onReset}>Unwrap another wallet</button>
            {onDuel ? <button className="again duel-link" onClick={onDuel}>Duel a friend</button> : null}
          </div>
        </div>
        <div className={`frame f${aspect.replace(":", "")}`}>
          <div className="glow" aria-hidden />
          <div className="screen">
            {ready && fileUrl ? <video key={fileUrl} src={fileUrl} controls playsInline loop poster={posters[aspect]} /> : <img src={posters[aspect]} alt={`The last frame of your film, ${aspect}`} />}
            {!ready && job.state === "busy" ? <div className="cover"><div className="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle className="arc" cx="50" cy="50" r="44" style={{ strokeDashoffset: 276 * (1 - job.pct) }} /></svg><span>{pct}%</span></div><p>{eta}</p></div> : null}
          </div>
        </div>
      </div>
    </section>
  );
};

// ------------------------------------------------------------------ duel result (save screen)

const DuelDone = ({ l, onAgain, onRematch, onNew }: { l: Loaded; onAgain: () => void; onRematch: () => void; onNew: () => void }) => {
  const d = l.duel!;
  const map = useJobs();
  const [aspect, setAspect] = useState<Aspect>(() => deviceAspect());
  const job = map[aspect];
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { queue(aspect); }, [aspect]);
  useEffect(() => { if (job.state !== "busy") return; const id = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(id); }, [job.state]);
  useEffect(() => setSaved(null), [aspect]);
  const card = useMemo(() => { const c = document.createElement("canvas"); c.width = 1600; c.height = 900; drawDuelCard(c.getContext("2d")!, l.A, d); return c.toDataURL("image/jpeg", 0.9); }, [l, d]);
  const w = d.winner;
  const win = w === -1 ? null : [d.a, d.b][w], lose = w === -1 ? null : [d.a, d.b][1 - w];
  const hi = Math.max(...d.score), lo = Math.min(...d.score);
  const link = `${location.origin}${location.pathname}?duel=${d.a.identity.wallet},${d.b.identity.wallet}`;
  const [post, setPost] = useState(w === -1
    ? `${d.a.identity.display} vs ${d.b.identity.display} on Montra Duel: a draw, ${hi}–${lo}.\n11 rounds and nobody walked out.\n\nThink you can settle it? ${link} @MontraXYZ`
    : `${win!.identity.display} beat ${lose!.identity.display} ${hi}–${lo} on Montra Duel.\n11 rounds: volume, whale buys, win rate, diamond hands, P/L…\n\nThink you can beat them? ${link} @MontraXYZ`);
  const ready = job.state === "done" && !!job.blob;
  const pct = Math.round(job.pct * 100);
  const left = job.eta == null ? null : Math.max(1, job.eta - (Date.now() - job.at) / 1000);
  const eta = left == null ? "working out the time left" : `about ${Math.ceil(left)} s left`;
  const fileUrl = useMemo(() => (job.blob ? URL.createObjectURL(job.blob) : null), [job.blob]);
  const name = fileName(l.snap, aspect);
  const asked = !!job.want;
  const onVideo = async () => { if (ready) { const how = await save(job.blob!, name); setSaved(how === "cancelled" ? null : how); return; } queue(aspect, true); };
  const label = ready ? (saved || job.auto ? "Saved · save again" : asked && isIOS() ? "Ready · tap to save" : "Save duel video") : job.state === "error" ? "Try again" : job.state === "busy" ? `Rendering · ${pct}%` : job.state === "queued" ? "Waiting…" : "Save duel video";
  const [W, H] = SIZE[aspect];
  const sub = ready ? `MP4 · ${W}×${H} · ready` : job.state === "error" ? (job.error ?? "something went wrong") : job.state === "busy" ? `${eta}${asked ? (isIOS() ? " · tap again when ready" : " · downloads by itself") : ""}` : `MP4 · ${W}×${H}`;
  return (
    <section className="yours duel-done" data-enter>
      <div className="wrap grid wide">
        <div className="result">
          <p className="eyebrow"><span className="dot" />Montra Duel · {d.a.identity.year}</p>
          <h1 className="persona">{w === -1 ? <>A <em>draw.</em></> : <><em>{win!.identity.display}</em> wins {hi}–{lo}.</>}</h1>
          <p className="lede">{w === -1 ? "Eleven rounds, dead even. Run it back." : `${d.tiebreak ? "Level on rounds, decided on realized P/L. " : ""}${lose!.identity.display} takes the loss.`}</p>
          <div className="seg" role="radiogroup" aria-label="Video shape">
            {(["9:16", "16:9"] as Aspect[]).map((a) => (
              <button key={a} role="radio" aria-checked={aspect === a} className={aspect === a ? "on" : ""} onClick={() => setAspect(a)}>
                <i className={`shape s${a.replace(":", "")}`} aria-hidden /><b>{a}</b><small>{a === "9:16" ? "Stories, TikTok, Reels" : "X, YouTube, desktop"}</small>
                {map[a].state === "done" ? <em>ready</em> : null}
              </button>
            ))}
          </div>
          <div className="actions">
            <button className={`btn primary ${job.state}${ready && asked && !saved && !job.auto && isIOS() ? " pulse" : ""}`} onClick={job.state === "error" ? () => queue(aspect, true) : onVideo} disabled={job.state === "busy" && asked}>
              <span className="bar" style={{ width: job.state === "busy" ? `${job.pct * 100}%` : "0%" }} />
              <span className="t">{label}</span><small>{sub}</small>
            </button>
            <button className="btn" onClick={async () => save(await duelCardBlob(l.A, d), name.replace(/-(story|wide)\.mp4$/, "-card.png"))}><span className="t">Save win card</span><small>PNG · 1600×900 for X</small></button>
          </div>
          <p className="open"><button className="linkish" onClick={async () => save(await duelCardBlob(l.A, d, true), name.replace(/-(story|wide)\.mp4$/, "-story-card.png"))}>Save the 9:16 card for Stories</button></p>
          {job.state === "busy" || job.state === "queued" ? <p className="keep"><span className="dot" />Keep this tab open until your video is ready. Switching tabs or minimising is fine; closing the browser stops it.</p> : null}
          {ready && fileUrl ? <p className="open">Didn't save? <a href={fileUrl} target="_blank" rel="noopener" download={name}>Open the video</a>{touch() ? " and use Share, then Save Video." : "."}</p> : null}
          <label className="post"><span className="label">Your post</span><textarea value={post} onChange={(e) => setPost(e.target.value)} rows={5} /></label>
          <div className="actions">
            <a className="btn x" href={`https://x.com/intent/post?text=${encodeURIComponent(post)}`} target="_blank" rel="noopener"><span className="t">Post on X</span><small>attach the video or the win card</small></a>
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); }}><span className="t">{copied ? "Link copied" : "Copy duel link"}</span><small>opens this matchup, ready to run</small></button>
          </div>
          <div className="again-row">
            <button className="again" onClick={onAgain}>Watch the duel again</button>
            <button className="again" onClick={onRematch}>Rematch, corners swapped</button>
            <button className="again" onClick={onNew}>New duel</button>
          </div>
        </div>
        <div className={`frame f${aspect.replace(":", "")}`}>
          <div className="glow" aria-hidden />
          <div className="screen">
            {ready && fileUrl ? <video key={fileUrl} src={fileUrl} controls playsInline loop poster={card} /> : <img src={card} alt="Your duel scoreboard" />}
            {!ready && job.state === "busy" ? <div className="cover"><div className="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle className="arc" cx="50" cy="50" r="44" style={{ strokeDashoffset: 276 * (1 - job.pct) }} /></svg><span>{pct}%</span></div><p>{eta}</p></div> : null}
          </div>
          <img className="card-preview" src={card} alt="" aria-hidden />
        </div>
      </div>
    </section>
  );
};

// ------------------------------------------------------------------ landing

const Landing = ({ onGo, onDuel, error }: { onGo: (w: string) => void; onDuel: (a: string, b: string) => void; error?: string }) => {
  const qs = new URLSearchParams(location.search);
  const [mode, setMode] = useState<"wrap" | "duel">(() => (qs.has("duel") ? "duel" : "wrap"));
  const [w, setW] = useState(() => qs.get("w") ?? "");
  const [da, setDa] = useState(() => (qs.get("duel") ?? "").split(",")[0] ?? "");
  const [db, setDb] = useState(() => (qs.get("duel") ?? "").split(",")[1] ?? "");
  const valid = isAddress(w.trim());
  const dva = isAddress(da.trim()), dvb = isAddress(db.trim());
  const same = dva && dvb && da.trim().toLowerCase() === db.trim().toLowerCase();
  const tabs = (
    <div className="modes" role="tablist" aria-label="Choose">
      <button role="tab" aria-selected={mode === "wrap"} className={mode === "wrap" ? "on" : ""} onClick={() => setMode("wrap")}>Wrapped</button>
      <button role="tab" aria-selected={mode === "duel"} className={mode === "duel" ? "on" : ""} onClick={() => setMode("duel")}>Duel <em>new</em></button>
    </div>
  );
  if (mode === "duel") return (
    <section className="stage-hero">
      <div className="wrap grid">
        <div className="intro" data-enter>
          {tabs}
          <p className="eyebrow"><span className="dot" />Montra Duel · 2026</p>
          <h1>Two wallets. Eleven rounds. <em>One walks out.</em></h1>
          <p className="lede">Volume, whale buys, win rate, diamond hands, P/L and more, round by round from Montra's public data. Get a 30-second fight film and a scoreboard card for X.</p>
          <form className="duel-form" onSubmit={(e) => { e.preventDefault(); if (dva && dvb && !same) onDuel(da.trim(), db.trim()); }}>
            <label className="corner gold"><span>Gold corner</span><input value={da} onChange={(e) => setDa(e.target.value)} placeholder="0x… your wallet" spellCheck={false} autoComplete="off" aria-invalid={!!da && !dva} /></label>
            <div className="vs" aria-hidden>VS</div>
            <label className="corner silver"><span>Silver corner</span><input value={db} onChange={(e) => setDb(e.target.value)} placeholder="0x… their wallet" spellCheck={false} autoComplete="off" aria-invalid={!!db && !dvb} /></label>
            <button className="go" disabled={!dva || !dvb || same}>Start the duel</button>
          </form>
          {(da && !dva) || (db && !dvb) ? <p className="msg warn">A wallet address starts with 0x and has 40 more characters.</p> : null}
          {same ? <p className="msg warn">That's the same wallet twice. Pick someone to fight.</p> : null}
          {error ? <p className="msg warn" role="alert">{error}</p> : null}
          <div className="samples"><span>Or watch</span><button type="button" onClick={() => onDuel(SAMPLES[0].wallet, SAMPLES[1].wallet)}>a trader vs a launcher</button><button type="button" onClick={() => onDuel(SAMPLES[2].wallet, SAMPLES[0].wallet)}>a holder vs a trader</button></div>
        </div>
        <div className="device" data-enter>
          <div className="glow" aria-hidden />
          <div className="bezel"><div className="screen"><video key="duel" src={asset("duel-teaser.mp4")} poster={asset("duel-teaser.jpg")} autoPlay muted loop playsInline aria-label="A sample Montra Duel" /></div></div>
        </div>
      </div>
    </section>
  );
  return (
    <section className="stage-hero">
      <div className="wrap grid">
        <div className="intro" data-enter>
          {tabs}
          <p className="eyebrow"><span className="dot" />Montra Wrapped · 2026</p>
          <h1>Your year on Montra, <em>wrapped.</em></h1>
          <p className="lede">Paste a public wallet. Your trades, launches and holds play full screen, then become a 30-second film to save in 9:16 or 16:9 and post. No wallet connection, no signature.</p>
          <form className="field" onSubmit={(e) => { e.preventDefault(); if (valid) onGo(w.trim()); }}>
            <label className="sr" htmlFor="w">Wallet address</label>
            <input id="w" value={w} onChange={(e) => setW(e.target.value)} placeholder="0x… wallet address" spellCheck={false} autoComplete="off" aria-invalid={!!w && !valid} />
            <button className="go" disabled={!valid}>Unwrap my year</button>
          </form>
          {w && !valid ? <p className="msg warn">That isn't a wallet address: it starts with 0x and has 40 more characters.</p> : null}
          {error ? <p className="msg warn" role="alert">{error}</p> : null}
          <div className="samples"><span>Or open</span>{SAMPLES.map((s) => <button type="button" key={s.wallet} onClick={() => { setW(s.wallet); onGo(s.wallet); }}>{s.label}</button>)}</div>
        </div>
        <div className="device" data-enter>
          <div className="glow" aria-hidden />
          <div className="bezel"><div className="screen"><video src={asset("teaser.mp4")} poster={asset("teaser.jpg")} autoPlay muted loop playsInline aria-label="A sample Montra Wrapped" /></div></div>
        </div>
      </div>
    </section>
  );
};

const Loader = ({ label, pct }: { label: string; pct: number }) => (
  <div className="loader" aria-live="polite">
    <svg viewBox="0 0 450 342" width="64" aria-hidden><path d={MARK} fill="currentColor" /></svg>
    <div className="lbar"><div style={{ width: `${pct * 100}%` }} /></div>
    <p>{label}</p>
  </div>
);

// ------------------------------------------------------------------ app

let valleyP: Promise<HTMLImageElement | null> | null = null;

const App = () => {
  const [phase, setPhase] = useState<Phase>({ kind: "landing" });
  const root = useRef<HTMLDivElement>(null);
  const go = useCallback(async (w: string) => {
    const sound = new StorySound(); // inside the tap, so phones allow sound
    (window as any).__sound = sound;
    enterFullscreen();
    history.replaceState(null, "", `?w=${w.toLowerCase()}&y=2026`);
    const t0 = performance.now();
    valleyP ??= loadImg(asset("valley.jpg"));
    const work = (async () => {
      const [snap] = await Promise.all([
        buildSnapshot(w, 2026, (_s, detail) => setPhase((p) => (p.kind === "loading" ? { ...p, label: detail || "Reading your year", pct: Math.min(0.85, p.pct + 0.07) } : p))),
        fontsReady(),
      ]);
      if (snap.error) throw new Error(snap.message);
      if (snap.empty) throw new Error(`No Montra trades found for ${snap.identity.display} in 2026. If you traded from another wallet, try that one.`);
      const [logos, valley] = await Promise.all([loadLogos(snap), valleyP!]);
      const A: Assets = { valley, logos };
      const scenes = buildScenes(snap);
      const film = filmPlan(scenes);
      const [mix] = await Promise.all([filmMix(film.scenes, film.starts), sound.preload(scenes)]);
      return { snap, A, scenes, film, mix, sound } as Loaded;
    })();
    await takeover(root.current!);
    setPhase({ kind: "loading", label: "Opening your year", pct: 0.1 });
    try {
      const l = await work;
      (window as any).__wrappedTiming = { firstPlaybackReadyMs: Math.round(performance.now() - t0) };
      resetJobs();
      jobs.l = l;
      // desktops have cores to spare: start the video for this screen's shape while the story plays
      if (!touch() && (navigator.hardwareConcurrency ?? 4) >= 4) setTimeout(() => queue(deviceAspect()), 1500);
      setPhase({ kind: "story", ...l });
    } catch (e) {
      exitFullscreen();
      setPhase({ kind: "error", message: (e as Error).message });
    }
  }, []);
  const goDuel = useCallback(async (wa: string, wb: string) => {
    const sound = new StorySound();
    (window as any).__sound = sound;
    enterFullscreen();
    history.replaceState(null, "", `?duel=${wa.toLowerCase()},${wb.toLowerCase()}`);
    const t0 = performance.now();
    valleyP ??= loadImg(asset("valley.jpg"));
    const work = (async () => {
      let done = 0;
      const step = () => setPhase((p) => (p.kind === "loading" ? { ...p, pct: Math.min(0.85, p.pct + 0.04) } : p));
      const [sa, sb] = await Promise.all([
        buildSnapshot(wa, 2026, (_s, detail) => { step(); if (detail) setPhase((p) => (p.kind === "loading" ? { ...p, label: `Gold corner · ${detail}` } : p)); }),
        buildSnapshot(wb, 2026, () => { done++; step(); }),
        fontsReady(),
      ]);
      for (const s of [sa, sb]) {
        if (s.error) throw new Error(s.message);
        if (s.empty) throw new Error(`${s.identity.display} has no Montra trades in 2026, so there's nothing to fight with. Try another wallet.`);
      }
      const d = buildDuel(sa, sb);
      const [logos, valley] = await Promise.all([loadLogos(d.merged), valleyP!]);
      const A: Assets = { valley, logos };
      const scenes = duelScenes(d);
      const film = duelPlan(scenes);
      const [mix] = await Promise.all([filmMix(film.scenes, film.starts), sound.preload(scenes)]);
      return { snap: d.merged, A, scenes, film, mix, sound, duel: d } as Loaded;
    })();
    await takeover(root.current!);
    setPhase({ kind: "loading", label: "Calling both corners", pct: 0.08 });
    try {
      const l = await work;
      (window as any).__wrappedTiming = { firstPlaybackReadyMs: Math.round(performance.now() - t0) };
      resetJobs();
      jobs.l = l;
      if (!touch() && (navigator.hardwareConcurrency ?? 4) >= 4) setTimeout(() => queue(deviceAspect()), 1500);
      setPhase({ kind: "film", ...l });
    } catch (e) {
      exitFullscreen();
      setPhase({ kind: "error", message: (e as Error).message });
    }
  }, []);
  const toFilm = useCallback(() => setPhase((p) => ("snap" in p ? { ...(p as any), kind: "film" } : p)), []);
  const toDone = useCallback(() => { exitFullscreen(); scrollTo(0, 0); setPhase((p) => ("snap" in p ? { ...(p as any), kind: "done" } : p)); }, []);
  const reset = () => { resetJobs(); history.replaceState(null, "", location.pathname); setPhase({ kind: "landing" }); };
  const header = <header className="top"><div className="wrap"><a className="brand" href={location.pathname}><svg viewBox="0 0 450 342" width="30" aria-hidden><path d={MARK} fill="currentColor" /></svg><span>montra <em>wrapped</em></span></a><a className="out" href="https://montramarkets.xyz" target="_blank" rel="noopener">montramarkets.xyz</a></div></header>;
  return (
    <div ref={root} className={`app ${phase.kind}`}>
      {phase.kind === "landing" || phase.kind === "error" ? <>{header}<Landing onGo={go} onDuel={goDuel} error={phase.kind === "error" ? phase.message : undefined} /></> : null}
      {phase.kind === "loading" ? <Loader label={phase.label} pct={phase.pct} /> : null}
      {phase.kind === "story" ? <Theater l={phase} mode="story" onFilm={toFilm} onDone={toDone} /> : null}
      {phase.kind === "film" ? <Theater l={phase} mode="film" onFilm={toFilm} onDone={toDone} /> : null}
      {phase.kind === "done" && !phase.duel ? <>{header}<Done l={phase} onReplay={() => { enterFullscreen(); setPhase({ ...phase, kind: "story" }); }} onFilm={() => { enterFullscreen(); toFilm(); }} onReset={reset} onDuel={() => { resetJobs(); history.replaceState(null, "", `?duel=${phase.snap.identity.wallet},`); setPhase({ kind: "landing" }); }} /></> : null}
      {phase.kind === "done" && phase.duel ? <>{header}<DuelDone l={phase} onAgain={() => { enterFullscreen(); toFilm(); }} onRematch={() => goDuel(phase.duel!.b.identity.wallet, phase.duel!.a.identity.wallet)} onNew={() => { resetJobs(); history.replaceState(null, "", "?duel="); setPhase({ kind: "landing" }); }} /></> : null}
      <footer className="foot"><div className="wrap"><p>Read-only from Montra's public API. No wallet connection, no signature, no server. Not financial advice.</p><p><a href="https://montramarkets.xyz" target="_blank" rel="noopener">montramarkets.xyz</a> · <a href="https://x.com/MontraXYZ" target="_blank" rel="noopener">@MontraXYZ</a></p></div></footer>
    </div>
  );
};

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
