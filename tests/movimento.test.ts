import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { makeCity, PITCH, raycast } from '../src/sim/city';
import { fire, type ShotEvent } from '../src/sim/combat';
import { makePombos, POMBO } from '../src/sim/pombos';
import { findAnchor, hookDirection } from '../src/sim/hook';
import { MOVE } from '../src/sim/kinds';
import { newPlayer, noInput, stepPlayer, T, type MoveEvent } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120, street = PITCH / 2;
/** Prédio furado conta só pelas partes maciças. */
const macico = city.boxes.flatMap((b) => city.furos.find((f) => f.box === b)?.partes ?? [b]);
const inside = (p: Vector3) => macico.some((b) => p.x > b.x0 + 0.1 && p.x < b.x1 - 0.1 && p.y > b.y0 + 0.1 && p.y < b.y1 - 0.1 && p.z > b.z0 + 0.1 && p.z < b.z1 - 0.1);

/** Voa com um piloto simples: solta na subida, emenda outra e segue pontos de passagem. */
function fly(seconds: number) {
  const p = newPlayer(street, 60, 200), ev: MoveEvent[] = [], input = { ...noInput(), z: 1, pitch: 0.5, web: true };
  const way = [[street, -200], [-street * 5, -200], [-street * 5, 200], [street * 5, 200], [street * 5, -200], [street, 200]];
  let k = 0, sum = 0, ground = 0, clipped = 0, wall = 0; const hist: string[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    const [tx, tz] = way[k % way.length], dx = tx - p.pos.x, dz = tz - p.pos.z;
    if (Math.hypot(dx, dz) < 45) k++;
    input.yaw = Math.atan2(-dx, -dz);
    input.web = p.web ? !(p.vel.y > 0 && p.vel.y / p.vel.length() > 0.5) : p.prevWeb && !p.webWant ? false : p.vel.y < 4;
    stepPlayer(p, input, city, DT, ev);
    const s = p.vel.length(); sum += s;
    if (p.mode === 'chao') ground++;
    if (p.mode === 'parede') wall++;
    if (inside(p.pos)) clipped++;
    if (i % 60 === 0) hist.push(`${p.mode}:${s.toFixed(0)}@${p.pos.y.toFixed(0)}`);
  }
  const n = seconds / DT;
  const out = { avg: sum / n, ground: ground / n, wall: wall / n, clipped, legs: k, webs: ev.filter((e) => e.type === 'teia').length, perfect: ev.filter((e) => e.type === 'soltou' && e.perfect).length, hist: hist.join(' ') };
  if (process.env.VER) console.log(out);
  return out;
}

