import { Vector3 } from 'three';
import { raycast, type City, type Hit } from './city';

/** Qualquer coisa que leva tiro. */
export interface Victim { pos: Vector3; hp: number; dead: number; hit: number; radius: number }
export interface ShotEvent { type: 'acertou' | 'estourou' | 'parede'; pos: Vector3; who?: Victim; /** Quantas balas do mesmo tiro pegaram. */ pellets: number; /** Na parede: em que ela bateu. */ hit?: Hit }

export type GunId = 'fuzil' | 'smg' | 'shotgun';
export interface Gun {
  name: string; every: number; pellets: number;
  /** Abertura do tiro, em radianos. */
  spread: number; range: number;
  /** Dano de cada bala por distância: pares de metros e dano, em linha reta entre eles. */
  damage: [number, number][];
  /** Quantas vezes mais forte é o tiro com a arma dourada. */
  ouro: number;
  /** Tranco na mão e na câmera. */
  kick: number;
  /** Balas no pente e segundos para trocar ele. */
  pente: number; recarga: number;
  /** Arma que enche um cartucho por vez: segundos de cada um. */
  cartucho?: number;
}
/**
 * Vida de uma pessoa: 12. De um bot: 8. O dano cai com a distância: pouco no fuzil, que é a arma de longe, e bastante na SMG e na shotgun.
 * A shotgun é semiautomática, como a XM1014 do CS: cheia de perto, derruba com dois tiros, e com um só se estiver dourada.
 * O tiro normal perdeu 20% quando a arma dourada chegou, e quem faz manobra fica com mais do que havia antes.
 */
export const GUNS: Record<GunId, Gun> = {
  fuzil: { name: 'Fuzil', every: 0.1, pellets: 1, spread: 0, range: 340, damage: [[0, 0.8], [100, 0.8], [180, 0.56], [340, 0.4]], ouro: 1.15 / 0.8, kick: 1, pente: 30, recarga: 2 },
  smg: { name: 'SMG', every: 0.06, pellets: 1, spread: 0.02, range: 220, damage: [[0, 0.52], [25, 0.52], [45, 0.34], [70, 0.2], [110, 0.1], [220, 0.05]], ouro: 1.5, kick: 0.6, pente: 35, recarga: 1.6 },
  shotgun: { name: 'Shotgun', every: 0.4, pellets: 9, spread: 0.05, range: 130, damage: [[0, 0.8], [14, 0.8], [22, 0.56], [35, 0.32], [50, 0.19], [70, 0.1], [100, 0.04], [130, 0.02]], ouro: 1.7, kick: 2.2, pente: 7, recarga: 3.29, cartucho: 0.42 },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
/** Dano de uma bala a esta distância. */
export function damageAt(gun: GunId, dist: number, ouro = false) {
  const d = GUNS[gun].damage, k = ouro ? GUNS[gun].ouro : 1; if (dist <= d[0][0]) return d[0][1] * k;
  for (let i = 1; i < d.length; i++) if (dist <= d[i][0]) { const [a, x] = d[i - 1], [b, y] = d[i]; return (x + ((y - x) * (dist - a)) / (b - a)) * k; }
  return d[d.length - 1][1] * k;
}

const rel = new Vector3();
const sideV = new Vector3(), upV = new Vector3(), ray = new Vector3();
/**
 * Tiro reto e instantâneo: acerta o que estiver na linha, sem queda e sem precisar mirar na frente. Devolve onde cada bala parou.
 * A shotgun abre em desenho fixo, só girado ao acaso: uma bala no meio e duas voltas em torno.
 */
export function fire(from: Vector3, dir: Vector3, targets: Victim[], others: Victim[], city: City, events: ShotEvent[], gun: GunId = 'fuzil', random: () => number = Math.random, ouro = false): Vector3[] {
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
      // Alvo grande: a bala para na barriga, e não no meio dele.
      end = t.radius > 3 ? Math.max(0.5, along - Math.sqrt(t.radius ** 2 - rel.lengthSq()) * 0.8) : along; struck = t;
    }
    const pos = from.clone().addScaledVector(ray, end); ends.push(pos);
    if (struck) { const h = hits.get(struck); if (h) { h.pellets++; h.damage += damageAt(gun, end, ouro); } else hits.set(struck, { pos, pellets: 1, damage: damageAt(gun, end, ouro) }); } else if (wall) events.push({ type: 'parede', pos, pellets: 1, hit: wall });
  }
  for (const [who, h] of hits) {
    who.hp -= h.damage; who.hit = 1; const down = who.hp <= 1e-6; if (down) who.dead = 4;
    events.push({ type: down ? 'estourou' : 'acertou', pos: h.pos, who, pellets: h.pellets });
  }
  return ends;
}
