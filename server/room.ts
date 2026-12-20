import { Vector3 } from 'three';
import { BOT_HP, cleanName, eventCode, eventFrom, FIRST_BOT, GIANT_HEAL, HUMAN_HP, KILL_HP, NAME_MAX, packSnapshot, PIGEON_HP, poseOf, RATE, unpackPose, type Person, type Pose, type ToClient, type ToServer, type Triple } from '../src/net/protocol';
import { CAST } from '../src/render/looks';
import { newBot, stepBot, type Bot } from '../src/sim/bot';
import { makeCity, raycast, rng } from '../src/sim/city';
import { damageAt, GUN_IDS, GUNS, type GunId } from '../src/sim/combat';
import { EYE } from '../src/sim/hook';
import { KINDS, MOVE, type Kind } from '../src/sim/kinds';
import { RELOGIO } from '../src/sim/marcos';
import { relativo } from '../src/sim/moveis';
import { Manobras, Ouro, OURO } from '../src/sim/ouro';
import { GERADOR } from '../src/sim/gerador';
import { LUZ, lugarDaLuz, luzNoTiro, posteEm } from '../src/sim/luzes';
import { NOITE, RAIO } from '../src/sim/noite';
import { GIANT, GiantPath, type Flight } from '../src/sim/pombao';
import { knock, newPlayer, stepPlayer, T, type MoveEvent, type Player } from '../src/sim/player';

import type { Placar } from './contas';
import { Gunner, SIGHT } from './gunner';
import { doCeu, type Entrada } from './nascer';
import { Noite } from './noite';
import { Pente } from './pente';

/** Quem está do outro lado da conexão. */
export interface Peer { send(data: string | Uint8Array): void; close(): void }
export interface Options {
  /** Sorteio fixo, para os testes darem sempre o mesmo resultado. */
  seed?: number; bots: number; pace: number; day: number; max: number; /** Mira dos bots: 0 não atira, 1 é o normal. */ aim: number;
  /** Frequência do pombo gigante: 1 é o normal, 2 vem o dobro de vezes e 0 desliga. Está em 0 porque a pessoa vai terminar o Pombão depois. */ giant: number;
  /** Modo de desenvolvimento: aceita o pedido de parar os bots. Nunca ligado no jogo publicado. */ dev?: boolean }
export const DEFAULTS: Options = { bots: 7, pace: 110, day: 10, max: 12, aim: 1, giant: 0 };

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
  peer?: Peer; token?: string; /** Conta de quem entrou com o Google. Zero é visitante. */ conta: number;
  /** Tiros que cada arma pode dar agora. Enche no ritmo dela, com uma folga para a internet. */
  shots: Record<GunId, number>; /** Balas que ainda cabem no pente, conferidas aqui. */ pente: Pente;
  /** Arma dourada conferida aqui: as manobras que a posição dela mostra e o que já gastou, contado pelos tiros e pelos acertos. Vale o maior. */
  ouro: Ouro; manobras: Manobras; gasto: { tiro: number; acerto: number }; /** Até quando não desconta nada, porque a pessoa pode estar enchendo de novo. */ folga: number; tiros: number | null;
}
/** O servidor vê 30 posições por segundo, e o jogo vê 120. A conferência perdoa essa diferença, e apaga um pouco depois. */
const RIGOR = 0.88, DEMORA = 1.35;