describe('teia', () => {
  it('voa pela cidade sem morrer no chão nem atravessar prédio', () => {
    const r = fly(90);
    expect(r.clipped).toBe(0); expect(r.avg).toBeGreaterThan(24); expect(r.ground).toBeLessThan(0.05); expect(r.wall).toBeLessThan(0.15); expect(r.legs).toBeGreaterThan(3);
  });
  it('fica preso enquanto segura, e só solta sozinho no limite', () => {
    for (const z of [0, 1]) {
      const p = newPlayer(street, 60, 40), input = { ...noInput(), z, pitch: 0.4, web: true }, ev: MoveEvent[] = []; p.vel.set(0, 0, -25);
      stepPlayer(p, input, city, DT, ev); expect(p.web).not.toBeNull(); let held = 0;
      while (p.web && held < 20) { stepPlayer(p, input, city, DT, ev); held += DT; }
      if (process.env.VER) console.log('preso', z, held.toFixed(2), p.mode);
      if (p.mode === 'ar') expect(held).toBeGreaterThan(MOVE.hold - 0.1);
      expect(held).toBeLessThan(MOVE.hold + 0.1);
      for (let i = 0; i < 60; i++) stepPlayer(p, input, city, DT, ev);
      expect(ev.filter((e) => e.type === 'teia').length).toBe(1); // um aperto, uma teia
    }
  });
  it('gruda no prédio que está na mira, mesmo com outro mais perto', () => {
    let right = 0, total = 0;
    for (let i = 0; i < 300; i++) {
      const p = newPlayer(street * (1 - 2 * (i % 4)), 25 + (i % 50), (i % 41) * 9 - 180), input = { ...noInput(), yaw: i * 1.7, pitch: 0.25, z: 1 };
      p.vel.set(-Math.sin(input.yaw) * 20, 0, -Math.cos(input.yaw) * 20);
      if (inside(p.pos)) continue;
      const cp = Math.cos(input.pitch), sx = Math.cos(input.yaw), sz = -Math.sin(input.yaw);
      const h = raycast(city, p.pos.x + sx * 0.85, p.pos.y + 0.95, p.pos.z + sz * 0.85, -Math.sin(input.yaw) * cp, Math.sin(input.pitch), -Math.cos(input.yaw) * cp, MOVE.reach - 5);
      if (h?.box?.kind !== 'predio' || h.ny !== 0) continue;
      total++; const a = findAnchor(p, input, city); if (a?.aimed && a.box === h.box) right++;
    }
    if (process.env.VER) console.log('mira', right, total);
    expect(total).toBeGreaterThan(80); expect(right / total).toBeGreaterThan(0.95);
  });
  it('faz curva e sobe, em vez de ir reto até o prédio', () => {
    const p = newPlayer(street, 60, 40), input = { ...noInput(), z: 1, web: true }; p.vel.set(0, 0, -25);
    stepPlayer(p, input, city, DT, []);
    const from = p.pos.clone(), line = p.web!.point.clone().sub(from).normalize(); let off = 0, rose = false;
    while (p.web && p.web.t < 3) {
      stepPlayer(p, input, city, DT, []);
      const r = p.pos.clone().sub(from); off = Math.max(off, r.addScaledVector(line, -r.dot(line)).length());
      if (p.vel.y > 5) rose = true;
    }
    expect(off).toBeGreaterThan(8); expect(rose).toBe(true);
  });
  it('nunca gruda atrás, a não ser olhando para trás e mandando ir', () => {
    let tried = 0;
    for (let i = 0; i < 400; i++) {
      const a = i * 2.4, p = newPlayer(street * (1 - 2 * (i % 5)), 20 + (i % 60), (i % 37) * 10 - 180); p.vel.set(Math.sin(a) * 25, -5, Math.cos(a) * 25);
      for (const [yaw, z] of [[0, 0], [1.5, 1], [3, 0], [4, -1]]) {
        const input = { ...noInput(), yaw, z }, look = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), h = findAnchor(p, input, city);
        if (!h || (look.dot(p.vel) < 0 && z > 0)) continue;
        tried++; expect(h.point.clone().sub(p.pos).setY(0).normalize().dot(p.vel.clone().setY(0).normalize())).toBeGreaterThan(-0.75);
        if (z === 0 && !h.aimed) expect(h.point.clone().sub(p.pos).dot(p.vel.clone().setY(0))).toBeGreaterThan(0);
      }
    }
    expect(tried).toBeGreaterThan(300);
    const p = newPlayer(); p.vel.set(0, 0, -30);
    expect(hookDirection(p, { ...noInput(), z: -1 }).z).toBeLessThan(-0.9);
    expect(hookDirection(p, { ...noInput(), yaw: Math.PI }).z).toBeLessThan(-0.9);
    expect(hookDirection(p, { ...noInput(), yaw: Math.PI, z: 1 }).z).toBeGreaterThan(0.9);
    expect(hookDirection(p, { ...noInput(), x: 1 }).x).toBeGreaterThan(0.6);
  });
});

