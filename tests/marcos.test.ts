import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { newBot, stepBot } from '../src/sim/bot';
import { makeCity, raycast } from '../src/sim/city';
import { findAnchor } from '../src/sim/hook';
import { ALTO, andaresDe, colunas, GRADE, HORAS, horaDo, LARGO, RELOGIO, RODA as MEDIDAS, RODAS } from '../src/sim/marcos';
import { acerta, dentro, distAro, fora, foraN, quemLeva, rapidez, transporta } from '../src/sim/moveis';
import { newPlayer, noInput, stepPlayer, T, type MoveEvent, type Player } from '../src/sim/player';
import { ANDAR, CANTO, TERREO, VAO } from '../src/render/estilos';
import { caminho, TRILHO, VOLTA } from '../src/sim/trilho';

const RODA = { ...MEDIDAS, ...RODAS[0] }, city = makeCity(), DT = 1 / 120, [relogio, roda] = city.grupos, aro = relogio.pecas.find((p) => p.aros.length)!, aros = roda.pecas[0], cabines = roda.pecas.filter((p) => p.tipo === 'cabine');
const anda = (p: Player, s: number, input = noInput(), each: () => void = () => {}) => { const ev: MoveEvent[] = []; for (let k = 0; k < Math.round(s / DT); k++) { city.hora += DT; stepPlayer(p, input, city, DT, ev); each(); } return ev; };
/** Mira num ponto do mundo. */
function mira(p: Player, alvo: Vector3) { const input = noInput(), d = alvo.clone().sub(p.pos); d.y -= 1.3; input.yaw = Math.atan2(-d.x, -d.z); input.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); input.z = 1; return input; }
const fundo = (p: Vector3) => Math.min(...city.grupos.flatMap((g) => g.pecas.flatMap((q) => q.aros.map((a) => distAro(a, dentro(acerta(q, city.hora).g, p, new Vector3()))))));

describe('peças que giram em pé', () => {
  it('ir para dentro e voltar dá no mesmo lugar, e a velocidade é a do movimento', () => {
    for (const p of city.moveis) for (const t of [0, 7.3, 130]) { const v = new Vector3(1.5, 4, -3), a = new Vector3(), b = new Vector3(), r = new Vector3(); acerta(p, t); const m = fora(p.g, v, new Vector3()); expect(dentro(p.g, m, a).distanceTo(v)).toBeLessThan(1e-6); rapidez(p.g, m.x, m.y, m.z, r); acerta(p, t + 1e-4); fora(p.g, v, b); expect(b.sub(m).divideScalar(1e-4).distanceTo(r)).toBeLessThan(0.05); }
  });
});

