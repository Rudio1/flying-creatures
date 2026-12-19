import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLOCK, rng } from '../sim/city';
import { POSTE } from '../sim/luzes';
import { M, Massa, volta, type P2, type Trilho } from './massa';

// Tudo que fica no chão: calçada, pracinhas, parques, árvores, postes, bancos e carros.
// Ninguém bate em nada daqui. É só enfeite.

type V3 = [number, number, number];
const FERRO = '#2c4a52', LUZ = '#ffe6ae', CREME = '#f6e6c8';
export const FOLHAS = ['#78b552', '#94c455', '#62a85a', '#a9c24e'];
const levar = (t: Trilho[], x: number, z: number) => t.map((q) => ({ ...q, x: q.x + x, z: q.z + z }));
const disco = (m: Massa, x: number, z: number, rad: number, y: number) => m.perfil(levar(volta(rad * 2, rad * 2, rad, 9), x, z), [[0, 0], [0, y], [0, y], [-rad, y]]);

/** Tufo de folhas: uma bola amassada por ondas, para a borda não sair lisa. */
function tufo(size: number, seed: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(size, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(size); const { x, y, z } = v, gomo = Math.abs(Math.sin(x * 4.4 + seed) * Math.sin(y * 4.8 + seed * 1.7) * Math.sin(z * 4.6 + seed * 2.3));
    v.multiplyScalar(size * (0.9 + Math.sqrt(gomo * gomo + 0.01) * 0.3)); p.setXYZ(i, v.x, v.y * 0.88, v.z);
  }
  // Normal média entre a bola e o relevo: o tufo aparece e a luz continua macia.
  const out = mergeVertices(g.deleteAttribute('uv').deleteAttribute('normal')), q = out.attributes.position, bola = new THREE.Vector3(); out.computeVertexNormals(); const n = out.attributes.normal;
  for (let i = 0; i < n.count; i++) { bola.fromBufferAttribute(q, i).normalize(); v.fromBufferAttribute(n, i).addScaledVector(bola, 1.4).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return out;
}
/** Árvore com copa de tufos, clara em cima e escura embaixo. As folhas saem em `tom`, e cada árvore escolhe o verde. */
export function arvore(m: Massa, fino: boolean) {
  const r = rng(31), n = fino ? 10 : 3; m.cor('#9a6a47', M.madeira).forma(new THREE.CylinderGeometry(0.13, 0.24, 2.7, fino ? 9 : 5, 1).translate(0, 1.35, 0));
  if (fino) for (const t of [0.6, 2.7, 4.8]) m.forma(new THREE.CylinderGeometry(0.05, 0.1, 1.3, 6).translate(0, 0.6, 0).rotateZ(-0.75).rotateY(t).translate(0, 2.1, 0));
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.6, up = i / (n - 1), rad = 1.2 - up * up * 1.05, b = (0.98 - up * 0.2 + r() * 0.18) * (fino ? 1 : 1.45), meio = (0.74 + up * 0.3) * (i % 3 ? 1 : 1.1);
    m.cor('tom', M.folha).forma(tufo(b, r() * 9, fino ? 3 : 1).translate(Math.cos(a) * rad, 2.95 + up * 1.75, Math.sin(a) * rad), (t) => meio * (0.72 + 0.42 * t));
  }
}
export function canteiro(m: Massa) { m.cor('#d8b183', M.lajota).perfil(volta(1.2, 1.2, 0.3, 2), [[0, 0.02], [0, 0.3], [-0.05, 0.36], [-0.14, 0.36], [-0.18, 0.28]]); m.cor('#7a5238', M.folha).piso(0.86, 0.86, 0.29); }
export function poste(m: Massa, fino: boolean) {
  const eixo = (pts: P2[]) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), fino ? 10 : 4), bola = (x: number, y: number, r: number) => m.cor(LUZ, M.luz).forma(new THREE.SphereGeometry(r, fino ? 12 : 5, fino ? 8 : 4).translate(x, y, 0));
  m.cor(FERRO, M.metal).forma(eixo(fino ? [[0.3, 0], [0.3, 0.12], [0.2, 0.2], [0.17, 0.55], [0.1, 0.7], [0.07, 1], [0.06, 4.6], [0.12, 4.7], [0.12, 4.8], [0.05, 4.9], [0.05, 5.2]] : [[0.25, 0], [0.08, 0.8], [0.07, 5.2]]));
  if (fino) m.forma(new THREE.ConeGeometry(0.22, 0.2, 10).translate(0, 5.74, 0)); bola(0, 5.4, 0.28);
  for (const s of [-1, 1]) { if (fino) m.cor(FERRO, M.metal).forma(new THREE.TorusGeometry(0.3, 0.035, 5, 8, Math.PI).translate(s * 0.3, 4.85, 0)).forma(new THREE.ConeGeometry(0.2, 0.16, 10).translate(s * 0.6, 4.9, 0)); bola(s * 0.6, 4.62, 0.23); }
}
export function banco(m: Massa) {
  const tabua = (h: number, d: number, b: number, c: number, rx = 0) => m.forma(new RoundedBoxGeometry(1.9, h, d, 1, 0.028).rotateX(rx).translate(0, b, c));
  m.cor('#e09a5a'); for (const q of [-0.17, 0, 0.17]) tabua(0.07, 0.15, 0.5, q); for (const q of [0.72, 0.9]) tabua(0.14, 0.06, q, -0.26 - (q - 0.72) * 0.25, -0.2);
  m.cor(FERRO, M.metal); for (const q of [-0.7, 0.7]) m.forma(new THREE.TorusGeometry(0.24, 0.035, 5, 8, Math.PI).rotateY(Math.PI / 2).translate(q, 0.22, 0)).forma(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 5).rotateX(-0.2).translate(q, 0.72, -0.25));
}
/** Mesinha com guarda-sol listrado e dois banquinhos. A cor do guarda-sol sai em `destaque`. */
export function mesa(m: Massa) {
  const c = (r0: number, r1: number, h: number, a: number, y: number, b: number) => new THREE.CylinderGeometry(r0, r1, h, 12).translate(a, y, b), p = (t: number, r: number, y: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r];
  m.cor('#fff6e6').forma(c(0.5, 0.46, 0.07, 0, 0.76, 0)).cor(FERRO, M.metal).forma(c(0.04, 0.04, 2.5, 0, 1.25, 0)).forma(c(0.26, 0.3, 0.06, 0, 0.05, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2, k = (a + b) / 2; m.cor(i % 2 ? '#fff4df' : 'destaque');
    for (const [r0, y0, r1, y1] of [[0.02, 2.62, 0.8, 2.36], [0.8, 2.36, 1.3, 2.02]]) {
      m.quad([p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1)], [Math.cos(k) * 0.4, 0.9, Math.sin(k) * 0.4]);
      m.quad([p(a, r0, y0 - 0.02), p(b, r0, y0 - 0.02), p(b, r1, y1 - 0.02), p(a, r1, y1 - 0.02)], [0, -1, 0], [0.5, 0.5, 0.65, 0.65]);
    }
    m.quad([p(a, 1.3, 2.02), p(b, 1.3, 2.02), p(b, 1.31, 1.88), p(a, 1.31, 1.88)], [Math.cos(k), 0, Math.sin(k)]);
  }
  for (const t of [0.6, 3.7]) { const a = Math.cos(t) * 0.95, b = Math.sin(t) * 0.95; m.cor('destaque').forma(c(0.24, 0.22, 0.08, a, 0.48, b)).cor(FERRO, M.metal).forma(c(0.035, 0.05, 0.46, a, 0.23, b)).forma(c(0.17, 0.19, 0.04, a, 0.03, b)); }
}
/** Carrinho de cantos redondos. A lataria sai em `tom`. */
export function carro(m: Massa) {
  const bloco = (w: number, h: number, d: number, r: number, y: number, z: number) => m.forma(new RoundedBoxGeometry(w, h, d, 1, r).translate(0, y, z), (t) => 0.8 + 0.25 * t);
  m.cor('tom', M.metal); bloco(1.95, 0.72, 4.3, 0.3, 0.72, 0); m.cor('#31465a', M.metal); bloco(1.66, 0.62, 2.3, 0.22, 1.28, -0.2); m.cor('tom', M.metal); bloco(1.62, 0.16, 1.95, 0.07, 1.6, -0.2);
  for (const s of [-1, 1]) { for (const z of [-1.3, 1.3]) { m.cor('#2b2b30').forma(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10).rotateZ(Math.PI / 2).translate(s * 0.86, 0.38, z)); m.cor('#e8e2d6', M.metal).forma(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 6).rotateZ(Math.PI / 2).translate(s * 0.87, 0.38, z)); }
    m.cor(LUZ, M.luz).forma(new THREE.SphereGeometry(0.16, 6, 4).scale(1, 1, 0.5).translate(s * 0.62, 0.8, 2.12)); m.cor('#e2574c', M.luz).forma(new THREE.SphereGeometry(0.11, 6, 4).scale(1.4, 1, 0.5).translate(s * 0.68, 0.8, -2.13)); }
  m.cor('#f1ead9', M.metal); for (const z of [-2.12, 2.12]) m.forma(new RoundedBoxGeometry(1.8, 0.17, 0.2, 1, 0.06).translate(0, 0.46, z));
}

