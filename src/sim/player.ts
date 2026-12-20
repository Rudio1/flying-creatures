import { Vector3 } from 'three';
import { awningAt, draftAt, LONA, near, overLand, raycast, type Box, type City } from './city';
import { findAnchor } from './hook';
import { MOVE, type Kind } from './kinds';
import { acerta, dentro, dentroN, fora, foraN, giro, rapidez, tortas, vaiJunto, type Peca } from './moveis';
import { caminho, DESLIZA, noCaminho, PASSO, trem, TREM, TRILHO, VOLTA, type Ponto } from './trilho';

export interface Input { x: number; z: number; yaw: number; pitch: number; jump: boolean; web: boolean; dive: boolean; fire: boolean }
export const noInput = (): Input => ({ x: 0, z: 0, yaw: 0, pitch: 0, jump: false, web: false, dive: false, fire: false });

export type Mode = 'chao' | 'ar' | 'teia' | 'parede';
export type MoveEvent =
  | { type: 'pulo' | 'puloDuplo' | 'puloParede' | 'semTeia' | 'beirada' | 'obstaculo' | 'parede' | 'agua' | 'corrente' | 'trilho' | 'atropelado' }
  /** `x` e `z` dizem para que lado do mundo o dash foi. */
  | { type: 'dash'; x: number; z: number }
  /** Começou a recarregar. `n` são os cartuchos que faltam, na shotgun. Não é movimento, mas viaja junto para os outros verem. */
  | { type: 'recarga'; n: number }
  | { type: 'toldo'; speed: number } | { type: 'teia'; point: Vector3; normal: Vector3 } | { type: 'soltou'; perfect: boolean } | { type: 'pousou'; speed: number; roll: boolean };

export interface Web { point: Vector3; normal: Vector3; box: Box; len: number; len0: number; t: number; dir: Vector3;
  /** Preso em coisa que anda: o número dela, e o ponto e a direção da parede no lugar próprio dela. */ peca?: number; la?: Vector3; ln?: Vector3 }
/** Deslizando no trilho do trem: onde está nele, para que lado vai, a velocidade e a distância do meio. */
export interface NoTrilho { s: number; dir: 1 | -1; v: number; lado: number; curva: number }
export interface Player {
  kind: Kind;
  pos: Vector3; vel: Vector3; mode: Mode; web: Web | null; normal: Vector3;
  airJump: boolean; sliding: boolean; diving: boolean; run: number;
  coyote: number; jumpBuf: number; wallCool: number; webCool: number; rising: boolean;
  prevJump: boolean; prevWeb: boolean;
  /** Apertou o botão e ainda não grudou. Cada aperto vale uma teia. */
  webWant: boolean;
  /** Já estava deslizando no passo anterior. */
  slid: boolean;
  /** Cansaço do deslize no chão, de 0 a 1. Quanto maior, mais forte o freio. */
  tired: number;
  /** O deslize acabou. Só começa outro depois de soltar o botão. */
  spent: boolean;
  /** Está sendo levado por uma corrente de ar, e há quanto tempo saiu da última. */
  lifted: boolean; calm: number;
  /** Dash: segundos que faltam do atual e até poder dar outro, para onde vai, a velocidade com que sai dele e o vão em que está entrando. */
  dash: number; dashCool: number; dashDir: { x: number; z: number }; dashOut: number; gap: Gap | null;
  /** Número da coisa que anda em que está apoiado, ou -1. `vel` é sempre a velocidade de verdade, no mundo. */
  base: number; trilho: NoTrilho | null; /** Pode grudar o fio em coisa que anda. Bot não usa. */ pegaMovel: boolean;
}
/** Vão na frente do dash: `x` e `z` são um ponto na linha do meio dele, `ax` e `az` para onde ele vai, `mouth` quanto falta até a entrada, a partir desse ponto, e `t` por quanto tempo ainda guia. */
export interface Gap { x: number; z: number; ax: number; az: number; mouth: number; t: number }

/** Todos os números da sensação do movimento, num lugar só. */
export const T = {
  gravity: 26, radius: 0.45, half: 0.95,
  sprintTime: 1.1, groundAccel: 95, groundStop: 62, overspeedLoss: 13,
  airAccel: 24, airTop: 15, airTurn: 1.7,
  fallMax: 50, diveGravity: 1.95, diveMax: 80, airDrag: 0.0013,
  wallAccel: 60,
  /** Deslize no chão: começa solto e freia cada vez mais. O cansaço enche em `slideTime` e descansa em `slideRest` segundos. */
  slideLoss: 3, slideStop: 30, slideTime: 2, slideRest: 1.5, slideEnd: 5,
  /** Na parede quase não há atrito, porque a descida já tem fim. */
  wallSlideLoss: 0.6,
  slideTurn: 2.2, slideMin: 14, /** Só a queda acima disto vira velocidade. O pulo comum fica abaixo, para quicar não acelerar. */ hopFall: 26, fallToSpeed: 0.6, wallSlideGravity: 0.45,
  swingTop: 40, reelMin: 4, reelMax: 30, top: 62, launchUp: 17,
  /** Corrente de ar: velocidade de subida, aceleração já sem a gravidade, parte do alto em que o vento enfraquece e o que sobra da força no mergulho. */
  draftSpeed: 30, draftAccel: 70, draftFade: 0.25, draftDive: 0.2,
  /** Toldo: devolve parte da queda para cima, sempre entre o mínimo e o máximo, e empurra um pouco para longe da parede. */
  awningBack: 0.95, awningMin: 37, awningMax: 50, awningAway: 7, awningReach: 0.4,
  /** Dash: duração, distância, menor velocidade de saída, igual à do pulo duplo, quanto freia quem vai para trás (0.5 é metade) e a recarga. */
  dashTime: 0.25, dashDist: 10, dashMin: 11, dashBrake: 0.5, dashRest: 3,
  /** Ajuda para entrar num vão entre prédios: até onde enxerga, quantos metros de erro perdoa, o maior desvio de rumo (cosseno) e por quanto tempo guia. */
  gapSee: 20, gapMiss: 2.5, gapTurn: 0.86, gapTime: 0.8,
};

/** Tiro em quem está fora do chão: cada ponto de dano tira 7% da velocidade, até 30% de uma vez, sem nunca parar ninguém. No ar, a queda não muda. */
export const KNOCK = { loss: 0.07, floor: 20 };
export function knock(p: Player, damage = 1) {
  const s = p.vel.length(); if (p.mode === 'chao' || s <= KNOCK.floor) return;
  const k = Math.max(KNOCK.floor / s, (1 - KNOCK.loss) ** Math.min(5, damage)); if (p.dash > 0) p.dashOut = Math.max(Math.min(p.dashOut, T.dashMin), p.dashOut * k); p.vel.x *= k; p.vel.z *= k; if (p.web || p.vel.y > 0) p.vel.y *= k;
}

