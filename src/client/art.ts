import { groundAt, type Arena } from "../shared/sim";

export const GROUND_Y = 342;
export const FIG_X = 286;
type G = CanvasRenderingContext2D;
export type Cam = { x: number; y: number };
export type FigState = {
  x: number; y: number; theta: number; omega: number; vy: number;
  grounded: boolean; squat: number; hold: number;
};

type V = [number, number];
type Pt = { x: number; y: number; px: number; py: number };
const R = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ease = (v: number, target: number, dt: number, rate: number) => v + (target - v) * (1 - Math.exp(-dt * rate));
const end = (p: V, ang: number, len: number): V => [p[0] + len * Math.sin(ang * R), p[1] + len * Math.cos(ang * R)];
const mix = (stand: number, crouch: number, up: number, down: number, tuck: number, w: { c: number; u: number; d: number; t: number }) =>
  lerp(lerp(lerp(lerp(stand, crouch, w.c), up, w.u), down, w.d), tuck, w.t);

export function drawWorld(g: G, arena: Arena, camX: number, width: number, height: number, camY = 0) {
  const sky = g.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#182448");
  sky.addColorStop(0.62, "#554b83");
  sky.addColorStop(1, "#f28f6f");
  g.fillStyle = sky;
  g.fillRect(0, 0, width, height);

  const sunGlow = g.createRadialGradient(640, 132, 6, 640, 132, 76);
  sunGlow.addColorStop(0, "rgba(255,226,181,.9)");
  sunGlow.addColorStop(0.34, "rgba(255,193,157,.34)");
  sunGlow.addColorStop(1, "rgba(255,193,157,0)");
  g.fillStyle = sunGlow;
  g.fillRect(550, 42, 180, 180);
  g.fillStyle = "#ffe4bf";
  g.beginPath(); g.arc(640, 132, 27, 0, Math.PI * 2); g.fill();

  // Layered far ridges create a little parallax without external art.
  for (let layer = 0; layer < 2; layer++) {
    g.beginPath();
    g.moveTo(0, height);
    const base = 282 + layer * 32 + camY * (layer ? 0.08 : 0.14);
    for (let sx = 0; sx <= width; sx += 8) {
      const x = sx + camX * (layer ? 0.16 : 0.08);
      const ridge = Math.sin(x / (layer ? 61 : 104)) * (layer ? 10 : 16) + Math.sin(x / (layer ? 131 : 197)) * (layer ? 19 : 28);
      g.lineTo(sx, base - ridge);
    }
    g.lineTo(width, height); g.closePath();
    g.fillStyle = layer ? "rgba(25,35,67,.44)" : "rgba(30,37,75,.54)";
    g.fill();
  }

  const groundY = (sx: number) => GROUND_Y - (groundAt(arena, camX + sx - FIG_X) - camY);
  g.beginPath(); g.moveTo(0, height);
  for (let sx = 0; sx <= width; sx += 5) g.lineTo(sx, groundY(sx));
  g.lineTo(width, height); g.closePath();
  const earth = g.createLinearGradient(0, 300, 0, height);
  earth.addColorStop(0, "#2b7957"); earth.addColorStop(1, "#183c36");
  g.fillStyle = earth; g.fill();
  g.strokeStyle = "#7bd49b"; g.lineWidth = 3; g.beginPath();
  for (let sx = 0; sx <= width; sx += 5) sx ? g.lineTo(sx, groundY(sx)) : g.moveTo(sx, groundY(sx));
  g.stroke();

  const first = Math.floor((camX - FIG_X) / 20);
  const last = Math.ceil((camX + width - FIG_X) / 20);
  g.textAlign = "center";
  for (let m = first; m <= last; m++) {
    const sx = m * 20 - camX + FIG_X;
    if (sx < -22 || sx > width + 22) continue;
    const top = groundY(sx);
    const major = m % 10 === 0;
    g.strokeStyle = major ? "rgba(255,255,255,.82)" : "rgba(226,244,232,.35)";
    g.lineWidth = major ? 2 : 1;
    g.beginPath(); g.moveTo(sx, top + 3); g.lineTo(sx, top + (major ? 23 : 11)); g.stroke();
    if (major) {
      g.fillStyle = "#f4fff7"; g.font = "700 12px system-ui, sans-serif";
      g.fillText(`${m} m`, sx, top + 39);
    }
  }
  g.textAlign = "left";
}

export class Rig {
  private crouch = 0;
  private land = 0;
  private landV = 0;
  private tuck = 0;
  private up = 0;
  private down = 0;
  private lean = 0;
  private headLag = 0;
  private launch = 0;
  private wasGrounded = true;
  private pose = { shoulder: [0, 0] as V, head: [0, 0] as V, kneeN: [0, 0] as V, footN: [0, 0] as V,
    kneeF: [0, 0] as V, footF: [0, 0] as V, elbN: [0, 0] as V, handN: [0, 0] as V,
    elbF: [0, 0] as V, handF: [0, 0] as V, reach: 24 };
  private hx = FIG_X;
  private hy = GROUND_Y - 26;
  private squash = 1;
  private time = 0;
  private cam: Cam = { x: 0, y: 0 };
  private scarf: Pt[] = [];
  private trail: { x: number; y: number; a: number }[] = [];
  private dust: { x: number; y: number; vx: number; vy: number; life: number }[] = [];

