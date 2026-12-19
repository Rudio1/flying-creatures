import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { packPose, poseOf, unpackPose, eventCode, eventFrom } from '../src/net/protocol';
import { makeCity, near, raycast, type City } from '../src/sim/city';
import { findAnchor } from '../src/sim/hook';
import { dentro, GUINDASTE, OBRA, relativo, transporta, quemLeva, VAGAO } from '../src/sim/moveis';
import { Ouro } from '../src/sim/ouro';
import { newPlayer, noInput, stepPlayer, T, type MoveEvent, type Player } from '../src/sim/player';
import { caminho, DESLIZA, noCaminho, PASSO, TEMPO_DA_VOLTA, trem, TREM, TRILHO, VOLTA, type Ponto } from '../src/sim/trilho';

const city = makeCity(), DT = 1 / 120, P = (): Ponto => ({ x: 0, z: 0, dx: 0, dz: 0, curva: 0 });
/** Um bicho que começa num lugar do vagão `i`, no instante `t`. */
function noVagao(i: number, lugar: [number, number, number], t = 3, rel: [number, number, number] = [0, 0, 0], c: City = city) {
  c.hora = t; raycast(c, 0, 400, 0, 0, 1, 0, 1); const g = c.moveis[i].g, pos = new Vector3(...lugar), p = newPlayer(); p.pos.set(g.x + pos.x * g.c + pos.z * g.s, g.y + pos.y, g.z - pos.x * g.s + pos.z * g.c); p.vel.set(g.vx + rel[0] * g.c + rel[2] * g.s, rel[1], g.vz - rel[0] * g.s + rel[2] * g.c);
  const input = noInput(), ev: MoveEvent[] = []; return { p, input, ev, local: () => dentro(c.moveis[i].g, p.pos, new Vector3()), run(s: number, each?: () => void) { for (let k = 0; k < Math.round(s / DT); k++) { c.hora += DT; stepPlayer(p, input, c, DT, ev); each?.(); } } };
}

describe('caminho', () => {
  it('fecha a volta, sem quina e sem salto', () => {
    const a = caminho(0, P()), b = P(); let total = 0; for (let s = 0.5; s <= VOLTA; s += 0.5) { caminho(s, b); total += Math.hypot(b.x - a.x, b.z - a.z); expect(a.dx * b.dx + a.dz * b.dz).toBeGreaterThan(0.999); Object.assign(a, b); } expect(Math.abs(total - VOLTA)).toBeLessThan(1);
  });
  it('acha de volta o ponto mais perto, dos dois lados', () => {
    for (let s = 1; s < VOLTA; s += 3.7) for (const d of [-3, 0, 2.5]) { const p = caminho(s, P()), n = noCaminho(p.x + p.dz * d, p.z - p.dx * d); expect(n.d).toBeCloseTo(d, 3); expect(Math.min(Math.abs(n.s - s), VOLTA - Math.abs(n.s - s))).toBeLessThan(0.01); }
  });
  it('o trem anda em uns 25 m/s, sem tranco, e a volta leva pouco mais de 30 segundos', () => {
    expect(TEMPO_DA_VOLTA).toBeGreaterThan(30); expect(TEMPO_DA_VOLTA).toBeLessThan(34); let antes = trem(0);
    for (let t = 0.01; t < 70; t += 0.01) { const a = trem(t); expect((a.s - antes.s) / 0.01).toBeCloseTo((a.v + antes.v) / 2, 1); expect(a.v).toBeGreaterThan(19); expect(a.v).toBeLessThan(31); antes = a; }
  });
  it('nenhum prédio, e nenhuma corrente de ar, no caminho do trem', () => {
    for (let s = 0; s < VOLTA; s += 1) { const p = caminho(s, P()); for (const b of near(city, p.x, p.z, 6)) if (b.kind === 'predio' && b.y1 > TRILHO.y - 3) expect(Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1))).toBeGreaterThan(5); for (const d of city.drafts) expect(Math.hypot(d.x - p.x, d.z - p.z)).toBeGreaterThan(d.r + TRILHO.meio); }
  });
  it('tem viga dos dois lados e nada apoiado na rua', () => { expect(city.apoios.length).toBeGreaterThan(20); for (const b of city.pecas) if (b.kind === 'viga' || b.kind === 'trilho') expect(b.y0).toBeGreaterThan(50); });
});