describe('chão, ar e parede', () => {
  const run = (p = newPlayer(street, 2, 0)) => { const i = noInput(), ev: MoveEvent[] = []; return { p, i, ev, go: (t: number) => { for (let k = 0; k < Math.round(t / DT); k++) stepPlayer(p, i, city, DT, ev); } }; };
  it('arranca rápido e para rápido', () => {
    const g = run(); g.go(0.5); expect(g.p.mode).toBe('chao');
    g.i.z = 1; g.go(0.2); expect(g.p.vel.length()).toBeGreaterThan(9.5);
    g.i.z = 0; g.go(0.3); expect(Math.hypot(g.p.vel.x, g.p.vel.z)).toBeLessThan(0.1);
  });
  it('pulo, pulo duplo e pulo curto', () => {
    const peak = (hold: number, twice = false) => {
      const g = run(); g.go(0.5); g.i.jump = true; let m = 0;
      for (let k = 0; k < 200; k++) { if (k * DT > hold) g.i.jump = false; if (twice && k >= 50) g.i.jump = true; g.go(DT); m = Math.max(m, g.p.pos.y); }
      return m - T.half;
    };
    expect(peak(1)).toBeGreaterThan(2.7); expect(peak(0.05)).toBeLessThan(peak(1) * 0.6); expect(peak(0.3, true)).toBeGreaterThan(4);
  });
  it('mergulhar cai muito mais rápido', () => {
    const fall = (dive: boolean) => { const g = run(newPlayer(street, 160, 0)); g.i.dive = dive; g.go(1.6); return -g.p.vel.y; };
    expect(fall(true)).toBeGreaterThan(fall(false) * 1.5);
  });
  const single = city.boxes.filter((b) => b.kind === 'predio' && b.y0 === 0 && b.y1 < 60 && b.z1 - b.z0 > 15)[0];
  it('escala a parede e sobe no telhado', () => {
    const g = run(newPlayer((single.x0 + single.x1) / 2, 3, single.z1 + 2));
    g.i.z = 1; g.i.jump = true; g.go(1); expect(g.ev.some((e) => e.type === 'parede')).toBe(true);
    for (let k = 0; k < 1200 && !(g.p.mode === 'chao' && g.p.pos.y > 10); k++) g.go(DT);
    expect(g.p.pos.y).toBeGreaterThan(single.y1 - 0.5);
  });
  it('gruda parado na parede quando solta as teclas', () => {
    const g = run(newPlayer((single.x0 + single.x1) / 2, 15, single.z1 + 2));
    g.i.z = 1; g.go(0.6); g.i.z = 0; g.go(0.5); const y = g.p.pos.y; g.go(1);
    expect(g.p.mode).toBe('parede'); expect(Math.abs(g.p.pos.y - y)).toBeLessThan(0.05);
  });
  it('raio bate na parede certa', () => {
    const b = city.boxes[0], h = raycast(city, b.x0 - 1.5, 5, (b.z0 + b.z1) / 2, 1, 0, 0, 50)!;
    expect(h.t).toBeCloseTo(1.5, 3); expect(h.nx).toBe(-1);
  });
  it('tiro é reto e na hora, e o pombo estoura no quarto', () => {
    const targets = makePombos(city, 1), ev: ShotEvent[] = [], from = targets[0].pos.clone().add(new Vector3(0, 6, 0));
    for (let i = 0; i < POMBO.hp; i++) fire(from, new Vector3(0, -1, 0), targets, [], city, ev);
    expect(ev.map((e) => e.type)).toEqual(['acertou', 'acertou', 'acertou', 'estourou']);
    expect(ev[0].pos.x).toBe(from.x); expect(ev[0].pos.z).toBe(from.z);
  });
  it('deslizar no chão segura a velocidade no começo e vai freando até acabar', () => {
    const g = run(newPlayer(street, 0.95, 200)), speed = () => Math.hypot(g.p.vel.x, g.p.vel.z); g.i.dive = true; g.i.z = 1; g.go(0.1); g.p.tired = 0; g.p.vel.set(0, -2, -40);
    g.go(0.3); expect(speed()).toBeGreaterThan(37); const loss: number[] = []; for (let k = 0, was = speed(); k < 3; k++) { g.go(0.4); loss.push(was - speed()); was = speed(); } expect(loss[1]).toBeGreaterThan(loss[0]); expect(loss[2]).toBeGreaterThan(loss[1]);
    g.go(1.5); expect(g.p.sliding).toBe(false); expect(speed()).toBeLessThan(MOVE.sprint + 0.1); g.go(1); expect(g.p.sliding).toBe(false); // segurar o botão não recomeça
  });
  it('apertar, soltar e quicar não cria velocidade infinita no chão', () => {
    const fastest = (jump: boolean) => { const g = run(newPlayer(street, 0.95, 200)); g.i.z = 1; let top = 0; for (let k = 0; k < 40; k++) { g.i.dive = k % 2 === 0; g.i.jump = jump && k % 4 === 0; g.go(0.2); g.p.pos.x = street; if (Math.abs(g.p.pos.z) > 200) g.p.pos.z = 200; if (k > 10) top = Math.max(top, Math.hypot(g.p.vel.x, g.p.vel.z)); } return top; };
    expect(fastest(false)).toBeLessThan(MOVE.sprint + 2.5); expect(fastest(true)).toBeLessThan(26);
  });
  it('pousar deslizando transforma a queda em velocidade', () => {
    const g = run(newPlayer(street, 60, 150)); g.p.vel.set(0, 0, -15); g.i.dive = true; g.i.z = 1;
    for (let k = 0; k < 600 && g.p.mode !== 'chao'; k++) g.go(DT);
    expect(Math.hypot(g.p.vel.x, g.p.vel.z)).toBeGreaterThan(38);
  });
  it('deslizar na parede não perde embalo', () => {
    const wide = city.boxes.filter((b) => b.y0 === 0 && b.y1 > 60 && b.x1 - b.x0 > 34)[0], g = run(newPlayer(wide.x0 + 2, 50, wide.z1 + 1.2));
    g.p.vel.set(30, 0, -12); g.i.dive = true; g.i.yaw = -Math.PI / 2; g.i.z = 1; const v0 = g.p.vel.length();
    for (let k = 0; k < 60 && g.p.mode !== 'parede'; k++) g.go(DT);
    expect(g.p.mode).toBe('parede'); g.go(0.6); expect(g.p.mode).toBe('parede'); expect(g.p.sliding).toBe(true); expect(g.p.vel.length()).toBeGreaterThan(v0 * 0.95);
  });
});