export const newPlayer = (x = 0, y = 2, z = 0, kind: Kind = 'gato'): Player => ({
  kind,
  pos: new Vector3(x, y, z), vel: new Vector3(), mode: 'ar', web: null, normal: new Vector3(),
  airJump: true, sliding: false, diving: false, run: 0,
  coyote: 0, jumpBuf: 0, wallCool: 0, webCool: 0, rising: false,
  prevJump: false, prevWeb: false, webWant: false, slid: false, tired: 0, spent: false, lifted: false, calm: 9,
  dash: 0, dashCool: 0, dashDir: { x: 0, z: 0 }, dashOut: 0, gap: null, base: -1, trilho: null, pegaMovel: true,
});

const rel = new Vector3();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const look = new Vector3(), right = new Vector3(), wish = new Vector3(), flat = new Vector3(), tmp = new Vector3(), before = new Vector3();

function approach(v: Vector3, tx: number, tz: number, max: number) {
  const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
  if (d <= max) { v.x = tx; v.z = tz; } else { v.x += (dx / d) * max; v.z += (dz / d) * max; }
}
/** Vira a velocidade horizontal na direção pedida sem perder nem ganhar rapidez. */
function turn(v: Vector3, rate: number) {
  const s = Math.hypot(v.x, v.z);
  flat.set(v.x, 0, v.z).addScaledVector(wish, s * rate).setLength(s);
  v.x = flat.x; v.z = flat.z;
}

const touch = { ground: false, wall: null as Box | null, nx: 0, nz: 0, /** Altura de cima da parede em que bateu, e de que é o chão. */ topo: 0, chao: null as Box | null, /** Peça torta da parede e do chão. */ pw: null as Peca | null, pc: null as Peca | null, /** Apoiado no que gira em pé, como um ponteiro ou a roda: quanto ele arrasta. */ arrasta: false, ax: 0, az: 0 };
/** Velocidade do que anda embaixo do bicho neste passo. Com ela descontada, andar, correr e pular no trem é igual a no chão. */
const leva = new Vector3(), sup = new Vector3(), la = new Vector3(), ln = new Vector3(), gAntes = giro();
/** Velocidade da superfície de uma peça no ponto do bicho, já descontado o que o leva. */
const superficie = (q: Peca | null, pos: Vector3) => (q && q.id >= 0 ? rapidez(q.g, pos.x, pos.y, pos.z, sup) : sup.set(0, 0, 0)).sub(leva);
/** Sai de dentro de uma coisa inclinada ou redonda. `ln` é para onde, no mundo, e `fundo` quanto. O bicho só conhece chão, teto e parede em pé: a inclinação decide qual dos três é. */
function empurra(p: Player, q: Peca, b: Box, fundo: number) {
  const { pos } = p; if (ln.y > 0.6) {
    pos.y += fundo / ln.y; if (p.vel.y > 0.01) return; touch.ground = true; touch.chao = b; touch.pc = null; touch.arrasta = q.id >= 0; if (touch.arrasta) { rapidez(q.g, pos.x, pos.y - T.half, pos.z, la); touch.ax = la.x; touch.az = la.z; } return;
  }
  if (ln.y < -0.6) { pos.y += fundo / ln.y; p.vel.y = Math.min(0, p.vel.y); return; }
  const h = Math.hypot(ln.x, ln.z); touch.nx = ln.x / h; touch.nz = ln.z / h; pos.x += (touch.nx * fundo) / h; pos.z += (touch.nz * fundo) / h; touch.wall = b; touch.pw = null; touch.topo = pos.y + 9;
}
/** Argolas do relógio e da roda, e o que está inclinado ou gira em pé: ponteiros, pernas e orelhas. */
function collideRoladas(p: Player, q: Peca) {
  const { pos } = p, R = T.radius, H = T.half; let moved = false;
  for (const a of q.aros) {
    dentro(q.g, pos, la); const r = Math.hypot(la.y, la.z) || 1e-6, ey = la.y / r, ez = la.z / r, up = Math.abs(upDe(q, ey, ez)), e = H * up + R * Math.sqrt(Math.max(0, 1 - up * up)), x = la.x - a.x, de = a.r1 + e - r, pr = a.r0 > 0 ? r - (a.r0 - e) : Infinity, f = a.w + R - Math.abs(x); if (de <= 0 || pr <= 0 || f <= 0) continue;
    const m = Math.min(de, pr, f); moved = true; if (m === f) ln.set(Math.sign(x) || 1, 0, 0); else ln.set(0, m === de ? ey : -ey, m === de ? ez : -ez); foraN(q.g, ln); empurra(p, q, a.box, m);
  }
  if (q.rola) for (const b of q.boxes) {
    const up = Math.abs(q.g.rc), sn = Math.abs(q.g.rs), ry = H * up + R * sn, rz = H * sn + R * up; dentro(q.g, pos, la);
    const l = la.x - (b.x0 - R), r = b.x1 + R - la.x, n = la.z - (b.z0 - rz), f = b.z1 + rz - la.z, d = la.y - (b.y0 - ry), u = b.y1 + ry - la.y; if (l <= 0 || r <= 0 || n <= 0 || f <= 0 || d <= 0 || u <= 0) continue;
    const m = Math.min(l, r, n, f, d, u); moved = true; ln.set(m === l ? -1 : m === r ? 1 : 0, 0, 0); if (!ln.x) { if (m === n || m === f) ln.z = m === n ? -1 : 1; else ln.y = m === d ? -1 : 1; } foraN(q.g, ln); empurra(p, q, b, m);
  }
  return moved;
}
/** Quanto de uma direção da argola, no lugar próprio dela, aponta para cima no mundo. */
const upDe = (q: Peca, y: number, z: number) => y * q.g.rc - z * q.g.rs;
/** Vagões, guindaste e curvas do trilho. A mesma conta das caixas, feita no lugar próprio de cada peça. */
function collideTortas(p: Player, city: City) {
  const { pos } = p, R = T.radius, H = T.half; let moved = false;
  for (const q of tortas(city, pos.x, pos.y, pos.z, 2)) { if ((q.rola || q.aros.length) && collideRoladas(p, q)) moved = true; if (!q.rola) for (const b of q.boxes) {
    dentro(q.g, pos, la); const l = la.x - (b.x0 - R), r = b.x1 + R - la.x, n = la.z - (b.z0 - R), f = b.z1 + R - la.z, d = la.y - (b.y0 - H), u = b.y1 + H - la.y;
    if (l <= 0 || r <= 0 || n <= 0 || f <= 0 || d <= 0 || u <= 0) continue; const side = Math.min(l, r, n, f); moved = true;
    if (u < side + 0.02 || (u < 0.35 && p.vel.y <= 0)) { pos.y += u; if (p.vel.y <= 0.01) { touch.ground = true; touch.chao = b; touch.pc = q; } continue; }
    if (d < side) { pos.y -= d; p.vel.y = Math.min(0, p.vel.y); continue; }
    ln.set(side === l ? -1 : side === r ? 1 : 0, 0, 0); if (!ln.x) ln.z = side === n ? -1 : 1; foraN(q.g, ln); pos.addScaledVector(ln, side);
    touch.wall = b; touch.pw = q.id >= 0 ? q : null; touch.nx = ln.x; touch.nz = ln.z; touch.topo = b.y1 + q.g.y;
  } }
  return moved;
}
/** Tira o corpo de dentro das caixas e anota em que encostou. */
function collide(p: Player, city: City) {
  touch.ground = touch.arrasta = false; touch.wall = touch.pw = touch.pc = touch.chao = null;
  const { pos } = p, R = T.radius, H = T.half;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of near(city, pos.x, pos.z, 2)) {
      const l = pos.x - (b.x0 - R), r = b.x1 + R - pos.x, n = pos.z - (b.z0 - R), f = b.z1 + R - pos.z, d = pos.y - (b.y0 - H), u = b.y1 + H - pos.y;
      if (l <= 0 || r <= 0 || n <= 0 || f <= 0 || d <= 0 || u <= 0) continue;
      const side = Math.min(l, r, n, f);
      moved = true;
      // Laje fina, como o teto de um furo: quem vem de baixo para embaixo dela, em vez de sair por cima.
      if ((u < side + 0.02 && (b.y0 === 0 || u <= d)) || (u < 0.35 && p.vel.y <= 0)) { pos.y += u; touch.ground = p.vel.y <= 0.01; if (touch.ground) { touch.chao = b; touch.pc = null; } continue; }
      if (d < side && b.y0 > 0) { pos.y -= d; p.vel.y = Math.min(0, p.vel.y); continue; }
      touch.wall = b; touch.pw = null; touch.topo = b.y1; touch.nx = 0; touch.nz = 0;
      if (side === l) { pos.x -= l; touch.nx = -1; } else if (side === r) { pos.x += r; touch.nx = 1; }
      else if (side === n) { pos.z -= n; touch.nz = -1; } else { pos.z += f; touch.nz = 1; }
    }
    if (collideTortas(p, city)) moved = true;
    if (!moved) break;
  }
  if (pos.y < H && pos.y > -2 && overLand(city, pos.x, pos.z)) { pos.y = H; touch.ground = p.vel.y <= 0.01; if (touch.ground) touch.chao = touch.pc = null; }
  return touch;
}

