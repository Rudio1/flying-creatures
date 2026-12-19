import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CEU, doCeu, quedaLivre, temFio } from '../server/nascer';
import { Room } from '../server/room';
import { BOT_HP, FIRST_BOT, HUMAN_HP, packPose, unpackSnapshot, type Pose, type ToClient } from '../src/net/protocol';
import { makeCity, PITCH, raycast, rng } from '../src/sim/city';
import { damageAt, fire, GUNS, type GunId, type ShotEvent } from '../src/sim/combat';
import { Manobras, Ouro, OURO, type Manobra } from '../src/sim/ouro';
import { GIANT } from '../src/sim/pombao';
import { POMBO } from '../src/sim/pombos';
import { newPlayer, noInput, stepPlayer, type Input, type MoveEvent, type Player } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120, street = PITCH / 2, v = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Joga e anota as manobras reconhecidas. */
function play(p: Player, i: Input, seconds: number, each: (t: number) => void = () => {}) { const m = new Manobras(city), ev: MoveEvent[] = [], out: Manobra[] = []; for (let t = 0; t < seconds; t += DT) { ev.length = 0; each(t); stepPlayer(p, i, city, DT, ev); const f = m.passo(p, ev); if (f) out.push(f); } return out; }

describe('força', () => {
  /** Segundos para derrubar uma pessoa de vida cheia, acertando tudo. */
  const tempo = (gun: GunId, ouro: boolean) => { let hp = HUMAN_HP, n = 0; while (hp > 1e-6) { hp -= damageAt(gun, 0, ouro); n++; } return +((n - 1) * GUNS[gun].every).toFixed(2); };
  it('os tempos são os da tabela aprovada', () => { expect([tempo('fuzil', false), tempo('fuzil', true)]).toEqual([1.4, 1]); expect(tempo('smg', false)).toBeCloseTo(1.4, 1); expect(tempo('smg', true)).toBeCloseTo(0.9, 1); });
  it('pombo comum continua caindo com 4 tiros de fuzil normal, e o Pombão não demora mais que antes', () => {
    const alvo = { pos: v(0, 400, -20), hp: POMBO.hp, dead: 0, hit: 0, radius: 1.9 }, ev: ShotEvent[] = []; let n = 0; while (alvo.dead <= 0) { fire(v(0, 400, 0), v(0, 0, -1), [alvo], [], city, ev); n++; } expect(n).toBe(4); expect(GIANT.hp / damageAt('fuzil', 0)).toBeCloseTo(340, 6);
  });
});

describe('o que acende', () => {
  it('volta completa no fio, e não o vai e vem', () => {
    const p = newPlayer(street, 45, 150); p.vel.set(0, 0, -45); expect(play(p, { ...noInput(), z: 1, pitch: 0.35, web: true }, 8)).toContain('volta');
    const q = newPlayer(street, 45, 150); q.vel.set(0, 0, -12); expect(play(q, { ...noInput(), pitch: 0.35, web: true }, 8)).not.toContain('volta');
  });
  const wall = city.boxes.find((b) => b.y0 === 0 && b.y1 > 60 && b.x1 - b.x0 > 34)!;
  it('pulo de parede', () => { const p = newPlayer((wall.x0 + wall.x1) / 2, 30, wall.z1 + 2), i = { ...noInput(), z: 1 }; expect(play(p, i, 1.2, (t) => { i.jump = t > 1 && t < 1.1; })).toEqual(['parede']); });
  it('toldo', () => { const a = city.awnings[3], p = newPlayer(a.x + a.nx * 0.9, 20, a.z + a.nz * 0.9); expect(play(p, noInput(), 1.6)).toContain('toldo'); });
  it('rasante rápido e baixo. Alto, devagar ou deslizando no chão, não', () => {
    const rente = (y: number, speed: number, vy = 0) => { const p = newPlayer(street, y, 200); p.vel.set(0, vy, -speed); return play(p, noInput(), 0.62); };
    expect(rente(6.2, 45, 4)).toEqual(['rasante']); expect(rente(30, 45)).toEqual([]); expect(rente(6.2, 24, 4)).toEqual([]); const p = newPlayer(street, 0.95, 200); p.vel.set(0, -2, -50); expect(play(p, { ...noInput(), dive: true }, 1)).toEqual([]);
  });
  it('voar sem manobra, andar, dash e corrente de ar não acendem', () => {
    const p = newPlayer(street, 120, 200); p.vel.set(0, 0, -30); const i = { ...noInput(), x: 1 }; expect(play(p, i, 1.2, (t) => { i.jump = t > 0.5 && t < 0.6; })).toEqual([]);
    const d = city.drafts.find((o) => o.y0 === 0)!; expect(play(newPlayer(d.x, 10, d.z), noInput(), 6)).toEqual([]); const c = newPlayer(street, 2, 0); expect(play(c, { ...noInput(), z: 1 }, 3)).toEqual([]);
  });
});