const base = (m: Massa, x: number, z: number, d = 3.2) => m.cor('#e9dcc6', M.pedra).perfil(levar(volta(d, d, d / 2 - 0.02, 6), x, z), [[0.1, 0], [0.1, 0.1], [0, 0.16], [0, 0.16], [0, 0.42], [-0.06, 0.5], [-0.06, 0.5], [-d / 2 + 0.05, 0.5]]);
/** Uma escultura para cada bicho. */
const ESCULTURAS: ((m: Massa, x: number, z: number) => void)[] = [
  function novelo(m, x, z) {
    base(m, x, z); const R = 1.35, y = 0.45 + R, r = rng(9), dir = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1);
    m.cor('#d63f5c').forma(new THREE.SphereGeometry(R * 0.96, 24, 16).translate(x, y, z), (t) => 0.5 + 0.35 * t);
    for (let k = 0; k < 9; k++) {
      dir.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); q.setFromUnitVectors(up, dir); m.cor(['#ef5673', '#f77a8c', '#e04965'][k % 3]);
      for (let i = -3; i <= 3; i++) { const h = i * 0.135; m.forma(new THREE.TorusGeometry(Math.sqrt(R * R - h * h) - 0.02 + (k % 3) * 0.012, 0.066, 4, 30).translate(0, 0, h).applyQuaternion(q).translate(x, y, z), (t) => 0.62 + 0.5 * t); }
    }
    const fio = new THREE.CatmullRomCurve3(([[0.9, 1.2, 1], [1.5, 0.62, 1.25], [1.9, 0.1, 1.5], [2.7, 0.07, 1], [3.3, 0.07, 1.9], [2.6, 0.07, 2.7], [3.5, 0.07, 3.3]] as V3[]).map(([a, b, c]) => new THREE.Vector3(x + a, b, z + c)));
    m.cor('#ef5673').forma(new THREE.TubeGeometry(fio, 40, 0.07, 6));
  },
  function osso(m, x, z) {
    base(m, x, z, 2.6); const g: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.36, 0.36, 1.9, 18)]; for (const s of [-1, 1]) for (const t of [-1, 1]) g.push(new THREE.SphereGeometry(0.5, 18, 12).translate(t * 0.36, s * 1.1, 0));
    m.cor('#fff3dc'); for (const k of g) m.forma(k.rotateZ(0.42).translate(x, 2.1, z), (t) => 0.82 + 0.2 * t);
  },
  function fonte(m, x, z) {
    const taca = (pts: P2[], seg = 22) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg).translate(x, 0, z);
    m.cor('#e9dcc6', M.pedra).perfil(levar(volta(5, 5, 2.48, 8), x, z), [[0.08, 0], [0.08, 0.1], [0, 0.16], [0, 0.5], [0.06, 0.56], [0.06, 0.66], [-0.3, 0.66], [-0.34, 0.6], [-0.34, 0.3]]); m.cor('#63bcd4', M.painel); disco(m, x, z, 2.2, 0.46);
    m.cor('#f1e6d0', M.reboco).forma(taca([[0.45, 0.4], [0.3, 0.7], [0.24, 1.2], [0.4, 1.45], [1.15, 1.75], [1.2, 1.86], [1.08, 1.86]])); m.cor('#63bcd4', M.painel).forma(new THREE.CylinderGeometry(1.08, 1.08, 0.02, 22).translate(x, 1.8, z));
    // Sapinho sentado em cima.
    m.cor('#86c65a').forma(new THREE.SphereGeometry(0.46, 16, 12).scale(1.1, 0.85, 1).translate(x, 2.14, z), (t) => 0.75 + 0.3 * t).forma(new THREE.SphereGeometry(0.38, 16, 12).scale(1.15, 0.78, 1).translate(x, 2.62, z + 0.12));
    for (const s of [-1, 1]) { m.cor('#86c65a').forma(new THREE.SphereGeometry(0.16, 12, 8).translate(x + s * 0.23, 2.9, z + 0.14)).forma(new THREE.SphereGeometry(0.24, 12, 8).scale(1, 0.7, 1.4).translate(x + s * 0.44, 1.98, z + 0.15)); m.cor('#fffaf0').forma(new THREE.SphereGeometry(0.11, 10, 8).translate(x + s * 0.24, 2.93, z + 0.23)); m.cor('#20262c').forma(new THREE.SphereGeometry(0.06, 8, 6).translate(x + s * 0.245, 2.94, z + 0.31)); }
  },
  function queijo(m, x, z) {
    base(m, x, z, 3); const R = 2.1, H = 1.3, y0 = 0.5, a0 = 0.55, n = 10, at = (t: number, r: number, y: number): V3 => [x - 0.9 + Math.sin(t) * r, y, z + (Math.cos(t) - 0.5) * r], A = (i: number) => -a0 + (2 * a0 * i) / n, c = at(0, 0, 0);
    m.cor('#ffcf4d', M.reboco);
    for (let i = 0; i < n; i++) { const p = at(A(i), R, y0), q = at(A(i + 1), R, y0), k = (A(i) + A(i + 1)) / 2; m.tri([[c[0], y0 + H, c[2]], [p[0], y0 + H, p[2]], [q[0], y0 + H, q[2]]], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]); m.cor('#f2a93b').quad([p, q, [q[0], y0 + H, q[2]], [p[0], y0 + H, p[2]]], [Math.sin(k), 0, Math.cos(k)], [0.75, 0.75, 1, 1]); m.cor('#ffcf4d', M.reboco); }
    for (const s of [-1, 1]) {
      const p = at(s * a0, R, y0), N: V3 = [s * Math.cos(a0), 0, -Math.sin(a0)]; m.cor('#ffdb70', M.reboco).quad([[c[0], y0, c[2]], p, [p[0], y0 + H, p[2]], [c[0], y0 + H, c[2]]], N, [0.75, 0.75, 1, 1]); m.cor('#d99a2c');
      for (const [f, h, r] of [[0.35, 0.4, 0.17], [0.62, 0.85, 0.24], [0.84, 0.35, 0.2]]) m.forma(new THREE.SphereGeometry(r, 12, 8).scale(1, 1, 0.16).rotateY(Math.atan2(N[0], N[2])).translate(c[0] + (p[0] - c[0]) * f, y0 + h, c[2] + (p[2] - c[2]) * f));
    }
  },
];