export function releaseWeb(p: Player, events: MoveEvent[]) {
  if (!p.web) return;
  const s = p.vel.length(), up = s > 1 ? p.vel.y / s : 0, perfect = s > 18 && up > 0.3 && up < 0.86;
  if (perfect) p.vel.multiplyScalar(1.07);
  if (p.vel.y > -4) p.vel.y += perfect ? 4 : 2.5;
  // Lança para a frente, não para a lua: o que sobra de subida vira avanço.
  const extra = p.vel.y - T.launchUp;
  if (extra > 0) {
    p.vel.y = T.launchUp + extra * 0.15;
    const hs = Math.hypot(p.vel.x, p.vel.z), d = hs > 2 ? tmp.set(p.vel.x / hs, 0, p.vel.z / hs) : tmp.copy(p.web.dir);
    p.vel.addScaledVector(d, extra * 0.6);
  }
  // Solto de coisa que anda, o lançamento nunca passa da velocidade máxima.
  if ((p.web.peca ?? -1) >= 0) { const v = p.vel.length(); if (v > T.top) p.vel.multiplyScalar(T.top / v); }
  p.web = null; p.mode = 'ar'; p.webCool = 0.12; p.airJump = true; p.rising = false;
  events.push({ type: 'soltou', perfect });
}

function tryWeb(p: Player, input: Input, city: City, pressed: boolean, events: MoveEvent[]) {
  const a = findAnchor(p, input, city);
  if (!a) { if (pressed) events.push({ type: 'semTeia' }); return; }
  endDash(p); p.trilho = null;
  const dir = new Vector3(a.point.x - p.pos.x, 0, a.point.z - p.pos.z).normalize();
  flat.set(p.vel.x, 0, p.vel.z);
  let travel = dir;
  if (flat.length() > 5 && dir.dot(flat) >= 0) { travel = flat.clone().normalize(); if (a.aimed) travel.add(dir).normalize(); }
  if (p.mode === 'chao') { p.vel.y = Math.max(p.vel.y, 12); p.pos.y += 0.05; p.vel.addScaledVector(travel, 5); }
  if (p.mode === 'parede') { p.vel.addScaledVector(p.normal, 9).addScaledVector(travel, 5); p.vel.y += 4; }
  const len = a.point.distanceTo(p.pos);
  p.web = { point: a.point, normal: a.normal, box: a.box, len, len0: len, t: 0, dir: travel };
  if (a.peca && a.peca.id >= 0) { p.web.peca = a.peca.id; p.web.la = dentro(a.peca.g, a.point, new Vector3()); p.web.ln = dentroN(a.peca.g, a.normal, new Vector3()); }
  p.mode = 'teia'; p.sliding = false; p.wallCool = 0.2; p.webWant = false;
  events.push({ type: 'teia', point: a.point, normal: a.normal });
}