describe('quanto dura', () => {
  it('uns 2 segundos de tiro em cada arma, e outra manobra enche de novo sem acumular', () => {
    for (const gun of ['fuzil', 'smg', 'shotgun'] as const) { const o = new Ouro(); o.acende(v(0, 0, 0)); o.acende(v(0, 0, 0)); let n = 0; while (o.on) { o.gasta(gun); n++; } expect(n).toBe(OURO.tiros[gun]); expect(n * GUNS[gun].every).toBeLessThanOrEqual(2.01); }
    const o = new Ouro(); o.acende(v(0, 0, 0)); o.gasta('fuzil', 10); o.gasta('shotgun'); expect(o.on).toBe(false); // trocar de arma não rende mais
  });
  it('apaga em quem fica parado 1 segundo, mesmo andando em círculo pequeno, e não em quem se mexe', () => {
    const dura = (raio: number) => { const o = new Ouro(); o.acende(v(raio, 0, 0)); let t = 0; while (o.on && t < 10) { t += DT; o.anda(v(Math.cos(t * 5) * raio, 0, Math.sin(t * 5) * raio), DT); } return t; }; expect(dura(0)).toBeCloseTo(1, 1); expect(dura(1)).toBeLessThan(1.2); expect(dura(6)).toBeGreaterThan(9);
  });
});

const pose = (p: Vector3, more: Partial<Pose> = {}): Pose => ({ pos: p.toArray(), vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [], ...more });
function person(room: Room, name: string) {
  const got: ToClient[] = []; let snap: ReturnType<typeof unpackSnapshot> | null = null; const id: number = room.join({ send: (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); else snap = unpackSnapshot(d); }, close: () => {} }, name, 'gato', name);
  return { id, got, send: (p: Vector3, more?: Partial<Pose>) => room.pose(id, packPose(pose(p, more))), of: (who: number) => snap?.list.find((e) => e.id === who)?.pose, f: () => room.fighters.get(id)! };
}
const run = (room: Room, s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 60) { each?.(); room.step(1 / 60); } };

