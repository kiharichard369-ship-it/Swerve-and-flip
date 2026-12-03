import { Sim, W, H, IDLE_T, TICKS_PER_SEC, generateArena, groundAt, toDm, type Arena, type Ev } from "../shared/sim";
import { DEFAULT_DIFFICULTY, DIFFICULTY_DESCRIPTIONS, DIFFICULTY_LABELS, type Difficulty } from "../shared/difficulty";
import { drawWorld, Rig, FIG_X, GROUND_Y, type FigState, type Cam } from "./art";
import { drawCard, drawBoard, type CardData, type BoardRow } from "./card";
import { drawHint } from "./hints";

type InitData = { date: string; difficulty: Difficulty; arena: Arena; runsToday: number; best: number | null; rank: number | null; total: number; streak: number };
type ButtonSpec = { label: string; action: () => void | Promise<void>; kind?: "primary" | "accent" | "secondary" };
type ApiResult<T> = { ok: boolean; status: number; data: T & { error?: string } };

const cv = document.getElementById("c") as HTMLCanvasElement;
const g = cv.getContext("2d", { alpha: false })!;
const hud = document.getElementById("hud")!;
const btns = document.getElementById("btns")!;
const notice = document.getElementById("notice")!;
const difficultyPicker = document.getElementById("difficulty-picker")!;
const difficultySelect = document.getElementById("difficulty") as HTMLSelectElement;
const difficultyDescription = document.getElementById("difficulty-description")!;
const STEP = 1000 / TICKS_PER_SEC;
const FALLBACK_DATE = new Date().toISOString().slice(0, 10);

let init: InitData | null = null;
let board: { rows: BoardRow[]; me: { rank: number | null; total: number; best: number | null } } | null = null;
let boardDirty = false;
let currentButtons: ButtonSpec[] = [];
let previousButtons: ButtonSpec[] = [];
let previousNotice = "";
let sim: Sim | null = null;
let events: Ev[] = [];
let resultEvents: Ev[] | null = null;
let running = false;
let hinting: false | "firstRun" | "guide" = false;
let card: CardData | null = null;
let cardDirty = false;
let shared = false;
let resultShareToken: string | null = null;
let dying = 0;
let loginError: string | null = null;
let selectedDifficulty: Difficulty = DEFAULT_DIFFICULTY;
let menuLoadId = 0;
const rig = new Rig();
const cam: Cam = { x: 0, y: 0 };
const REST: FigState = { x: 0, y: 0, theta: 0, omega: 0, vy: 0, grounded: true, squat: 0, hold: 0 };
let previousState: FigState = REST;
let currentState: FigState = REST;
let acc = 0;
let lastTs = 0;

function showDifficultyPicker(show: boolean) {
  difficultyPicker.hidden = !show;
  difficultySelect.disabled = !show;
}

difficultySelect.addEventListener("change", () => {
  selectedDifficulty = difficultySelect.value as Difficulty;
  difficultyDescription.textContent = DIFFICULTY_DESCRIPTIONS[selectedDifficulty];
  void menu();
});

async function api<T>(url: string, options?: RequestInit): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      ...options,
      headers: { "content-type": "application/json", ...(options?.headers ?? {}) },
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data } as ApiResult<T>;
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach the game server. Check your connection and try again." } as T & { error?: string } };
  }
}

function setButtons(items: ButtonSpec[]) {
  currentButtons = items;
  btns.replaceChildren(...items.map((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.label;
    button.className = item.kind === "accent" ? "alt" : item.kind === "secondary" ? "secondary" : "";
    button.addEventListener("click", () => { void item.action(); });
    return button;
  }));
}

function hasSeenHint() {
  try { return localStorage.getItem("swerveandflip:hint") === "1"; }
  catch { return false; }
}
function rememberHint() {
  try { localStorage.setItem("swerveandflip:hint", "1"); }
  catch { /* Storage can be unavailable in an embedded webview. */ }
}
function snapshot(s: Sim): FigState {
  return { x: s.x, y: s.y, theta: s.theta, omega: s.omega, vy: s.vy, grounded: s.grounded, squat: s.squat, hold: s.hold };
}
function interpolate(p: FigState, c: FigState, amount: number): FigState {
  const wrapped = ((((c.theta - p.theta + 180) % 360) + 360) % 360) - 180;
  return { x: p.x + (c.x - p.x) * amount, y: p.y + (c.y - p.y) * amount,
    theta: p.theta + wrapped * amount, omega: c.omega, vy: c.vy,
    grounded: c.grounded, squat: c.squat, hold: c.hold };
}