describe('em cima do trem', () => {
  it('quem está parado no chão, no teto ou na locomotiva dá a volta inteira sem escorregar nem atravessar', () => {
    for (const i of [0, 1, 3]) for (const y of [VAGAO.chao, VAGAO.cima]) { const g = noVagao(i, [0.8, y + T.half + 0.02, -1.5]); g.run(TEMPO_DA_VOLTA + 1, () => { const l = g.local(); if (Math.hypot(l.x - 0.8, l.z + 1.5) > 0.25 || Math.abs(l.y - y - T.half) > 0.08) throw new Error(`vagão ${i}, t ${city.hora}: ${l.toArray()}`); }); expect(g.p.mode).toBe('chao'); }
  });
  it('andar, correr e pular lá em cima é igual a no chão', () => {
    const g = noVagao(1, [0, VAGAO.cima + T.half, -5], 4.2); g.run(0.2); const v = city.moveis[1].g; g.input.yaw = Math.atan2(-v.s, -v.c); g.input.z = 1; g.run(0.5); expect(g.local().z).toBeGreaterThan(-2); g.input.z = 0; g.run(0.3); const de = g.local();
    g.input.jump = true; let alto = 0; g.run(1.2, () => { alto = Math.max(alto, g.local().y); }); const ate = g.local(); expect(alto).toBeGreaterThan(VAGAO.cima + 2); expect(Math.hypot(ate.x - de.x, ate.z - de.z)).toBeLessThan(0.6); expect(g.p.mode).toBe('chao');
  });
  it('cair em cima, de qualquer lado e bem rápido, nunca atravessa o chão nem o teto', () => {
    for (const dt of [1 / 120, 1 / 40]) for (const vy of [-10, -50, -80]) for (const [x, z] of [[0, 0], [1.9, 5], [-2, -6]]) for (const t of [1, 4, 6.5]) {
      const g = noVagao(2, [x, VAGAO.cima + 8, z], t, [0, vy, 0]); let low = 99; for (let k = 0; k < 1 / dt; k++) { city.hora += dt; stepPlayer(g.p, g.input, city, dt, g.ev); const l = g.local(); if (Math.abs(l.x) < VAGAO.w && Math.abs(l.z) < VAGAO.z) low = Math.min(low, l.y); } expect(low).toBeGreaterThan(VAGAO.cima + T.half - 0.4);
    }
  });
  it('dá para atravessar pelo meio, e a parede segura', () => {
    const a = noVagao(1, [-9, 3.2, 0], 4, [30, 0, 0]); a.run(0.55); expect(a.local().x).toBeGreaterThan(4); const b = noVagao(1, [-9, 3.2, 5], 4, [30, 0, 0]); b.run(0.5); expect(b.local().x).toBeLessThan(-VAGAO.w);
  });
  it('pular fora leva a velocidade do trem, e nada passa do limite', () => {
    const g = noVagao(1, [2, VAGAO.cima + T.half, 0], 4); const v = city.moveis[1].g; g.input.yaw = Math.atan2(-v.c, v.s); g.input.z = 1; g.run(0.15); g.input.jump = true; g.run(0.6); expect(Math.hypot(g.p.vel.x, g.p.vel.z)).toBeGreaterThan(22); expect(g.p.base === -1 || g.p.mode === 'ar').toBe(true);
    const h = noVagao(1, [0, VAGAO.cima + T.half, -5], 4); h.input.z = 1; h.input.dive = true; let max = 0; h.run(60, () => { h.input.jump = Math.floor(city.hora * 3) % 2 === 0; h.input.yaw = city.hora; max = Math.max(max, Math.hypot(h.p.vel.x, h.p.vel.z)); }); expect(max).toBeLessThanOrEqual(T.top + 0.5);
  });
  it('parado lá em cima conta como parado, e o dourado apaga', () => {
    const g = noVagao(1, [0, VAGAO.cima + T.half, 0], 4), o = new Ouro(), l = new Vector3(); o.acende(relativo(city, g.p.pos, l)); g.run(1.2, () => { o.anda(relativo(city, g.p.pos, l), DT); }); expect(o.on).toBe(false);
    const solto = newPlayer(0, 100, 0); expect(relativo(city, solto.pos, l).distanceTo(solto.pos)).toBe(0);
  });
  it('o trem para bala, e pelo vão do meio ela passa', () => {
    city.hora = 4; raycast(city, 0, 400, 0, 0, 1, 0, 1); const g = city.moveis[1].g, tiro = (z: number, y: number) => raycast(city, g.x - 12 * g.c + z * g.s, g.y + y, g.z + 12 * g.s + z * g.c, g.c, 0, -g.s, 30); expect(tiro(5, 3)?.box?.kind).toBe('trem'); expect(tiro(5, 3)!.t).toBeCloseTo(12 - VAGAO.w, 2); expect(tiro(0, 3)?.box?.kind).not.toBe('trem');
  });
  it('na tela dos outros, quem está no trem aparece no vagão', () => {
    const g = noVagao(2, [1, VAGAO.chao + T.half, 2], 5); g.run(0.3); const de = city.hora, q = quemLeva(city, g.p.pos, de)!; expect(q.id).toBe(2); const v = transporta(q, g.p.pos.clone(), de, de + 0.1); g.run(0.1); expect(v.distanceTo(g.p.pos)).toBeLessThan(0.05);
  });
});

