import { writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { makeCity, rng } from '../src/sim/city';
import { makePombos, POMBO, stepPombos, wallGap } from '../src/sim/pombos';

const city = makeCity(), DT = 1 / 120;
describe('voo dos pombos', () => {
  it('nunca entra em prédio, nem encosta a asa por muito tempo, e voa sem trancos', () => {
    let steps = 0, tight = 0, low = Infinity, turn = 0, jump = 0, speed = 0, slow = 0; const deep: number[] = [];
    for (const seed of [1, 2, 3, 4]) {
      const r = rng(seed), list = makePombos(city, 14, r), was = list.map((p) => p.pos.clone()), dir = new Vector3(), old = list.map((p) => p.vel.clone().normalize());
      for (let t = 0; t < 150; t += DT) {
        stepPombos(list, city, DT, r);
        list.forEach((p, i) => {
          const gap = wallGap(city, p.pos, 6); steps++; low = Math.min(low, gap); if (gap < 3.3) tight++; if (gap < 2.5) deep.push(gap); jump = Math.max(jump, p.pos.distanceTo(was[i])); was[i].copy(p.pos); dir.copy(p.vel).normalize(); turn = Math.max(turn, dir.angleTo(old[i]) / DT); old[i].copy(dir); const v = p.vel.length(); speed += v; if (v < 5) slow++;
          if (Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) > city.half + 20 || p.pos.y > 135) throw new Error(`fugiu ${p.pos.toArray()}`);
        });
      }
    }
    if (process.env.VER) writeFileSync('medida.txt', JSON.stringify({ steps, menorVao: low, apertado: tight / steps, fundo: deep.length / steps, giroMax: turn, salto: jump / DT, velocidade: speed / steps, lento: slow / steps }, null, 1));
    expect(low).toBeGreaterThanOrEqual(POMBO.body - 0.01); expect(tight / steps).toBeLessThan(0.01); expect(turn).toBeLessThan(4); expect(jump / DT).toBeLessThan(30); expect(speed / steps).toBeGreaterThan(9);
  }, 60_000);
  it('derrubado, volta em outro lugar com a vida cheia e fora de prédio', () => {
    const list = makePombos(city, 3, rng(5)), at = list[0].pos.clone(); list[0].hp = 0; list[0].dead = 4; for (let t = 0; t < 3.9; t += DT) stepPombos(list, city, DT, rng(1)); expect(list[0].dead).toBeGreaterThan(0);
    for (let t = 0; t < 0.2; t += DT) stepPombos(list, city, DT, rng(1)); expect(list[0].dead).toBe(0); expect(list[0].hp).toBe(POMBO.hp); expect(list[0].pos.distanceTo(at)).toBeGreaterThan(5); expect(wallGap(city, list[0].pos, 6)).toBeGreaterThan(5);
  });
});
