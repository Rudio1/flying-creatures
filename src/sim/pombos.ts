import { Vector3 } from 'three';
import { near, raycast, rng, type City } from './city';
import type { Victim } from './combat';
import { dentro, distAro, foraN, tortas } from './moveis';

/** Pombos comuns. Cada tela tem os seus. */
export const POMBO = {
  many: 14,
  /** Vida: 4 tiros de fuzil normal, 7 balas de SMG ou 1 tiro de shotgun de perto. Com 5, a pessoa achou demais, e com 2, de menos. Se o dano do fuzil mudar, mudar junto. */
  hp: 3.2, radius: 1.9,
  /** Metros por segundo, quanto vira por segundo e até onde enxerga. */
  speed: [11, 15.5], turn: 1.35, see: 34,
  /** Espaço que ele procura deixar para a asa, e o mínimo do corpo até qualquer parede, que nunca é furado. */
  wing: 3.8, body: 2,
  low: 16, high: 92,
};
export interface Pombo extends Victim { vel: Vector3; speed: number; /** Rumo e subida, em radianos. */ yaw: number; climb: number; spin: number; goal: Vector3; left: number; think: number; wantYaw: number; wantClimb: number; room: number; area: number }

const a = new Vector3(), b = new Vector3(), la = new Vector3(), lb = new Vector3(), away = new Vector3(), turnTo = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
const clampTo = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Distância até o prédio mais perto, dentro de `reach`. O sentido para fora dele fica em `away`. */
export function wallGap(city: City, p: Vector3, reach: number) {
  let best = reach; away.set(0, 0, 0);
  for (const o of near(city, p.x, p.z, reach)) {
    if (p.y > o.y1 + reach) continue; const dx = p.x - clampTo(p.x, o.x0, o.x1), dy = p.y - clampTo(p.y, o.y0, o.y1), dz = p.z - clampTo(p.z, o.z0, o.z1), d = Math.hypot(dx, dy, dz); if (d >= best) continue; best = d;
    if (d > 1e-6) { away.set(dx / d, dy / d, dz / d); continue; }
    // Dentro da caixa: sai pelo lado mais próximo.
    const out = [[o.x1 - p.x, 1, 0, 0], [p.x - o.x0, -1, 0, 0], [o.z1 - p.z, 0, 0, 1], [p.z - o.z0, 0, 0, -1], [o.y1 - p.y, 0, 1, 0]].reduce((m, q) => (q[0] < m[0] ? q : m)); away.set(out[1], out[2], out[3]); best = -out[0]; break;
  }
  // Trilho, trem, guindaste, roda-gigante e relógio.
  for (const q of tortas(city, p.x, p.y, p.z, reach)) {
  for (const a of q.aros) { const d = distAro(a, dentro(q.g, p, la), lb); if (d < best) { best = d; away.copy(foraN(q.g, lb)); } }
  for (const o of q.boxes) {
    dentro(q.g, p, la); const dx = la.x - clampTo(la.x, o.x0, o.x1), dy = la.y - clampTo(la.y, o.y0, o.y1), dz = la.z - clampTo(la.z, o.z0, o.z1), d = Math.hypot(dx, dy, dz); if (d >= best) continue; best = d; if (d > 1e-6) foraN(q.g, away.set(dx / d, dy / d, dz / d)); else { best = la.y - o.y1; away.set(0, 1, 0); }
  } }
  return best;
}
/** Quantos metros livres há numa direção, contando a largura das asas. */
function open(city: City, p: Vector3, yaw: number, climb: number, far: number) {
  const c = Math.cos(climb), dx = Math.sin(yaw) * c, dy = Math.sin(climb), dz = Math.cos(yaw) * c; let free = far;
  for (const [s, u] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // Os raios dos lados abrem em leque a partir dele: assim nenhum começa do outro lado de uma parede.
    a.set(dx * far + dz * s * POMBO.wing, dy * far + u * 2.6, dz * far - dx * s * POMBO.wing).normalize(); const h = raycast(city, p.x, p.y, p.z, a.x, a.y, a.z, far); if (h) free = Math.min(free, h.t);
  }
  return free;
}
function freeSpot(city: City, area: number, r: () => number, out: Vector3) {
  for (let i = 0; i < 60; i++) { out.set((r() * 2 - 1) * area, POMBO.low + r() * (POMBO.high - POMBO.low), (r() * 2 - 1) * area); if (wallGap(city, out, 8) >= 8) return out; }
  return out.setY(150);
}
/** Escolhe para onde passear: de preferência à frente, num lugar a que dá para ir em linha reta. */
function wander(p: Pombo, city: City, r: () => number) {
  let best = -Infinity; p.left = 14;
  for (let i = 0; i < 14; i++) {
    const yaw = p.yaw + (r() + r() - 1) * Math.PI, d = 45 + r() * 80; b.set(p.pos.x + Math.sin(yaw) * d, clampTo(p.pos.y + (r() * 2 - 1) * d * 0.3, POMBO.low, POMBO.high), p.pos.z + Math.cos(yaw) * d);
    const out = Math.max(0, Math.abs(b.x) - p.area, Math.abs(b.z) - p.area), free = open(city, p.pos, yaw, Math.atan2(b.y - p.pos.y, d), d), score = Math.min(free, d) / d * 2 + d / 125 - Math.abs(turnTo(yaw - p.yaw)) * 0.35 - out / 25 - (wallGap(city, b, 6) < 6 ? 1.5 : 0);
    if (score > best) { best = score; p.goal.copy(b); }
  }
}
function born(p: Pombo, city: City, r: () => number) { freeSpot(city, p.area, r, p.pos); p.hp = POMBO.hp; p.yaw = r() * Math.PI * 2; p.climb = p.spin = 0; p.room = p.left = p.think = 0; p.wantYaw = p.yaw; p.wantClimb = 0; p.vel.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).multiplyScalar(p.speed); }

