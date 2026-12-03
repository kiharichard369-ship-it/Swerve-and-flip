import { drawResting, drawWorld } from "./art";
import { generateArena, type End } from "../shared/sim";
import { DIFFICULTY_LABELS, type Difficulty } from "../shared/difficulty";

export type CardData = {
  date: string; difficulty: Difficulty; dm: number; best: number; rank: number | null; total: number;
  streak: number; runNumber: number; shareAvailable: boolean; flips: number; backs: number; reason: End; ticks: number;
};
export type BoardRow = { name: string; dm: number; snoovatar: string | null; streak: number };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const meters = (dm: number) => `${dm >= 0 ? "+" : ""}${(dm / 10).toFixed(1)} m`;
const reasonText = (reason: End) => reason === "fall" ? "Missed the landing" : reason === "idle" ? "Stopped tapping for 10 s" : "Survived the full 5 minutes!";

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = "rgba(8,14,34,.95)"; rr(g, x, y, w, h, 24); g.fill();
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 2; g.stroke();
}
const font = (g: CanvasRenderingContext2D, px: number, weight = 600) => { g.font = `${weight} ${px}px system-ui, sans-serif`; };
const avatarCache = new Map<string, HTMLImageElement | null>();

function loadAvatar(url: string | null, onLoad: () => void) {
  if (!url) return null;
  if (!avatarCache.has(url)) {
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.onload = () => onLoad();
    image.onerror = () => { avatarCache.set(url, null); onLoad(); };
    avatarCache.set(url, image);
    image.src = url;
  }
  const image = avatarCache.get(url);
  return image?.complete && image.naturalWidth > 0 ? image : null;
}

export function drawCard(g: CanvasRenderingContext2D, width: number, height: number, d: CardData) {
  drawWorld(g, generateArena(d.date), 0, width, height);
  panel(g, 28, 22, width - 56, height - 44);
  g.textBaseline = "alphabetic"; g.fillStyle = "#f7f9ff"; g.textAlign = "left";
  font(g, 19, 850); g.fillText("SWERVE AND FLIP", 54, 62);
  g.textAlign = "right"; font(g, 16, 600); g.fillStyle = "#d0d8ee"; g.fillText(d.date, width - 54, 62);
  g.textAlign = "left"; font(g, 14, 800); g.fillStyle = "#ffc09f";
  g.fillText(`${DIFFICULTY_LABELS[d.difficulty].toUpperCase()} MODE · ${d.dm < 0 ? "YOU WENT BACKWARD" : "YOUR RUN"}`, 54, 90);

  drawResting(g, 153, 280, d.reason === "fall" ? 1 : 0);
  g.strokeStyle = "#7bd49b"; g.lineWidth = 4; g.beginPath(); g.moveTo(77, 280); g.lineTo(224, 280); g.stroke();

  g.fillStyle = "#fff"; font(g, 62, 850); g.fillText(meters(d.dm), 276, 190);
  g.fillStyle = "#d0d8ee"; font(g, 14, 550);
  g.fillText(d.best > d.dm ? `displacement · today’s best ${meters(d.best)}` : "displacement · new daily best", 280, 214);
  g.fillStyle = "#f7f9ff"; font(g, 20, 750);
  const topPct = d.rank ? Math.max(1, Math.ceil((d.rank / Math.max(1, d.total)) * 100)) : null;
  g.fillText(d.rank ? `#${d.rank} of ${d.total} · top ${topPct}%` : "Unranked", 280, 250);
  g.fillStyle = "#d0d8ee"; font(g, 14, 550);
  g.fillText(`${plural(d.flips, "flip")}, ${plural(d.backs, "backflip")} · ${reasonText(d.reason)}`, 280, 277);

  const filled = Math.round(Math.max(0, Math.min(1, d.dm / 1000)) * 10);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i < filled ? "#ff8a5c" : "rgba(255,255,255,.22)";
    rr(g, 280 + i * 34, 294, 29, 12, 4); g.fill();
  }
  g.fillStyle = "#d0d8ee"; font(g, 11, 600); g.fillText("0 m", 280, 321); g.textAlign = "right"; g.fillText("100 m", 610, 321);
  const milestone = d.streak >= 30 ? " · 30-day badge" : d.streak >= 7 ? " · 7-day badge" : d.streak >= 3 ? " · 3-day badge" : "";
  g.textAlign = "left"; g.fillStyle = "#fff"; font(g, 14, 650);
  g.fillText(`Streak ${d.streak} day${d.streak === 1 ? "" : "s"}${milestone}`, 54, 359);
  g.textAlign = "right";
  g.fillText(`Run #${d.runNumber} today · ${d.shareAvailable ? "share eligible" : "not shareable"}`, width - 54, 359);
  g.textAlign = "left";
}

export function drawBoard(g: CanvasRenderingContext2D, width: number, height: number, date: string, difficulty: Difficulty, rows: BoardRow[], me: { rank: number | null; total: number; best: number | null }, onAvatarLoad: () => void = () => {}) {
  drawWorld(g, generateArena(date), 0, width, height);
  panel(g, 28, 18, width - 56, height - 36);
  g.textBaseline = "alphabetic"; g.textAlign = "left"; g.fillStyle = "#f7f9ff"; font(g, 20, 850);
  g.fillText(`TODAY’S TOP 10 · ${DIFFICULTY_LABELS[difficulty].toUpperCase()}`, 54, 57);
  g.textAlign = "right"; g.fillStyle = "#d0d8ee"; font(g, 15, 600); g.fillText(date, width - 54, 57);
  if (!rows.length) {
    g.textAlign = "center"; g.fillStyle = "#fff"; font(g, 18, 650); g.fillText("No runs yet today. Be the first.", width / 2, height / 2);
  }
  rows.slice(0, 10).forEach((row, i) => {
    const y = 94 + i * 24;
    if (i % 2 === 0) { g.fillStyle = "rgba(255,255,255,.07)"; rr(g, 46, y - 17, width - 92, 22, 7); g.fill(); }
    g.textAlign = "left"; g.fillStyle = i < 3 ? "#ffd166" : "#f7f9ff"; font(g, 15, 750); g.fillText(`${i + 1}`, 62, y);
    const avatar = loadAvatar(row.snoovatar, onAvatarLoad);
    g.save(); g.beginPath(); g.arc(94, y - 5, 9, 0, Math.PI * 2); g.clip();
    if (avatar) g.drawImage(avatar, 85, y - 14, 18, 18);
    else {
      g.fillStyle = "#405078"; g.fillRect(85, y - 14, 18, 18);
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; font(g, 11, 800);
      g.fillText(row.name.charAt(0).toUpperCase(), 94, y - 5, 16);
    }
    g.restore();
    g.fillStyle = "#f7f9ff"; font(g, 15, 600); const name = row.name.length > 25 ? `${row.name.slice(0, 24)}…` : row.name;
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText(name, 112, y, width - 300);
    if (row.streak > 0) {
      g.textAlign = "right"; g.fillStyle = row.streak >= 3 ? "#ffd166" : "#d0d8ee"; font(g, 11, 700);
      g.fillText(`streak ${row.streak}d`, width - 142, y);
    }
    g.textAlign = "right"; g.fillStyle = "#f7f9ff"; font(g, 15, 650); g.fillText(meters(row.dm), width - 62, y);
  });
  g.textAlign = "center"; g.fillStyle = "#ffc09f"; font(g, 15, 650);
  g.fillText(me.rank ? `You: #${me.rank} of ${me.total}${me.best !== null ? ` · best ${meters(me.best)}` : ""}` : "You have not played today", width / 2, height - 36);
  g.textAlign = "left";
}