  reset() {
    this.crouch = this.land = this.landV = this.tuck = this.up = this.down = this.lean = this.headLag = this.launch = 0;
    this.wasGrounded = true; this.scarf = []; this.trail = []; this.dust = []; this.time = 0;
  }

  update(s: FigState, dt: number, cam: Cam, limp = 0) {
    dt = clamp(dt, 0.001, 0.05);
    const k = dt * 60;
    this.cam = cam; this.time += dt;
    if (s.grounded && !this.wasGrounded) {
      this.land = 0.95; this.landV = 0; this.spawnDust(8, 1);
    }
    if (!s.grounded && this.wasGrounded) {
      this.launch = 1; this.land = Math.min(this.land, 0.2); this.spawnDust(4, 0.6);
    }
    this.wasGrounded = s.grounded;

    // Underdamped landing spring: compress, overshoot gently, then settle.
    this.landV += (-230 * this.land - 15 * this.landV) * dt;
    this.land += this.landV * dt;
    this.launch = ease(this.launch, 0, dt, 9);
    this.crouch = ease(this.crouch, s.grounded ? clamp(s.squat / 6, 0, 1) : 0, dt, 34);
    const spin = clamp(Math.abs(s.omega) / 9, 0, 1);
    this.tuck = ease(this.tuck, s.grounded ? 0 : spin * spin * (3 - 2 * spin), dt, 16);
    this.up = ease(this.up, !s.grounded && s.vy > 0 ? 1 : 0, dt, 12);
    this.down = ease(this.down, !s.grounded && s.vy <= 0 ? 1 : 0, dt, 10);
    this.lean = ease(this.lean, s.grounded ? s.hold * 12 * this.crouch : clamp(-s.omega * 0.5, -10, 10) + s.hold * 5, dt, 11);
    this.headLag = ease(this.headLag, clamp(-s.omega * 1.3, -26, 26), dt, 8);

    const idle = s.grounded && s.squat === 0 && this.land < 0.05 ? Math.sin(this.time * 2.4) : 0;
    const w = { c: clamp(this.crouch * 0.85 + this.land, -0.35, 1.15), u: this.up * (1 - this.tuck),
      d: this.down * (1 - this.tuck), t: this.tuck };
    const aN = mix(6, 58, 26, 12, 86, w), bN = mix(4, 108, 40, 14, 126, w);
    const aF = mix(-6, 48, -24, -4, 96, w), bF = mix(4, 100, 64, 10, 131, w);
    const uN = mix(8 + idle * 3, -58, 168, 76, 58, w), eN = mix(18, 14, 10, 12, 108, w);
    const uF = mix(-10 - idle * 3, -42, 144, -78, 42, w), eF = mix(18, 20, 16, 12, 100, w);
    const hip: V = [0, 0], shoulder = end(hip, 180 + this.lean, 22);
    const head = end(end(shoulder, 180 + this.lean + this.headLag * 0.4, 4), 180 + this.lean + this.headLag, 10);
    const sh: V = [shoulder[0], shoulder[1] + 2];
    const kneeN = end(hip, lerp(aN, 38, limp), 13), footN = end(kneeN, lerp(aN - bN, 12, limp), 13);
    const kneeF = end(hip, lerp(aF, -20, limp), 13), footF = end(kneeF, lerp(aF - bF, -30, limp), 13);
    const elbN = end(sh, lerp(uN, 84, limp), 10), handN = end(elbN, lerp(uN + eN, 70, limp), 10);
    const elbF = end(sh, lerp(uF, -90, limp), 10), handF = end(elbF, lerp(uF + eF, -75, limp), 10);
    this.pose = { shoulder: sh, head, kneeN, footN, kneeF, footF, elbN, handN, elbF, handF,
      reach: Math.max(footN[1], footF[1]) };
    this.squash = s.grounded ? 1 - 0.06 * clamp(this.land, 0, 1) : 1 + clamp(s.vy * 0.014, -0.1, 0.16) + this.launch * 0.05;
    this.hx = FIG_X + (s.x - cam.x);
    const feet = GROUND_Y - (s.y - cam.y);
    this.hy = lerp(feet - this.pose.reach * this.squash, feet - 7, limp);
    this.stepScarf(s, k);
    this.stepEffects(s, dt, k);
  }

  private neckScreen(s: FigState): V {
    const n = end(this.pose.shoulder, 180 + this.lean + this.headLag * 0.4, 4);
    const a = s.theta * R;
    return [this.hx + n[0] * Math.cos(a) - n[1] * Math.sin(a), this.hy + n[0] * Math.sin(a) + n[1] * Math.cos(a)];
  }