const still = (pos: Triple): Pose => ({ pos, vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [] });
const at = (p: Pose) => new Vector3(...p.pos), lugar = new Vector3();
/** Quem atirou via o trem e o guindaste um pouco atrás. Se foi um deles que tapou, confere também como estava nestes instantes, em segundos. */
const ATRASO = [0.08, 0.16, 0.26];
/** A partida. Não conhece rede nem tela: recebe mensagens, anda no tempo e responde. */
export class Room {
  readonly city = makeCity(); readonly fighters = new Map<number, Fighter>();
  time = 0; private nextSend = 0; private dirty = false; private random: () => number;
  /** Placar de quem caiu da conexão, para não perder as kills ao voltar. */
  private gone = new Map<string, { kills: number; deaths: number; until: number }>();
  private opts: Options;
  /** Bots parados em cima dos prédios, para testar sem ninguém atrapalhando. */
  private parked = false;
  /** O pombo gigante da vez, e quanto falta para o próximo. */
  giant: { flight: Flight; path: GiantPath; start: number; hp: number; max: number; told: number } | null = null; private giantIn = GIANT.first;
  /** Luzes apagadas, gerador, tempestade e raio. `pulo` são os segundos que o modo de desenvolvimento adiantou na hora do dia. */
  readonly noite: Noite; private pulo = 0;
  constructor(opts: Partial<Options> = {}, /** Quem anota as estatísticas das contas, se houver. */ private placar?: Placar) {
    this.opts = { ...DEFAULTS, ...opts }; this.city.dia = this.opts.day * 60; this.random = rng(this.opts.seed ?? Date.now() & 0xffffff); this.giantIn = GIANT.first / Math.max(1, this.opts.giant); this.noite = new Noite(this.city, rng((this.opts.seed ?? Date.now() & 0xffffff) + 77), (m) => this.tellAll(m)); // sorteio próprio, para não mexer no dos bots
    for (let i = 0; i < Math.min(CAST.length, this.opts.bots); i++) {
      const [name, look] = CAST[i], bot = newBot(i * 77 + 5); bot.pace = this.opts.pace / 3.6;
      const f = this.fighter(FIRST_BOT + i, name, look.kind, BOT_HP); f.bot = true; f.brain = { bot, gun: new Gunner(i + 1), player: newPlayer(0, 2, 0, look.kind), events: [] }; this.place(f, this.roof());
    }
  }
  get humans() { return [...this.fighters.values()].filter((f) => f.peer); }
  get full() { return this.humans.length >= this.opts.max; }
  get max() { return this.opts.max; }

