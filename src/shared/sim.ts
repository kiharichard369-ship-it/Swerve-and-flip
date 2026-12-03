// Deterministic simulation shared by the client and server. Keep gameplay math
// free of trigonometric functions so both runtimes replay identical event logs.
import { DEFAULT_DIFFICULTY, DIFFICULTY_RULES, type Difficulty, type DifficultyRules } from "./difficulty";

export const G = 0.5,
  JUMP_V = 7.5,
  SQUAT_T = 6;
export const TAP = 3.5,
  HOLD_T = 6,
  HOLD_A = 3.0;
export const OMEGA_MAX = 18,
  DRAG = 0.88,
  K = 0.25;
export const TOL = DIFFICULTY_RULES.hard.landingTolerance;
export const IDLE_T = 600,
  TICK_CAP = 18000;
export const PX_PER_M = 20;
export const W = 800,
  H = 450,
  TICKS_PER_SEC = 60;
export const HILL_MIN = 5,
  HILL_MAX = 11;

export type Wave = { a: number; f: number; p: number };
export type Arena = { wind: Wave[]; hills: Wave[] };
export type Ev = [number, -1 | 0 | 1];
export type End = "fall" | "idle" | "cap";

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateArena(dateKey: string): Arena {
  const r = rng(hash(`swerveandflip:${dateKey}`));
  const range = (a: number, b: number) => a + r() * (b - a);
  return {
    wind: [0, 1, 2].map(() => ({ a: range(0.03, 0.09), f: 1 / range(200, 700), p: r() })),
    hills: [0, 1, 2].map(() => ({ a: range(HILL_MIN, HILL_MAX), f: 1 / range(180, 520), p: r() })),
  };
}

const tri = (u: number) => Math.abs(u - Math.floor(u) - 0.5) * 4 - 1;
export const windAt = (a: Arena, t: number) => a.wind.reduce((s, w) => s + w.a * tri(t * w.f + w.p), 0);
export const groundAt = (a: Arena, x: number) => a.hills.reduce((s, w) => s + w.a * tri(x * w.f + w.p), 0);
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export class Sim {
  t = 0;
  x = 0;
  y = 0;
  vy = 0;
  theta = 0;
  omega = 0;
  grounded = true;
  squat = 0;
  rot = 0;
  hold: -1 | 0 | 1 = 0;
  holdStart = 0;
  lastInput = 0;
  hops = 0;
  flips = 0;
  backs = 0;
  done = false;
  reason: End | null = null;

  constructor(
    public arena: Arena,
    public difficulty: Difficulty = DEFAULT_DIFFICULTY,
    private readonly rules: DifficultyRules = DIFFICULTY_RULES[difficulty],
  ) {}

  input(code: -1 | 0 | 1) {
    if (this.done) return;
    this.lastInput = this.t;
    if (code === 0) {
      this.hold = 0;
      return;
    }
    this.hold = code;
    this.holdStart = this.t;
    this.omega += code * TAP;
  }

  clone() {
    return Object.assign(new Sim(this.arena, this.difficulty, this.rules), this);
  }

  private end(reason: End) {
    this.done = true;
    this.reason = reason;
  }

  step() {
    if (this.done) return;
    const held = this.hold !== 0 && this.t - this.holdStart >= HOLD_T;
    const rules = this.rules;
    let acc = this.grounded ? 0 : windAt(this.arena, this.t) * rules.windScale;
    if (held) acc += this.hold * HOLD_A;
    this.omega = Math.max(-OMEGA_MAX, Math.min(OMEGA_MAX, this.omega + acc));
    if (!held) this.omega *= this.grounded ? 0.8 : DRAG;

    if (this.grounded) {
      this.y = groundAt(this.arena, this.x);
      if (++this.squat >= SQUAT_T) {
        this.grounded = false;
        this.vy = JUMP_V;
        this.rot = 0;
        this.hops++;
      }
    } else {
      this.theta += this.omega;
      this.rot += this.omega;
      this.x += K * this.omega;
      this.vy -= G;
      this.y += this.vy;
      const gy = groundAt(this.arena, this.x);
      if (this.y <= gy && this.vy < 0) {
        this.y = gy;
        if (Math.abs(wrap(this.theta)) > rules.landingTolerance) {
          this.t++;
          this.end("fall");
          return;
        }
        const f = Math.round(this.rot / 360);
        if (f > 0) this.flips += f;
        else if (f < 0) this.backs -= f;
        this.theta = 0;
        this.omega = 0;
        this.grounded = true;
        this.squat = 0;
      }
    }

    this.t++;
    if (this.t - this.lastInput >= IDLE_T) this.end("idle");
    else if (this.t >= TICK_CAP) this.end("cap");
  }
}

export const toDm = (x: number) => Math.round(x / (PX_PER_M / 10));

export function simulate(
  arena: Arena,
  events: Ev[],
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
  rules: DifficultyRules = DIFFICULTY_RULES[difficulty],
) {
  const s = new Sim(arena, difficulty, rules);
  let i = 0;
  while (!s.done) {
    while (i < events.length && events[i][0] <= s.t) s.input(events[i++][1]);
    s.step();
  }
  return { dm: toDm(s.x), ticks: s.t, reason: s.reason as End, flips: s.flips, backs: s.backs, hops: s.hops };
}

export const rankScore = (dm: number, ticks: number) => dm * 100000 + (99999 - Math.min(ticks, 99999));

export function validate(body: unknown): Ev[] | null {
  const ev = (body as { ev?: unknown } | null)?.ev;
  if (!Array.isArray(ev) || ev.length > 4000) return null;
  let last = 0;
  for (const e of ev) {
    if (
      !Array.isArray(e) ||
      e.length !== 2 ||
      !Number.isInteger(e[0]) ||
      e[0] < last ||
      e[0] > TICK_CAP ||
      ![-1, 0, 1].includes(e[1])
    ) return null;
    last = e[0];
  }
  return ev as Ev[];
}
