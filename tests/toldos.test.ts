import { describe, expect, it } from 'vitest';
import { eventCode, eventFrom } from '../src/net/protocol';
import { awningAt, LONA, makeCity } from '../src/sim/city';
import { KINDS } from '../src/sim/kinds';
import { newPlayer, noInput, stepPlayer, T, type MoveEvent } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120;
const drop = (kind = KINDS[0], high = 30, fall = 0, dt = DT, out = 0.8) => { const a = city.awnings[5], p = newPlayer(a.x + a.nx * out, high, a.z + a.nz * out, kind), i = noInput(), ev: MoveEvent[] = []; p.vel.y = -fall; return { a, p, i, ev, run: (t: number, each?: () => void) => { for (let k = 0; k < Math.round(t / dt); k++) { stepPlayer(p, i, city, dt, ev); each?.(); } } }; };
const jumped = (ev: MoveEvent[]) => ev.filter((e) => e.type === 'toldo').length;

describe('toldos', () => {
  it('há muitos, sempre colados numa parede e virados para a rua', () => {
    expect(city.awnings.length).toBeGreaterThan(150); expect(makeCity().awnings).toEqual(city.awnings);
    for (const a of city.awnings) { expect(city.boxes.some((b) => b.y0 === 0 && a.x >= b.x0 && a.x <= b.x1 && a.z >= b.z0 && a.z <= b.z1)).toBe(true); expect(awningAt(city, a.x + a.nx, a.z + a.nz)!.y).toBeGreaterThan(LONA.y - LONA.fall); }
  });
  it('cair em cima arremessa bem alto, com os quatro bichos', () => {
    for (const kind of KINDS) { const g = drop(kind); let top = 0; g.run(1.2); g.run(3, () => { top = Math.max(top, g.p.pos.y); }); expect(jumped(g.ev)).toBeGreaterThan(0); expect(top).toBeGreaterThan(26); }
  });
  it('funciona em todos e também na queda mais rápida, com o passo grande dos bots', () => {
    for (const a of city.awnings) { const p = newPlayer(a.x + a.nx, 20, a.z + a.nz), ev: MoveEvent[] = [], i = noInput(); p.vel.y = -T.diveMax; i.dive = true; for (let k = 0; k < 40 && !jumped(ev); k++) stepPlayer(p, i, city, 1 / 40, ev); expect(jumped(ev)).toBe(1); expect(p.vel.y).toBeGreaterThan(30); }
  });
  it('mergulhar sobe mais, e repetir nunca passa do limite', () => {
    const soft = drop(KINDS[0], 12), hard = drop(KINDS[0], 60, 60); hard.i.dive = true; let a = 0, b = 0; soft.run(1.2, () => { a = Math.max(a, soft.p.vel.y); }); hard.run(1.2, () => { b = Math.max(b, hard.p.vel.y); });
    expect(b).toBeGreaterThan(a); let top = 0, fast = 0; const g = drop(); g.run(40, () => { g.p.pos.x = g.a.x + g.a.nx * 0.8; g.p.pos.z = g.a.z + g.a.nz * 0.8; top = Math.max(top, g.p.pos.y); fast = Math.max(fast, g.p.vel.length()); });
    expect(jumped(g.ev)).toBeGreaterThan(4); expect(top).toBeLessThan(60); expect(fast).toBeLessThan(56);
  });
  it('quem vem de baixo passa, e quem anda na calçada não é jogado', () => {
    const up = drop(KINDS[0], T.half); up.p.vel.y = 25; let seen = 0; up.run(0.4, () => { seen = Math.max(seen, up.p.pos.y); }); expect(seen).toBeGreaterThan(LONA.y + 1); expect(jumped(up.ev)).toBe(0);
    const walk = drop(KINDS[0], T.half); walk.run(2); expect(jumped(walk.ev)).toBe(0); expect(walk.p.mode).toBe('chao');
  });
  it('descer escorregando pela parede também vale', () => { const g = drop(KINDS[0], 25, 10, DT, 0.45); g.p.mode = 'parede'; g.p.normal.set(g.a.nx, 0, g.a.nz); g.i.dive = true; g.run(2.5); expect(jumped(g.ev)).toBeGreaterThan(0); });
  it('os outros ficam sabendo', () => { expect(eventFrom(...eventCode({ type: 'toldo', speed: 41 })!)).toEqual({ type: 'toldo', speed: 41 }); });
});