function showLoggedOut(message = "Please sign in to Reddit to play Swerve and Flip.") {
  showDifficultyPicker(false);
  loginError = message;
  hud.textContent = message;
  notice.textContent = "Your run and score cannot be saved until Reddit sign-in is available.";
  setButtons([{ label: "Try again", action: () => { void menu(); }, kind: "primary" }]);
}

async function menu() {
  const loadId = ++menuLoadId;
  board = null; card = null; resultEvents = null; resultShareToken = null; running = false; hinting = false; sim = null; dying = 0; shared = false; loginError = null;
  showDifficultyPicker(true);
  difficultySelect.disabled = true;
  setButtons([]);
  hud.textContent = `Loading ${DIFFICULTY_LABELS[selectedDifficulty]} mode…`;
  notice.textContent = "";
  rig.reset();
  const response = await api<InitData>(`/api/init?difficulty=${selectedDifficulty}`);
  if (loadId !== menuLoadId) return;
  if (response.status === 401) { showLoggedOut(); return; }
  if (!response.ok) {
    loginError = response.data.error ?? "The game could not load.";
    hud.textContent = loginError;
    notice.textContent = "Try again in a moment.";
    setButtons([{ label: "Try again", action: () => { void menu(); }, kind: "primary" }]);
    return;
  }
  init = response.data;
  difficultySelect.value = init.difficulty;
  difficultySelect.disabled = false;
  selectedDifficulty = init.difficulty;
  difficultyDescription.textContent = DIFFICULTY_DESCRIPTIONS[selectedDifficulty];
  currentState = previousState = { ...REST, y: groundAt(init.arena, 0) };
  cam.x = 0;
  cam.y = groundAt(init.arena, 0) * 0.8;
  const best = init.best === null ? "" : ` · best ${(init.best / 10).toFixed(1)} m`;
  const runLabel = `${init.runsToday} run${init.runsToday === 1 ? "" : "s"} played`;
  hud.textContent = `${DIFFICULTY_LABELS[init.difficulty]} mode · Daily ${init.date} · ${runLabel} · unlimited · first 3 shareable across modes · streak ${init.streak}${best}`;
  const menuButtons: ButtonSpec[] = [
    { label: "Start run", action: startRun, kind: "primary" },
    { label: "How to Play", action: openGuide, kind: "secondary" },
    { label: "Leaderboard", action: openBoard, kind: "secondary" },
  ];
  setButtons(menuButtons);
}

function openGuide() {
  if (!init) return;
  showDifficultyPicker(false);
  hinting = "guide";
  hud.textContent = "How to Play";
  notice.textContent = `${DIFFICULTY_LABELS[init.difficulty]}: ${DIFFICULTY_DESCRIPTIONS[init.difficulty]}. Easy is the most forgiving; Hard is also much easier than before, while Nightmare remains the strictest. Left/A/← is BACK; right/D/→ is FRONT. Tap for a nudge, hold for a flip, and tap the opposite side to brake. Land upright and travel as far as you can. Runs are unlimited; only your first three submitted runs across all modes each UTC day can be shared. Please do not play while walking or driving.`;
  const guideButtons: ButtonSpec[] = [{ label: "Start a run", action: () => { hinting = false; startRun(); }, kind: "primary" }];
  guideButtons.push({ label: "Back to menu", action: () => { void menu(); }, kind: "secondary" });
  setButtons(guideButtons);
}

function startRun() {
  if (!init || loginError) return;
  showDifficultyPicker(false);
  sim = new Sim(init.arena, init.difficulty);
  events = [];
  resultEvents = null;
  card = null;
  board = null;
  shared = false;
  dying = 0;
  previousState = currentState = snapshot(sim);
  rig.reset();
  cam.x = 0;
  notice.textContent = "";
  if (!hasSeenHint()) {
    hinting = "firstRun";
    hud.textContent = "How to play";
    notice.textContent = `${DIFFICULTY_LABELS[init.difficulty]} mode · ${DIFFICULTY_DESCRIPTIONS[init.difficulty]}. Left/A/← = BACK; right/D/→ = FRONT. Tap to nudge, hold to flip, and tap the other side to brake. Land upright to keep moving. Runs are unlimited; only your first three submitted runs across all modes each UTC day can be shared. Please do not play while walking or driving.`;
    setButtons([{ label: "Got it, start", action: () => { rememberHint(); hinting = false; beginRun(); }, kind: "primary" }]);
    return;
  }
  beginRun();
}

