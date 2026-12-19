import { Vector3 } from 'three';
import { near, raycast, type Box, type City } from './city';
import { MOVE } from './kinds';
import { dentro, dentroN, fora, foraN, type Peca } from './moveis';
import type { Input, Player } from './player';

export interface Anchor { point: Vector3; normal: Vector3; box: Box; /** Grudou em coisa torta, como um vagão. */ peca?: Peca | null; /** Veio do prédio que a pessoa está olhando. */ aimed: boolean }

/**
 * Para onde a teia procura prédio.
 * Sempre na direção em que o bicho está indo. A e D puxam a escolha para o lado.
 * Para trás, só se a pessoa olhar para trás E mandar ir para lá.
 */
export function hookDirection(p: Player, input: Input): Vector3 {
  const look = new Vector3(-Math.sin(input.yaw), 0, -Math.cos(input.yaw));
  const right = new Vector3(-look.z, 0, look.x);
  const wish = look.clone().multiplyScalar(input.z).addScaledVector(right, input.x);
  const asks = wish.lengthSq() > 0.01;
  if (asks) wish.normalize();
  const travel = new Vector3(p.vel.x, 0, p.vel.z);
  if (travel.length() < 5) return asks ? wish : look;
  travel.normalize();
  if (!asks) return travel;
  if (wish.dot(travel) > -0.25) return travel.multiplyScalar(0.55).addScaledVector(wish, 0.8).normalize();
  return look.dot(travel) < -0.2 && input.z > 0 ? wish : travel;
}

const AHEAD = [6, 16, 28], UP = [10, 20, 32];
const list: { score: number; x: number; y: number; z: number; nx: number; nz: number; box: Box }[] = [];
const d = new Vector3(), ray = new Vector3(), side = new Vector3(), up = new Vector3();
/** Onde passa a linha da mira: um pouco acima e à direita do bicho. A câmera usa os mesmos números. */
export const EYE = { up: 1.3, side: 1.15 };

function clear(p: Player, city: City, x: number, y: number, z: number) {
  const len = d.set(x - p.pos.x, y - p.pos.y, z - p.pos.z).length();
  if (len > MOVE.reach || len < 3) return false;
  d.divideScalar(len);
  return !raycast(city, p.pos.x, p.pos.y, p.pos.z, d.x, d.y, d.z, len - 0.15);
}

// Primeiro o centro da mira, depois uma folga em volta: olhar para o prédio já basta.
const CONE: [number, number][] = [[0, 0]];
for (const r of [0.035, 0.075, 0.12]) for (let i = 0; i < 8; i++) CONE.push([Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r]);

const eu = new Vector3(), q0 = new Vector3(), n0 = new Vector3();
/** Olhou para um vagão, para o guindaste ou para a curva do trilho. A mesma regra do prédio: de cima, vale a beirada virada para o bicho. */
function naTorta(p: Player, city: City, t: Peca, box: Box, x: number, y: number, z: number, h: { nx: number; ny: number; nz: number }): Anchor | null {
  if (t.id >= 0 && !p.pegaMovel) return null;
  // Argola ou peça inclinada: gruda onde olhou, de qualquer lado.
  if (t.rola || h.ny * h.ny > 1e-6 && h.ny * h.ny < 1 - 1e-6 || t.aros.some((a) => a.box === box)) { const point = new Vector3(x, y, z), normal = new Vector3(h.nx, h.ny, h.nz); return clear(p, city, x + h.nx * 0.05, y + h.ny * 0.05, z + h.nz * 0.05) ? { point, normal, box, peca: t, aimed: true } : null; }
  dentro(t.g, p.pos, eu); dentro(t.g, q0.set(x, y, z)); dentroN(t.g, n0.set(h.nx, 0, h.nz));
  if (h.ny !== 0) {
    const cx = Math.max(box.x0, Math.min(box.x1, eu.x)), cz = Math.max(box.z0, Math.min(box.z1, eu.z)); if (cx === eu.x && cz === eu.z) return null; q0.set(cx, h.ny > 0 ? box.y1 - 0.3 : box.y0 + 0.3, cz); if (cx === eu.x) n0.set(0, 0, Math.sign(eu.z - cz)); else n0.set(Math.sign(eu.x - cx), 0, 0);
  }
  const point = fora(t.g, q0, new Vector3()), normal = foraN(t.g, n0, new Vector3()); return clear(p, city, point.x + normal.x * 0.05, point.y, point.z + normal.z * 0.05) ? { point, normal, box, peca: t, aimed: true } : null;
}
/** O que a pessoa está olhando, se estiver ao alcance. */
function lookedAnchor(p: Player, input: Input, city: City): Anchor | null {
  const cp = Math.cos(input.pitch), sy = Math.sin(input.yaw), cy = Math.cos(input.yaw), travel = Math.hypot(p.vel.x, p.vel.z);
  // Olhar para trás serve para mirar em alguém. Só vira teia se também mandar ir para lá.
  if (travel > 5 && (-sy * p.vel.x - cy * p.vel.z) / travel < -0.2 && input.z <= 0) return null;
  side.set(cy, 0, -sy); up.set(sy * Math.sin(input.pitch), cp, cy * Math.sin(input.pitch));
  const ox = p.pos.x + side.x * EYE.side, oy = p.pos.y + EYE.up, oz = p.pos.z + side.z * EYE.side;
  for (const [a, b] of CONE) {
    ray.set(-sy * cp, Math.sin(input.pitch), -cy * cp).addScaledVector(side, a).addScaledVector(up, b).normalize();
    const h = raycast(city, ox, oy, oz, ray.x, ray.y, ray.z, MOVE.reach);
    if (!h?.box) continue; if (h.peca) { const a = naTorta(p, city, h.peca, h.box, ox + ray.x * h.t, oy + ray.y * h.t, oz + ray.z * h.t, h); if (a) return a; continue; }
    const box = h.box; let x = ox + ray.x * h.t, y = oy + ray.y * h.t, z = oz + ray.z * h.t, nx = h.nx, nz = h.nz;
    if (h.ny !== 0) {
      // Olhou para o telhado: usa a beirada virada para o bicho.
      x = Math.max(box.x0, Math.min(box.x1, p.pos.x)); z = Math.max(box.z0, Math.min(box.z1, p.pos.z)); y = h.ny > 0 ? box.y1 - 0.3 : box.y0 + 0.3; // ou para o teto de um vão, por baixo
      if (x === p.pos.x && z === p.pos.z) continue;
      nx = x === p.pos.x ? 0 : Math.sign(p.pos.x - x); nz = nx ? 0 : Math.sign(p.pos.z - z);
    }
    // Baixo demais não balança: sobe o ponto no mesmo prédio, na mesma coluna que a pessoa olhou.
    const wanted = Math.min(box.y1 - 0.3, Math.max(y, p.pos.y + Math.min(14, h.t * 0.45), 12));
    for (const q of [wanted, y]) if (q >= 7 && clear(p, city, x + nx * 0.05, q, z + nz * 0.05)) return { point: new Vector3(x, q, z), normal: new Vector3(nx, 0, nz), box, aimed: true };
  }
  return null;
}