/** Embalo pelas teclas. */
function pump(p: Player, dt: number) {
  const w = p.web!, { vel } = p;
  // O rumo acompanha o embalo, e as teclas entortam a curva.
  flat.set(vel.x, 0, vel.z);
  if (flat.length() > 4) w.dir.lerp(flat.normalize(), Math.min(1, 5 * dt)).normalize();
  // Com tecla, embala para onde você manda. Sem tecla, o balanço vai morrendo e ele fica pendurado.
  if (wish.lengthSq() > 0.01) {
    if (vel.dot(wish) < T.swingTop) vel.addScaledVector(wish, MOVE.boost * dt);
    vel.addScaledVector(tmp.copy(wish).addScaledVector(w.dir, -wish.dot(w.dir)), (MOVE.steer - MOVE.boost) * dt);
  } else if (w.t < 1.6) { if (vel.length() < T.swingTop) vel.addScaledVector(w.dir, MOVE.boost * dt); }
  else vel.multiplyScalar(1 - 0.45 * dt);
}
/** Desvia de leve da parede que está na frente, para o embalo não morrer numa quina. */
function dodge(p: Player, city: City, dt: number, ignore: Box | null) {
  const { pos, vel } = p, speed = vel.length();
  if (speed > 12) {
    const reach = speed * 0.65, h = raycast(city, pos.x, pos.y, pos.z, vel.x / speed, vel.y / speed, vel.z / speed, reach);
    if (h && h.ny === 0 && h.box !== ignore) {
      const k = (1 - h.t / reach) * speed * 2.4 * dt, sx = Math.abs(h.nz), sz = Math.abs(h.nx), s = Math.sign(vel.x * sx + vel.z * sz) || 1;
      vel.x += (h.nx * 0.8 + sx * s) * k; vel.z += (h.nz * 0.8 + sz * s) * k; vel.y += k * 0.35;
    }
  }
}
const tame = (vel: Vector3, dt: number) => { const s = vel.length(); if (s > T.top) vel.multiplyScalar(1 - Math.min(1, 2 * dt) * (1 - T.top / s)); };

/** Segundos até a velocidade da coisa em que grudou passar inteira para o bicho, e quanto já passou, de 0 a 1. */
const PUXA = 0.4, ponto = new Vector3(), puxa = (t: number) => { const u = clamp(t / PUXA, 0, 1); return u * u * (3 - 2 * u); };
/** Corda que gira em volta do ponto, igual para todos: encurta até a metade e dá a volta completa. Fio, cabo, língua e rabo são só o desenho dela. */
function swing(p: Player, city: City, dt: number, events: MoveEvent[]) {
  const w = p.web!, { pos, vel } = p, anda = w.peca !== undefined, antes = anda ? puxa(w.t) : 0;
  w.t += dt;
  // Preso em coisa que anda: o ponto anda junto, e a conta toda é feita como se ele estivesse parado. A velocidade dele entra aos poucos, para não dar tranco.
  if (anda) { const g = city.moveis[w.peca!].g; fora(g, w.la!, w.point); foraN(g, w.ln!, w.normal); rapidez(g, w.point.x, w.point.y, w.point.z, ponto); vel.addScaledVector(ponto, -antes); } else ponto.set(0, 0, 0);
  vel.y -= T.gravity * dt;
  pump(p, dt); dodge(p, city, dt, w.box);
  pos.addScaledVector(vel, dt).addScaledVector(ponto, dt * puxa(w.t));

  // A corda só segura para fora, e vai enrolando até deixar folga do chão.
  const goal = clamp(Math.min(w.len0 * MOVE.coil, w.point.y - 5.5), 6, w.len0), old = w.len, dist = pos.distanceTo(w.point);
  if (w.len > goal) w.len = Math.max(goal, w.len - clamp((w.len - goal) * 2.2, T.reelMin, T.reelMax) * dt);
  w.len = Math.max(goal, Math.min(w.len, dist + 0.02)); if (anda && w.t < PUXA) w.len = Math.max(w.len, dist);
  if (dist > w.len) {
    const out = tmp.copy(pos).sub(w.point).divideScalar(dist), vr = vel.dot(out);
    pos.copy(w.point).addScaledVector(out, w.len);
    if (vr > 0) {
      const total = vel.length();
      vel.addScaledVector(out, -vr);
      if (w.t < 0.35) {
        // Quando a corda estica, a queda vira velocidade para a frente.
        vel.addScaledVector(flat.copy(w.dir).addScaledVector(out, -w.dir.dot(out)), vr * 0.4);
        const s = vel.length(); if (s > 0.1) vel.multiplyScalar((s + (total - s) * 0.9) / s);
      }
    }
    if (w.len < old) vel.multiplyScalar(1 + Math.min(0.02, (old - w.len) / old) * 0.55); // encurtou, girou mais rápido
  }
  if (anda) vel.addScaledVector(ponto, puxa(w.t)); tame(vel, dt);

  // Continua preso enquanto segurar, e pode dar quantas voltas quiser. Só solta sozinho no limite de tempo.
  if (w.t > MOVE.hold) releaseWeb(p, events);
}

/** Corrente de ar: leva a velocidade vertical até um alvo, sem nunca passar dele. Não mexe no avanço. Na teia e na parede não age. */
function ride(p: Player, input: Input, city: City, dt: number, events: MoveEvent[]) {
  const { pos, vel } = p, d = p.mode === 'ar' || p.mode === 'chao' ? draftAt(city, pos.x, pos.y, pos.z) : null;
  if (!d) { if (p.lifted) p.airJump = true; p.lifted = false; p.calm += dt; return; }
  const force = Math.min(1, (d.y1 - pos.y) / ((d.y1 - d.y0) * T.draftFade)), accel = (T.gravity + T.draftAccel) * force * (input.dive ? T.draftDive : 1);
  if (input.dive) { p.lifted = false; p.calm = 0; if (p.mode === 'ar' && vel.y < T.draftSpeed) vel.y += accel * dt; return; } // quem mergulha atravessa, e quem desliza continua no chão
  if (p.mode === 'chao') { p.mode = 'ar'; pos.y += 0.02; vel.y = 0; p.sliding = false; }
  if (!p.lifted) { p.lifted = true; p.airJump = true; if (p.calm > 0.4) events.push({ type: 'corrente' }); }
  p.calm = 0; p.rising = false; p.coyote = 0; // soltar o espaço não corta a subida
  if (vel.y < T.draftSpeed) vel.y = Math.min(T.draftSpeed, vel.y + accel * dt);
}

const see: number[] = [], SIDE = 12, GRID = 0.4;
/**
 * O dash vai na direção de um vão entre prédios? Então acha o meio dele, para o bicho entrar em vez de bater na quina.
 * Só ajuda quem já está quase lá: o rumo pedido precisa passar perto da entrada.
 */