function beginRun() {
  if (!init) return;
  sim = new Sim(init.arena, init.difficulty);
  events = [];
  previousState = currentState = snapshot(sim);
  acc = 0;
  running = true;
  hinting = false;
  notice.textContent = `Use the left or right half of the scene. ${DIFFICULTY_LABELS[init.difficulty]} mode · ${DIFFICULTY_DESCRIPTIONS[init.difficulty]}. Sharing is optional and available only for your first three submitted runs across all modes each UTC day.`;
  hud.textContent = `${DIFFICULTY_LABELS[init.difficulty]} mode · Tap left or right to keep moving.`;
  setButtons([]);
  cv.focus({ preventScroll: true });
}

function recordInput(code: -1 | 0 | 1) {
  if (!running || !sim || sim.done || events.length >= 3990) return;
  sim.input(code);
  events.push([sim.t, code]);
}
function press(code: -1 | 1) { recordInput(code); }
function release(code: -1 | 1) {
  if (!running || !sim || sim.done || sim.hold !== code || events.length >= 3990) return;
  recordInput(0);
}
function sideOf(e: PointerEvent): -1 | 1 {
  const bounds = cv.getBoundingClientRect();
  return e.clientX - bounds.left < bounds.width / 2 ? -1 : 1;
}
const pointers = new Map<number, -1 | 1>();
cv.addEventListener("pointerdown", (event) => {
  if (!running) return;
  const side = sideOf(event);
  pointers.set(event.pointerId, side);
  try { cv.setPointerCapture(event.pointerId); } catch { /* Capture is not supported in every embedded browser. */ }
  press(side);
});
function endPointer(event: PointerEvent) {
  const side = pointers.get(event.pointerId);
  pointers.delete(event.pointerId);
  if (side) release(side);
}
cv.addEventListener("pointerup", endPointer);
cv.addEventListener("pointercancel", endPointer);
cv.addEventListener("lostpointercapture", endPointer);

const keysDown = new Set<string>();
window.addEventListener("keydown", (event) => {
  if (event.repeat || keysDown.has(event.code)) return;
  if (event.code === "ArrowRight" || event.code === "KeyD") { event.preventDefault(); keysDown.add(event.code); press(1); }
  else if (event.code === "ArrowLeft" || event.code === "KeyA") { event.preventDefault(); keysDown.add(event.code); press(-1); }
});
window.addEventListener("keyup", (event) => {
  if (!keysDown.delete(event.code)) return;
  if (event.code === "ArrowRight" || event.code === "KeyD") release(1);
  else if (event.code === "ArrowLeft" || event.code === "KeyA") release(-1);
});
window.addEventListener("blur", () => {
  for (const side of pointers.values()) release(side);
  pointers.clear();
  if (sim?.hold) release(sim.hold);
  keysDown.clear();
});

async function endRun() {
  if (!sim || !init) return;
  const finishedEvents = events.slice();
  running = false;
  dying = 1;
  notice.textContent = "Run submitted. Your figure is tumbling gently while the score is checked.";
  const submission = api<{
    dm: number; ticks: number; reason: "fall" | "idle" | "cap"; flips: number; backs: number; hops: number;
    best: number; runNumber: number; shareToken: string | null; date: string; difficulty: Difficulty;
    streak: number; rank: number | null; total: number;
  }>("/api/submit", { method: "POST", body: JSON.stringify({ ev: finishedEvents, date: init.date, difficulty: init.difficulty }) });
  await new Promise((resolve) => setTimeout(resolve, 900));
  const response = await submission;
  dying = 0;
  if (response.status === 401) { showLoggedOut("Please sign in to Reddit to save your run."); return; }
  if (!response.ok) {
    hud.textContent = response.data.error ?? "Your score could not be saved.";
    notice.textContent = "The run ended, but the Reddit server did not accept the score.";
    setButtons([{ label: "Menu", action: () => { void menu(); }, kind: "primary" }]);
    return;
  }
  const result = response.data;
  resultEvents = finishedEvents;
  resultShareToken = result.shareToken;
  card = { date: result.date, difficulty: result.difficulty, dm: result.dm, best: result.best, rank: result.rank, total: result.total,
    streak: result.streak, runNumber: result.runNumber, shareAvailable: Boolean(result.shareToken), flips: result.flips, backs: result.backs,
    reason: result.reason, ticks: result.ticks };
  cardDirty = true;
  hud.textContent = "";
  notice.textContent = result.shareToken
    ? `Optional: Share score posts this fixed ${DIFFICULTY_LABELS[result.difficulty]}-mode score as a reply from your Reddit account. Only the first three runs across all modes each UTC day are eligible.`
    : "This run is not eligible for sharing. Only the first three submitted runs across all modes each UTC day can be shared.";
  const endButtons: ButtonSpec[] = [
    { label: "Run again", action: async () => { await menu(); startRun(); }, kind: "primary" },
  ];
  if (result.shareToken) endButtons.push({ label: "Share score", action: shareScore, kind: "accent" });
  endButtons.push(
    { label: "Save image", action: saveImage, kind: "secondary" },
    { label: "Leaderboard", action: openBoard, kind: "secondary" },
    { label: "Menu", action: () => { void menu(); }, kind: "secondary" },
  );
  setButtons(endButtons);
}