/** Onde colocar cada peça repetida: nome, posição, giro, tamanho e cor. */
export type Poe = (peca: 'arvore' | 'canteiro' | 'poste' | 'banco' | 'mesa', x: number, z: number, turn: number, size: number, cor: string) => void;
const SOL = ['#f0785f', '#4fa3c4', '#f2b23e', '#6db07a'];

/** Calçada de uma quadra. O que vai em `alto` faz sombra; `livres` são os cantos sem prédio, que viram pracinha. */
export function calcada(m: Massa, alto: Massa, livres: [number, number][], tema: number, r: () => number, poe: Poe) {
  const e = POSTE, W = BLOCK - 0.4;
  m.cor('#e6d6bd', M.pedra).piso(W, W, 0.03).cor('#f4ead6', M.reboco).perfil(volta(W, W, 1.2, 3), [[0.2, 0], [0.2, 0.03], [0.14, 0.05], [0, 0.05], [0, 0.03]]);
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) poe('poste', x, z, x * z > 0 ? Math.PI / 4 : -Math.PI / 4, 1, LUZ);
  for (const a of [-18, -6.5, 0, 6.5, 18]) for (const [x, z] of [[a, e], [a, -e], [e, a], [-e, a]]) {
    if (Math.abs(a) !== 6.5 && r() < 0.62) { poe('canteiro', x, z, 0, 1, CREME); poe('arvore', x, z, r() * 6.28, 0.82 + r() * 0.22, FOLHAS[Math.floor(r() * 4)]); }
    else if (Math.abs(a) === 6.5 && r() < 0.4) poe('banco', x, z, Math.abs(x) === e ? (x > 0 ? Math.PI / 2 : -Math.PI / 2) : z > 0 ? 0 : Math.PI, 1, CREME);
  }
  livres.forEach(([sx, sz], k) => {
    const x = sx * 12, z = sz * 12; for (const [rad, cor, y] of [[7.4, '#d98f6a', 0.045], [5.6, '#f1dfc0', 0.055], [3.4, '#d98f6a', 0.065]] as const) { m.cor(cor, M.lajota); disco(m, x, z, rad, y); }
    ESCULTURAS[(tema + k) % ESCULTURAS.length](alto, x, z);
    for (const [i, a] of [0.5, 2.4, 4.4].entries()) poe('mesa', x + Math.cos(a) * 5.6, z + Math.sin(a) * 5.6, a, 1, SOL[(i + tema) % 4]); for (const a of [1.2, 3.9]) poe('poste', x + Math.cos(a) * 7.2, z + Math.sin(a) * 7.2, a, 1, LUZ);
    for (const a of [1.45, 3.4, 5.5]) poe('banco', x + Math.cos(a) * 4.9, z + Math.sin(a) * 4.9, Math.PI * 1.5 - a, 1, CREME);
  });
}
/** Parque: gramado, caminho em cruz, chafariz e muita árvore. */
export function parque(m: Massa, alto: Massa, tema: number, r: () => number, poe: Poe) {
  const e = POSTE, W = BLOCK - 0.4; m.cor('#e6d6bd', M.pedra).piso(W, W, 0.03); m.cor('#f4ead6', M.reboco).perfil(volta(W, W, 1.2, 3), [[0.2, 0], [0.2, 0.03], [0.14, 0.05], [0, 0.05], [0, 0.03]]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.cor('#f4ead6', M.reboco).perfil(levar(volta(17.4, 17.4, 2.5, 4), sx * 11, sz * 11), [[0.16, 0], [0.16, 0.14], [0.08, 0.18], [0, 0.18], [0, 0.1]]); m.cor('#8fc45c', M.grama).perfil(levar(volta(17.4, 17.4, 2.5, 4), sx * 11, sz * 11), [[0, 0.12], [-2.5, 0.14]]); m.piso(12.4, 17.4, 0.14, sx * 11, sz * 11).piso(17.4, 12.4, 0.142, sx * 11, sz * 11); }
  for (const [rad, cor, y] of [[8.4, '#d98f6a', 0.2], [6.2, '#f1dfc0', 0.21]] as const) { m.cor(cor, M.lajota); disco(m, 0, 0, rad, y); } ESCULTURAS[tema % 2 ? 2 : tema % ESCULTURAS.length](alto, 0, 0);
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e], [-8, 2.6], [8, -2.6], [2.6, 8], [-2.6, -8]]) poe('poste', x, z, r() * 3, 1, LUZ);
  for (let i = 0, k = 0; k < 18 && i < 200; i++) { const x = (r() - 0.5) * 38, z = (r() - 0.5) * 38; if (Math.hypot(x, z) < 10.5 || Math.min(Math.abs(x), Math.abs(z)) < 4) continue; poe('arvore', x, z, r() * 6.28, 0.95 + r() * 0.6, FOLHAS[Math.floor(r() * 4)]); k++; }
  for (const a of [0.78, 2.36, 3.93, 5.5]) poe('banco', Math.cos(a) * 7.3, Math.sin(a) * 7.3, -Math.PI / 2 - a, 1, CREME);
}