function findGap(p: Player, city: City, dx: number, dz: number): Gap | null {
  const { pos } = p, ax = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) : 0, az = ax ? 0 : Math.sign(dz), fwd = dx * ax + dz * az; if (fwd < T.gapTurn) return null;
  // Olha para a frente de vários pontos lado a lado. Parede perto, depois um trecho livre, depois parede de novo: é um vão.
  const sx = -az, sz = ax, y = pos.y - T.half * 0.9, slope = (dx * sx + dz * sz) / fwd, n = Math.round((SIDE * 2) / GRID); see.length = 0;
  for (let i = 0; i <= n; i++) {
    const o = i * GRID - SIDE, s = Math.sign(o), blocked = o !== 0 && raycast(city, pos.x, y, pos.z, sx * s, 0, sz * s, Math.abs(o)); see.push(blocked ? 0 : raycast(city, pos.x + sx * o, y, pos.z + sz * o, ax, 0, az, 40)?.t ?? 40);
  }
  let best: Gap | null = null, least = Infinity;
  for (let i = 1; i < n; i++) {
    const left = see[i - 1]; if (left > T.gapSee || see[i] < left + 10) continue; let j = i; while (j < n && see[j + 1] >= left + 10) j++; if (j >= n) break;
    const right = see[j + 1], wide = (j - i) * GRID; if (right > T.gapSee || wide < 2 || wide > 9) { i = j; continue; }
    const mouth = Math.max(left, right), mid = (i + j) * 0.5 * GRID - SIDE, off = Math.abs(slope * mouth - mid) - wide / 2; i = j; if (off > T.gapMiss || off >= least) continue;
    // Passa pelo lado em que a pessoa mirou, com folga até a parede.
    least = off; const room = Math.max(0, wide / 2 - 1.2), o = clamp(slope * mouth, mid - room, mid + room); best = { x: pos.x + sx * o, z: pos.z + sz * o, ax, az, mouth, t: T.gapTime };
  }
  return best;
}
/** Para onde ir agora para entrar no vão sem quebrar a linha: mira num ponto do meio dele, um pouco à frente. */
function intoGap(p: Player, g: Gap) {
  const along = (p.pos.x - g.x) * g.ax + (p.pos.z - g.z) * g.az, aim = Math.max(along + 3.5, g.mouth); tmp.set(g.x + g.ax * aim - p.pos.x, 0, g.z + g.az * aim - p.pos.z).normalize(); return along > g.mouth + 5;
}
/** Dash no ar: muda o rumo e guarda a velocidade. Para trás, freia um pouco antes. */
function startDash(p: Player, city: City, events: MoveEvent[]) {
  const { vel } = p, hs = Math.hypot(vel.x, vel.z), along = hs > 0.1 ? (vel.x * wish.x + vel.z * wish.z) / hs : 0;
  p.gap = findGap(p, city, wish.x, wish.z); p.dashDir = p.gap ? { x: p.gap.ax, z: p.gap.az } : { x: wish.x, z: wish.z };
  p.dashOut = Math.max(T.dashMin, hs * (1 + T.dashBrake * Math.min(0, along))); p.dash = T.dashTime; p.dashCool = T.dashRest; p.jumpBuf = 0; p.rising = false;
  events.push({ type: 'dash', x: p.dashDir.x, z: p.dashDir.z });
}
/** Acabou, ou bateu em alguma coisa: sobra só a velocidade que ele já tinha. O impulso nunca vira embalo. */
function endDash(p: Player) {
  p.gap = null; if (p.dash <= 0) return; p.dash = 0; const s = Math.hypot(p.vel.x, p.vel.z); if (s > p.dashOut) { p.vel.x *= p.dashOut / s; p.vel.z *= p.dashOut / s; }
}
/** Começa no mais forte e vai sumindo até a velocidade de saída, para não dar tranco no fim. A altura segue no ritmo em que estava. */
function dashMove(p: Player, dt: number) {
  const { vel } = p, u = 1 - (p.dash - dt / 2) / T.dashTime, more = Math.max(0, T.dashDist / T.dashTime - p.dashOut), s = p.dashOut + more * 1.5 * (1 - u * u);
  if (p.gap) { if (intoGap(p, p.gap)) p.gap = null; } else tmp.set(p.dashDir.x, 0, p.dashDir.z);
  p.dash -= dt; if (p.dash <= 1e-6) { p.dash = 0; vel.x = tmp.x * p.dashOut; vel.z = tmp.z * p.dashOut; return; }
  const k = 1 - Math.exp(-60 * dt); vel.x += (tmp.x * s - vel.x) * k; vel.z += (tmp.z * s - vel.z) * k;
}
/** O dash acabou antes da entrada do vão: só vira o rumo, sem mexer na rapidez. */
function followGap(p: Player, dt: number) {
  const { vel } = p, s = Math.hypot(vel.x, vel.z); if ((p.gap!.t -= dt) <= 0 || intoGap(p, p.gap!) || s < 1) { p.gap = null; return; }
  const k = 1 - Math.exp(-30 * dt), x = vel.x / s + (tmp.x - vel.x / s) * k, z = vel.z / s + (tmp.z - vel.z / s) * k, l = Math.hypot(x, z) || 1; vel.x = (x / l) * s; vel.z = (z / l) * s;
}

/** Caiu em cima de um toldo: a lona arremessa para cima. Só na descida, então quem vem de baixo passa. Quem mergulha sobe mais. */
function bounce(p: Player, fromY: number, city: City, events: MoveEvent[]) {
  const { pos, vel } = p, feet = pos.y - T.half; if (vel.y > -3 || feet > LONA.y || fromY - T.half < LONA.y - LONA.fall - 0.25) return;
  const hit = awningAt(city, pos.x, pos.z, T.awningReach); if (!hit || feet > hit.y || fromY - T.half < hit.y - 0.25) return;
  endDash(p); const a = hit.awning, fall = -vel.y, out = vel.x * a.nx + vel.z * a.nz, up = clamp(fall * T.awningBack, T.awningMin, T.awningMax);
  pos.y = hit.y + T.half + 0.02; vel.y = up; if (out < T.awningAway) { vel.x += a.nx * (T.awningAway - out); vel.z += a.nz * (T.awningAway - out); }
  p.mode = 'ar'; p.airJump = true; p.rising = false; p.coyote = 0; p.jumpBuf = 0; p.wallCool = 0.3; p.sliding = false; events.push({ type: 'toldo', speed: up });
}

