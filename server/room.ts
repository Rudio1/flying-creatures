import { Vector3 } from 'three';
import { BOT_HP, cleanName, eventCode, FIRST_BOT, HUMAN_HP, NAME_MAX, packSnapshot, PIGEON_HP, poseOf, RATE, unpackPose, type Person, type Pose, type ToClient, type ToServer, type Triple } from '../src/net/protocol';
import { CAST } from '../src/render/looks';
import { newBot, stepBot, type Bot } from '../src/sim/bot';
import { makeCity, raycast, rng } from '../src/sim/city';
import { damageAt, GUN_IDS, GUNS, type GunId } from '../src/sim/combat';
import { EYE } from '../src/sim/hook';
import { KINDS, KITS, type Kind } from '../src/sim/kinds';
import { knock, newPlayer, stepPlayer, type MoveEvent, type Player } from '../src/sim/player';

import { Gunner, SIGHT } from './gunner';

/** Quem está do outro lado da conexão. */
export interface Peer { send(data: string | Uint8Array): void; close(): void }
export interface Options {
  /** Sorteio fixo, para os testes darem sempre o mesmo resultado. */
  seed?: number; bots: number; pace: number; day: number; max: number; /** Mira dos bots: 0 não atira, 1 é o normal. */ aim: number }
export const DEFAULTS: Options = { bots: 7, pace: 110, day: 10, max: 12, aim: 1 };

interface Fighter extends Person {
  pose: Pose; hp: number; max: number;
  /** Segundos até voltar. Zero é vivo. */
  dead: number;
  /** Momentos, no relógio da sala: última notícia, último dano e fim da proteção de quem acabou de nascer. */
  seen: number; hurt: number; safe: number;
  /** Onde passou há pouco. O tiro vale para o que a pessoa via, não para onde o alvo já foi. */
  trail: Vector3[];
  /** Quando derrubou o último pombo. */
  fed: number;
  brain?: { bot: Bot; gun: Gunner; player: Player; events: MoveEvent[] };
  peer?: Peer; token?: string;
  /** Tiros que cada arma pode dar agora. Enche no ritmo dela, com uma folga para a internet. */
  shots: Record<GunId, number>;
}

const still = (pos: Triple): Pose => ({ pos, vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [] });
const at = (p: Pose) => new Vector3(...p.pos);
/** A partida. Não conhece rede nem tela: recebe mensagens, anda no tempo e responde. */
export class Room {
  readonly city = makeCity(); readonly fighters = new Map<number, Fighter>();
  time = 0; private nextSend = 0; private dirty = false; private random: () => number;
  /** Placar de quem caiu da conexão, para não perder as kills ao voltar. */
  private gone = new Map<string, { kills: number; deaths: number; until: number }>();
  private opts: Options;
  constructor(opts: Partial<Options> = {}) {
    this.opts = { ...DEFAULTS, ...opts }; this.random = rng(this.opts.seed ?? Date.now() & 0xffffff);
    for (let i = 0; i < Math.min(CAST.length, this.opts.bots); i++) {
      const [name, look] = CAST[i], bot = newBot(i * 77 + 5); bot.pace = this.opts.pace / 3.6;
      const f = this.fighter(FIRST_BOT + i, name, look.kind, BOT_HP); f.bot = true; f.brain = { bot, gun: new Gunner(i + 1), player: newPlayer(0, 2, 0, look.kind), events: [] }; this.place(f, this.roof());
    }
  }
  get humans() { return [...this.fighters.values()].filter((f) => f.peer); }
  get full() { return this.humans.length >= this.opts.max; }
  get max() { return this.opts.max; }

