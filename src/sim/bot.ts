import { Vector3 } from 'three';
import { rng, type City } from './city';
import { noInput, stepPlayer, T, type Input, type MoveEvent, type Player } from './player';

/**
 * Bot de movimentação. Ele não tem física própria nem atalho: aperta os mesmos botões que a pessoa.
 * Para decidir, imagina alguns futuros curtos com a mesma simulação do jogo e escolhe o melhor.
 */
export interface Bot {
  input: Input; goal: Vector3; goalT: number; think: number; plan: Plan; planT: number; random: () => number;
  /** Para onde ele olha, já suavizado, para o corpo e a cabeça. */
  lookYaw: number; lookPitch: number;
  /** Velocidade que ele tenta manter, em m/s. */
  pace: number;
}
interface Plan { turn: number; pitch: number; web: boolean; dive: boolean; jump: boolean; release: number }

const P = (turn: number, pitch: number, web: boolean, dive = false, jump = false, release = 0.5): Plan => ({ turn, pitch, web, dive, jump, release });
const FREE: Plan[] = [
  P(0, 0.5, true), P(0.45, 0.45, true), P(-0.45, 0.45, true), P(0.9, 0.4, true), P(-0.9, 0.4, true), P(0, 0.9, true),
  P(0, 0.2, false), P(0, 0, false, true), P(0.7, 0, false), P(-0.7, 0, false), P(0, 0.4, false, false, true),
];
const HELD: Plan[] = [P(0, 0.3, true, false, false, 0.35), P(0, 0.3, true, false, false, 0.65), P(0, 0.3, false), P(0.8, 0.3, true), P(-0.8, 0.3, true), P(0, 0.3, false, true)];
const THINK = 0.16, LOOKAHEAD = 1.5, COARSE = 1 / 40;

export const newBot = (seed: number): Bot => {
  const random = rng(seed);
  return { input: noInput(), goal: new Vector3(), goalT: 0, think: random() * THINK, plan: FREE[0], planT: 0, random, lookYaw: 0, lookPitch: 0, pace: 30 };
};

const copy = (p: Player): Player => ({ ...p, pos: p.pos.clone(), vel: p.vel.clone(), normal: p.normal.clone(), web: p.web && { ...p.web, dir: p.web.dir.clone(), ...(p.web.peca !== undefined && { point: p.web.point.clone(), normal: p.web.normal.clone() }) }, trilho: p.trilho && { ...p.trilho } });
const heading = (p: Player, goal: Vector3) => Math.atan2(-(goal.x - p.pos.x), -(goal.z - p.pos.z));

/** Traduz o plano em botões. Depois do começo, cai no hábito: balança, solta subindo e emenda outra. */
function press(p: Player, plan: Plan, t: number, yaw: number, out: Input) {
  const fresh = t < 0.4, speed = p.vel.length(), climb = speed > 1 ? p.vel.y / speed : 0;
  out.x = 0; out.z = 1; out.yaw = yaw + (fresh ? plan.turn : 0); out.pitch = plan.pitch; out.fire = false;
  out.dive = fresh && plan.dive && !p.web;
  if (p.web) { out.web = fresh && !plan.web ? false : !(climb > plan.release && p.web.t > 0.3); out.jump = false; }
  else {
    // Precisa soltar o botão por um instante para valer como outro aperto.
    out.web = p.prevWeb && !p.webWant ? false : fresh ? plan.web : p.vel.y < 4;
    out.jump = p.prevJump ? false : p.mode === 'chao' ? true : p.mode === 'parede' ? t > 0.15 && p.vel.y < 9 : fresh && plan.jump && p.airJump;
  }
}

const trial = noInput(), dump: MoveEvent[] = [];
function imagine(p: Player, plan: Plan, goal: Vector3, city: City, pace: number) {
  const q = copy(p), from = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z), yaw = heading(p, goal), hora = city.hora; let bad = 0, sum = 0, n = 0;
  for (let t = 0; t < LOOKAHEAD; t += COARSE) {
    press(q, plan, t, t < 0.4 ? yaw : heading(q, goal), trial); city.hora += COARSE; stepPlayer(q, trial, city, COARSE, dump); n++; // o trem também anda no futuro que ele imagina
    const s = q.vel.length(); sum += Math.min(pace, s) - Math.max(0, s - pace) * 1.5;
    if (q.mode === 'chao') bad += 1.1; else if (q.mode === 'parede') bad += 0.45;
    if (q.pos.y < 16) bad += 0.5; if (q.pos.y > 150) bad += 0.4;
  }
  city.hora = hora; for (const e of dump) if (e.type === 'atropelado') bad += 12; dump.length = 0;
  const gained = from - Math.hypot(goal.x - q.pos.x, goal.z - q.pos.z);
  return Math.min(gained, pace * LOOKAHEAD) + (sum / n) * 0.9 - bad;
}

/** Escolhe um lugar novo em volta de `center`, para a briga ficar sempre perto de quem joga. */
function newGoal(b: Bot, p: Player, center: Vector3, city: City) {
  const a = b.random() * Math.PI * 2, d = 25 + b.random() * 85, lim = city.half - 45, c = (v: number) => Math.max(-lim, Math.min(lim, v));
  b.goal.set(c(center.x + Math.cos(a) * d), 0, c(center.z + Math.sin(a) * d)); b.goalT = 5 + b.random() * 3;
  // Destino colado nele não vale: passa direto e segue.
  if (Math.hypot(b.goal.x - p.pos.x, b.goal.z - p.pos.z) < 35) { b.goal.x = c(p.pos.x + Math.cos(a) * 80); b.goal.z = c(p.pos.z + Math.sin(a) * 80); }
}

export function stepBot(b: Bot, p: Player, center: Vector3, city: City, dt: number) {
  b.goalT -= dt; b.think -= dt; b.planT += dt;
  if (b.goalT <= 0 || Math.hypot(b.goal.x - p.pos.x, b.goal.z - p.pos.z) < 22) newGoal(b, p, center, city);
  if (b.think <= 0) {
    b.think = THINK * (0.8 + b.random() * 0.4);
    let best = -Infinity, pick = b.plan;
    for (const plan of p.web ? HELD : FREE) { const s = imagine(p, plan, b.goal, city, b.pace) + b.random() * 1.5; if (s > best) { best = s; pick = plan; } }
    b.plan = pick; b.planT = 0;
  }
  press(p, b.plan, b.planT, heading(p, b.goal), b.input);
  const turn = Math.atan2(Math.sin(b.input.yaw - b.lookYaw), Math.cos(b.input.yaw - b.lookYaw));
  b.lookYaw += turn * Math.min(1, 8 * dt); b.lookPitch += (Math.max(-0.5, Math.min(0.5, p.vel.y / T.fallMax)) - b.lookPitch) * Math.min(1, 6 * dt);
}