describe('relógio vazado', () => {
  it('marca a mesma hora que aparece na tela', async () => {
    const { Daylight } = await import('../src/render/daylight'), d = new Daylight(); for (let f = 0; f < 1; f += 0.013) { d.set(f); expect(horaDo(f).h % 24).toBeCloseTo(d.hour, 6); } expect(HORAS[HORAS.length - 1][1] - HORAS[0][1]).toBe(24);
    const [h, m] = relogio.pecas, up = new Vector3(0, 1, 0); city.dia = 600; city.pulo = 0; city.hora = 180; for (const p of [h, m]) acerta(p, city.hora); // 15h
    expect(foraN(m.g, up, new Vector3()).y).toBeCloseTo(1, 5); const v = foraN(h.g, up, new Vector3()); expect(v.y).toBeCloseTo(0, 5); expect(v.x).toBeLessThan(-0.99); // de frente, quem olha do norte vê o leste à esquerda: 3 horas é à direita dele
  });
  it('dá para atravessar pelo meio, dos dois lados, e o aro para bala e gente', () => {
    for (const s of [1, -1]) { const p = newPlayer(RELOGIO.x + 5.5, relogio.y + 6, RELOGIO.z - s * 14); p.vel.set(0, 6, s * 40); city.hora = 0; city.pulo = 180; anda(p, 0.7); expect((p.pos.z - RELOGIO.z) * s).toBeGreaterThan(8); expect(p.mode).toBe('ar'); }
    city.pulo = 0; const h = raycast(city, RELOGIO.x + 8.4, relogio.y + 8.4, RELOGIO.z - 20, 0, 0, 1, 40)!; expect(h.peca).toBe(aro); expect(h.t).toBeCloseTo(20 - RELOGIO.w, 3); expect(h.nz).toBeCloseTo(-1, 5);
    const p = newPlayer(RELOGIO.x + 8.4, relogio.y + 8.4, RELOGIO.z - 12); p.vel.set(0, 0, 40); anda(p, 0.6); expect(p.pos.z).toBeLessThan(RELOGIO.z - RELOGIO.w);
  });
  it('o ponteiro também para bala, e gira', () => {
    city.hora = 180; const g = acerta(relogio.pecas[1], city.hora).g, c = new Vector3(); dentro(g, c.set(RELOGIO.x, relogio.y + 6, RELOGIO.z)); expect(raycast(city, RELOGIO.x, relogio.y + 6, RELOGIO.z - 15, 0, 0, 1, 25)?.peca?.tipo).toBe('ponteiro');
    city.hora = 186; expect(raycast(city, RELOGIO.x, relogio.y + 6, RELOGIO.z - 15, 0, 0, 1, 25)?.peca ?? null).toBeNull();
  });
  it('o fio gruda no aro, por dentro e por fora', () => {
    for (const y of [-4, 4]) { city.hora = 0; const p = newPlayer(RELOGIO.x, relogio.y + y, RELOGIO.z - 22), a = findAnchor(p, mira(p, new Vector3(RELOGIO.x - 8.4, relogio.y + 8.4, RELOGIO.z - 1.5)), city)!; expect(a.aimed).toBe(true); expect(a.peca).toBe(aro); expect(Math.abs(Math.hypot(a.point.x - RELOGIO.x, a.point.y - relogio.y) - 11.9)).toBeLessThan(1.6); }
  });
  it('bot não nasce no pé dele', () => { expect(city.roofs.some((r) => Math.abs(r.x - RELOGIO.x) < 14 && Math.abs(r.z - RELOGIO.z) < 4 && r.y > 50)).toBe(false); });
});