  private fighter(id: number, name: string, kind: Kind, max: number): Fighter {
    const f: Fighter = { id, name, kind, bot: false, kills: 0, deaths: 0, pose: still([0, 2, 0]), hp: max, max, dead: 0, seen: 0, hurt: -99, safe: 0, trail: [], fed: -9, shots: { fuzil: 4, smg: 5, shotgun: 1.5 } };
    this.fighters.set(id, f); return f;
  }
  /** Telhado para nascer: perto da briga, mas não em cima de alguém. */
  private roof(near?: Vector3): Triple {
    const c = near ?? new Vector3(34, 0, 120), busy = [...this.fighters.values()].filter((f) => f.dead <= 0).map((f) => f.pose.pos);
    const list = this.city.boxes.filter((b) => { const d = Math.hypot((b.x0 + b.x1) / 2 - c.x, (b.z0 + b.z1) / 2 - c.z); return b.y1 > 22 && b.y1 < 120 && d > 45 && d < 170; });
    let best: Triple = [0, 190, 0], far = -1;
    for (let i = 0; i < 8; i++) {
      const b = list[Math.floor(this.random() * list.length)]; if (!b) break;
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, top = Math.max(...this.city.boxes.filter((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1).map((o) => o.y1));
      const room = Math.min(60, ...busy.map((p) => Math.hypot(p[0] - x, p[2] - z))); if (room > far) { far = room; best = [x, top + 1.5, z]; }
    }
    return best;
  }
  private place(f: Fighter, pos: Triple) {
    f.pose = still(pos); f.hp = f.max; f.dead = 0; f.trail = []; f.seen = this.time; f.safe = this.time + 2;
    if (f.brain) { Object.assign(f.brain.player, newPlayer(...pos, f.kind)); f.brain.bot.goalT = 0; f.brain.bot.think = 0; f.brain.gun.aim(0); }
  }
  private tell(f: Fighter, m: ToClient) { f.peer?.send(JSON.stringify(m)); }
  private tellAll(m: ToClient) { const s = JSON.stringify(m); for (const f of this.humans) f.peer!.send(s); }

  /** Entra na partida e devolve o número da pessoa, ou 0 se lotou. */
  join(peer: Peer, name: string, kind: Kind, token: string): number {
    // Mesma aba voltando antes de a conexão antiga cair: assume o lugar dela.
    const old = token && this.humans.find((f) => f.token === token); if (old) { const p = old.peer!; this.leave(old.id); p.close(); }
    if (this.full) { peer.send(JSON.stringify({ t: 'cheia' } satisfies ToClient)); return 0; }
    let id = 1; while (this.fighters.has(id)) id++;
    const near = this.humans[0], f = this.fighter(id, this.freeName(name, kind), kind, HUMAN_HP); f.peer = peer; f.token = token;
    const kept = this.gone.get(token); if (kept && kept.until > Date.now()) { f.kills = kept.kills; f.deaths = kept.deaths; } this.gone.delete(token);
    this.place(f, this.roof(near && at(near.pose))); this.dirty = true;
    this.tell(f, { t: 'oi', id, pos: f.pose.pos, phase: (this.time / (this.opts.day * 60)) % 1, day: this.opts.day * 60 });
    return id;
  }
  private freeName(raw: string, kind: Kind, self = 0) {
    const base = cleanName(raw) || { gato: 'Gato', cachorro: 'Cachorro', sapo: 'Sapo', rato: 'Rato' }[kind], used = new Set([...this.fighters.values()].filter((f) => f.id !== self).map((f) => f.name.toLowerCase()));
    let name = base; for (let n = 2; used.has(name.toLowerCase()); n++) name = `${[...base].slice(0, NAME_MAX - 3).join('')} ${n}`;
    return name;
  }
  leave(id: number) {
    const f = this.fighters.get(id); if (!f?.peer) return;
    for (const [k, v] of this.gone) if (v.until < Date.now()) this.gone.delete(k);
    if (f.token) this.gone.set(f.token, { kills: f.kills, deaths: f.deaths, until: Date.now() + 10 * 60e3 });
    this.fighters.delete(id); this.dirty = true;
  }

  pose(id: number, data: Uint8Array) {
    const f = this.fighters.get(id), p = f && f.dead <= 0 ? unpackPose(data) : null; if (!f || !p) return;
    p.events = [...f.pose.events, ...p.events].slice(-16); f.pose = p; f.seen = this.time;
  }
  message(id: number, m: ToServer) {
    const f = this.fighters.get(id); if (!f?.peer || !m || typeof m !== 'object') return;
    if (m.t === 'entrar') { if (KINDS.includes(m.kind)) f.kind = m.kind; f.name = this.freeName(m.name, f.kind, f.id); this.dirty = true; }
    else if (m.t === 'bicho' && KINDS.includes(m.kind)) { f.kind = m.kind; this.dirty = true; }
    else if (m.t === 'acerto') this.shoot(f, this.fighters.get(m.id), m.gun ?? 'fuzil', m.n ?? 1);
    // Única forma de recuperar vida. Pombo aguenta 5 tiros, então mais rápido que isso é trapaça.
    else if (m.t === 'pombo' && f.dead <= 0 && this.time - f.fed > 0.4) { f.fed = this.time; f.hp = Math.min(f.max, f.hp + PIGEON_HP); }
    // Voltar ao telhado não serve para fugir de briga.
    else if (m.t === 'voltar' && f.dead <= 0 && this.time - f.hurt > 5) this.revive(f);
  }
  private revive(f: Fighter) {
    const friend = this.humans.find((h) => h !== f && h.dead <= 0); this.place(f, this.roof(friend && at(friend.pose))); this.tell(f, { t: 'volta', pos: f.pose.pos });
  }
  private away(f: Fighter) { return !!f.peer && this.time - f.seen > 3; }

  /** O jogo conta quantas balas pegaram. O dano é calculado aqui, pela distância que o servidor vê. */
  private shoot(by: Fighter, who: Fighter | undefined, gun: GunId, n: number) {
    if (!GUN_IDS.includes(gun) || !Number.isInteger(n) || n < 1 || n > GUNS[gun].pellets) return;
    if (!who || who === by || by.dead > 0 || who.dead > 0 || this.away(who) || by.shots[gun] < 1) return;
    by.shots[gun]--; by.safe = 0; if (who.safe > this.time) return;
    const dist = this.sees(by, who, GUNS[gun].range); if (dist !== null) this.hurt(by, who, n * damageAt(gun, dist));
  }
  private hurt(by: Fighter, who: Fighter, damage: number) {
    if (who.brain) knock(who.brain.player, damage);
    who.hp -= damage; who.hurt = this.time; this.tell(who, { t: 'dano', by: by.id, damage });
    if (who.hp > 1e-6) return;
    by.kills++; who.deaths++; who.dead = who.bot ? 2.5 : 3; this.dirty = true; this.tellAll({ t: 'queda', by: by.id, who: who.id });
  }
  /** Distância até o alvo, ou null se está longe demais ou atrás de prédio. Tem folga para o atraso da internet. */
  private sees(by: Fighter, who: Fighter, range: number): number | null {
    const eye = at(by.pose); eye.y += EYE.up; const s = by.pose.yaw, d = new Vector3();
    for (const side of [EYE.side, 0]) for (const spot of [at(who.pose), ...who.trail]) {
      const ox = eye.x + Math.cos(s) * side, oz = eye.z - Math.sin(s) * side, len = d.set(spot.x - ox, spot.y - eye.y, spot.z - oz).length();
      if (len > range + 15) continue; if (len < 4) return len;
      d.divideScalar(len); const wall = raycast(this.city, ox, eye.y, oz, d.x, d.y, d.z, len); if (!wall || wall.t > len - 3) return len;
    }
    return null;
  }

  /** Um passo. Sem ninguém na sala, o mundo espera parado e não gasta processador. */
  step(dt: number) {
    const humans = this.humans; if (!humans.length) return;
    this.time += dt; const present = humans.filter((h) => !this.away(h));
    for (const f of this.fighters.values()) {
      if (f.dead > 0) { f.dead -= dt; if (f.dead <= 0) { f.dead = 0; if (f.bot) this.place(f, this.roof(present.length ? at(present[f.id % present.length].pose) : undefined)); else this.revive(f); } continue; }
      if (f.brain) this.think(f, present, dt); else for (const g of GUN_IDS) f.shots[g] = Math.min(g === 'shotgun' ? 1.5 : 0.6 / GUNS[g].every, f.shots[g] + dt * (1.1 / GUNS[g].every));
    }
    if (this.time >= this.nextSend) { this.nextSend = Math.max(this.nextSend + 1 / RATE, this.time); this.broadcast(); }
  }
  private think(f: Fighter, present: Fighter[], dt: number) {
    const { bot, player: p, events } = f.brain!, near = present[f.id % Math.max(1, present.length)]; events.length = 0;
    stepBot(bot, p, near ? at(near.pose) : p.pos, this.city, dt); stepPlayer(p, bot.input, this.city, dt, events);
    const s = p.vel.length(), lim = bot.pace * 1.3; if (s > lim) p.vel.multiplyScalar(1 - Math.min(1, 2.5 * dt) * (1 - lim / s));
    this.gunfight(f, dt); const gun = f.brain!.gun;
    f.pose = poseOf(p, gun.yaw, gun.pitch, gun.firing, f.hp, [...f.pose.events, ...events.flatMap((e) => eventCode(e) ?? [])]); f.seen = this.time;
  }
  /** Bot briga com quem estiver perto e à vista, gente ou bot. No máximo dois na mesma pessoa, para não virar covardia. */
  private gunfight(f: Fighter, dt: number) {
    const { gun, player: p, bot } = f.brain!, look = { yaw: bot.lookYaw, pitch: bot.lookPitch }; if (this.opts.aim <= 0) { gun.step(p.pos, look, null, 1, this.random, dt); return; }
    const fair = (o: Fighter | undefined): o is Fighter => !!o && o !== f && o.dead <= 0 && o.safe <= this.time && !this.away(o);
    gun.seek -= dt; if (gun.seek <= 0) {
      gun.seek = 0.25; const all = [...this.fighters.values()], crowd = (o: Fighter) => all.filter((b) => b !== f && b.brain?.gun.target === o.id).length;
      // Fica no mesmo alvo enquanto der, com um pouco de preferência por quem já estava na mira.
      const near = all.filter(fair).map((o) => ({ o, d: p.pos.distanceTo(at(o.pose)) * (o.id === gun.target ? 0.6 : 1), real: p.pos.distanceTo(at(o.pose)) })).filter((e) => e.real < SIGHT && (e.o.bot || crowd(e.o) < 2)).sort((a, b) => a.d - b.d).slice(0, 3);
      gun.aim(near.find((e) => this.clear(p.pos, at(e.o.pose)))?.o.id ?? 0);
    }
    const who = this.fighters.get(gun.target), prey = fair(who) ? who : null;
    if (gun.step(p.pos, look, prey && { pos: at(prey.pose), radius: KITS[prey.kind].radius }, this.opts.aim, this.random, dt) && prey && this.clear(p.pos, at(prey.pose))) this.hurt(f, prey, 1);
  }
  private clear(a: Vector3, b: Vector3) {
    const d = b.clone().sub(a), len = d.length(); if (len < 3) return true; d.divideScalar(len); const w = raycast(this.city, a.x, a.y + 0.6, a.z, d.x, d.y, d.z, len); return !w || w.t > len - 1.5;
  }
  private broadcast() {
    if (this.dirty) { this.dirty = false; this.tellAll({ t: 'gente', list: [...this.fighters.values()].map(({ id, name, kind, bot, kills, deaths }) => ({ id, name, kind, bot, kills, deaths })) }); }
    const list = [...this.fighters.values()].filter((f) => f.dead <= 0 && !this.away(f)).map((f) => {
      f.trail.push(at(f.pose)); if (f.trail.length > 16) f.trail.shift();
      // A notícia de cada um chega em horas diferentes: adianta a posição até agora.
      const late = f.peer ? Math.min(0.12, this.time - f.seen) : 0, pos = f.pose.pos.map((v, i) => v + f.pose.vel[i] * late) as Triple;
      return { id: f.id, pose: { ...f.pose, pos, hp: f.hp } };
    });
    const data = packSnapshot({ time: Math.round(this.time * 1000), list }); for (const f of this.humans) f.peer!.send(data);
    for (const f of this.fighters.values()) f.pose.events = [];
  }
}
