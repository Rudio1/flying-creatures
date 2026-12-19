import { Vector3 } from 'three';
import { draftAt, near, overLand, raycast, type Box, type City } from './city';
import { findAnchor } from './hook';
import { HOOK, KITS, TONGUE, type Kind } from './kinds';

export interface Input { x: number; z: number; yaw: number; pitch: number; jump: boolean; web: boolean; dive: boolean; fire: boolean }
export const noInput = (): Input => ({ x: 0, z: 0, yaw: 0, pitch: 0, jump: false, web: false, dive: false, fire: false });

export type Mode = 'chao' | 'ar' | 'teia' | 'parede';
export type MoveEvent =
  | { type: 'pulo' | 'puloDuplo' | 'puloParede' | 'semTeia' | 'beirada' | 'obstaculo' | 'parede' | 'agua' | 'corrente' }
  | { type: 'teia'; point: Vector3; normal: Vector3 } | { type: 'soltou'; perfect: boolean } | { type: 'pousou'; speed: number; roll: boolean };

export interface Web { point: Vector3; normal: Vector3; box: Box; len: number; len0: number; t: number; dir: Vector3; /** Centro da puxada. No gancho e na língua fica um pouco fora da parede. */ pull: Vector3 }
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
}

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
};

/** Tiro em quem está fora do chão: cada ponto de dano tira 7% da velocidade, até 30% de uma vez, sem nunca parar ninguém. No ar, a queda não muda. */
export const KNOCK = { loss: 0.07, floor: 20 };
export function knock(p: Player, damage = 1) {
  const s = p.vel.length(); if (p.mode === 'chao' || s <= KNOCK.floor) return;
  const k = Math.max(KNOCK.floor / s, (1 - KNOCK.loss) ** Math.min(5, damage)); p.vel.x *= k; p.vel.z *= k; if (p.web || p.vel.y > 0) p.vel.y *= k;
}

export const newPlayer = (x = 0, y = 2, z = 0, kind: Kind = 'gato'): Player => ({
  kind,
  pos: new Vector3(x, y, z), vel: new Vector3(), mode: 'ar', web: null, normal: new Vector3(),
  airJump: true, sliding: false, diving: false, run: 0,
  coyote: 0, jumpBuf: 0, wallCool: 0, webCool: 0, rising: false,
  prevJump: false, prevWeb: false, webWant: false, slid: false, tired: 0, spent: false, lifted: false, calm: 9,
});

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

const touch = { ground: false, wall: null as Box | null, nx: 0, nz: 0 };
/** Tira o corpo de dentro das caixas e anota em que encostou. */
function collide(p: Player, city: City) {
  touch.ground = false; touch.wall = null;
  const { pos } = p, R = T.radius, H = T.half;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of near(city, pos.x, pos.z, 2)) {
      const l = pos.x - (b.x0 - R), r = b.x1 + R - pos.x, n = pos.z - (b.z0 - R), f = b.z1 + R - pos.z, d = pos.y - (b.y0 - H), u = b.y1 + H - pos.y;
      if (l <= 0 || r <= 0 || n <= 0 || f <= 0 || d <= 0 || u <= 0) continue;
      const side = Math.min(l, r, n, f);
      moved = true;
      if (u < side + 0.02 || (u < 0.35 && p.vel.y <= 0)) { pos.y += u; touch.ground = p.vel.y <= 0.01; continue; }
      if (d < side && b.y0 > 0) { pos.y -= d; p.vel.y = Math.min(0, p.vel.y); continue; }
      touch.wall = b; touch.nx = 0; touch.nz = 0;
      if (side === l) { pos.x -= l; touch.nx = -1; } else if (side === r) { pos.x += r; touch.nx = 1; }
      else if (side === n) { pos.z -= n; touch.nz = -1; } else { pos.z += f; touch.nz = 1; }
    }
    if (!moved) break;
  }
  if (pos.y < H && pos.y > -2 && overLand(city, pos.x, pos.z)) { pos.y = H; touch.ground = p.vel.y <= 0.01; }
  return touch;
}

