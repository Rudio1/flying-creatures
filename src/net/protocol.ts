import { GUN_IDS, type GunId } from '../sim/combat';
import type { Kind } from '../sim/kinds';
import type { Mode, MoveEvent, Player } from '../sim/player';
import type { Flight } from '../sim/pombao';

/** Conversa entre jogo e servidor. Posições vão em binário, 30 vezes por segundo. O resto vai em JSON, só quando acontece. */
export type Triple = [number, number, number];
export const PATH = '/sala', RATE = 30, NAME_MAX = 14, FIRST_BOT = 201, BOT_HP = 8, HUMAN_HP = 12,
  /** Vida que um pombo devolve: 20% da barra. E o Pombão, para quem dá o último tiro: 80%. */
  PIGEON_HP = HUMAN_HP * 0.2, GIANT_HEAL = HUMAN_HP * 0.8,
  /** Vida que a pessoa ganha ao derrubar alguém, gente ou bot: 60% da barra. Bot não se cura. */
  KILL_HP = (HUMAN_HP * 60) / 100;

/** Nome limpo: sem caractere invisível nem quebra de linha. */
export const cleanName = (v: unknown) => [...String(v ?? '').slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME_MAX).join('').trim();

export interface Person { id: number; name: string; kind: Kind; bot: boolean; kills: number; deaths: number }
export type ToServer =
  | { t: 'entrar'; name: string; kind: Kind; token: string }
  | { t: 'bicho'; kind: Kind } | { t: 'acerto'; id: number; gun: GunId; n: number; /** Saiu dourado. O servidor só aceita se viu a manobra. */ ouro?: boolean } | { t: 'pombo' }
  /** Só vale no modo de desenvolvimento: deixa os bots parados em cima dos prédios. */
  | { t: 'bots'; parados: boolean } /** Também só no desenvolvimento: pula para a próxima noite. */ | { t: 'hora' }
  /** Acertei ou trombei nesta luz. O servidor confere e avisa todo mundo. */
  | { t: 'luz'; id: number };
export type ToClient =
  | { t: 'oi'; id: number; pos: Triple; vel: Triple; phase: number; day: number; /** Segundos somados ao relógio da sala para chegar à hora do dia. */ pulo: number; /** A noite deste dia tem tempestade. */ tempestade: boolean }
  | { t: 'gente'; list: Person[] }
  | { t: 'dano'; by: number; damage: number; ouro?: boolean } | { t: 'queda'; /** Zero quando foi um raio. */ by: number; who: number } | { t: 'volta'; pos: Triple; vel: Triple } | { t: 'cheia' }
  /** Pombo gigante: chegou (`start` no relógio da sala, em milissegundos), perdeu vida, e acabou. `by` zero quer dizer que fugiu. */
  | ({ t: 'pombao'; hp: number; max: number; start: number } & Flight) | { t: 'pombaoVida'; hp: number } | { t: 'pombaoFim'; by: number }
  /** Começou outro dia, ou a hora mudou. */
  | { t: 'dia'; phase: number; pulo: number; tempestade: boolean }
  /** Luz que apagou, e quantos segundos faltam para ela voltar. `luzes` é a lista para quem acabou de entrar. */
  | { t: 'luz'; id: number; resta: number } | { t: 'luzes'; list: [number, number][] }
  /** Gerador da noite: em qual telhado está e a vida. Com `i` -1, está desligado. No apagão, `start` é no relógio da sala, em milissegundos. */
  | { t: 'gerador'; i: number; hp: number } | { t: 'apagao'; i: number; start: number; by: number }
  /** Relâmpago no céu, na direção `a`, com o trovão `atraso` segundos depois. */
  | { t: 'relampago'; a: number; atraso: number }
  /** Pelo arrepiado: o raio vem aí. Se `on` é falso, escapou. E o raio que caiu em alguém, com o arremesso. */
  | { t: 'arrepio'; who: number; on: boolean } | { t: 'raio'; who: number; pos: Triple; vel: Triple }
  /** Modo de desenvolvimento: se os bots estão parados. */
  | { t: 'bots'; parados: boolean };

