import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { newBot, stepBot } from '../src/sim/bot';
import { makeCity, PITCH } from '../src/sim/city';
import { newPlayer, stepPlayer, type MoveEvent } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120;
/** Prédio furado conta só pelas partes maciças. */
const macico = city.boxes.flatMap((b) => city.furos.find((f) => f.box === b)?.partes ?? [b]);
const inside = (p: Vector3) => macico.some((b) => p.x > b.x0 + 0.1 && p.x < b.x1 - 0.1 && p.y > b.y0 + 0.1 && p.y < b.y1 - 0.1 && p.z > b.z0 + 0.1 && p.z < b.z1 - 0.1);

it('bots cruzam a cidade rápido, quase sem encostar no chão', () => {
  const all = [1, 2, 3, 4, 5, 6].map((seed) => {
    const b = newBot(seed), p = newPlayer(PITCH / 2 * (seed % 2 ? 1 : -1), 60, seed * 40 - 140), ev: MoveEvent[] = [], center = new Vector3(34, 50, 0);
    let sum = 0, ground = 0, wall = 0, clip = 0, still = 0, longest = 0, worst = 0; const n = 45 / DT, t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const a = performance.now(); stepBot(b, p, center, city, DT); worst = Math.max(worst, performance.now() - a);
      stepPlayer(p, b.input, city, DT, ev); const s = p.vel.length(); sum += s;
      if (p.mode === 'chao') ground++; if (p.mode === 'parede') wall++; if (inside(p.pos)) clip++;
      still = s < 4 ? still + DT : 0; longest = Math.max(longest, still);
    }
    return { avg: sum / n, ground: ground / n, wall: wall / n, clip, longest, msPerSecond: (performance.now() - t0) / 45, worst, webs: ev.filter((e) => e.type === 'teia').length, perfect: ev.filter((e) => e.type === 'soltou' && e.perfect).length, water: ev.filter((e) => e.type === 'agua').length };
  });
  if (process.env.VER) console.table(all);
  for (const r of all) { expect(r.clip).toBe(0); expect(r.avg).toBeGreaterThan(27); expect(r.ground).toBeLessThan(0.06); expect(r.longest).toBeLessThan(1.5); expect(r.water).toBe(0); }
}, 60000);
