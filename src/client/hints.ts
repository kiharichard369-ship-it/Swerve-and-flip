import { H, W } from "../shared/sim";
import { DIFFICULTY_LABELS, type Difficulty } from "../shared/difficulty";

function bubble(g: CanvasRenderingContext2D, x: number, y: number, lines: string[]) {
  g.font = "700 16px system-ui, sans-serif";
  const w = Math.min(W - 34, Math.max(...lines.map((line) => g.measureText(line).width)) + 30);
  const h = lines.length * 23 + 18;
  g.fillStyle = "rgba(8,14,34,.97)"; g.strokeStyle = "#f7f9ff"; g.lineWidth = 2;
  g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 14); g.fill(); g.stroke();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  lines.forEach((line, i) => g.fillText(line, x, y - h / 2 + 20 + i * 23, w - 20));
  g.textAlign = "left"; g.textBaseline = "alphabetic";
}

export function drawHint(g: CanvasRenderingContext2D, firstRun = false, difficulty: Difficulty = "hard") {
  g.fillStyle = "rgba(0,0,0,.50)"; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,209,102,.16)"; g.fillRect(0, 0, W / 2, H); g.fillRect(W / 2, 0, W / 2, H);
  g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  g.fillStyle = "#ffe08a"; g.font = "850 27px system-ui, sans-serif"; g.textAlign = "center";
  g.fillText(firstRun ? "FIRST RUN: HOW TO PLAY" : "HOW TO PLAY", W / 2, 38);
  g.font = "850 20px system-ui, sans-serif";
  g.fillText("◀ BACK", W * 0.25, 70); g.fillText("FRONT ▶", W * 0.75, 70); g.textAlign = "left";
  bubble(g, W / 2, 122, ["Left / A / ← = BACK", "Right / D / → = FRONT"]);
  bubble(g, W / 2, 190, ["Tap for a small nudge. Hold to spin into a flip."]);
  bubble(g, W / 2, 258, ["Spinning too far? Tap the opposite side to brake.", "Land upright to keep moving."]);
  const modeHint = difficulty === "easy" ? "almost any-angle landing · nearly no wind"
    : difficulty === "nightmare" ? "narrowest landing · stronger wind" : "very wide landing · light wind";
  bubble(g, W / 2, 326, [`${DIFFICULTY_LABELS[difficulty]}: ${modeHint}`, "First 3 shares are global across modes."]);
  g.fillStyle = "#fff"; g.font = "700 15px system-ui, sans-serif"; g.textAlign = "center";
  g.fillText("Please do not play while walking or driving.", W / 2, H - 18);
  g.textAlign = "left";
}
