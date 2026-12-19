import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { newBot, stepBot } from '../src/sim/bot';
import { makeCity, PITCH } from '../src/sim/city';
import { KINDS, type Kind } from '../src/sim/kinds';
import { newPlayer, noInput, stepPlayer, type MoveEvent } from '../src/sim/player';

const city = makeCity(), rua = makeCity(7, false) /* sem a roda-gigante, que fica no caminho do balanço */, DT = 1 / 120, street = PITCH / 2;
/** Prédio furado conta só pelas partes maciças. */
const macico = city.boxes.flatMap((b) => city.furos.find((f) => f.box === b)?.partes ?? [b]);
const inside = (p: Vector3) => macico.some((b) => p.x > b.x0 + 0.1 && p.x < b.x1 - 0.1 && p.y > b.y0 + 0.1 && p.y < b.y1 - 0.1 && p.z > b.z0 + 0.1 && p.z < b.z1 - 0.1);

/** Gruda numa fachada ao lado da rua e fica segurando. */
function hang(kind: Kind, seconds: number, speed = 25) {
  const p = newPlayer(street, 45, 265, kind), i = { ...noInput(), z: 1, pitch: 0.35, web: true }, ev: MoveEvent[] = []; p.vel.set(0, 0, -speed);
  let top = 0, turned = 0, last: number | null = null, anchor: Vector3 | null = null; const track: Vector3[] = [];
  for (let t = 0; t < seconds; t += DT) {
    stepPlayer(p, i, rua, DT, ev); top = Math.max(top, p.vel.length()); track.push(p.pos.clone());
    if (p.web) { anchor = p.web.point; const a = Math.atan2(p.pos.y - anchor.y, p.pos.z - anchor.z); if (last !== null) turned += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; }
  }
  return { p, ev, top, turned, track, anchor };
}

describe('todo bicho se move igual', () => {
  it('todos dão a volta completa no ponto', () => {
    for (const kind of KINDS) { let best = 0; for (const s of [25, 35, 45]) best = Math.max(best, Math.abs(hang(kind, 8, s).turned)); expect(best).toBeGreaterThan(Math.PI * 2); }
  });
  it('com os mesmos botões, os quatro fazem o mesmo caminho', () => {
    const path = (kind: Kind) => {
      const p = newPlayer(street, 60, 150, kind), i = noInput(), out: number[] = []; p.vel.set(0, 0, -20);
      for (let n = 0; n < 40 / DT; n++) { const t = n * DT; i.z = 1; i.x = Math.sin(t * 0.7); i.yaw = Math.sin(t * 0.3) * 2; i.pitch = 0.4; i.web = t % 2.1 < 1.3; i.jump = t % 1.7 > 1.5; i.dive = t % 5 > 4.2; stepPlayer(p, i, city, DT, []); if (n % 60 === 0) out.push(...p.pos.toArray(), ...p.vel.toArray()); }
      return out;
    };
    const rato = path('rato'); for (const kind of KINDS) expect(path(kind)).toEqual(rato);
  });
  it('girar preso sem parar não cria velocidade infinita', () => { for (const s of [25, 45, 60]) expect(hang('gato', 8.5, s).top).toBeLessThan(85); });
});

it('bots de todo bicho cruzam a cidade voando', () => {
  const rows = KINDS.flatMap((kind) => [1, 2].map((seed) => {
    const b = newBot(seed), p = newPlayer(street, 60, seed * 60 - 90, kind), ev: MoveEvent[] = [], center = new Vector3(34, 50, 0); let sum = 0, ground = 0, wall = 0, clip = 0, still = 0, longest = 0; const n = 40 / DT, t0 = performance.now();
    for (let i = 0; i < n; i++) { stepBot(b, p, center, city, DT); stepPlayer(p, b.input, city, DT, ev); const s = p.vel.length(); sum += s; if (p.mode === 'chao') ground++; if (p.mode === 'parede') wall++; if (inside(p.pos)) clip++; still = s < 4 ? still + DT : 0; longest = Math.max(longest, still); }
    return { kind, avg: +(sum / n).toFixed(1), ground: +(ground / n).toFixed(3), wall: +(wall / n).toFixed(3), clip, longest: +longest.toFixed(2), ms: +((performance.now() - t0) / 40).toFixed(1), webs: ev.filter((e) => e.type === 'teia').length, water: ev.filter((e) => e.type === 'agua').length, nan: Number.isNaN(p.pos.x) };
  }));
  if (process.env.VER) console.table(rows);
  for (const r of rows) { expect(r.clip).toBe(0); expect(r.nan).toBe(false); expect(r.avg).toBeGreaterThan(22); expect(r.ground).toBeLessThan(0.08); expect(r.longest).toBeLessThan(1.5); expect(r.water).toBe(0); }
}, 60000);