describe('roda-gigante', () => {
  it('são duas, mais altas que os prédios, sem encostar em prédio, no trem nem no chão', () => {
    expect(RODAS).toHaveLength(2); expect(city.grupos).toHaveLength(3); expect(RODA.y + RODA.r).toBeGreaterThan(Math.max(...city.boxes.map((b) => b.y1))); expect(RODA.y - RODA.r - RODA.chao).toBeGreaterThan(11);
    const trilho = Array.from({ length: Math.ceil(VOLTA / 2) }, (_, i) => ({ ...caminho(i * 2, { x: 0, z: 0, dx: 0, dz: 0, curva: 0 }) })), v = new Vector3();
    for (const g of city.grupos.slice(1)) {
      expect(city.parks.some((p) => p.x === g.x && p.z === g.z)).toBe(true); const onde = g.pecas[0].g;
      for (let a = 0; a < 6.28; a += 0.1) for (const x of [-1, 1]) for (const z of [-1, 1]) {
        fora({ ...onde, rc: 1, rs: 0 }, v.set(x * (RODA.x0 + RODA.w), Math.cos(a) * RODA.r, Math.sin(a) * RODA.r + z * RODA.cz)); for (const b of city.boxes) if (b.y1 > v.y - RODA.chao && v.x > b.x0 - 4 && v.x < b.x1 + 4 && v.z > b.z0 - 4 && v.z < b.z1 + 4) throw new Error(JSON.stringify([g.x, g.z, b]));
        for (const p of trilho) if (Math.hypot(p.x - v.x, p.z - v.z) < TRILHO.meio + 4) throw new Error(`perto do trem: ${g.x} ${g.z}`);
      }
      // As pernas ficam dentro da praça.
      for (const i of [-1, 1]) for (const k of [-1, 1]) { fora({ ...onde, rc: 1, rs: 0 }, v.set(i * RODA.px, -RODA.y, k * RODA.abre)); expect(Math.max(Math.abs(v.x - g.x), Math.abs(v.z - g.z))).toBeLessThan(22); }
    }
  });
  it('dá para voar entre os raios', () => { const s = Math.SQRT1_2, p = newPlayer(RODA.x - 14 * s + 18 * s, RODA.y + 22, RODA.z - 14 * s - 18 * s); city.hora = 0; p.vel.set(40 * s, 5, 40 * s); anda(p, 0.7); expect((p.pos.x - RODA.x) * s + (p.pos.z - RODA.z) * s).toBeGreaterThan(9); expect(p.mode).toBe('ar'); });
  it('quem pousa numa cabine dá a volta inteira em cima dela, sem escorregar nem atravessar', () => {
    for (const i of [0, 4, 7]) { city.hora = 3; const c = cabines[i], g = acerta(c, 3).g, p = newPlayer(g.x + 0.6 * g.c, g.y - RODA.teto + 2.5, g.z - 0.6 * g.s); anda(p, 1.2); expect(p.base).toBe(c.id); const de = dentro(c.g, p.pos, new Vector3()), l = new Vector3(); anda(p, RODA.tempo, noInput(), () => { dentro(c.g, p.pos, l); if (l.distanceTo(de) > 0.2) throw new Error(`${city.hora}: ${l.toArray()}`); }); expect(p.mode).toBe('chao'); }
  });
  it('pular em cima da cabine é igual a no chão', () => { city.hora = 48; const c = cabines[0], g = acerta(c, 48).g, p = newPlayer(g.x, g.y - RODA.teto + 1, g.z), i = noInput(), l = new Vector3(); anda(p, 0.5); i.jump = true; let alto = -9; anda(p, 1.4, i, () => { alto = Math.max(alto, dentro(c.g, p.pos, l).y); }); expect(alto).toBeGreaterThan(-RODA.teto + T.half + 2); expect(p.base).toBe(c.id); expect(p.mode).toBe('chao'); });
  it('o fio gruda no aro e na cabine, e o ponto anda junto', () => {
    for (const q of [aros, cabines[0]]) { city.hora = 2; const g = acerta(q, 2).g, alvo = q === aros ? fora(g, new Vector3(RODA.x0 + RODA.w, 0, RODA.r)) : new Vector3(g.x + RODA.cw * g.c, g.y - RODA.chao * 0.55, g.z - RODA.cw * g.s), n = foraN(g, new Vector3(1, 0, 0)), p = newPlayer(alvo.x + n.x * 16, alvo.y - 12, alvo.z + n.z * 16), input = mira(p, alvo); input.web = true; anda(p, DT, input); expect(p.web?.peca).toBe(q.id); const de = p.web!.point.clone(); anda(p, 1, input); expect(p.web!.point.distanceTo(de)).toBeGreaterThan(1.5); expect(p.web!.point.distanceTo(de)).toBeLessThan(3.6); }
  });
  it('ficar preso nela ou no ponteiro não cria velocidade sem fim', () => {
    for (const q of [aros, cabines[2], relogio.pecas[1]]) { city.hora = 2; const g = acerta(q, 2).g, l = q === aros ? new Vector3(RODA.x0 + RODA.w, 0, RODA.r) : q.tipo === 'cabine' ? new Vector3(RODA.cw, -RODA.chao * 0.5, 0) : new Vector3(0.78, 8, 0), alvo = fora(g, l), n = foraN(g, new Vector3(1, 0, 0)), p = newPlayer(alvo.x + n.x * 14, alvo.y - 9, alvo.z + n.z * 14), input = mira(p, alvo); input.web = true; anda(p, DT, input); expect(p.web?.peca).toBe(q.id); let max = 0; anda(p, 25, input, () => { if (p.web) p.web.t = Math.min(p.web.t, 5); input.yaw += 0.01; max = Math.max(max, p.vel.length()); }); expect(max).toBeLessThan(T.top + 8); }
  });
  it('na tela dos outros, quem está na cabine aparece nela, e o fio preso no aro anda junto', () => {
    city.hora = 5; const c = cabines[9], g = acerta(c, 5).g, p = newPlayer(g.x, g.y - RODA.teto + 1, g.z); anda(p, 0.4); const de = city.hora, q = quemLeva(city, p.pos, de, 1.1)!; expect(q).toBe(c); const v = transporta(q, p.pos.clone(), de, de + 0.1); anda(p, 0.1); expect(v.distanceTo(p.pos)).toBeLessThan(0.05);
    const no = fora(acerta(aros, city.hora).g, new Vector3(RODA.x0 + RODA.w, 0, RODA.r)); expect(quemLeva(city, no, city.hora, 0.8)).toBe(aros);
  });
});