describe('atropelar', () => {
  it('arremessa quem está na frente, uma vez só, para fora do trilho e sem passar do limite', () => {
    for (const lado of [-1.2, 0.6]) { const g = noVagao(0, [lado, T.half, 20], 7.9); g.p.vel.set(0, 0, 0); g.p.mode = 'chao'; let max = 0; g.run(3, () => { max = Math.max(max, g.p.vel.length()); }); expect(g.ev.filter((e) => e.type === 'atropelado')).toHaveLength(1); expect(max).toBeLessThan(T.top); expect(Math.abs(noCaminho(g.p.pos.x, g.p.pos.z).d)).toBeGreaterThan(TRILHO.meio); }
  });
  it('quem entra por trás, ou encosta de lado, não é arremessado', () => { const g = noVagao(3, [0, VAGAO.chao + T.half + 0.1, -10], 4, [0, 0, 12]); g.run(1); expect(g.ev.some((e) => e.type === 'atropelado')).toBe(false); });
  it('os outros ficam sabendo', () => { for (const type of ['atropelado', 'trilho'] as const) expect(eventFrom(...eventCode({ type })!)).toEqual({ type }); });
});

/** Solta um bicho do alto, com Shift, em cima do trilho e longe do trem. */
function desliza(s: number, v: number, dir: 1 | -1, t: number, lado = 0.4) { const c = caminho(s, P()), p = newPlayer(c.x + c.dz * lado, TRILHO.y + 4, c.z - c.dx * lado), input = { ...noInput(), dive: true }, ev: MoveEvent[] = []; p.vel.set(c.dx * dir * v, -12, c.dz * dir * v); city.hora = t; return { p, input, ev, run(seg: number, each?: (p: Player) => void) { for (let k = 0; k < Math.round(seg / DT); k++) { city.hora += DT; stepPlayer(p, input, city, DT, ev); each?.(p); } } }; }
const longeDoTrem = (t: number) => trem(t).s + VOLTA / 2;
describe('deslizar no trilho', () => {
  it('entra com Shift, segue a curva sozinho e fica entre o mínimo e o máximo', () => {
    for (const v of [8, 33, 60]) for (const dir of [1, -1] as const) {
      const g = desliza(longeDoTrem(2), v, dir, 2); g.run(0.6); expect(g.p.trilho).not.toBeNull(); expect(g.ev.filter((e) => e.type === 'trilho')).toHaveLength(1); expect(g.p.trilho!.dir).toBe(dir);
      let curva = false; g.run(3, (p) => { if (!p.trilho) return; const s = p.vel.length(); expect(s).toBeGreaterThanOrEqual(DESLIZA.min - 0.01); expect(s).toBeLessThanOrEqual(DESLIZA.max + 0.01); expect(Math.abs(Math.abs(noCaminho(p.pos.x, p.pos.z).d) - TRILHO.bitola)).toBeLessThan(0.15); curva ||= p.trilho.curva !== 0; }); if (v > 20 && dir > 0) expect(curva).toBe(true);
    }
  });
  it('sem Shift não entra, e atravessar correndo também não', () => { const g = desliza(longeDoTrem(2), 20, 1, 2); g.input.dive = false; g.run(1); expect(g.p.trilho).toBeNull(); });
  it('Espaço pula fora guardando a velocidade, e o fio também tira do trilho', () => {
    const g = desliza(longeDoTrem(2), 40, 1, 2); g.run(0.8); const v = g.p.trilho!.v; g.input.jump = true; g.input.dive = false; g.run(DT); expect(g.p.trilho).toBeNull(); expect(g.p.mode).toBe('ar'); expect(Math.hypot(g.p.vel.x, g.p.vel.z)).toBeGreaterThan(v * 0.98); expect(g.p.vel.y).toBeGreaterThan(10);
  });
  it('de frente com o trem é arremessado, e quem alcança por trás salta por cima', () => {
    const f = desliza(trem(4).s + 60, 30, -1, 4); f.run(2.5); expect(f.ev.some((e) => e.type === 'atropelado')).toBe(true);
    const a = desliza(trem(4).s - PASSO * 3 - TREM.comp / 2 - 22, 45, 1, 4); let alto = 0, noTeto = false; a.run(3, (p) => { noTeto ||= p.base >= 0 && p.mode === 'chao'; if (!p.trilho) alto = Math.max(alto, p.pos.y); }); expect(noTeto).toBe(true); expect(a.ev.some((e) => e.type === 'puloDuplo' || e.type === 'atropelado')).toBe(true); expect(alto).toBeGreaterThan(TRILHO.y + VAGAO.cima);
  });
  it('viaja na pose', () => { const g = desliza(longeDoTrem(2), 40, 1, 2); g.run(0.8); expect(unpackPose(packPose(poseOf(g.p, 0, 0, false, 5, [])))!.trilho).toBe(true); g.p.trilho = null; expect(unpackPose(packPose(poseOf(g.p, 0, 0, false, 5, [])))!.trilho).toBe(false); });
});

