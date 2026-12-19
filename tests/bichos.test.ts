import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { newBot, stepBot } from '../src/sim/bot';
import { makeCity, PITCH } from '../src/sim/city';
import { KINDS, KITS, type Kind } from '../src/sim/kinds';
import { newPlayer, noInput, stepPlayer, type MoveEvent } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120, street = PITCH / 2;
const inside = (p: Vector3) => city.boxes.some((b) => p.x > b.x0 + 0.1 && p.x < b.x1 - 0.1 && p.y > b.y0 + 0.1 && p.y < b.y1 - 0.1 && p.z > b.z0 + 0.1 && p.z < b.z1 - 0.1);

/** Gruda numa fachada ao lado da rua e fica segurando. */
function hang(kind: Kind, seconds: number, speed = 25) {
  const p = newPlayer(street, 45, 150, kind), i = { ...noInput(), z: 1, pitch: 0.35, web: true }, ev: MoveEvent[] = []; p.vel.set(0, 0, -speed);
  let top = 0, turned = 0, last: number | null = null, anchor: Vector3 | null = null; const track: Vector3[] = [];
  for (let t = 0; t < seconds; t += DT) {
    stepPlayer(p, i, city, DT, ev); top = Math.max(top, p.vel.length()); track.push(p.pos.clone());
    if (p.web) { anchor = p.web.point; const a = Math.atan2(p.pos.y - anchor.y, p.pos.z - anchor.z); if (last !== null) turned += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; }
  }
  return { p, ev, top, turned, track, anchor };
}

describe('cada bicho no seu jeito', () => {
  it('o gancho do cachorro puxa reto até o ponto e termina na parede ou por cima do telhado', () => {
    const r = hang('cachorro', 2.5); expect(r.anchor).not.toBeNull(); expect(r.top).toBeGreaterThan(44);
    const near = Math.min(...r.track.map((q) => q.distanceTo(r.anchor!))); expect(near).toBeLessThan(3);
    expect(r.ev.some((e) => e.type === 'parede' || (e.type === 'soltou' && e.perfect))).toBe(true);
  });
  it('a língua do sapo arremessa e segura enquanto aperta', () => {
    const r = hang('sapo', 1.2, 5); expect(r.anchor).not.toBeNull(); expect(r.top).toBeGreaterThan(28);
  });
  it('o rato dá a volta completa no ponto', () => {
    let best = 0; for (const s of [25, 35, 45]) best = Math.max(best, Math.abs(hang('rato', 8, s).turned));
    if (process.env.VER) console.log('volta do rato', best); expect(best).toBeGreaterThan(Math.PI * 2);
  });
  it('o sapo pula mais alto e o rato corre e escala mais rápido', () => {
    const jump = (k: Kind) => { const p = newPlayer(street, 0.95, 200, k), i = noInput(); let top = 0; for (let t = 0; t < 2; t += DT) { i.jump = t > 0.1; stepPlayer(p, i, city, DT, []); top = Math.max(top, p.pos.y); } return top; };
    expect(jump('sapo')).toBeGreaterThan(jump('gato') + 3);
    expect(KITS.rato.wallUp).toBeGreaterThan(KITS.gato.wallUp);
  });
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