/** Vale o prédio que a pessoa olha. Se não der, escolhe sozinho o melhor ponto para grudar: perto, à frente e acima. */
export function findAnchor(p: Player, input: Input, city: City): Anchor | null {
  const looked = lookedAnchor(p, input, city);
  if (looked) return looked;
  const dir = hookDirection(p, input), { x, y, z } = p.pos, far = MOVE.reach;
  list.length = 0;
  const tryPoint = (qx: number, qy: number, qz: number, nx: number, nz: number, box: Box) => {
    const ax = qx - x, ay = qy - y, az = qz - z, flat = Math.hypot(ax, az), dist = Math.hypot(flat, ay);
    if (dist < 8 || dist > far || ay < -6 || qy < 9) return;
    const fwd = flat > 0.01 ? (ax * dir.x + az * dir.z) / flat : 1;
    if (fwd < 0.2) return;
    let score = fwd * 1.8 - Math.abs(ay / dist - 0.68) * 3 - Math.abs(dist - 25) / 22;
    if (nx * dir.x + nz * dir.z < -0.6) score -= 1.3; // parede de frente: bateria nela
    list.push({ score, x: qx, y: qy, z: qz, nx, nz, box });
  };
  const faces = (b: Box) => {
    for (const a of AHEAD) {
      const fx = Math.max(b.x0 + 0.6, Math.min(b.x1 - 0.6, x + dir.x * a)), fz = Math.max(b.z0 + 0.6, Math.min(b.z1 - 0.6, z + dir.z * a));
      for (const u of UP) {
        const qy = Math.max(b.y0 + 0.5, Math.min(b.y1 - 0.3, y + u));
        if (x > b.x1) tryPoint(b.x1, qy, fz, 1, 0, b); else if (x < b.x0) tryPoint(b.x0, qy, fz, -1, 0, b);
        if (z > b.z1) tryPoint(fx, qy, b.z1, 0, 1, b); else if (z < b.z0) tryPoint(fx, qy, b.z0, 0, -1, b);
      }
    }
  };
  for (const b of near(city, x, z, 62)) if (b.kind === 'predio' || b.kind === 'obra') faces(b); // sozinho, só prédio e obra. No trilho, no trem e no guindaste, só olhando para eles
  list.sort((a, b) => b.score - a.score);
  for (let i = 0; i < Math.min(list.length, 24); i++) {
    const q = list[i], len = d.set(q.x - x, q.y - y, q.z - z).length();
    d.divideScalar(len);
    if (!raycast(city, x, y, z, d.x, d.y, d.z, len - 0.15)) return { point: new Vector3(q.x, q.y, q.z), normal: new Vector3(q.nx, 0, q.nz), box: q.box, aimed: false };
  }
  return null;
}
