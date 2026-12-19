import { Vector3 } from 'three';
import { raycast, rng, type City } from './city';

/** Qualquer coisa que leva tiro. */
export interface Victim { pos: Vector3; hp: number; dead: number; hit: number; radius: number }
export interface Target extends Victim { a: number; speed: number; cx: number; cz: number; rx: number; rz: number; y: number }
export interface ShotEvent { type: 'acertou' | 'estourou' | 'parede'; pos: Vector3; who?: Victim; /** Quantas balas do mesmo tiro pegaram. */ pellets: number }
/** Pombo cai com 2 tiros de fuzil, 4 balas de SMG ou 1 tiro de shotgun de perto. */
export const SHOT = { targetHp: 2, targetRadius: 1.7 };

export type GunId = 'fuzil' | 'smg' | 'shotgun';
export interface Gun {
  name: string; every: number; pellets: number;
  /** Abertura do tiro, em radianos. */
  spread: number; range: number;
  /** Dano de cada bala por distância: pares de metros e dano, em linha reta entre eles. */
  damage: [number, number][];
  /** Tranco na mão e na câmera. */
  kick: number;
}
/** Vida de uma pessoa: 12. De um bot: 8. Só o dano da shotgun cai com a distância. */
export const GUNS: Record<GunId, Gun> = {
  fuzil: { name: 'Fuzil', every: 0.1, pellets: 1, spread: 0, range: 340, damage: [[0, 1]], kick: 1 },
  smg: { name: 'SMG', every: 0.06, pellets: 1, spread: 0.02, range: 340, damage: [[0, 0.65]], kick: 0.6 },
  shotgun: { name: 'Shotgun', every: 0.85, pellets: 9, spread: 0.075, range: 90, damage: [[0, 1.4], [9, 1.4], [20, 0.75], [35, 0.3], [60, 0.07], [90, 0.03]], kick: 2.6 },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
/** Dano de uma bala a esta distância. */
export function damageAt(gun: GunId, dist: number) {
  const d = GUNS[gun].damage; if (dist <= d[0][0]) return d[0][1];
  for (let i = 1; i < d.length; i++) if (dist <= d[i][0]) { const [a, x] = d[i - 1], [b, y] = d[i]; return x + ((y - x) * (dist - a)) / (b - a); }
  return d[d.length - 1][1];
}

const place = (t: Target) => t.pos.set(t.cx + Math.cos(t.a) * t.rx, t.y + Math.sin(t.a * 3) * 7, t.cz + (Math.sin(t.a * 2) + Math.sin(t.a)) * t.rz * 0.5);

/** Alvos que voam em curva por cima das ruas, para treinar a mira acompanhando. */
export function makeTargets(count: number, half: number): Target[] {
  const r = rng(99);
  return Array.from({ length: count }, (_, i) => {
    const spread = half * (i < count / 2 ? 0.6 : 1.3);
    const t: Target = {
      pos: new Vector3(), hp: SHOT.targetHp, dead: 0, hit: 0, radius: SHOT.targetRadius, a: r() * 6.28, speed: 0.12 + r() * 0.14,
      cx: (r() - 0.5) * spread, cz: (r() - 0.5) * spread, rx: 50 + r() * 70, rz: 50 + r() * 70, y: 60 + r() * 60,
    };
    place(t); return t;
  });
}

const rel = new Vector3();
export function stepTargets(targets: Target[], dt: number) {
  for (const t of targets) {
    t.hit = Math.max(0, t.hit - dt * 6);
    if (t.dead > 0) { t.dead -= dt; if (t.dead <= 0) { t.hp = SHOT.targetHp; t.a += 2; } }
    t.a += t.speed * dt; place(t);
  }
}

const sideV = new Vector3(), upV = new Vector3(), ray = new Vector3();
/**
 * Tiro reto e instantâneo: acerta o que estiver na linha, sem queda e sem precisar mirar na frente. Devolve onde cada bala parou.
 * A shotgun abre em desenho fixo, só girado ao acaso: uma bala no meio e duas voltas em torno.
 */
export function fire(from: Vector3, dir: Vector3, targets: Victim[], others: Victim[], city: City, events: ShotEvent[], gun: GunId = 'fuzil', random: () => number = Math.random): Vector3[] {
  const g = GUNS[gun], ends: Vector3[] = [], hits = new Map<Victim, { pos: Vector3; pellets: number; damage: number }>(), spin = random() * Math.PI * 2;
  sideV.set(-dir.z, 0, dir.x); if (sideV.lengthSq() < 1e-6) sideV.set(1, 0, 0); sideV.normalize(); upV.crossVectors(sideV, dir);
  for (let n = 0; n < g.pellets; n++) {
    const inner = n <= 3, a = spin + (inner ? n / 3 : (n - 4) / Math.max(1, g.pellets - 4)) * Math.PI * 2, off = g.pellets === 1 ? g.spread * Math.sqrt(random()) : n === 0 ? 0 : g.spread * (inner ? 0.42 : 0.92);
    ray.copy(dir).addScaledVector(sideV, Math.cos(a) * off).addScaledVector(upV, Math.sin(a) * off).normalize();
    const wall = raycast(city, from.x, from.y, from.z, ray.x, ray.y, ray.z, g.range); let end = wall ? wall.t : g.range, struck: Victim | null = null;
    for (const list of [targets, others]) for (const t of list) {
      if (t.dead > 0) continue;
      const along = rel.copy(t.pos).sub(from).dot(ray);
      if (along < 0 || along > end || rel.addScaledVector(ray, -along).lengthSq() > t.radius ** 2) continue;
      end = along; struck = t;
    }
    const pos = from.clone().addScaledVector(ray, end); ends.push(pos);
    if (struck) { const h = hits.get(struck); if (h) { h.pellets++; h.damage += damageAt(gun, end); } else hits.set(struck, { pos, pellets: 1, damage: damageAt(gun, end) }); } else if (wall) events.push({ type: 'parede', pos, pellets: 1 });
  }
  for (const [who, h] of hits) {
    who.hp -= h.damage; who.hit = 1; const down = who.hp <= 1e-6; if (down) who.dead = 4;
    events.push({ type: down ? 'estourou' : 'acertou', pos: h.pos, who, pellets: h.pellets });
  }
  return ends;
}