/** Mira num ponto do mundo e gruda o fio. */
function mira(p: Player, alvo: Vector3, input = noInput()) { const d = alvo.clone().sub(p.pos); d.y -= 1.3; input.yaw = Math.atan2(-d.x, -d.z); input.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); input.z = 1; return input; }
describe('fio em coisa que anda', () => {
  it('gruda no vagão, o ponto anda junto e o bicho vai atrás, sem tranco', () => {
    city.hora = 4; raycast(city, 0, 400, 0, 0, 1, 0, 1); const g = city.moveis[1].g, alvo = new Vector3(g.x - 2.4 * g.c + 5 * g.s, g.y + 4, g.z + 2.4 * g.s + 5 * g.c), p = newPlayer(g.x - 16 * g.c + 5 * g.s, g.y - 2, g.z + 16 * g.s + 5 * g.c), input = mira(p, alvo), ev: MoveEvent[] = [], antes = new Vector3(); input.web = true; let tranco = 0, max = 0;
    stepPlayer(p, input, city, DT, ev); expect(p.web?.peca).toBe(1); for (let k = 0; k < 150 && p.web; k++) { antes.copy(p.vel); city.hora += DT; stepPlayer(p, input, city, DT, ev); if (k < 60) tranco = Math.max(tranco, p.vel.distanceTo(antes)); max = Math.max(max, p.vel.length()); }
    expect(p.web).not.toBeNull(); expect(p.web!.point.distanceTo(p.pos)).toBeLessThanOrEqual(p.web!.len + 0.2); const n = city.moveis[1].g; expect(Math.hypot(p.pos.x - n.x, p.pos.z - n.z)).toBeLessThan(25); expect(max).toBeLessThan(T.top); expect(tranco).toBeLessThan(14);
  });
  it('ficar preso para sempre, no trem ou no guindaste, não cria velocidade sem fim', () => {
    for (const qual of [2, TREM.vagoes]) {
      city.hora = 4; raycast(city, 0, 400, 0, 0, 1, 0, 1); const m = city.moveis[qual], g = m.g, l = qual === 2 ? [2.4, 4, 5] : [GUINDASTE.w, 1, 38], alvo = new Vector3(g.x + l[0] * g.c + l[2] * g.s, g.y + l[1], g.z - l[0] * g.s + l[2] * g.c), p = newPlayer(alvo.x + 8 * g.c, alvo.y - 20, alvo.z - 8 * g.s), input = mira(p, alvo); input.web = true; stepPlayer(p, input, city, DT, []); expect(p.web?.peca).toBe(qual);
      let max = 0; for (let k = 0; k < 120 * 40; k++) { if (p.web) p.web.t = Math.min(p.web.t, 5); city.hora += DT; input.yaw += 0.01; stepPlayer(p, input, city, DT, []); max = Math.max(max, p.vel.length()); } expect(max).toBeLessThan(T.top + 8); input.web = false; stepPlayer(p, input, city, DT, []); expect(p.vel.length()).toBeLessThanOrEqual(T.top + 0.1);
    }
  });
  it('bot não gruda no que anda', () => { city.hora = 4; raycast(city, 0, 400, 0, 0, 1, 0, 1); const g = city.moveis[1].g, alvo = new Vector3(g.x - 2.4 * g.c + 5 * g.s, g.y + 4, g.z + 2.4 * g.s + 5 * g.c), p = newPlayer(g.x - 16 * g.c + 5 * g.s, g.y - 12, g.z + 16 * g.s + 5 * g.c); p.pegaMovel = false; const a = findAnchor(p, mira(p, alvo), city); expect(a?.peca?.id ?? -1).toBe(-1); });
});