describe('nada atravessa o relógio nem a roda', () => {
  it('gente jogada de todo lado nunca fica dentro de um aro', { timeout: 30000 }, () => {
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (const g of city.grupos) for (let i = 0; i < 80; i++) { const a = r() * 6.28, b = r() * 2 - 1, d = g.r + 4, p = newPlayer(g.x + Math.cos(a) * d, Math.max(8, g.y + b * g.r), g.z + Math.sin(a) * d), alvo = new Vector3(g.x, g.y, g.z).add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(g.r * 1.6)); city.hora = r() * 500; p.vel.copy(alvo.sub(p.pos)).setLength(30 + r() * 32); const inp = noInput(); inp.z = r() > 0.5 ? 1 : 0; inp.yaw = r() * 6; inp.dive = r() > 0.7; anda(p, 1.6, inp, () => { if (fundo(p.pos) < 0.02) throw new Error(`dentro: ${p.pos.toArray()} modo ${p.mode}`); if (p.vel.length() > T.diveMax + T.top) throw new Error('rápido demais'); }); expect(Number.isFinite(p.pos.x + p.pos.y + p.pos.z)).toBe(true); }
  });
});

describe('prédios furados', () => {
  it('o furo cai nas emendas das janelas, com espaço de sobra para balançar', () => {
    expect([GRADE.vao, GRADE.andar, GRADE.terreo, GRADE.canto]).toEqual([VAO, ANDAR, TERREO, CANTO]); expect(city.furos).toHaveLength(29); for (const f of city.furos) { const b = f.box, len = f.eixo === 'x' ? b.z1 - b.z0 : b.x1 - b.x0, c = colunas(len), a = andaresDe(b); expect(f.u1 - f.u0).toBeGreaterThanOrEqual(LARGO); expect(f.y1 - f.y0).toBeGreaterThanOrEqual(ALTO); expect(f.i0 + f.i1).toBe(c.n); expect(f.k1).toBeLessThan(a.n); expect(f.y0).toBeGreaterThan(12); expect(city.boxes).toContain(b); }
  });
  it('atravessa voando, de um lado ao outro, e o que sobrou do prédio continua parede', () => {
    for (const f of city.furos) for (const s of [1, -1]) {
      const b = f.box, x = f.eixo === 'x', u = (f.u0 + f.u1) / 2, y = (f.y0 + f.y1) / 2, a0 = x ? (s > 0 ? b.x0 : b.x1) : s > 0 ? b.z0 : b.z1, L = x ? b.x1 - b.x0 : b.z1 - b.z0, o: [number, number, number] = x ? [a0 - s * 1.5, y, u] : [u, y, a0 - s * 1.5], d: [number, number, number] = x ? [s, 0, 0] : [0, 0, s];
      expect(raycast(city, ...o, ...d, L + 3)).toBeNull(); for (const k of [f.y0 - 1, f.y1 + 1]) expect(raycast(city, o[0], k, o[2], ...d, L + 3)?.box?.mae).toBe(b); for (const k of [f.u0 - 1, f.u1 + 1]) expect(raycast(city, x ? o[0] : k, y, x ? k : o[2], ...d, L + 3)?.box?.mae).toBe(b);
      const p = newPlayer(...o); p.pos.y += 3; p.vel.set(d[0] * 42, 5, d[2] * 42); city.hora = 0; anda(p, (L + 1) / 40); expect(p.mode).toBe('ar');
    }
  });
  it('ninguém atravessa o teto, o chão nem as paredes do túnel, nem em alta velocidade', () => {
    for (const f of city.furos) for (const [vx, vy, vz] of [[0, 60, 0], [30, 55, 30], [-40, 50, 10], [50, 20, 50], [0, -60, 0], [45, -45, -20]]) {
      const b = f.box, u = (f.u0 + f.u1) / 2, x = f.eixo === 'x' ? (b.x0 + b.x1) / 2 : u, z = f.eixo === 'x' ? u : (b.z0 + b.z1) / 2, p = newPlayer(x, (f.y0 + f.y1) / 2, z); p.vel.set(vx, vy, vz); city.hora = 0;
      anda(p, 1, noInput(), () => { for (const q of f.partes) if (p.pos.x > q.x0 + 0.1 && p.pos.x < q.x1 - 0.1 && p.pos.z > q.z0 + 0.1 && p.pos.z < q.z1 - 0.1 && p.pos.y > q.y0 + 0.1 && p.pos.y < q.y1 - 0.1) throw new Error(`dentro do prédio: ${p.pos.toArray()}`); if (p.pos.y > b.y1 && Math.abs(p.pos.x - x) < 8 && Math.abs(p.pos.z - z) < 8) throw new Error('saiu pelo telhado'); });
    }
  });
  it('o fio gruda na borda de cima e na parede de dentro', () => {
    const f = city.furos[0], b = f.box, p = newPlayer(b.x0 - 14, f.y0 + 8, 0), a = findAnchor(p, mira(p, new Vector3(b.x0, f.y1 + 1, 0)), city)!; expect(a.aimed).toBe(true); expect(a.point.y).toBeGreaterThan(f.y1); expect(a.point.x).toBeCloseTo(b.x0, 5);
    const q = newPlayer((b.x0 + b.x1) / 2, f.y0 + 3, 0), c = findAnchor(q, mira(q, new Vector3(b.x1 - 6, f.y0 + 9, f.u0)), city)!; expect(c.point.z).toBeCloseTo(f.u0, 5); expect(c.point.y).toBeLessThanOrEqual(f.y1);
  });
});

describe('bots', () => {
  it('brigam em volta dos marcos sem empacar nem entrar em nada', () => {
    for (const g of city.grupos) { const c = new Vector3(g.x, 0, g.z), bots = [1, 2, 3].map((i) => newBot(i * 31)), ps = bots.map((_, i) => { const p = newPlayer(g.x + 34 + i * 3, 100, g.z + 34); p.pegaMovel = false; return p; }); city.hora = 0; let parado = 0, soma = 0, n = 0; const ev: MoveEvent[] = [];
      for (let k = 0; k < 120 * 12; k++) { city.hora += DT; ps.forEach((p, i) => { stepBot(bots[i], p, c, city, DT); stepPlayer(p, bots[i].input, city, DT, ev); const v = p.vel.length(); soma += v; n++; if (v < 4) parado++; if (fundo(p.pos) < 0.02) throw new Error('bot dentro'); }); } expect(soma / n).toBeGreaterThan(22); expect(parado / n).toBeLessThan(0.08); }
  }, 30000);
});