describe('no servidor', () => {
  const start = () => { const room = new Room({ bots: 0, giant: 0 }), a = person(room, 'Ana'), b = person(room, 'Beto'); run(room, 2.2, () => { a.send(v(34, 60, 100)); b.send(v(34, 60, 60)); }); return { room, a, b }; };
  /** Dá uma volta em torno de um ponto, contando a posição 30 vezes por segundo. */
  const loop = (a: ReturnType<typeof person>, turns = 1, tiros = 0) => { const c = v(34, 70, 100); for (let k = 0; k <= 34 * turns; k++) { const g = (k / 34) * Math.PI * 2; a.send(v(34, 70 - Math.cos(g) * 12, 100 - Math.sin(g) * 12), { mode: 'teia', web: { point: c.toArray(), normal: [1, 0] }, ouro: true, tiros }); } };
  it('sem manobra, recusa o dourado: nem dano, nem brilho para os outros', () => {
    const { room, a, b } = start(); run(room, 0.1, () => { a.send(v(34, 60, 100), { ouro: true }); b.send(v(34, 60, 60)); }); room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1, ouro: true }); expect(b.f().hp).toBeCloseTo(HUMAN_HP - 0.8, 6); expect(b.of(a.id)!.ouro).toBe(false);
    for (const events of [[3, 0], [9, 40]]) a.send(v(34, 60, 100), { events }); expect(a.f().ouro.on).toBe(false); // pulo de parede e toldo inventados no meio do ar
  });
  it('com a volta completa, aceita: mais dano, arco dourado e brilho para os outros', () => {
    const { room, a, b } = start(); loop(a); expect(a.f().ouro.on).toBe(true); run(room, 0.1, () => { a.send(v(34, 60, 100), { ouro: true }); b.send(v(34, 60, 60)); }); expect(b.of(a.id)!.ouro).toBe(true);
    room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1, ouro: true }); expect(b.f().hp).toBeCloseTo(HUMAN_HP - 1.15, 6); expect(b.got.at(-1)).toMatchObject({ t: 'dano', ouro: true });
  });
  it('conta os tiros que erraram e os que acertaram, e acaba', () => {
    const { room, a, b } = start(); loop(a); for (let n = 1; n <= 20; n++) a.send(v(34, 60, 100 - n * 0.1), { ouro: true, tiros: n }); expect(a.f().ouro.on).toBe(false);
    loop(a, 1, 20); expect(a.f().ouro.on).toBe(true); b.f().hp = 999; let ouro = 0; run(room, 4, () => { a.send(v(34, 60, 100 + 20 * Math.sin(room.time * 2)), { ouro: true, tiros: 20 }); b.send(v(34, 60, 60)); const hp = b.f().hp; room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1, ouro: true }); if (hp - b.f().hp > 1) ouro++; }); expect(ouro).toBe(20); // sem contar os tiros, vale pelos acertos
  });
  it('apaga em quem para, e em quem cai. Volta sempre normal', () => {
    const { room, a, b } = start(); loop(a); run(room, 0.9, () => a.send(v(34, 58, 100))); expect(a.f().ouro.on).toBe(true); run(room, 0.8, () => a.send(v(34, 58, 100))); expect(a.f().ouro.on).toBe(false);
    loop(b); b.f().safe = 0; b.f().hp = 0.1; a.send(v(34, 60, 100)); room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); expect(b.f().dead).toBeGreaterThan(0); expect(b.f().ouro.on).toBe(false); run(room, 3.2, () => a.send(v(34, 60, 100))); expect(b.f().dead).toBe(0); expect(b.f().ouro.on).toBe(false);
  });
  it('quem joga de verdade, o servidor reconhece o mesmo que o jogo viu', () => {
    const { room, a } = start(), f = a.f(), p = newPlayer(street, 45, 150), m = new Manobras(city), i = { ...noInput(), z: 1, pitch: 0.35, web: true }, ev: MoveEvent[] = []; p.vel.set(0, 0, -45); let mine = 0, missed = 0, wait = 0;
    for (let k = 0; k < 40 / DT; k++) {
      ev.length = 0; const t = k * DT; i.web = t % 5 < 4.2; i.yaw = Math.sin(t * 0.2); i.jump = p.mode === 'parede' && k % 20 < 10; stepPlayer(p, i, city, DT, ev); if (m.passo(p, ev)) { mine++; wait = 5; } if (k % 4 === 0) { f.ouro.resta = wait === 5 ? 0 : f.ouro.resta; const events = ev.some((e) => e.type === 'puloParede') ? [3, 0] : []; room.pose(a.id, packPose({ ...pose(p.pos), vel: p.vel.toArray(), mode: p.mode, web: p.web && { point: p.web.point.toArray(), normal: [0, 1] }, events })); if (wait > 0 && f.ouro.on) wait = 0; } if (wait > 0 && --wait === 0 && !f.ouro.on) missed++;
    }
    if (process.env.VER) console.log('manobras', mine, 'perdidas', missed); expect(mine).toBeGreaterThan(4); expect(missed / mine).toBeLessThan(0.35);
  });
  it('o tiro de bot também perdeu 20%', () => { const room = new Room({ bots: 5, seed: 2, giant: 0 }), a = person(room, 'Ana'); run(room, 60, () => { if (a.f().dead <= 0) a.send(v(34, 60, 100)); }); const d = a.got.filter((m) => m.t === 'dano') as { damage: number; ouro?: boolean }[]; expect(d.length).toBeGreaterThan(0); for (const m of d) { expect(m.damage).toBeCloseTo(0.8, 6); expect(m.ouro).toBeUndefined(); } }, 30000);
});