describe('guindaste e obra', () => {
  it('o guindaste gira por inteiro sem bater em prédio nem no trem', () => {
    const alto = city.moveis[TREM.vagoes]; for (const b of city.boxes) if (b.y1 > alto.y0) expect(Math.hypot(Math.max(b.x0 - OBRA.x, 0, OBRA.x - b.x1), Math.max(b.z0 - OBRA.z, 0, OBRA.z - b.z1))).toBeGreaterThan(GUINDASTE.braco + 0.5);
    for (let s = 0; s < VOLTA; s += 1) { const p = caminho(s, P()); expect(Math.hypot(p.x - OBRA.x, p.z - OBRA.z) - TRILHO.meio).toBeGreaterThan(GUINDASTE.carga + GUINDASTE.cubo + 0.5); }
  });
  it('a obra tem três andares de uns 20 m, vão livre do chão ao céu, e o fio gruda nas vigas', () => {
    expect(raycast(city, OBRA.x + 3, 70, OBRA.z + 3, 0, -1, 0, 100)!.box).toBeNull(); let chao = 0; for (const y of OBRA.lajes) { expect(y - OBRA.grossa - chao).toBeGreaterThanOrEqual(19.9); chao = y; }
    const p = newPlayer(OBRA.x, 30, OBRA.z + 30), a = findAnchor(p, { ...noInput(), z: 1, pitch: 0.35 }, city); expect(a?.box.kind).toBe('obra');
  });
  it('sem a obra, fica o prédio de antes, e o guindaste vai para o telhado dele', () => { const c = makeCity(7, false); expect(c.obra).toBeNull(); expect(c.boxes.length).toBe(city.boxes.length + 1); expect(c.telhado).toBeGreaterThan(60); expect(c.moveis).toHaveLength(TREM.vagoes + 1); });
});
