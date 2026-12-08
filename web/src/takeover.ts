// The Unwrap takeover: every visible letter on the page breaks into gold dust that spirals into one point, the screen
// goes black, then a flash of light opens onto the vault. Pure canvas, ~1.4 s, no layout work.
export function takeover(root: HTMLElement): Promise<void> {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  const cv = document.createElement("canvas");
  cv.className = "takeover";
  cv.width = W * dpr; cv.height = H * dpr;
  document.body.appendChild(cv);
  const g = cv.getContext("2d")!;
  g.scale(dpr, dpr);
  // sample particles from every text node's box (dense where text is, gold where it was gold)
  type P = { x: number; y: number; tx: number; ty: number; d: number; s: number; c: string };
  const ps: P[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const col = getComputedStyle(n.parentElement!).color;
    for (const b of Array.from(r.getClientRects())) {
      const count = Math.min(220, Math.ceil((b.width * b.height) / 90));
      for (let i = 0; i < count; i++) {
        ps.push({ x: b.left + Math.random() * b.width, y: b.top + Math.random() * b.height, tx: W / 2, ty: H / 2, d: Math.random() * 0.35, s: 0.6 + Math.random() * 1.8, c: /214|244|248/.test(col) || Math.random() < 0.55 ? "#F4D58A" : "#ECE6DA" });
      }
    }
  }
  root.classList.add("dissolving");
  const dur = reduce ? 300 : 1400;
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = (now: number) => {
      const u = Math.min(1, (now - t0) / dur);
      g.clearRect(0, 0, W, H);
      g.fillStyle = `rgba(5,5,5,${Math.min(1, u * 1.6)})`;
      g.fillRect(0, 0, W, H);
      for (const p of ps) {
        const k = Math.max(0, Math.min(1, (u - p.d) / (1 - p.d)));
        const e = k * k * (3 - 2 * k);
        const ang = (1 - e) * 2.4 + p.d * 9;
        const rx = (p.x - p.tx) * (1 - e), ry = (p.y - p.ty) * (1 - e);
        const x = p.tx + rx * Math.cos(ang * e) - ry * Math.sin(ang * e);
        const y = p.ty + rx * Math.sin(ang * e) + ry * Math.cos(ang * e);
        g.globalAlpha = 0.9 * (1 - Math.max(0, e - 0.85) / 0.15);
        g.fillStyle = p.c;
        g.fillRect(x, y, p.s, p.s);
      }
      g.globalAlpha = 1;
      if (u > 0.82) { // the light at the point everything fell into
        const f = (u - 0.82) / 0.18;
        const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6 * f);
        gr.addColorStop(0, `rgba(255,236,190,${0.9 * f})`); gr.addColorStop(1, "rgba(255,236,190,0)");
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
      if (u < 1) requestAnimationFrame(frame);
      else { done(); setTimeout(() => cv.remove(), 600); cv.classList.add("out"); }
    };
    requestAnimationFrame(frame);
  });
}