export function releaseWeb(p: Player, events: MoveEvent[]) {
  if (!p.web) return;
  const s = p.vel.length(), up = s > 1 ? p.vel.y / s : 0, perfect = KITS[p.kind].pull === 'gancho'
    ? s > 30 && p.web.t > 0.3 && p.pos.distanceTo(p.web.pull) < 16 // soltar em cima da hora
    : s > 18 && up > 0.3 && up < 0.86;
  if (perfect) p.vel.multiplyScalar(1.07);
  if (p.vel.y > -4) p.vel.y += perfect ? 4 : 2.5;
  // Lança para a frente, não para a lua: o que sobra de subida vira avanço.
  const extra = p.vel.y - T.launchUp;
  if (extra > 0) {
    p.vel.y = T.launchUp + extra * 0.15;
    const hs = Math.hypot(p.vel.x, p.vel.z), d = hs > 2 ? tmp.set(p.vel.x / hs, 0, p.vel.z / hs) : tmp.copy(p.web.dir);
    p.vel.addScaledVector(d, extra * 0.6);
  }
  p.web = null; p.mode = 'ar'; p.webCool = 0.12; p.airJump = true; p.rising = false;
  events.push({ type: 'soltou', perfect });
}

function tryWeb(p: Player, input: Input, city: City, pressed: boolean, events: MoveEvent[]) {
  const a = findAnchor(p, input, city);
  if (!a) { if (pressed) events.push({ type: 'semTeia' }); return; }
  const dir = new Vector3(a.point.x - p.pos.x, 0, a.point.z - p.pos.z).normalize();
  flat.set(p.vel.x, 0, p.vel.z);
  let travel = dir;
  if (flat.length() > 5 && dir.dot(flat) >= 0) { travel = flat.clone().normalize(); if (a.aimed) travel.add(dir).normalize(); }
  if (p.mode === 'chao') { p.vel.y = Math.max(p.vel.y, 12); p.pos.y += 0.05; p.vel.addScaledVector(travel, 5); }
  if (p.mode === 'parede') { p.vel.addScaledVector(p.normal, 9).addScaledVector(travel, 5); p.vel.y += 4; }
  const len = a.point.distanceTo(p.pos);
  const pull = a.point.clone(), kit = KITS[p.kind];
  if (kit.pull === 'gancho') {
    pull.addScaledVector(a.normal, 0.5);
    if (a.box.y1 - a.point.y < 4) pull.y = a.box.y1 + 1.4; // perto da beirada, mira por cima do telhado
  } else if (kit.pull === 'elastico') pull.addScaledVector(a.normal, Math.min(7, len * 0.25)).addScaledVector(travel, Math.min(10, len * 0.3));
  p.web = { point: a.point, normal: a.normal, box: a.box, len, len0: len, t: 0, dir: travel, pull };
  p.mode = 'teia'; p.sliding = false; p.wallCool = 0.2; p.webWant = false;
  events.push({ type: 'teia', point: a.point, normal: a.normal });
}