  private fighter(id: number, name: string, kind: Kind, max: number): Fighter {
    const f: Fighter = { id, name, kind, conta: 0, bot: false, kills: 0, deaths: 0, pose: still([0, 2, 0]), hp: max, max, dead: 0, seen: 0, hurt: -99, safe: 0, trail: [], fed: -9, shots: { fuzil: 4, smg: 5, shotgun: 1.5 }, pente: new Pente(), ouro: new Ouro(), manobras: new Manobras(this.city, RIGOR), gasto: { tiro: 0, acerto: 0 }, folga: 0, tiros: null };
    this.fighters.set(id, f); return f;
  }
  /** Pessoa nasce voando, caindo do céu na direção da briga. */
  private enter(f: Fighter) { const e = doCeu(this.city, this.fight(f), this.alive(f).map((o) => o.pose.pos), this.random); this.place(f, e.pos, e.vel); return e; }
  private alive(but?: Fighter) { return [...this.fighters.values()].filter((o) => o !== but && o.dead <= 0 && !this.away(o)); }
  /** Onde está a briga: quem tem mais gente em volta, com pessoa valendo mais que bot. */
  private fight(but: Fighter) {
    const all = this.alive(but); let best = new Vector3(34, 0, 120), most = 0;
    for (const o of all) { const p = at(o.pose), n = (o.bot ? 0 : 3) + all.filter((q) => q !== o && at(q.pose).distanceTo(p) < 90).reduce((s, q) => s + (q.bot ? 1 : 3), 0); if (n > most) { most = n; best = p; } }
    return best;
  }
  /** Telhado para os bots nascerem: perto da briga, mas não em cima de alguém. */
  private roof(near?: Vector3): Triple {
    const c = near ?? new Vector3(34, 0, 120), busy = [...this.fighters.values()].filter((f) => f.dead <= 0).map((f) => f.pose.pos);
    const list = this.city.boxes.filter((b) => { const d = Math.hypot((b.x0 + b.x1) / 2 - c.x, (b.z0 + b.z1) / 2 - c.z); return b.y1 > 22 && b.y1 < 120 && d > 45 && d < 170 && !(Math.abs((b.x0 + b.x1) / 2 - RELOGIO.x) < 1 && Math.abs((b.z0 + b.z1) / 2 - RELOGIO.z) < 1); }); // no telhado do relógio, o meio é o pé dele
    let best: Triple = [0, 190, 0], far = -1;
    for (let i = 0; i < 8; i++) {
      const b = list[Math.floor(this.random() * list.length)]; if (!b) break;
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, top = Math.max(...this.city.boxes.filter((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1).map((o) => o.y1));
      const room = Math.min(60, ...busy.map((p) => Math.hypot(p[0] - x, p[2] - z))); if (room > far) { far = room; best = [x, top + 1.5, z]; }
    }
    return best;
  }
  private place(f: Fighter, pos: Triple, vel: Triple = [0, 0, 0]) {
    f.pose = { ...still(pos), vel }; f.ouro.apaga(); f.manobras.zera(); f.tiros = null; f.pente.enche(); f.hp = f.max; f.dead = 0; f.trail = []; f.seen = this.time; f.safe = this.time + 2;
    if (f.brain) { Object.assign(f.brain.player, newPlayer(...pos, f.kind), { pegaMovel: false }); f.brain.bot.goalT = 0; f.brain.bot.think = 0; f.brain.gun.enche(); f.brain.gun.aim(0); if (this.parked) this.park(f); }
  }
  /** Deixa um bot de pé no telhado onde nasceu. */
  private park(f: Fighter) { const { player: p, gun } = f.brain!; p.pos.y += T.half - 1.5; p.vel.set(0, 0, 0); p.mode = 'chao'; gun.aim(0); f.pose = poseOf(p, gun.yaw, 0, false, f.hp, []); }
  private parkAll(on: boolean) {
    this.parked = on; for (const f of this.fighters.values()) if (f.bot && f.dead <= 0) this.place(f, this.roof(this.humans[0] && at(this.humans[0].pose))); this.tellAll({ t: 'bots', parados: on });
  }
  private tell(f: Fighter, m: ToClient) { f.peer?.send(JSON.stringify(m)); }
  private tellAll(m: ToClient) { const s = JSON.stringify(m); for (const f of this.humans) f.peer!.send(s); }

  /** Entra na partida e devolve o número da pessoa, ou 0 se lotou. */
  join(peer: Peer, name: string, kind: Kind, token: string, conta = 0): number {
    // Mesma aba voltando antes de a conexão antiga cair: assume o lugar dela.
    const old = token && this.humans.find((f) => f.token === token); if (old) { const p = old.peer!; this.leave(old.id); p.close(); }
    if (this.full) { peer.send(JSON.stringify({ t: 'cheia' } satisfies ToClient)); return 0; }
    let id = 1; while (this.fighters.has(id)) id++;
    const f = this.fighter(id, this.freeName(name, kind), kind, HUMAN_HP); f.peer = peer; f.token = token; f.conta = conta; this.anotaNome(f);
    const kept = this.gone.get(token); if (kept && kept.until > Date.now()) { f.kills = kept.kills; f.deaths = kept.deaths; } this.gone.delete(token);
    const e: Entrada = this.enter(f); this.dirty = true;
    this.tell(f, { t: 'oi', id, ...e, phase: this.dias % 1, day: this.opts.day * 60, pulo: this.pulo, tempestade: this.noite.tempestade }); for (const m of this.noite.estado()) this.tell(f, m); if (this.giant) this.tell(f, this.giantNews()); if (this.opts.dev) this.tell(f, { t: 'bots', parados: this.parked });
    return id;
  }
  /** Dias desde que a sala abriu. A parte quebrada é a hora. */
  private get dias() { return (this.time + this.pulo) / (this.opts.day * 60); }
  /** Pula para o começo da próxima noite. */
  private anoitece() { const d = this.dias, alvo = Math.floor(d) + NOITE.de + 0.05, ate = alvo > d + 0.001 ? alvo : alvo + 1; this.pulo += (ate - d) * this.opts.day * 60; this.city.pulo = this.pulo; const dia = this.noite.dia; this.passaNoite(0); if (this.noite.dia === dia) this.tellAll({ t: 'dia', phase: this.dias % 1, pulo: this.pulo, tempestade: this.noite.tempestade }); }
  private freeName(raw: string, kind: Kind, self = 0) {
    const base = cleanName(raw) || { gato: 'Gato', cachorro: 'Cachorro', sapo: 'Sapo', rato: 'Rato' }[kind], used = new Set([...this.fighters.values()].filter((f) => f.id !== self).map((f) => f.name.toLowerCase()));
    let name = base; for (let n = 2; used.has(name.toLowerCase()); n++) name = `${[...base].slice(0, NAME_MAX - 3).join('')} ${n}`;
    return name;
  }
  leave(id: number) {
    const f = this.fighters.get(id); if (!f?.peer) return;
    for (const [k, v] of this.gone) if (v.until < Date.now()) this.gone.delete(k);
    if (f.token) this.gone.set(f.token, { kills: f.kills, deaths: f.deaths, until: Date.now() + 10 * 60e3 });
    this.fighters.delete(id); this.dirty = true; if (f.conta) this.placar?.saiu();
  }
  /** A pessoa entrou na conta, ou saiu dela, com a partida aberta nesta aba. */
  liga(token: string, conta: number) { const f = token && this.humans.find((h) => h.token === token); if (f) { f.conta = conta; this.anotaNome(f); } }
  /** Conta apagada: ninguém na sala continua nela. */
  desliga(conta: number) { for (const f of this.humans) if (f.conta === conta) f.conta = 0; }
  private anotaNome(f: Fighter) { if (f.conta) this.placar?.nome(f.conta, f.name); }

  pose(id: number, data: Uint8Array) {
    const f = this.fighters.get(id), p = f && f.dead <= 0 ? unpackPose(data) : null; if (!f || !p) return;
    const novos = p.events, arma = f.pose.gun; p.events = [...f.pose.events, ...p.events].slice(-16); f.pose = p; f.seen = this.time; this.gild(f, p, novos, arma);
  }
  /** Confere a manobra e desconta os tiros que a pessoa deu, inclusive os que erraram. */
  private gild(f: Fighter, p: Pose, codes: number[], arma: GunId) {
    const n = f.tiros === null ? 0 : ((p.tiros ?? 0) - f.tiros + 64) % 64; f.tiros = p.tiros ?? 0; f.pente.tiros(arma, n); /* quem trocou de arma atirou antes, com a outra */ if (n && p.ouro && f.ouro.on) this.spend(f, p.gun, 'tiro', n);
    const ev: MoveEvent[] = []; for (let i = 0; i + 1 < codes.length; i += 2) { const e = eventFrom(codes[i], codes[i + 1]); if (e) ev.push(e); }
    if (f.manobras.passo({ mode: p.mode, pos: at(p), vel: new Vector3(...p.vel), web: p.web && { point: new Vector3(...p.web.point) } }, ev)) { if (!f.ouro.acende(relativo(this.city, at(p), lugar))) f.folga = this.time + 0.35; f.gasto.tiro = f.gasto.acerto = 0; }
  }
  private spend(f: Fighter, gun: GunId, how: 'tiro' | 'acerto', n = 1) { if (this.time < f.folga) return; f.gasto[how] += n / OURO.tiros[gun]; f.ouro.resta = Math.max(0, 1 - Math.max(f.gasto.tiro, f.gasto.acerto)); }
  /** Este acerto vale dourado? Só se a pessoa disse que sim e o servidor viu a manobra. */
  private golden(f: Fighter, gun: GunId, asked: unknown) { if (asked !== true || !f.ouro.on) return false; this.spend(f, gun, 'acerto'); return true; }
  message(id: number, m: ToServer) {
    const f = this.fighters.get(id); if (!f?.peer || !m || typeof m !== 'object') return;
    if (m.t === 'entrar') { if (KINDS.includes(m.kind)) f.kind = m.kind; f.name = this.freeName(m.name, f.kind, f.id); this.anotaNome(f); this.dirty = true; }
    else if (m.t === 'bicho' && KINDS.includes(m.kind)) { f.kind = m.kind; this.dirty = true; }
    else if (m.t === 'bots') { if (this.opts.dev) this.parkAll(m.parados === true); }
    else if (m.t === 'hora') { if (this.opts.dev) this.anoitece(); }
    else if (m.t === 'luz') { const l = lugarDaLuz(this.noite.luzes, m.id); if (l && f.dead <= 0 && at(f.pose).distanceTo(new Vector3(...l)) < GUNS.fuzil.range + 15) this.noite.apaga(m.id); }
    else if (m.t === 'acerto' && m.id === GERADOR.id) this.shootGerador(f, m.gun ?? 'fuzil', m.n ?? 1, m.ouro);
    else if (m.t === 'acerto' && m.id === GIANT.id) this.shootGiant(f, m.gun ?? 'fuzil', m.n ?? 1, m.ouro);
    else if (m.t === 'acerto') this.shoot(f, this.fighters.get(m.id), m.gun ?? 'fuzil', m.n ?? 1, m.ouro);
    // Pombo devolve um pouco de vida. Dois pombos mais rápido que isso é trapaça.
    else if (m.t === 'pombo' && f.dead <= 0 && this.time - f.fed > 0.2) { f.fed = this.time; f.hp = Math.min(f.max, f.hp + PIGEON_HP); }
  }
  private revive(f: Fighter) {
    this.tell(f, { t: 'volta', ...this.enter(f) });
  }
  private away(f: Fighter) { return !!f.peer && this.time - f.seen > 3; }

  private giantNews(): ToClient { const g = this.giant!; return { t: 'pombao', hp: g.hp, max: g.max, start: Math.round(g.start * 1000), ...g.flight }; }
  /** Chama o pombo gigante para perto de quem está jogando. */
  callGiant() {
    const there = this.humans.filter((h) => !this.away(h)).map((h) => h.pose.pos), mid = (k: 0 | 2) => Math.round(Math.max(-150, Math.min(150, there.reduce((s, p) => s + p[k], 0) / Math.max(1, there.length)))), max = GIANT.hp + GIANT.more * Math.max(0, there.length - 1);
    const flight = { seed: Math.floor(this.random() * 1e6), x: mid(0), z: mid(2) }; this.giant = { flight, path: new GiantPath(this.city, flight), start: this.time, hp: max, max, told: max }; this.tellAll(this.giantNews());
  }
  private endGiant(by: Fighter | null) {
    const [a, b] = GIANT.every; this.giant = null; this.giantIn = (a + (b - a) * this.random()) / Math.max(0.01, this.opts.giant);
    if (by && by.dead <= 0) by.hp = Math.min(by.max, by.hp + GIANT_HEAL); this.tellAll({ t: 'pombaoFim', by: by?.id ?? 0 });
  }
  private stepGiant(dt: number) {
    const g = this.giant; if (g) { if (this.time - g.start >= GIANT.stay) this.endGiant(null); return; }
    if (this.opts.giant > 0 && (this.giantIn -= dt) <= 0) this.callGiant();
  }
  private shootGiant(by: Fighter, gun: GunId, n: number, asked?: boolean) {
    const g = this.giant; if (!g) return; const dano = this.shootBig(by, gun, n, asked, GIANT.radius, (late, out) => g.path.at(this.time - g.start - late, out));
    if (dano) { g.hp -= dano; if (g.hp <= 1e-6) this.endGiant(by); }
  }
  private shootGerador(by: Fighter, gun: GunId, n: number, asked?: boolean) {
    const g = this.noite.gerador; if (!g || g.hp <= 0) return; const l = this.noite.lugares[g.i], dano = this.shootBig(by, gun, n, asked, GERADOR.raio, (_late, out) => out.set(l.x, l.y + GERADOR.meio, l.z)); if (dano) this.noite.fere(dano, by.id);
  }
  /** Tiro num alvo que não é bicho: confere a arma, a distância e se há prédio na frente. Devolve o dano, ou zero se não valeu. */
  private shootBig(by: Fighter, gun: GunId, n: number, asked: boolean | undefined, radius: number, where: (late: number, out: Vector3) => Vector3) {
    if (!GUN_IDS.includes(gun) || !Number.isInteger(n) || n < 1 || n > GUNS[gun].pellets || by.dead > 0 || by.shots[gun] < 1 || !by.pente.acerto(gun)) return 0; by.shots[gun]--; by.safe = 0; const ouro = this.golden(by, gun, asked);
    const eye = at(by.pose), spot = new Vector3(); eye.y += EYE.up;
    // Vale para onde a pessoa via o alvo, um instante atrás.
    for (const late of [0.15, 0, 0.35, 0.6]) {
      const d = where(late, spot).sub(eye), len = d.length(), edge = Math.max(0, len - radius); if (edge > GUNS[gun].range + 15) continue;
      if (edge > 3) { d.divideScalar(len); if (this.tapa(eye, d, len, edge - 4)) continue; }
      return n * damageAt(gun, edge, ouro);
    }
    return 0;
  }
  /** O jogo conta quantas balas pegaram. O dano é calculado aqui, pela distância que o servidor vê. */
  private shoot(by: Fighter, who: Fighter | undefined, gun: GunId, n: number, asked?: boolean) {
    if (!GUN_IDS.includes(gun) || !Number.isInteger(n) || n < 1 || n > GUNS[gun].pellets) return;
    if (!who || who === by || by.dead > 0 || who.dead > 0 || this.away(who) || by.shots[gun] < 1 || !by.pente.acerto(gun)) return;
    by.shots[gun]--; by.safe = 0; const ouro = this.golden(by, gun, asked); if (who.safe > this.time) return;
    const dist = this.sees(by, who, GUNS[gun].range); if (dist !== null) this.hurt(by, who, n * damageAt(gun, dist, ouro), ouro);
  }
  private hurt(by: Fighter, who: Fighter, damage: number, ouro = false) {
    if (who.brain) knock(who.brain.player, damage);
    who.hp -= damage; who.hurt = this.time; this.tell(who, { t: 'dano', by: by.id, damage, ...(ouro && { ouro }) });
    if (who.hp > 1e-6) return;
    if (by.peer && by.dead <= 0) by.hp = Math.min(by.max, by.hp + KILL_HP);
    by.kills++; if (by.conta && by.conta !== who.conta) this.placar?.kill(by.conta, who.bot); this.fall(who, by.id); // derrubar a si mesmo em outra aba não conta
  }
  private fall(who: Fighter, by: number) { who.deaths++; if (who.conta) this.placar?.morte(who.conta); who.dead = who.bot ? 2.5 : 3; who.ouro.apaga(); this.dirty = true; this.tellAll({ t: 'queda', by, who: who.id }); }
  /** Raio: tira metade da vida cheia e arremessa. Se derrubar, conta a queda, mas não dá kill a ninguém. */
  private strike(f: Fighter) {
    const a = this.random() * Math.PI * 2, vel: Triple = [Math.cos(a) * RAIO.lado, RAIO.sobe, Math.sin(a) * RAIO.lado]; f.hp -= f.max * RAIO.dano; f.hurt = this.time; this.tellAll({ t: 'raio', who: f.id, pos: [...f.pose.pos], vel });
    if (f.brain) { const p = f.brain.player; p.vel.set(...vel); p.mode = 'ar'; p.web = null; } if (f.hp <= 1e-6) this.fall(f, 0);
  }
  private passaNoite(dt: number) {
    const gente = [...this.fighters.values()].filter((f) => f.dead <= 0 && !this.away(f) && !(f.bot && this.parked)).map((f) => ({ id: f.id, x: f.pose.pos[0], y: f.pose.pos[1], z: f.pose.pos[2], chao: f.pose.mode === 'chao', preso: f.pose.mode === 'teia' || f.pose.mode === 'parede', vale: f.safe <= this.time })), d = this.dias;
    for (const v of this.noite.passo(this.time, d % 1, Math.floor(d), gente, dt)) { if (v.tipo === 'caiu') this.strike(this.fighters.get(v.id)!); else this.tellAll({ t: 'arrepio', who: v.id, on: v.tipo === 'arrepia' }); }
  }
  /** Há alguma coisa na frente, antes de `ate` metros? O trem para bala, mas quem atirou pelo vão dele não perde o tiro por causa do atraso. */
  private tapa(o: { x: number; y: number; z: number }, d: Vector3, len: number, ate: number) {
    const { city } = this, w = raycast(city, o.x, o.y, o.z, d.x, d.y, d.z, len); if (!w || w.t > ate) return false; if (!w.peca || w.peca.id < 0) return true;
    let tapa = true; for (const t of ATRASO) { city.hora = this.time - t; const v = raycast(city, o.x, o.y, o.z, d.x, d.y, d.z, len); if (!v || v.t > ate) { tapa = false; break; } } city.hora = this.time; return tapa;
  }
  /** Distância até o alvo, ou null se está longe demais ou atrás de prédio. Tem folga para o atraso da internet. */
  private sees(by: Fighter, who: Fighter, range: number): number | null {
    const eye = at(by.pose); eye.y += EYE.up; const s = by.pose.yaw, d = new Vector3();
    for (const side of [EYE.side, 0]) for (const spot of [at(who.pose), ...who.trail]) {
      const ox = eye.x + Math.cos(s) * side, oz = eye.z - Math.sin(s) * side, len = d.set(spot.x - ox, spot.y - eye.y, spot.z - oz).length();
      if (len > range + 15) continue; if (len < 4) return len;
      d.divideScalar(len); if (!this.tapa({ x: ox, y: eye.y, z: oz }, d, len, len - 3)) return len;
    }
    return null;
  }

  /** Um passo. Sem ninguém na sala, o mundo espera parado e não gasta processador. */
  step(dt: number) {
    const humans = this.humans; if (!humans.length) return;
    this.time += dt; this.city.hora = this.time; const present = humans.filter((h) => !this.away(h)); for (const h of present) if (h.conta) this.placar?.tempo(h.conta, dt);
    for (const f of this.fighters.values()) {
      if (f.dead > 0) { f.dead -= dt; if (f.dead <= 0) { f.dead = 0; if (f.bot) this.place(f, this.roof(present.length ? at(present[f.id % present.length].pose) : undefined)); else this.revive(f); } continue; }
      if (f.brain) { this.think(f, present, dt); continue; } f.ouro.anda(relativo(this.city, at(f.pose), lugar), dt, DEMORA); // parado em cima do trem é parado
      f.pente.passo(f.pose.gun, dt);
      for (const g of GUN_IDS) f.shots[g] = Math.min(g === 'shotgun' ? 2.2 : 0.6 / GUNS[g].every, f.shots[g] + dt * (1.1 / GUNS[g].every));
    }
    this.stepGiant(dt); this.passaNoite(dt);
    if (this.time >= this.nextSend) { this.nextSend = Math.max(this.nextSend + 1 / RATE, this.time); this.broadcast(); }
  }
  private think(f: Fighter, present: Fighter[], dt: number) {
    if (this.parked) { f.seen = this.time; f.pose.hp = f.hp; return; }
    const { bot, player: p, events } = f.brain!, near = present[f.id % Math.max(1, present.length)]; events.length = 0;
    stepBot(bot, p, near ? at(near.pose) : p.pos, this.city, dt); stepPlayer(p, bot.input, this.city, dt, events);
    const s = p.vel.length(), lim = bot.pace * 1.3; if (s > lim) p.vel.multiplyScalar(1 - Math.min(1, 2.5 * dt) * (1 - lim / s));
    this.gunfight(f, dt); const gun = f.brain!.gun; if (gun.recarregou) events.push({ type: 'recarga', n: 0 }); if (this.noite.noite) this.breakLights(f);
    f.pose = poseOf(p, gun.yaw, gun.pitch, gun.firing, f.hp, [...f.pose.events, ...events.flatMap((e) => eventCode(e) ?? [])]); f.seen = this.time;
  }
  /** De noite, bala perdida e trombada de bot também apagam as luzes da rua. */
  private breakLights(f: Fighter) {
    const { gun, player: p } = f.brain!, { luzes } = this.noite; if (Math.hypot(p.vel.x, p.vel.z) > LUZ.forte) { const id = posteEm(luzes, p.pos.x, p.pos.y, p.pos.z); if (id >= 0) this.noite.apaga(id); }
    if (!gun.atirou) return; const c = Math.cos(gun.pitch), d = new Vector3(-Math.sin(gun.yaw) * c, Math.sin(gun.pitch), -Math.cos(gun.yaw) * c), { x, z } = p.pos, y = p.pos.y + 0.6, w = raycast(this.city, x, y, z, d.x, d.y, d.z, GUNS.fuzil.range), l = luzNoTiro(luzes, { x, y, z }, d, w ? w.t : GUNS.fuzil.range); if (l) this.noite.apaga(l.id);
  }
  /** Bot briga com quem estiver perto e à vista, gente ou bot. No máximo dois na mesma pessoa, para não virar covardia. */
  private gunfight(f: Fighter, dt: number) {
    const { gun, player: p, bot } = f.brain!, look = { yaw: bot.lookYaw, pitch: bot.lookPitch }; if (this.opts.aim <= 0) { gun.step(p.pos, look, null, 1, this.random, dt); return; }
    const fair = (o: Fighter | undefined): o is Fighter => !!o && o !== f && o.dead <= 0 && o.safe <= this.time && !this.away(o);
    gun.seek -= dt; if (gun.seek <= 0) {
      gun.seek = 0.25; const all = [...this.fighters.values()], crowd = (o: Fighter) => all.filter((b) => b !== f && b.brain?.gun.target === o.id).length;
      // Fica no mesmo alvo enquanto der, com um pouco de preferência por quem já estava na mira.
      const near = all.filter(fair).map((o) => ({ o, d: p.pos.distanceTo(at(o.pose)) * (o.id === gun.target ? 0.6 : 1), real: p.pos.distanceTo(at(o.pose)) })).filter((e) => e.real < SIGHT && (e.o.bot || crowd(e.o) < 2)).sort((a, b) => a.d - b.d).slice(0, 3);
      let id = near.find((e) => this.clear(p.pos, at(e.o.pose)))?.o.id ?? 0;
      // Sem briga por perto, ou um pouco por vontade, ajuda a atirar no pombo gigante.
      if (this.giant && (!id || gun.target === GIANT.id) && all.filter((b) => b !== f && b.brain?.gun.target === GIANT.id).length < GIANT.botMax) { const g = this.giant.path.at(this.time - this.giant.start, new Vector3()); if (g.distanceTo(p.pos) < SIGHT + 25 && this.clear(p.pos, g, GIANT.radius + 3)) id = GIANT.id; }
      gun.aim(id);
    }
    if (gun.target === GIANT.id) {
      const g = this.giant, pos = g?.path.at(this.time - g.start, new Vector3()); if (!g || !pos) { gun.aim(0); return; }
      if (gun.step(p.pos, look, { pos, radius: GIANT.radius }, this.opts.aim, this.random, dt)) g.hp = Math.max(1, g.hp - GIANT.botDamage); return;
    }
    const who = this.fighters.get(gun.target), prey = fair(who) ? who : null;
    if (gun.step(p.pos, look, prey && { pos: at(prey.pose), radius: MOVE.radius }, this.opts.aim, this.random, dt) && prey && this.clear(p.pos, at(prey.pose))) this.hurt(f, prey, damageAt('fuzil', p.pos.distanceTo(at(prey.pose))));
  }
  private clear(a: Vector3, b: Vector3, room = 1.5) {
    const d = b.clone().sub(a), len = d.length(); if (len < 3) return true; d.divideScalar(len); const w = raycast(this.city, a.x, a.y + 0.6, a.z, d.x, d.y, d.z, len); return !w || w.t > len - room;
  }
  private broadcast() {
    if (this.dirty) { this.dirty = false; this.tellAll({ t: 'gente', list: [...this.fighters.values()].map(({ id, name, kind, bot, kills, deaths }) => ({ id, name, kind, bot, kills, deaths })) }); }
    const g = this.giant; if (g && Math.ceil(g.hp) !== g.told) { g.told = Math.ceil(g.hp); this.tellAll({ t: 'pombaoVida', hp: g.told }); }
    const list = [...this.fighters.values()].filter((f) => f.dead <= 0 && !this.away(f)).map((f) => {
      f.trail.push(at(f.pose)); if (f.trail.length > 16) f.trail.shift();
      // A notícia de cada um chega em horas diferentes: adianta a posição até agora.
      const late = f.peer ? Math.min(0.12, this.time - f.seen) : 0, pos = f.pose.pos.map((v, i) => v + f.pose.vel[i] * late) as Triple;
      return { id: f.id, pose: { ...f.pose, pos, hp: f.hp, ouro: !!f.pose.ouro && f.ouro.on } };
    });
    const data = packSnapshot({ time: Math.round(this.time * 1000), list }); for (const f of this.humans) f.peer!.send(data);
    for (const f of this.fighters.values()) f.pose.events = [];
  }
}