function wallMove(p: Player, input: Input, dt: number, pressedJump: boolean, events: MoveEvent[]) {
  const { vel, normal: n } = p, sx = n.z, sz = -n.x;
  if (pressedJump) {
    const keep = Math.max(0, look.dot(n)) * 7;
    vel.set(vel.x * 0.8 + n.x * 10 + look.x * keep, Math.max(vel.y * 0.4, 0) + 12, vel.z * 0.8 + n.z * 10 + look.z * keep);
    p.mode = 'ar'; p.wallCool = 0.22; p.airJump = true; p.jumpBuf = 0; p.rising = false;
    events.push({ type: 'puloParede' }); return;
  }
  p.sliding = input.dive;
  if (p.sliding) {
    // Desliza na parede: guarda o embalo, acelera na descida e as teclas só entortam o rumo.
    let vs = vel.x * sx + vel.z * sz, vy = vel.y - T.gravity * T.wallSlideGravity * dt;
    const s = Math.hypot(vs, vy), ws = wish.x * sx + wish.z * sz, wy = -(wish.x * n.x + wish.z * n.z);
    if (s > 1) {
      vs += ws * s * T.slideTurn * dt; vy += wy * s * T.slideTurn * 0.6 * dt;
      const k = Math.min(T.top, Math.max(0, s - T.wallSlideLoss * dt)) / Math.max(0.01, Math.hypot(vs, vy)); vs *= k; vy *= k;
    }
    vel.set(sx * vs - n.x * 1.5, vy, sz * vs - n.z * 1.5);
    return;
  }
  const ty = -(wish.x * n.x + wish.z * n.z) * MOVE.wallUp, ts = (wish.x * sx + wish.z * sz) * MOVE.wallSide;
  let vs = vel.x * sx + vel.z * sz, vy = vel.y;
  const fast = Math.hypot(vs, vy) > MOVE.wallSide, acc = (fast ? (wish.lengthSq() > 0.01 ? 6 : 16) : T.wallAccel) * dt, dx = ts - vs, dy = ty - vy, d = Math.hypot(dx, dy);
  if (d <= acc) { vs = ts; vy = ty; } else { vs += (dx / d) * acc; vy += (dy / d) * acc; }
  vel.set(sx * vs - n.x * 1.5, vy, sz * vs - n.z * 1.5);
}

const aqui: Ponto = { x: 0, z: 0, dx: 0, dz: 0, curva: 0 };
/** Caiu no trilho com Shift, ou já corria em cima dele: desliza no trilho mais perto, para o lado em que vinha. */
function entraNoTrilho(p: Player, events: MoveEvent[]) {
  const { pos, vel } = p, { s, d } = noCaminho(pos.x, pos.z); caminho(s, aqui); const along = vel.x * aqui.dx + vel.z * aqui.dz, dir = (Math.abs(along) > 3 ? along : look.x * aqui.dx + look.z * aqui.dz) < 0 ? -1 : 1;
  endDash(p); p.trilho = { s, dir, v: clamp(Math.hypot(vel.x, vel.z), DESLIZA.min, DESLIZA.max), lado: d, curva: aqui.curva }; p.mode = 'chao'; p.airJump = true; p.rising = false; p.tired = 0; p.base = -1; events.push({ type: 'trilho' });
}
/** Um passo no trilho. Ele segue a curva sozinho, sem cansaço. Espaço pula fora guardando a velocidade, e A ou D escolhem o lado. */
function trilhoMove(p: Player, input: Input, city: City, dt: number, pressedJump: boolean, events: MoveEvent[]) {
  const r = p.trilho!, { pos, vel } = p; r.s += r.dir * r.v * dt; r.lado += ((r.lado < 0 ? -1 : 1) * TRILHO.bitola - r.lado) * Math.min(1, 12 * dt); caminho(r.s, aqui); r.curva = aqui.curva * r.dir;
  pos.set(aqui.x + aqui.dz * r.lado, TRILHO.y + TRILHO.trilho + T.half, aqui.z - aqui.dx * r.lado); vel.set(aqui.dx * r.dir * r.v, 0, aqui.dz * r.dir * r.v); p.mode = 'chao'; p.sliding = true; p.slid = true; p.run = 1;
  const larga = (sobe: number) => { p.trilho = null; p.mode = 'ar'; p.sliding = false; p.jumpBuf = p.coyote = 0; p.airJump = true; p.rising = false; vel.y = sobe; };
  if (pressedJump) { const x = aqui.dz, z = -aqui.dx, k = wish.x * x + wish.z * z; larga(DESLIZA.pulo); if (Math.abs(k) > 0.3) { vel.x += x * Math.sign(k) * DESLIZA.lado; vel.z += z * Math.sign(k) * DESLIZA.lado; } events.push({ type: 'pulo' }); return; }
  // Alcançou o trem por trás: salta para o teto dele, um pouco mais rápido que ele. Quem segura Shift cai mais depressa, então sobe com mais força.
  const t = trem(city.hora), falta = (((t.s - (TREM.vagoes - 1) * PASSO - TREM.comp / 2 - r.s) % VOLTA) + VOLTA) % VOLTA, salta = () => { larga(input.dive ? DESLIZA.saltoShift : DESLIZA.salto); p.wallCool = 0.6; p.base = TREM.vagoes - 1; const g = city.moveis[p.base].g; rapidez(g, pos.x, pos.y, pos.z, ponto); vel.x = ponto.x + g.s * DESLIZA.passa; vel.z = ponto.z + g.c * DESLIZA.passa; events.push({ type: 'puloDuplo' }); };
  if (r.dir > 0 && falta < DESLIZA.perto) { salta(); return; }
  // O trem vem vindo.
  const c = collide(p, city); if (c.pw && !atropela(p, c, events)) salta();
}
/** Levou uma pancada de coisa que vem para cima dele: voa para a frente e para o lado, sem perder vida. */
function atropela(p: Player, c: typeof touch, events: MoveEvent[]) {
  if (!c.pw || c.pw.id === p.base) return false; const { pos, vel } = p, q = c.pw; rapidez(q.g, pos.x, pos.y, pos.z, ponto); const vem = ponto.x * c.nx + ponto.z * c.nz; if (vem < BATE.minimo || vem - (vel.x + leva.x) * c.nx - (vel.z + leva.z) * c.nz < BATE.junto) return false;
  dentro(q.g, pos, la); ln.set(la.x < 0 ? -1 : 1, 0, 0); foraN(q.g, ln); vel.set(ponto.x * BATE.frente + ln.x * BATE.lado, BATE.sobe, ponto.z * BATE.frente + ln.z * BATE.lado).sub(leva);
  p.web = null; p.trilho = null; p.mode = 'ar'; p.base = -1; p.sliding = false; p.airJump = true; p.rising = false; p.dash = 0; p.gap = null; p.wallCool = 0.4; p.webCool = 0.15; pos.y += 0.1; events.push({ type: 'atropelado' }); return true;
}
/** Atropelar: a partir de que velocidade arremessa, quanto mais rápido que o bicho precisa vir, e para onde joga. */
const BATE = { minimo: 12, junto: 8, frente: 1.2, lado: 10, sobe: 17 };
/** Leva junto quem está apoiado em coisa que anda. Um pulo em cima do trem continua em cima do trem. */
function carrega(p: Player, city: City, dt: number) {
  leva.set(0, 0, 0); const q = p.base >= 0 ? city.moveis[p.base] : null; if (!q) return; if (p.mode === 'teia') { p.base = -1; return; }
  const { pos, vel } = p; q.em!(city.hora - dt, gAntes); rapidez(gAntes, pos.x, pos.y, pos.z, ponto); vel.sub(ponto); dentro(gAntes, pos); fora(q.g, pos); dentroN(gAntes, vel); foraN(q.g, vel); dentroN(gAntes, p.normal); foraN(q.g, p.normal);
  rapidez(q.g, pos.x, pos.y, pos.z, leva); if (p.mode === 'ar' && !vaiJunto(q, pos)) p.base = -1; if (p.base < 0) { vel.add(leva); leva.set(0, 0, 0); }
}