/** Embalo pelas teclas, igual para a corda e para a língua. */
function pump(p: Player, dt: number) {
  const w = p.web!, { vel } = p, kit = KITS[p.kind];
  // O rumo acompanha o embalo, e as teclas entortam a curva.
  flat.set(vel.x, 0, vel.z);
  if (flat.length() > 4) w.dir.lerp(flat.normalize(), Math.min(1, 5 * dt)).normalize();
  // Com tecla, embala para onde você manda. Sem tecla, o balanço vai morrendo e ele fica pendurado.
  if (wish.lengthSq() > 0.01) {
    if (vel.dot(wish) < T.swingTop) vel.addScaledVector(wish, kit.boost * dt);
    vel.addScaledVector(tmp.copy(wish).addScaledVector(w.dir, -wish.dot(w.dir)), (kit.steer - kit.boost) * dt);
  } else if (w.t < 1.6) { if (vel.length() < T.swingTop) vel.addScaledVector(w.dir, kit.boost * dt); }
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

/** Cachorro: o gancho voa, prende e puxa reto. Na beirada ele passa por cima do telhado. No meio da parede, fica preso nela. */
function grapple(p: Player, dt: number, events: MoveEvent[]) {
  const w = p.web!, { pos, vel } = p; w.t += dt;
  if (w.t < HOOK.flight) { vel.y -= T.gravity * dt; pos.addScaledVector(vel, dt); return; }
  const to = tmp.copy(w.pull).sub(pos), dist = to.length(); w.len = dist;
  if (dist < 1 + vel.length() * dt) {
    if (w.pull.y > w.box.y1) {
      const s = Math.max(22, vel.length() * 0.75); flat.set(-w.normal.x, 0, -w.normal.z).addScaledVector(w.dir, 0.6).normalize();
      pos.copy(w.pull); vel.set(flat.x * s, 13, flat.z * s); p.mode = 'ar'; p.wallCool = 0.25; p.webCool = 0.12; events.push({ type: 'soltou', perfect: true });
    } else {
      pos.copy(w.pull); p.normal.copy(w.normal); vel.set(0, Math.max(0, vel.y) * 0.4, 0); p.mode = 'parede'; events.push({ type: 'parede' });
    }
    p.web = null; p.airJump = true; p.rising = false; return;
  }
  to.divideScalar(dist);
  // As teclas entortam o caminho, mas o cabo sempre vence.
  flat.copy(wish).addScaledVector(to, -wish.dot(to)).multiplyScalar(HOOK.steer * clamp(dist / 20, 0, 1)).addScaledVector(to, HOOK.speed).sub(vel);
  const need = flat.length(), step = HOOK.accel * dt; vel.addScaledVector(flat, need > step ? step / need : 1);
  pos.addScaledVector(vel, dt);
  if (w.t > KITS[p.kind].hold) releaseWeb(p, events);
}

/** Sapo: a língua é uma mola. Quanto mais longe gruda, mais forte arremessa. */
function bungee(p: Player, city: City, dt: number, events: MoveEvent[]) {
  const w = p.web!, { pos, vel } = p; w.t += dt; vel.y -= T.gravity * dt;
  pump(p, dt);
  const to = tmp.copy(w.pull).sub(pos), dist = Math.max(0.01, to.length()), rest = w.len0 * TONGUE.rest; w.len = dist;
  if (dist > rest) vel.addScaledVector(to, (TONGUE.spring * clamp(38 / w.len0, 1, 2.4) * (dist - rest) * dt) / dist);
  vel.multiplyScalar(1 - TONGUE.loss * dt);
  dodge(p, city, dt, null); tame(vel, dt); pos.addScaledVector(vel, dt);
  if (w.t > KITS[p.kind].hold) releaseWeb(p, events);
}

/** Gato e rato: corda que gira em volta do ponto. A do rato encurta mais e dá a volta completa. */
function swing(p: Player, city: City, dt: number, events: MoveEvent[]) {
  const w = p.web!, { pos, vel } = p, kit = KITS[p.kind];
  w.t += dt; vel.y -= T.gravity * dt;
  pump(p, dt); dodge(p, city, dt, w.box);
  pos.addScaledVector(vel, dt);

  // A corda só segura para fora, e vai enrolando até deixar folga do chão.
  const goal = clamp(Math.min(w.len0 * kit.coil, w.point.y - 5.5), 6, w.len0), old = w.len, dist = pos.distanceTo(w.point);
  if (w.len > goal) w.len = Math.max(goal, w.len - clamp((w.len - goal) * 2.2, T.reelMin, T.reelMax) * dt);
  w.len = Math.max(goal, Math.min(w.len, dist + 0.02));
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
  tame(vel, dt);

  // Continua preso enquanto segurar. No alto do arco ele perde força e volta, como um pêndulo.
  // Só solta sozinho no limite de tempo ou se der a volta por cima do ponto.
  const hang = (w.point.y - pos.y) / Math.max(1, dist);
  if (kit.loop) { if (w.t > kit.hold) releaseWeb(p, events); return; }
  if (hang < 0.25 && vel.y > 0 && w.t > 0.5) vel.multiplyScalar(Math.exp(-(0.25 - hang) * 14 * dt));
  if (w.t > kit.hold || (hang < -0.35 && vel.y > 0 && w.t > 0.8)) releaseWeb(p, events);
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

function wallMove(p: Player, input: Input, dt: number, pressedJump: boolean, events: MoveEvent[]) {
  const { vel, normal: n } = p, kit = KITS[p.kind], sx = n.z, sz = -n.x;
  if (pressedJump) {
    const keep = Math.max(0, look.dot(n)) * 7;
    const j = kit.wallJump; vel.set(vel.x * 0.8 + (n.x * 10 + look.x * keep) * j, Math.max(vel.y * 0.4, 0) + 12 * j, vel.z * 0.8 + (n.z * 10 + look.z * keep) * j);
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
  const ty = -(wish.x * n.x + wish.z * n.z) * kit.wallUp, ts = (wish.x * sx + wish.z * sz) * kit.wallSide;
  let vs = vel.x * sx + vel.z * sz, vy = vel.y;
  const fast = Math.hypot(vs, vy) > kit.wallSide, acc = (fast ? (wish.lengthSq() > 0.01 ? 6 : 16) : T.wallAccel) * dt, dx = ts - vs, dy = ty - vy, d = Math.hypot(dx, dy);
  if (d <= acc) { vs = ts; vy = ty; } else { vs += (dx / d) * acc; vy += (dy / d) * acc; }
  vel.set(sx * vs - n.x * 1.5, vy, sz * vs - n.z * 1.5);
}

/** Um passo de simulação. É a mesma conta para pessoa, bot e, no futuro, servidor. */
export function stepPlayer(p: Player, input: Input, city: City, dt: number, events: MoveEvent[]) {
  const { pos, vel } = p, kit = KITS[p.kind];
  look.set(-Math.sin(input.yaw), 0, -Math.cos(input.yaw)); right.set(-look.z, 0, look.x);
  wish.copy(look).multiplyScalar(input.z).addScaledVector(right, input.x);
  if (wish.lengthSq() > 1) wish.normalize();
  const asks = wish.lengthSq() > 0.01;
  const pressedJump = input.jump && !p.prevJump, pressedWeb = input.web && !p.prevWeb;
  p.prevJump = input.jump; p.prevWeb = input.web;
  if (pressedJump) p.jumpBuf = 0.13;
  if (!input.dive) p.spent = false;
  if (p.mode === 'teia' || p.mode === 'parede') p.tired = 0; else if (!p.sliding) p.tired = Math.max(0, p.tired - dt / (p.mode === 'chao' ? T.slideRest : T.slideRest * 4));
  p.jumpBuf -= dt; p.coyote -= dt; p.wallCool -= dt; p.webCool -= dt;
  if (pressedWeb) p.webWant = true; else if (!input.web) p.webWant = false;
  p.diving = false;

  // Se apertou sem prédio ao alcance e continuou segurando, gruda assim que aparecer um.
  if (!p.web && p.webWant && (pressedWeb || p.webCool <= 0)) {
    tryWeb(p, input, city, pressedWeb, events);
    if (!p.web) p.webCool = 0.1;
  } else if (p.web && !input.web) releaseWeb(p, events);

  if (p.mode === 'teia') {
    if (p.jumpBuf > 0) { p.jumpBuf = 0; releaseWeb(p, events); vel.y += 5; p.webCool = 0.35; }
    else if (kit.pull === 'gancho') grapple(p, dt, events);
    else if (kit.pull === 'elastico') bungee(p, city, dt, events);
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
        const top = kit.walk + (kit.sprint - kit.walk) * p.run, s = hs > top ? Math.max(top, hs - T.overspeedLoss * dt) : top;
        approach(vel, wish.x * s, wish.z * s, T.groundAccel * dt);
      } else approach(vel, 0, 0, T.groundStop * dt);
      p.slid = p.sliding; vel.y = -2; p.coyote = 0.12;
    } else if (p.mode === 'parede') wallMove(p, input, dt, pressedJump, events);
    if (p.mode === 'ar') {
      p.sliding = false;
      p.diving = input.dive;
      vel.y -= T.gravity * (p.diving ? T.diveGravity : 1) * dt;
      const lim = p.diving ? T.diveMax : T.fallMax;
      if (vel.y < -lim) vel.y += (-lim - vel.y) * Math.min(1, 3 * dt);
      const hs = Math.hypot(vel.x, vel.z);
      if (asks) {
        const along = vel.x * wish.x + vel.z * wish.z;
        if (along < T.airTop) { vel.x += wish.x * T.airAccel * dt; vel.z += wish.z * T.airAccel * dt; }
        if (hs > 6 && along > 0) turn(vel, T.airTurn * dt);
      }
      const drag = 1 - T.airDrag * hs * dt * (p.diving ? 0.3 : 1); vel.x *= drag; vel.z *= drag;
      if (p.rising && !input.jump && vel.y > 0) { vel.y *= 0.55; p.rising = false; }
      if (vel.y <= 0) p.rising = false;
    }
    if (p.jumpBuf > 0 && (p.mode === 'chao' || (p.mode === 'ar' && p.coyote > 0))) {
      vel.y = kit.jump; p.mode = 'ar'; p.coyote = 0; p.jumpBuf = 0; p.rising = true; p.airJump = true; p.sliding = false;
      events.push({ type: 'pulo' });
    } else if (p.jumpBuf > 0 && p.mode === 'ar' && p.airJump) {
      vel.y = Math.max(vel.y * 0.5, 0) + kit.airJump; p.airJump = false; p.jumpBuf = 0; p.rising = true;
      if (asks) { const s = Math.max(Math.hypot(vel.x, vel.z), 11); approach(vel, wish.x * s, wish.z * s, 14); }
      events.push({ type: 'puloDuplo' });
    }
    pos.addScaledVector(vel, dt);
  }

  before.copy(vel);
  const wasGround = p.mode === 'chao', fall = -vel.y, c = collide(p, city);
  if (c.wall) {
    const hit = -(vel.x * c.nx + vel.z * c.nz), lip = c.wall.y1 - (pos.y - T.half);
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
        p.web = null; p.mode = 'parede'; p.normal.set(c.nx, 0, c.nz); p.airJump = true;
        vel.y = Math.max(vel.y, 0) + hit * 0.6;
        events.push({ type: 'parede' });
      } else if (now > 1) vel.multiplyScalar(Math.max(1, (was * 0.93) / now));
    } else if (p.mode === 'ar' && p.wallCool <= 0 && (hit > 4 || input.dive || (asks && wish.x * c.nx + wish.z * c.nz < -0.3))) {
      p.mode = 'parede'; p.normal.set(c.nx, 0, c.nz); p.airJump = true;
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
    if (p.web) { if (p.web.t > 0.15) { vel.y = Math.max(vel.y, 1); pos.y += 0.02; } }
    else if (p.mode !== 'chao' && vel.y <= 0.01) {
      const hs = Math.hypot(vel.x, vel.z);
      if (input.dive && fall > 8) {
        // Pousou deslizando: a queda inteira não se perde, vira arrancada para a frente.
        const d = hs > 2 ? flat.set(vel.x / hs, 0, vel.z / hs) : flat.copy(asks ? wish : look), gain = Math.max(0, Math.min((fall - T.hopFall) * T.fallToSpeed, T.top - hs)) * (1 - p.tired); // cansado, quicar não renova o embalo
        vel.x += d.x * gain; vel.z += d.z * gain; p.slid = true;
      } else if (fall > 30 && hs > 1) { const k = 1 + Math.min(10, (fall - 30) * 0.3) / hs; vel.x *= k; vel.z *= k; }
      p.mode = 'chao'; p.airJump = true; p.rising = false; p.run = hs > kit.walk ? 1 : 0.3;
      events.push({ type: 'pousou', speed: fall, roll: fall > 22 && hs > 6 && !input.dive });
    }
  } else if (wasGround && p.mode === 'chao') { p.mode = 'ar'; vel.y = 0; }

  if (pos.y < -7) {
    events.push({ type: 'agua' });
    const k = Math.min(1, (city.half - 60) / Math.max(Math.abs(pos.x), Math.abs(pos.z), 1));
    pos.set(pos.x * k, 190, pos.z * k); vel.set(0, 0, 0); p.web = null; p.mode = 'ar';
  }
}