const dice = rng(99);
export function makePombos(city: City, count = POMBO.many, r = dice): Pombo[] {
  return Array.from({ length: count }, (_, i) => {
    const p: Pombo = { pos: new Vector3(), vel: new Vector3(), hp: POMBO.hp, dead: 0, hit: 0, radius: POMBO.radius, speed: POMBO.speed[0] + r() * (POMBO.speed[1] - POMBO.speed[0]), yaw: 0, climb: 0, spin: 0, goal: new Vector3(), left: 0, think: 0, wantYaw: 0, wantClimb: 0, room: 0, area: city.half * (i < count / 2 ? 0.35 : 0.65) };
    born(p, city, r); p.think = (i % 8) * 0.015; return p;
  });
}

const YAWS = [0, 0.3, -0.3, 0.65, -0.65, 1.05, -1.05, 1.6, -1.6, 2.4, -2.4, Math.PI], CLIMBS = [0, 0.4, -0.35];
/** Voo livre: passeia entre pontos, olha à frente e contorna o que estiver no caminho, sempre virando aos poucos. */
export function stepPombos(list: Pombo[], city: City, dt: number, r = dice) {
  for (const p of list) {
    p.hit = Math.max(0, p.hit - dt * 6); if (p.dead > 0) { p.dead -= dt; if (p.dead > 0) continue; p.dead = 0; born(p, city, r); }
    p.left -= dt; if (p.left <= 0 || p.pos.distanceToSquared(p.goal) < 144) wander(p, city, r);
    if ((p.think -= dt) <= 0) {
      p.think += 0.12; const to = b.copy(p.goal).sub(p.pos), flat = Math.hypot(to.x, to.z), yaw = Math.atan2(to.x, to.z), climb = clampTo(Math.atan2(to.y, flat), -0.45, 0.4), see = Math.min(POMBO.see, flat + 6);
      p.room = open(city, p.pos, p.yaw, p.climb, 26); let best = -Infinity;
      if (open(city, p.pos, yaw, climb, see) >= see) { p.wantYaw = yaw; p.wantClimb = climb; }
      else for (const s of CLIMBS) for (const t of YAWS) {
        // Tampado: entre as direções, a mais livre que menos desvia do destino e de para onde já está indo.
        const y = p.yaw + t, c = clampTo(climb + s, -0.5, 0.6), free = open(city, p.pos, y, c, POMBO.see), score = Math.min(1, free / POMBO.see) * 3 - Math.abs(turnTo(y - yaw)) * 0.45 - Math.abs(t) * 0.4 - Math.abs(s) * 0.5; if (score > best) { best = score; p.wantYaw = y; p.wantClimb = c; }
      }
    }
    const tight = 1 - clampTo((p.room - 6) / 16, 0, 1), gap = wallGap(city, p.pos, 5.5); let yaw = p.wantYaw, climb = p.wantClimb;
    // Parede ao lado: abre um pouco para longe dela.
    if (gap < 5.5) { const k = (1 - gap / 5.5) * 1.3; yaw = Math.atan2(Math.sin(yaw) + away.x * k, Math.cos(yaw) + away.z * k); climb = clampTo(climb + away.y * k * 0.6, -0.5, 0.7); }
    if (p.pos.y < 9) climb = Math.max(climb, 0.3);
    const max = POMBO.turn * (1 + tight * 1.5); p.spin += (clampTo(turnTo(yaw - p.yaw) * 2.4, -max, max) - p.spin) * (1 - Math.exp(-5 * dt)); p.yaw = turnTo(p.yaw + p.spin * dt); p.climb += (climb - p.climb) * (1 - Math.exp(-2.2 * dt));
    const fast = p.speed * (1 - p.climb * 0.45) * (1 - tight * 0.45), v = p.vel.length() + (fast - p.vel.length()) * (1 - Math.exp(-2 * dt)), c = Math.cos(p.climb); p.vel.set(Math.sin(p.yaw) * c, Math.sin(p.climb), Math.cos(p.yaw) * c).multiplyScalar(v);
    p.pos.addScaledVector(p.vel, dt); p.pos.y = Math.max(4, p.pos.y);
    // Última garantia: o corpo nunca encosta em prédio. Perto demais, é levado para fora devagar.
    for (let i = 0; i < 3; i++) { const g = wallGap(city, p.pos, POMBO.wing); if (g >= POMBO.wing) break; if (g < POMBO.body) { p.pos.addScaledVector(away, POMBO.body - g + 1e-4); continue; } p.pos.addScaledVector(away, Math.min(POMBO.wing - g, 3 * dt)); break; }
  }
}
