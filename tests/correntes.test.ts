import { createHash } from 'node:crypto';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { eventCode, eventFrom } from '../src/net/protocol';
import { newBot, stepBot } from '../src/sim/bot';
import { draftAt, makeCity, near, PITCH, type Draft } from '../src/sim/city';
import { KINDS } from '../src/sim/kinds';
import { newPlayer, noInput, stepPlayer, T, type MoveEvent } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120, roofs = city.drafts.filter((d) => d.y0 > 0), streets = city.drafts.filter((d) => d.y0 === 0);
const go = (d: Draft, y: number, kind = KINDS[0]) => { const p = newPlayer(d.x, y, d.z, kind), i = noInput(), ev: MoveEvent[] = []; return { p, i, ev, run: (t: number, each?: () => void) => { for (let k = 0; k < Math.round(t / DT); k++) { stepPlayer(p, i, city, DT, ev); each?.(); } } }; };

describe('onde ficam', () => {
  it('a planta da cidade não muda sem querer', () => {
    const planta = makeCity(7, false); expect(planta.boxes).toHaveLength(274); // a obra entra depois, com a planta pronta
    expect(createHash('sha256').update(JSON.stringify([planta.boxes, planta.roofs, planta.blocks, planta.parks])).digest('hex')).toBe('98fb3ad004bf8ac387e8b20837f465e5f26aca7f77321bff5914278a718893d6');
    expect(makeCity().drafts).toEqual(city.drafts); // navegador e servidor precisam concordar
  });
  it('a torre do centro não serve para acampar: há telhados mais altos em volta e nenhum vento nela', () => {
    const top = Math.max(...near(city, 0, 0, 0.1).map((b) => b.y1)), higher = city.boxes.filter((b) => b.y1 > top && Math.hypot((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) < 100);
    expect(higher.length).toBeGreaterThanOrEqual(3); expect(roofs.some((d) => Math.abs(d.x) < 23 && Math.abs(d.z) < 23)).toBe(false);
  });
  it('há correntes no telhado e na rua, nenhuma dentro de prédio', () => {
    if (process.env.VER) console.table(city.drafts);
    expect(roofs).toHaveLength(12); expect(streets).toHaveLength(10);
    for (const d of city.drafts) {
      expect(d.y1).toBeLessThanOrEqual(150); expect(d.y1 - d.y0).toBeGreaterThanOrEqual(34.9);
      for (const b of city.boxes) if (b.y1 > d.y0 + 0.01) expect(Math.hypot(Math.max(b.x0 - d.x, 0, d.x - b.x1), Math.max(b.z0 - d.z, 0, d.z - b.z1))).toBeGreaterThan(d.r + T.radius);
      // A do telhado fica inteira apoiada nele.
      if (d.y0 > 0) expect(city.boxes.some((b) => b.y1 === d.y0 && d.x - d.r > b.x0 && d.x + d.r < b.x1 && d.z - d.r > b.z0 && d.z + d.r < b.z1)).toBe(true);
    }
  });
  it('ninguém nasce dentro de uma', () => {
    for (const b of city.boxes) {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; // os mesmos pontos que a sala e o menu usam
      for (const [px, pz] of [[x, z], [x, b.z0 + 2.5]]) { const top = Math.max(...near(city, px, pz, 0.1).map((o) => o.y1)); if (pz === z || b.y1 > 150) expect(draftAt(city, px, top + 1.5, pz)).toBeNull(); }
    }
  });
});

describe('como levam', () => {
  it('parado em cima da saída, os quatro bichos decolam e passam do telhado', () => {
    for (const kind of KINDS) for (const d of [roofs[0], streets[0]]) {
      const g = go(d, d.y0 + T.half, kind); g.p.mode = 'chao'; let top = 0, fast = 0; g.run(6, () => { top = Math.max(top, g.p.pos.y); fast = Math.max(fast, g.p.vel.y); });
      expect(top).toBeGreaterThan(d.y1 + 5); expect(fast).toBeLessThanOrEqual(T.draftSpeed + 0.01); expect(g.ev.some((e) => e.type === 'corrente')).toBe(true);
    }
  });
  it('funciona em todas as colunas', () => {
    for (const d of city.drafts) { const g = go(d, d.y0 + T.half); let top = 0; g.run(6, () => { top = Math.max(top, g.p.pos.y); }); expect(top).toBeGreaterThan(d.y1); }
  });
  it('atravessar rápido sobe e mantém a velocidade para a frente', () => {
    const d = roofs[0], g = go(d, d.y0 + 15); g.p.pos.x -= d.r + 3; g.p.vel.set(35, 0, 0); g.i.yaw = -Math.PI / 2; g.i.z = 1;
    let before = 0, after = 0, up = -99; g.run(0.5, () => { if (!before && g.p.lifted) before = g.p.vel.x; if (before && !after && !g.p.lifted) { after = g.p.vel.x; up = g.p.vel.y; } });
    expect(before).toBeGreaterThan(30); expect(after).toBeGreaterThan(before * 0.97); expect(up).toBeGreaterThan(5);
  });
  it('queda rápida freia e vira subida, sem tranco', () => {
    const d = streets[0], g = go(d, d.y1 - 1); g.p.vel.y = -50; let low = 999, jerk = 0, was = -50; g.run(3, () => { low = Math.min(low, g.p.pos.y); jerk = Math.max(jerk, Math.abs(g.p.vel.y - was)); was = g.p.vel.y; });
    expect(low).toBeGreaterThan(5); expect(jerk).toBeLessThan(1); expect(g.ev.some((e) => e.type === 'pousou')).toBe(false);
  });
  it('segurar Shift permite descer, e deslizar por cima não decola', () => {
    for (const d of [roofs[0], streets[0]]) { const g = go(d, d.y1 - 2); g.i.dive = true; g.run(5); expect(g.p.pos.y).toBeLessThan(d.y0 + 1.1); expect(g.p.mode).toBe('chao'); }
  });
  it('soltar o espaço não corta a subida, e entrar devolve o pulo duplo', () => {
    const d = roofs[0], g = go(d, d.y0 + T.half); g.p.airJump = false; g.i.jump = true; g.run(0.3); const v = g.p.vel.y; g.i.jump = false; g.run(0.05); expect(g.p.vel.y).toBeGreaterThanOrEqual(v - 0.01);
    for (let k = 0; k < 600 && g.p.lifted; k++) g.run(DT); g.run(DT); expect(g.p.pos.y).toBeGreaterThan(d.y1 - 0.5); expect(g.p.airJump).toBe(true); // mesmo quem gastou o pulo lá dentro sai com ele
  });
  it('não mexe em quem está na teia ou na parede', () => {
    const d = streets[0], a = go(d, 30), still = { ...city, drafts: [] }, b = newPlayer(d.x, 30, d.z), i = { ...noInput(), z: 1, pitch: 0.4, web: true }; let n = 0;
    for (let k = 0; k < 120; k++) { stepPlayer(a.p, i, city, DT, []); stepPlayer(b, i, still, DT, []); if (a.p.web) n++; }
    expect(n).toBeGreaterThan(60); expect(a.p.pos.distanceTo(b.pos)).toBeLessThan(0.01);
  });
  it('repetir a coluna muitas vezes não cria velocidade infinita', () => {
    const tops: number[] = [], speeds: number[] = [], d = roofs[0], g = go(d, d.y0 + T.half); let flat = 0, down = 0; g.i.z = 1;
    for (let k = 0; k < 20; k++) {
      let top = 0, fast = 0;
      // Sobe, mergulha na saída, pousa deslizando e volta para a coluna com a velocidade que ganhou.
      g.i.dive = false; g.run(2.2, () => { top = Math.max(top, g.p.pos.y); }); g.i.dive = true; g.run(2.5, () => { const v = g.p.vel; fast = Math.max(fast, v.length()); flat = Math.max(flat, Math.hypot(v.x, v.z)); down = Math.max(down, -v.y); });
      g.p.pos.set(d.x, d.y0 + 1, d.z); tops.push(top); speeds.push(fast);
    }
    // Os tetos são os mesmos do jogo sem correntes: o do avanço e o do mergulho, que segura aos poucos acima de `diveMax`.
    expect(flat).toBeLessThanOrEqual(T.top + 0.01); expect(down).toBeLessThan(T.diveMax + (T.gravity * T.diveGravity) / 3); expect(Math.max(...speeds.slice(10))).toBeLessThan(Math.max(...speeds.slice(0, 10)) + 2); expect(Math.max(...tops.slice(10))).toBeLessThan(Math.max(...tops.slice(0, 10)) + 2);
    const h = go(d, d.y0 + T.half); let high = 0; h.run(60, () => { high = Math.max(high, h.p.pos.y); expect(h.p.vel.length()).toBeLessThan(T.fallMax); }); expect(high).toBeLessThan(d.y1 + 25);
  });
  it('os outros ficam sabendo da entrada', () => { const c = eventCode({ type: 'corrente' })!; expect(eventFrom(...c)).toEqual({ type: 'corrente' }); });
});

it('bots usam as correntes e não ficam presos nelas', () => {
  const rows = KINDS.flatMap((kind) => [1, 2].flatMap((seed) => [0, 1].map((from) => {
    // Metade começa dentro de uma coluna, o pior caso.
    const d = city.drafts[seed * 5 + from * 9], b = newBot(seed + from * 10), p = newPlayer(...(from ? [d.x, d.y0 + 2, d.z] : [PITCH / 2, 60, seed * 60 - 90]) as [number, number, number], kind), center = new Vector3(34, 50, 0);
    let rides = 0, was = false, stuck = 0, t = 0, column: Draft | null = null, sum = 0; const n = 60 / DT;
    for (let i = 0; i < n; i++) {
      stepBot(b, p, center, city, DT); stepPlayer(p, b.input, city, DT, []); sum += p.vel.length(); if (p.lifted && !was) rides++; was = p.lifted;
      // Preso é continuar em volta da mesma coluna, mesmo saindo por cima e caindo de novo.
      const now = draftAt(city, p.pos.x, p.pos.y, p.pos.z); if (now && now !== column) { column = now; t = 0; } if (column) { t += DT; if (Math.hypot(p.pos.x - column.x, p.pos.z - column.z) > 15) column = null; else stuck = Math.max(stuck, t); }
    }
    return { kind, seed, from, rides, stuck: +stuck.toFixed(2), avg: +(sum / n).toFixed(1) };
  })));
  if (process.env.VER) console.table(rows);
  expect(rows.reduce((n, r) => n + r.rides, 0)).toBeGreaterThan(0);
  for (const r of rows) { expect(r.stuck).toBeLessThan(6); expect(r.avg).toBeGreaterThan(22); }
}, 60000);