async function openBoard() {
  showDifficultyPicker(false);
  previousButtons = currentButtons;
  previousNotice = notice.textContent ?? "";
  notice.textContent = `Loading today’s ${DIFFICULTY_LABELS[selectedDifficulty]} leaderboard…`;
  const rowsResponse = await api<BoardRow[]>(`/api/leaderboard?difficulty=${selectedDifficulty}`);
  if (rowsResponse.status === 401) { showLoggedOut(); return; }
  const meResponse = await api<InitData>(`/api/init?difficulty=${selectedDifficulty}`);
  if (!rowsResponse.ok || !meResponse.ok) {
    notice.textContent = rowsResponse.data.error ?? meResponse.data.error ?? "The leaderboard could not load.";
    setButtons([{ label: "Back", action: () => { showDifficultyPicker(!card && !sim && !hinting); notice.textContent = previousNotice; setButtons(previousButtons); }, kind: "primary" }]);
    return;
  }
  const me = meResponse.data;
  board = { rows: rowsResponse.data as BoardRow[], me: { rank: me.rank ?? null, total: me.total, best: me.best ?? null } };
  boardDirty = true;
  notice.textContent = `Today’s top ten in ${DIFFICULTY_LABELS[selectedDifficulty]} mode. Your current standing is shown below.`;
  setButtons([{ label: "Back", action: () => { board = null; cardDirty = true; boardDirty = false; showDifficultyPicker(!card && !sim && !hinting); notice.textContent = previousNotice; setButtons(previousButtons); }, kind: "primary" }]);
}

async function shareScore() {
  if (!card || !resultEvents || !resultShareToken || shared) return;
  const buttonEl = Array.from(btns.querySelectorAll("button")).find((item) => item.textContent === "Share score") as HTMLButtonElement | undefined;
  if (buttonEl) buttonEl.disabled = true;
  const response = await api<{ id: string }>("/api/share", {
    method: "POST",
    body: JSON.stringify({ ev: resultEvents, date: card.date, shareToken: resultShareToken, difficulty: card.difficulty }),
  });
  if (response.status === 401) { showLoggedOut("Please sign in to Reddit before sharing a score."); return; }
  if (!response.ok) {
    notice.textContent = response.data.error ?? "Could not post the score. Try again later.";
    if ([403, 409, 503].includes(response.status)) {
      resultShareToken = null;
      buttonEl?.remove();
    } else if (buttonEl) buttonEl.disabled = false;
    return;
  }
  shared = true;
  resultShareToken = null;
  notice.textContent = "Posted as your Reddit account, as a reply to the game’s sticky comment.";
}

