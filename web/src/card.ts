// The share card for X (1600x900): the persona card on the left in its gold frame, the highlights on the right.
import { FH, FW, PERSONA, type Snapshot, drawFace, highlights } from "./faces";

export async function shareCard(snap: Snapshot): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = 1600; c.height = 900;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 1600, 900);
  bg.addColorStop(0, "#0f0e0c"); bg.addColorStop(1, "#050505");
  g.fillStyle = bg; g.fillRect(0, 0, 1600, 900);
  const face = document.createElement("canvas");
  face.width = FW; face.height = FH;
  drawFace(face.getContext("2d")!, { kind: "persona", n: 0, total: 0 }, snap, 9);
  const h = 780, w = (h * FW) / FH;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 0; g.shadowOffsetY = 18;
  g.fillStyle = "#8C6A32"; g.beginPath(); (g as any).roundRect(70, 60, w + 20, h + 20, 34); g.fill(); g.restore();
  g.drawImage(face, 80, 70, w, h);
  const [name] = PERSONA[snap.persona] ?? PERSONA.trader;
  const gold = g.createLinearGradient(700, 0, 1550, 0);
  gold.addColorStop(0, "#96703A"); gold.addColorStop(0.3, "#F8E2A6"); gold.addColorStop(0.6, "#C99B4C"); gold.addColorStop(1, "#FCE7AE");
  g.textAlign = "left";
  g.fillStyle = "#ECE6DA"; g.font = '500 26px "JetBrains Mono"'; (g as any).letterSpacing = "6px";
  g.fillText(`MONTRA WRAPPED · ${snap.identity.year}`, 700, 150);
  (g as any).letterSpacing = "0px";
  g.fillStyle = gold; g.font = '120px "Instrument Serif Italic"'; g.fillText(name, 700, 290);
  highlights(snap).forEach(([l, v], i) => {
    g.fillStyle = gold; g.font = '84px "Instrument Serif"'; g.fillText(v, 700, 440 + i * 150);
    g.fillStyle = "rgba(236,230,218,0.6)"; g.font = '500 22px "JetBrains Mono"'; (g as any).letterSpacing = "4px"; g.fillText(l, 700, 478 + i * 150); (g as any).letterSpacing = "0px";
  });
  g.fillStyle = "#ECE6DA"; g.font = '500 28px "Inter"'; g.fillText(`${snap.identity.display} · montramarkets.xyz · @MontraXYZ`, 700, 840);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
}