  private stepScarf(s: FigState, k: number) {
    const [ax, ay] = this.neckScreen(s), count = 9, seg = 6.5;
    if (this.scarf.length !== count) this.scarf = Array.from({ length: count }, (_, i) => ({
      x: ax - i * seg * 0.32, y: ay + i * seg * 0.8, px: ax - i * seg * 0.32, py: ay + i * seg * 0.8,
    }));
    const root = this.scarf[0]; root.px = root.x; root.py = root.y; root.x = ax; root.y = ay;
    for (let i = 1; i < count; i++) {
      const p = this.scarf[i], vx = (p.x - p.px) * 0.93, vy = (p.y - p.py) * 0.93;
      p.px = p.x; p.py = p.y;
      p.x += vx - 0.06 * k + Math.sin(this.time * 7 + i) * 0.14 * k;
      p.y += vy + 0.1 * k;
    }
    for (let pass = 0; pass < 4; pass++) for (let i = 1; i < count; i++) {
      const a = this.scarf[i - 1], b = this.scarf[i];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      b.x = a.x + dx / d * seg; b.y = a.y + dy / d * seg;
    }
  }

  private spawnDust(n: number, power: number) {
    const feetY = this.hy + this.pose.reach * this.squash;
    for (let i = 0; i < n; i++) this.dust.push({ x: this.hx + (Math.random() - 0.5) * 18,
      y: feetY, vx: (Math.random() - 0.5) * 2.2 * power, vy: -(0.4 + Math.random()) * power, life: 1 });
  }

  private stepEffects(s: FigState, dt: number, k: number) {
    for (const d of this.dust) { d.x += d.vx * k; d.y += d.vy * k; d.vy += 0.035 * k; d.life -= dt * 2.3; }
    this.dust = this.dust.filter((d) => d.life > 0);
    if (Math.abs(s.omega) > 5) this.trail.push({ x: this.hx + this.pose.head[0], y: this.hy + this.pose.head[1], a: 1 });
    for (const t of this.trail) t.a -= dt * 4.5;
    this.trail = this.trail.filter((t) => t.a > 0).slice(-14);
  }

  draw(g: G, s: FigState, lie = 0) {
    const groundScreen = GROUND_Y - (s.y - this.cam.y) + 2;
    const height = clamp(s.grounded ? 0 : s.y, 0, 90);
    g.fillStyle = `rgba(0,0,0,${0.3 - height * 0.002})`;
    g.beginPath(); g.ellipse(this.hx, groundScreen, 16 - height * 0.08, 4.5, 0, 0, Math.PI * 2); g.fill();

    for (const d of this.dust) {
      g.fillStyle = `rgba(244,255,248,${0.36 * d.life})`;
      g.beginPath(); g.arc(d.x, d.y, 2.5 + (1 - d.life) * 4, 0, Math.PI * 2); g.fill();
    }
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      g.strokeStyle = `rgba(255,231,200,${0.48 * b.a})`; g.lineWidth = 2 + 5 * b.a; g.lineCap = "round";
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    for (let i = this.scarf.length - 1; i >= 1; i--) {
      const a = this.scarf[i - 1], b = this.scarf[i];
      g.strokeStyle = i % 2 ? "#ff8a5c" : "#ffc09f"; g.lineWidth = 1.7 + (9 - i) * 0.45; g.lineCap = "round";
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }

    const p = this.pose;
    g.save(); g.translate(this.hx, this.hy); g.rotate(s.theta * R + lie); g.scale(1 / Math.sqrt(this.squash), this.squash);
    const seg = (points: V[], width: number, color: string) => {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    };
    seg([[0, 0], p.kneeF, p.footF], 5, "#9fa9cf");
    seg([p.shoulder, p.elbF, p.handF], 4, "#9fa9cf");
    seg([[0, 1], p.shoulder], 8, "#f7f9ff");
    g.fillStyle = "#f7f9ff"; g.beginPath(); g.arc(p.head[0], p.head[1], 9.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#182448"; g.beginPath(); g.arc(p.head[0] + 3, p.head[1] - 1, 1.8, 0, Math.PI * 2); g.fill();
    seg([[0, 0], p.kneeN, p.footN], 5.5, "#f7f9ff");
    seg([p.shoulder, p.elbN, p.handN], 4.5, "#f7f9ff");
    g.restore();
  }
}

export function drawResting(g: G, sx: number, groundSy: number, lie: number) {
  const r = new Rig();
  const s: FigState = { x: 0, y: 0, theta: 0, omega: 0, vy: 0, grounded: true, squat: 0, hold: 0 };
  const cam = { x: FIG_X - sx, y: GROUND_Y - groundSy };
  for (let i = 0; i < 40; i++) r.update(s, 1 / 60, cam, lie);
  r.draw(g, s, lie * (Math.PI / 2));
}