async function saveImage() {
  if (!card) return;
  const image = document.createElement("canvas");
  image.width = W * 2; image.height = H * 2;
  const ctx = image.getContext("2d");
  if (!ctx) { notice.textContent = "Could not prepare the result image."; return; }
  ctx.scale(2, 2);
  drawCard(ctx, W, H, card);
  const blob = await new Promise<Blob | null>((resolve) => image.toBlob(resolve, "image/png"));
  if (!blob) { notice.textContent = "Could not make the result image."; return; }
  const filename = `swerveandflip-${card.date}.png`;
  try {
    const file = new File([blob], filename, { type: "image/png" });
    const shareNav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (shareNav.canShare?.({ files: [file] }) && navigator.share) {
      await navigator.share({ files: [file], title: "Swerve and Flip score" });
      notice.textContent = "Result image shared.";
      return;
    }
  } catch { /* Fall through to download if native sharing is unavailable or cancelled. */ }
  try {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename;
    document.body.append(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice.textContent = "Result image saved if your browser allows downloads.";
  } catch {
    notice.textContent = "This embedded browser could not save the image.";
  }
}

function drawMenuScene(arena: Arena) {
  drawWorld(g, arena, cam.x, W, H, cam.y);
  g.fillStyle = "rgba(7,13,32,.62)"; g.beginPath(); g.roundRect(36, 32, 350, 127, 20); g.fill();
  g.fillStyle = "#f7f9ff"; g.textAlign = "left"; g.textBaseline = "alphabetic";
  g.font = "900 34px system-ui, sans-serif"; g.fillText("SWERVE", 58, 78);
  g.fillStyle = "#ffad81"; g.fillText("AND FLIP", 58, 119);
  g.fillStyle = "#dce4f8"; g.font = "600 14px system-ui, sans-serif"; g.fillText("A small nudge. A big landing.", 60, 145);
  const state = { ...REST, y: groundAt(arena, 0) };
  rig.update(state, 1 / 60, cam);
  rig.draw(g, state);
}

function render(dt: number) {
  if (board) {
    if (boardDirty) {
      drawBoard(g, W, H, init?.date ?? FALLBACK_DATE, selectedDifficulty, board.rows, board.me, () => { boardDirty = true; });
      boardDirty = false;
    }
    return;
  }
  if (card) {
    if (cardDirty) { drawCard(g, W, H, card); cardDirty = false; }
    return;
  }
  const arena = init?.arena ?? generateArena(FALLBACK_DATE);
  if (loginError) { drawWorld(g, arena, 0, W, H); return; }
  if (!init) { drawWorld(g, arena, 0, W, H); return; }
  if (!sim) { drawMenuScene(arena); return; }

  const state = running ? interpolate(previousState, currentState, acc / STEP) : currentState;
  const tumble = Math.min(1, dying / 54);
  const view = dying ? { ...state, theta: state.theta * (1 - tumble), omega: 0 } : state;
  const lie = dying ? Math.sign(state.theta || 1) * (Math.PI / 2) * tumble : 0;
  cam.x += (view.x - cam.x) * (1 - Math.exp(-dt * 7));
  const targetY = groundAt(arena, view.x) * 0.8 + view.y * 0.15;
  cam.y += (targetY - cam.y) * (1 - Math.exp(-dt * 4));
  drawWorld(g, arena, cam.x, W, H, cam.y);
  rig.update(view, dt, cam, dying ? tumble : 0);
  rig.draw(g, view, lie);

  if (running && sim && !sim.done) {
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    g.font = "850 29px system-ui, sans-serif";
    g.fillText(`${sim.x >= 0 ? "+" : ""}${(toDm(sim.x) / 10).toFixed(1)} m`, 20, 42);
    g.font = "650 14px system-ui, sans-serif"; g.fillStyle = "#e6ebfa"; g.fillText(`${sim.flips} flips`, 22, 64);
    const left = IDLE_T - (sim.t - sim.lastInput);
    if (left < 360) {
      g.fillStyle = "rgba(5,10,24,.76)"; g.beginPath(); g.roundRect(W - 218, 20, 198, 40, 11); g.fill();
      g.fillStyle = left < 180 ? "#ff6477" : "#ffd166"; g.beginPath(); g.roundRect(W - 208, 27, 178 * Math.max(0, left / 360), 7, 4); g.fill();
      g.font = "800 16px system-ui, sans-serif"; g.textAlign = "right"; g.fillStyle = "#fff";
      g.fillText(`Tap! ${Math.ceil(left / TICKS_PER_SEC)}`, W - 28, 54); g.textAlign = "left";
    }
  }
  if (hinting) drawHint(g, hinting === "firstRun", init?.difficulty ?? DEFAULT_DIFFICULTY);
}

function frame(ts: number) {
  const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 1 / TICKS_PER_SEC;
  lastTs = ts;
  if (running && sim) {
    acc = Math.min(acc + dt * 1000, 100);
    while (acc >= STEP && !sim.done) {
      acc -= STEP;
      previousState = currentState;
      sim.step();
      currentState = snapshot(sim);
    }
    if (sim.done) void endRun();
  }
  if (dying > 0) dying++;
  render(dt);
  requestAnimationFrame(frame);
}

void menu().finally(() => requestAnimationFrame(frame));