/** Um passo de simulação. É a mesma conta para pessoa, bot e servidor. Quem chama acerta `city.hora` antes, para o fim do passo. */
export function stepPlayer(p: Player, input: Input, city: City, dt: number, events: MoveEvent[]) {
  const { pos, vel } = p;
  look.set(-Math.sin(input.yaw), 0, -Math.cos(input.yaw)); right.set(-look.z, 0, look.x);
  wish.copy(look).multiplyScalar(input.z).addScaledVector(right, input.x);
  if (wish.lengthSq() > 1) wish.normalize();
  const asks = wish.lengthSq() > 0.01, fromY = pos.y;
  const pressedJump = input.jump && !p.prevJump, pressedWeb = input.web && !p.prevWeb;
  p.prevJump = input.jump; p.prevWeb = input.web;
  if (pressedJump) p.jumpBuf = 0.13;
  if (!input.dive) p.spent = false;
  if (p.mode === 'teia' || p.mode === 'parede') p.tired = 0; else if (!p.sliding) p.tired = Math.max(0, p.tired - dt / (p.mode === 'chao' ? T.slideRest : T.slideRest * 4));
  p.jumpBuf -= dt; p.coyote -= dt; p.wallCool -= dt; p.webCool -= dt; p.dashCool = Math.max(0, p.dashCool - dt);
  if (pressedWeb) p.webWant = true; else if (!input.web) p.webWant = false;
  p.diving = false;

  // Só o trem, o guindaste e aquilo em que ele está preso ou apoiado. O resto se acerta quando alguém chega perto.
  for (let i = 0; i < city.soltos; i++) acerta(city.moveis[i], city.hora); if (p.base >= 0) acerta(city.moveis[p.base], city.hora); if (p.web?.peca !== undefined) acerta(city.moveis[p.web.peca], city.hora); leva.set(0, 0, 0);
  if (p.trilho && !(p.webWant && (pressedWeb || p.webCool <= 0))) { trilhoMove(p, input, city, dt, pressedJump, events); return; }
  carrega(p, city, dt);

  // Se apertou sem prédio ao alcance e continuou segurando, gruda assim que aparecer um.
  if (!p.web && p.webWant && (pressedWeb || p.webCool <= 0)) {
    if (p.base >= 0) { vel.add(leva); tryWeb(p, input, city, pressedWeb, events); if (p.web) { p.base = -1; leva.set(0, 0, 0); } else vel.sub(leva); } else tryWeb(p, input, city, pressedWeb, events);
    if (!p.web) { p.webCool = 0.1; if (p.trilho) { trilhoMove(p, input, city, dt, pressedJump, events); return; } }
  } else if (p.web && !input.web) releaseWeb(p, events);

  if (p.mode === 'teia') {
    if (p.jumpBuf > 0) { p.jumpBuf = 0; releaseWeb(p, events); vel.y += 5; p.webCool = 0.35; }
    else swing(p, city, dt, events);
  } else {
    ride(p, input, city, dt, events);
    if (p.mode === 'chao') {
      const hs = Math.hypot(vel.x, vel.z);
      if (p.slid && input.dive && hs <= T.slideEnd) p.spent = true;
      p.sliding = input.dive && hs > T.slideEnd && !p.spent;
      p.run = asks ? Math.min(1, p.run + dt / T.sprintTime) : 0;
      if (p.sliding) {
        if (hs < T.slideMin && !p.slid && p.tired < 0.05) vel.multiplyScalar(T.slideMin / hs); // empurrãozinho ao começar
        p.tired = Math.min(1, p.tired + dt / T.slideTime);
        approach(vel, 0, 0, (T.slideLoss + (T.slideStop - T.slideLoss) * p.tired) * dt);
        if (asks) turn(vel, T.slideTurn * dt);
      } else if (asks) {
        const top = MOVE.walk + (MOVE.sprint - MOVE.walk) * p.run, s = hs > top ? Math.max(top, hs - T.overspeedLoss * dt) : top;
        approach(vel, wish.x * s, wish.z * s, T.groundAccel * dt);
      } else approach(vel, 0, 0, T.groundStop * dt);
      p.slid = p.sliding; vel.y = -2; p.coyote = 0.12;
    } else if (p.mode === 'parede') wallMove(p, input, dt, pressedJump, events);
    if (p.mode === 'ar' && p.dash > 0) { p.sliding = false; dashMove(p, dt); }
    else if (p.mode === 'ar') {
      p.sliding = false;
      p.diving = input.dive;
      vel.y -= T.gravity * (p.diving ? T.diveGravity : 1) * dt;
      const lim = p.diving ? T.diveMax : T.fallMax;
      if (vel.y < -lim) vel.y += (-lim - vel.y) * Math.min(1, 3 * dt);
      const hs = Math.hypot(vel.x, vel.z);
      if (p.gap) followGap(p, dt);
      else if (asks) {
        const along = vel.x * wish.x + vel.z * wish.z;
        if (along < T.airTop) { vel.x += wish.x * T.airAccel * dt; vel.z += wish.z * T.airAccel * dt; }
        if (hs > 6 && along > 0) turn(vel, T.airTurn * dt);
      }
      const drag = 1 - T.airDrag * hs * dt * (p.diving ? 0.3 : 1); vel.x *= drag; vel.z *= drag;
      if (p.rising && !input.jump && vel.y > 0) { vel.y *= 0.55; p.rising = false; }
      if (vel.y <= 0) p.rising = false;
    }
    if (p.jumpBuf > 0 && (p.mode === 'chao' || (p.mode === 'ar' && p.coyote > 0))) {
      vel.y = MOVE.jump; p.mode = 'ar'; p.coyote = 0; p.jumpBuf = 0; p.rising = true; p.airJump = true; p.sliding = false;
      events.push({ type: 'pulo' });
    } else if (p.jumpBuf > 0 && p.mode === 'ar' && p.dash <= 0 && p.dashCool <= 0 && asks && (Math.abs(input.x) > 0.3 || input.z < -0.3)) startDash(p, city, events); // com A, D ou S. Só Espaço, ou com W, é o pulo duplo
    else if (p.jumpBuf > 0 && p.mode === 'ar' && p.dash <= 0 && p.airJump) {
      vel.y = Math.max(vel.y * 0.5, 0) + MOVE.airJump; p.airJump = false; p.jumpBuf = 0; p.rising = true;
      if (asks) { const s = Math.max(Math.hypot(vel.x, vel.z), 11); approach(vel, wish.x * s, wish.z * s, 14); }
      events.push({ type: 'puloDuplo' });
    }
    pos.addScaledVector(vel, dt); if (p.mode !== 'chao') bounce(p, fromY, city, events);
  }

  before.copy(vel);
  const wasGround = p.mode === 'chao', fall = -vel.y, c = collide(p, city);
  if (atropela(p, c, events)) { vel.add(leva); return; }
  // O que anda empurra: a batida e o pouso contam pela diferença entre ele e o bicho.
  const pisa = c.ground ? c.pc : null, bate = c.wall ? c.pw : null, anda = !!(bate || pisa || p.base >= 0); if (anda) { superficie(bate ?? pisa, pos); vel.sub(sup); before.sub(sup); rel.copy(sup); }
  if (p.dash > 0 && (c.ground || (c.wall && vel.x * c.nx + vel.z * c.nz < -2))) { endDash(p); before.copy(vel); }
  if (c.wall) {
    const hit = -(vel.x * c.nx + vel.z * c.nz), lip = c.topo - (pos.y - T.half);
    if (hit > 0) { vel.x += c.nx * hit; vel.z += c.nz * hit; }
    if (lip < 2.1 && hit > 1 && p.mode !== 'parede') {
      // Obstáculo baixo ou beirada: passa por cima sem travar.
      vel.copy(before); vel.y = Math.max(vel.y, Math.sqrt(2 * T.gravity * (Math.max(lip, 0) + 0.35)));
      pos.y += 0.02; if (p.mode === 'chao') p.mode = 'ar'; p.wallCool = 0.15;
      events.push({ type: lip > 1.2 ? 'beirada' : 'obstaculo' });
    } else if (p.mode === 'teia') {
      const now = vel.length(), was = before.length();
      if (hit > 8 && now < was * 0.65) {
        // De frente na parede: larga a teia e usa o embalo para correr parede acima.
        p.web = null; p.mode = 'parede'; p.base = bate?.id ?? -1; p.normal.set(c.nx, 0, c.nz); p.airJump = true;
        vel.y = Math.max(vel.y, 0) + hit * 0.6;
        events.push({ type: 'parede' });
      } else if (now > 1) vel.multiplyScalar(Math.max(1, (was * 0.93) / now));
    } else if (p.mode === 'ar' && p.wallCool <= 0 && (hit > 4 || input.dive || (asks && wish.x * c.nx + wish.z * c.nz < -0.3))) {
      p.mode = 'parede'; p.base = bate?.id ?? -1; p.normal.set(c.nx, 0, c.nz); p.airJump = true;
      const was = before.length();
      if (input.dive) {
        // Entrou deslizando: a batida vira velocidade ao longo da parede.
        const now = vel.length(); if (now > 1) vel.multiplyScalar(Math.max(1, (was * 0.95) / now)); else vel.y = hit * 0.6;
      } else {
        vel.y = vel.y * (vel.y < 0 ? 0.35 : 1) + Math.min(hit, 30) * 0.4;
        const flatNow = Math.hypot(vel.x, vel.z), flatWas = Math.hypot(before.x, before.z);
        if (flatNow > flatWas * 0.5) { const k = (flatWas * 0.95) / flatNow; if (k > 1) { vel.x *= k; vel.z *= k; } }
      }
      events.push({ type: 'parede' });
    }
  }
  if (p.mode === 'parede') {
    const n = p.normal, body = raycast(city, pos.x, pos.y, pos.z, -n.x, 0, -n.z, 1.1);
    if (!body) {
      const feet = raycast(city, pos.x, pos.y - 0.7, pos.z, -n.x, 0, -n.z, 1.1);
      p.mode = 'ar'; p.wallCool = 0.12;
      if (feet && vel.y > -1) { vel.y = Math.max(8.5, vel.y * 0.75); vel.x -= n.x * 7; vel.z -= n.z * 7; events.push({ type: 'beirada' }); }
    } else pos.addScaledVector(n, (T.radius - body.t) * 0.5);
  }
  if (c.ground) {
    if (!p.web) p.base = pisa ? pisa.id : -1;
    if (p.web) { if (p.web.t > 0.15) { vel.y = Math.max(vel.y, 1); pos.y += 0.02; } }
    else if (p.mode !== 'chao' && vel.y <= 0.01) {
      const hs = Math.hypot(vel.x, vel.z);
      if (input.dive && fall > 8) {
        // Pousou deslizando: a queda inteira não se perde, vira arrancada para a frente.
        const d = hs > 2 ? flat.set(vel.x / hs, 0, vel.z / hs) : flat.copy(asks ? wish : look), gain = Math.max(0, Math.min((fall - T.hopFall) * T.fallToSpeed, T.top - hs)) * (1 - p.tired); // cansado, quicar não renova o embalo
        vel.x += d.x * gain; vel.z += d.z * gain; p.slid = true;
      } else if (fall > 30 && hs > 1) { const k = 1 + Math.min(10, (fall - 30) * 0.3) / hs; vel.x *= k; vel.z *= k; }
      p.mode = 'chao'; p.airJump = true; p.rising = false; p.run = hs > MOVE.walk ? 1 : 0.3;
      events.push({ type: 'pousou', speed: fall, roll: fall > 22 && hs > 6 && !input.dive });
    }
  } else if (wasGround && p.mode === 'chao') { p.mode = 'ar'; vel.y = 0; }
  if (anda) vel.add(rel); if (leva.x || leva.y || leva.z) vel.add(leva); if (c.ground && c.arrasta) { pos.x += c.ax * dt; pos.z += c.az * dt; }
  if (p.base >= 0) { const v = Math.hypot(vel.x, vel.z); if (v > T.top) { vel.x *= T.top / v; vel.z *= T.top / v; } } // a velocidade do trem somada à dele não passa do limite de sempre
  if (c.ground && c.chao?.kind === 'trilho' && input.dive && p.mode === 'chao' && (!wasGround || (!p.spent && Math.hypot(vel.x, vel.z) > DESLIZA.entra))) entraNoTrilho(p, events);

  if (pos.y < -7) {
    events.push({ type: 'agua' });
    const k = Math.min(1, (city.half - 60) / Math.max(Math.abs(pos.x), Math.abs(pos.z), 1));
    pos.set(pos.x * k, 190, pos.z * k); vel.set(0, 0, 0); p.web = null; p.mode = 'ar'; p.base = -1;
  }
}
