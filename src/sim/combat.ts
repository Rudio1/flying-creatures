import { Vector3 } from 'three';
import { raycast, rng, type City } from './city';

/** Qualquer coisa que leva tiro. */
export interface Victim { pos: Vector3; hp: number; dead: number; hit: number; radius: number }
export interface Target extends Victim { a: number; speed: number; cx: number; cz: number; rx: number; rz: number; y: number }
export interface ShotEvent { type: 'acertou' | 'estourou' | 'parede'; pos: Vector3; who?: Victim }
export const SHOT = { range: 340, every: 0.1, targetHp: 5, targetRadius: 1.7 };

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

/** Tiro reto e instantâneo: acerta o que estiver na linha, sem queda e sem precisar mirar na frente. Devolve onde parou. */
export function fire(from: Vector3, dir: Vector3, targets: Victim[], others: Victim[], city: City, events: ShotEvent[]): Vector3 {
  const wall = raycast(city, from.x, from.y, from.z, dir.x, dir.y, dir.z, SHOT.range);
  let end = wall ? wall.t : SHOT.range, struck: Victim | null = null;
  for (const list of [targets, others]) for (const t of list) {
    if (t.dead > 0) continue;
    const along = rel.copy(t.pos).sub(from).dot(dir);
    if (along < 0 || along > end || rel.addScaledVector(dir, -along).lengthSq() > t.radius ** 2) continue;
    end = along; struck = t;
  }
  const pos = from.clone().addScaledVector(dir, end);
  if (struck) {
    struck.hp--; struck.hit = 1;
    if (struck.hp <= 0) struck.dead = 4;
    events.push({ type: struck.hp <= 0 ? 'estourou' : 'acertou', pos, who: struck });
  } else if (wall) events.push({ type: 'parede', pos });
  return pos;
}