/** Estado de um bicho num instante. */
export interface Pose {
  pos: Triple; vel: Triple; yaw: number; pitch: number; mode: Mode; sliding: boolean; diving: boolean; firing: boolean; hp: number; gun: GunId;
  normal: [number, number]; web: { point: Triple; normal: [number, number] } | null;
  /** Pares de código e valor: pulos, giros e pousos, para a animação dos outros. */
  events: number[];
  /** Está com a arma dourada, e quantos tiros já deu, de 0 a 63 e recomeçando. Com isso o servidor conta os tiros que erraram. */
  ouro?: boolean; tiros?: number; /** Deslizando no trilho do trem. */ trilho?: boolean;
}
export interface Snapshot { time: number; list: { id: number; pose: Pose }[] }

const MODES: Mode[] = ['chao', 'ar', 'teia', 'parede'], TURN = Math.PI * 2, MAX_EVENTS = 8;
const int = (v: number, lim: number) => Math.max(-lim, Math.min(lim, Math.round(v))) || 0;
const sign = (v: number) => (v > 0.5 ? 2 : v < -0.5 ? 0 : 1);

const poseSize = (p: Pose) => 20 + (p.web ? 6 : 0) + Math.min(MAX_EVENTS * 2, p.events.length);
function writePose(d: DataView, o: number, p: Pose) {
  for (const v of p.pos) { d.setInt16(o, int(v * 50, 32767)); o += 2; }
  for (const v of p.vel) { d.setInt16(o, int(v * 100, 32767)); o += 2; }
  d.setUint16(o, int(((((p.yaw % TURN) + TURN) % TURN) / TURN) * 65535, 65535)); d.setInt8(o + 2, int(p.pitch * 80, 127)); o += 3;
  const w = p.web?.normal ?? [0, 0];
  d.setUint16(o, MODES.indexOf(p.mode) | (p.sliding ? 4 : 0) | (p.diving ? 8 : 0) | (p.firing ? 16 : 0) | (p.web ? 32 : 0) | (sign(p.normal[0]) << 6) | (sign(p.normal[1]) << 8) | (sign(w[0]) << 10) | (sign(w[1]) << 12) | (p.ouro ? 16384 : 0) | (p.trilho ? 32768 : 0)); o += 2;
  if (p.web) for (const v of p.web.point) { d.setInt16(o, int(v * 50, 32767)); o += 2; }
  const n = Math.min(MAX_EVENTS * 2, p.events.length) & ~1;
  // Vida vai em vinte avos, e quem está vivo nunca aparece com zero.
  d.setUint8(o, p.hp > 0 ? Math.max(1, int(p.hp * 20, 255)) : 0); d.setUint8(o + 1, n); d.setUint8(o + 2, GUN_IDS.indexOf(p.gun) | (((p.tiros ?? 0) & 63) << 2)); o += 3;
  for (let i = 0; i < n; i++) d.setUint8(o++, p.events[i]);
  return o;
}
function readPose(d: DataView, o: number): [Pose, number] {
  const three = (k: number): Triple => { const r: Triple = [d.getInt16(o) / k, d.getInt16(o + 2) / k, d.getInt16(o + 4) / k]; o += 6; return r; };
  const pos = three(50), vel = three(100), yaw = (d.getUint16(o) / 65535) * TURN, pitch = d.getInt8(o + 2) / 80, f = d.getUint16(o + 3); o += 5;
  const dir = (b: number) => Math.min(2, (f >> b) & 3) - 1, web = f & 32 ? { point: three(50), normal: [dir(10), dir(12)] as [number, number] } : null;
  const hp = d.getUint8(o) / 20, arma = d.getUint8(o + 2), gun = GUN_IDS[arma & 3] ?? 'fuzil', n = Math.min(MAX_EVENTS * 2, d.getUint8(o + 1)), events: number[] = []; o += 3;
  for (let i = 0; i < n; i++) events.push(d.getUint8(o++));
  return [{ pos, vel, yaw, pitch, mode: MODES[f & 3], sliding: !!(f & 4), diving: !!(f & 8), firing: !!(f & 16), hp, gun, normal: [dir(6), dir(8)], web, events, ouro: !!(f & 16384), trilho: !!(f & 32768), tiros: arma >> 2 }, o];
}
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