describe('nascer voando', () => {
  it('cai do céu em velocidade, com caminho livre e fio à mão, e pousa dentro da proteção sem apertar nada', () => {
    const r = rng(4); let fio = 0; for (let n = 0; n < 60; n++) {
      const briga = v(r() * 440 - 220, 50, r() * 440 - 220), outros = Array.from({ length: 6 }, () => [briga.x + r() * 160 - 80, 30 + r() * 60, briga.z + r() * 160 - 80] as [number, number, number]), e = doCeu(city, briga, outros, r), q = quedaLivre(city, e);
      expect(q.ok).toBe(true); expect(q.t).toBeLessThanOrEqual(CEU.queda); expect(e.pos[1]).toBe(CEU.alto); const s = Math.hypot(...e.vel), d = v(...e.vel).divideScalar(s); expect(s).toBeGreaterThan(30); const wall = raycast(city, ...e.pos, d.x, d.y, d.z, 300); expect(wall!.box).toBeNull(); // só encontra o chão
      expect((briga.x - e.pos[0]) * e.vel[0] + (briga.z - e.pos[2]) * e.vel[2]).toBeGreaterThan(0); for (const o of outros) expect(Math.hypot(o[0] - e.pos[0], o[1] - e.pos[1], o[2] - e.pos[2])).toBeGreaterThan(25); if (temFio(city, e)) fio++;
    } expect(fio).toBeGreaterThan(54);
  });
  it('vale para a primeira entrada e para cada volta, e os bots seguem nos telhados', () => {
    const room = new Room({ bots: 4, giant: 0, aim: 0, seed: 2 }), a = person(room, 'Ana'), b = person(room, 'Beto'), oi = a.got.find((m) => m.t === 'oi') as Extract<ToClient, { t: 'oi' }>; expect(Math.hypot(...oi.vel)).toBeGreaterThan(30); expect(a.f().pose.vel).toEqual(oi.vel);
    run(room, 2.2, () => { a.send(v(34, 60, 100)); b.send(v(34, 60, 60)); }); b.f().hp = 0.1; room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); run(room, 3.2, () => a.send(v(34, 60, 100))); const volta = b.got.at(-1) as Extract<ToClient, { t: 'volta' }>; expect(volta.t).toBe('volta'); expect(volta.pos[1]).toBe(CEU.alto); expect(Math.hypot(...volta.vel)).toBeGreaterThan(30); expect(Math.hypot(volta.pos[0] - 34, volta.pos[2] - 100)).toBeLessThan(160);
    const bot = room.fighters.get(FIRST_BOT)!; bot.hp = BOT_HP; bot.dead = 0.01; room.step(1 / 60); const [x, y, z] = bot.pose.pos; expect(Math.max(...city.boxes.filter((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1).map((o) => o.y1))).toBeCloseTo(y - 1.5, 1);
  });
});