export function packPose(p: Pose) { const b = new Uint8Array(poseSize(p) + 1); writePose(view(b), 0, p); return b; }
/** Pacote torto devolve null, nunca derruba o servidor. */
export function unpackPose(b: Uint8Array): Pose | null { try { return readPose(view(b), 0)[0]; } catch { return null; } }
export function packSnapshot(s: Snapshot) {
  const b = new Uint8Array(5 + s.list.reduce((n, e) => n + 2 + poseSize(e.pose), 0)), d = view(b); d.setUint32(0, s.time); d.setUint8(4, s.list.length);
  let o = 5; for (const e of s.list) { d.setUint8(o, e.id); o = writePose(d, o + 1, e.pose); }
  return b.subarray(0, o);
}
export function unpackSnapshot(b: Uint8Array): Snapshot {
  const d = view(b), list: Snapshot['list'] = []; let o = 5;
  for (let i = d.getUint8(4); i > 0; i--) { const id = d.getUint8(o), [pose, next] = readPose(d, o + 1); list.push({ id, pose }); o = next; }
  return { time: d.getUint32(0), list };
}

/** Tira do jogador só o que os outros precisam ver. */
export const poseOf = (p: Player, yaw: number, pitch: number, firing: boolean, hp: number, events: number[], gun: GunId = 'fuzil', ouro = false, tiros = 0): Pose => ({
  pos: [p.pos.x, p.pos.y, p.pos.z], vel: [p.vel.x, p.vel.y, p.vel.z], yaw, pitch, mode: p.mode, sliding: p.sliding, diving: p.diving, firing, hp, gun, normal: [p.normal.x, p.normal.z],
  web: p.web && { point: [p.web.point.x, p.web.point.y, p.web.point.z], normal: [p.web.normal.x, p.web.normal.z] }, events, ouro, tiros, trilho: !!p.trilho,
});

const PLAIN = ['pulo', 'puloDuplo', 'puloParede', 'beirada'] as const;
/** Movimento que vira animação nos outros. Grudar e soltar já aparecem na própria pose. */
export function eventCode(e: MoveEvent): [number, number] | null {
  const i = (PLAIN as readonly string[]).indexOf(e.type); if (i >= 0) return [i + 1, 0];
  if (e.type === 'soltou') return e.perfect ? [5, 0] : null;
  if (e.type === 'corrente') return [8, 0];
  if (e.type === 'trilho') return [11, 0];
  if (e.type === 'atropelado') return [12, 0];
  if (e.type === 'recarga') return [13, Math.min(255, e.n)];
  if (e.type === 'toldo') return [9, Math.round(e.speed)];
  if (e.type === 'dash') return [10, Math.round(((Math.atan2(e.x, e.z) + TURN) % TURN) / TURN * 255)];
  if (e.type === 'pousou') return [e.roll ? 7 : 6, Math.max(0, Math.min(255, Math.round(e.speed * 2)))];
  return null;
}
export function eventFrom(code: number, value: number): MoveEvent | null {
  if (code >= 1 && code <= 4) return { type: PLAIN[code - 1] };
  if (code === 8) return { type: 'corrente' };
  if (code === 11) return { type: 'trilho' };
  if (code === 12) return { type: 'atropelado' };
  if (code === 13) return { type: 'recarga', n: value };
  if (code === 9) return { type: 'toldo', speed: value };
  if (code === 10) { const a = (value / 255) * TURN; return { type: 'dash', x: Math.sin(a), z: Math.cos(a) }; }
  if (code === 5) return { type: 'soltou', perfect: true };
  if (code === 6 || code === 7) return { type: 'pousou', speed: value / 2, roll: code === 7 };
  return null;
}
