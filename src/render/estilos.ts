import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from '../sim/city';
import { GLSL_LUZ, luz } from './luzes';
import { M, Massa, vao, volta, type Material, type P2 } from './massa';

// Os estilos de prédio. Cada estilo é um conjunto de janelas de 3 m de largura e uma cornija.
// Nada pode sair mais de uns 35 cm da parede: a física é uma caixa reta, e quem corre na parede atravessaria o resto.

export const VAO = 3, ANDAR = 3.6, TERREO = 5, CANTO = 0.75, RAIO = 0.35;
const CREME = '#f6e6c8', FERRO = '#2f3540', OURO = '#f7c04e', FOLHAS = ['#78b552', '#94c455', '#62a85a'], FLORES = ['#ff6f7d', '#ffd24a', '#fff3e2', '#c987e8'];
const painel = (h: number): P2[] => [[-VAO / 2, 0], [VAO / 2, 0], [VAO / 2, h], [-VAO / 2, h]], PAREDE = painel(ANDAR), PAREDE_LOJA = painel(TERREO);
/** Os quatro lados de um prédio: giro, largura da face e distância até o meio. */
export const lados = (w: number, d: number): [number, number, number][] => [[0, w, d / 2], [Math.PI / 2, d, w / 2], [Math.PI, w, d / 2], [-Math.PI / 2, d, w / 2]];

export type NomeEstilo = 'vila' | 'tijolo' | 'torre' | 'loft' | 'moderno';
export interface Estilo {
  material: Material; friso: string; pisos: [string, Material][];
  /** Cor da parede, das portas e venezianas, e do toldo da loja. */
  cores: [string, string, string][];
  /** Escolhe qual janela vai em cada vão. */
  janela(r: () => number, andar: number, vao: number, vaos: number): string;
  desenha: Record<string, (p: Massa) => void>;
  cornija(m: Massa, w: number, d: number, y: number): void;
  /** Peça repetida embaixo da cornija, a cada tantos metros. */
  suporte?: { passo: number; pecas: ((m: Massa) => void)[] };
}

/** Buraco com parede, profundidade, caixilho e vidro. `cruz` são as divisões do vidro. */
function janela(p: Massa, mat: Material, c: { w: number; h: number; y: number; arch?: number; cor: string; cruz: [number, number]; loja?: string }) {
  const { w, h, y, arch = 0, cor, cruz, loja } = c; p.furo = { w, h, y }; const furo = vao(w, h, y, arch), at = (g: number) => vao(w, h, y, arch, g);
  p.cor(loja ?? 'tom', mat).parede(loja ? PAREDE_LOJA : PAREDE, furo).faixa([{ p: furo, z: 0, nz: 0 }, { p: furo, z: -0.34, nz: 0, s: 0.6 }], -1);
  p.cor(cor).faixa([{ p: furo, z: -0.17, nz: 1, s: 0.95 }, { p: at(-0.07), z: -0.14, nz: 1 }, { p: at(-0.11), z: -0.17, nz: 0.3 }, { p: at(-0.11), z: -0.3, nz: 0, s: 0.7 }], -1);
  for (let i = 1; i < cruz[0]; i++) p.ripa(0.07, h - 0.1, 0.09, -w / 2 + (w * i) / cruz[0], y + h / 2, -0.28);
  for (let i = 1; i < cruz[1]; i++) p.ripa(w - 0.1, 0.07, 0.09, 0, y + (h * i) / cruz[1], -0.28);
  p.cor('#ffffff', loja ? M.vitrine : M.vidro).parede(at(-0.05), null, -0.26);
}
/** Moldura macia em volta do vão. */
function moldura(m: Massa, cor: string, c: P2[], d: P2[], out: number) {
  const meio = d.map(([x, y], i) => [(x + c[i][0]) / 2, (y + c[i][1]) / 2] as P2);
  m.cor(cor).faixa([{ p: c, z: 0, nz: 0.2, s: 0.8 }, { p: c, z: out * 0.8, nz: 0.6 }, { p: meio, z: out, nz: 1 }], 1).faixa([{ p: meio, z: out, nz: 1 }, { p: d, z: out * 0.7, nz: 0.6 }, { p: d, z: 0, nz: 0, s: 0.75 }], -1);
}
/** Jardineira com tufos e flores. */
function jardineira(m: Massa, w: number, y: number, z: number, cor: string, seed: number) {
  const r = rng(seed); m.cor(cor, M.madeira).placa(w, 0.26, 0.26, 0, y, z, 0.05);
  for (let x = -w / 2 + 0.14; x < w / 2; x += 0.21) {
    const s = 0.13 + r() * 0.06; m.cor(FOLHAS[Math.floor(r() * 3)], M.folha).forma(new THREE.SphereGeometry(s, 6, 4).scale(1.1, 0.9, 1).translate(x, y + 0.17 + r() * 0.04, z + 0.14), (t) => 0.6 + 0.5 * t);
    if (r() < 0.75) m.cor(FLORES[Math.floor(r() * 4)]).forma(new THREE.SphereGeometry(0.055, 4, 2).translate(x + (r() - 0.5) * 0.1, y + 0.31 + r() * 0.05, z + 0.2));
  }
}
/** Sacada rasa de ferro. */
function sacada(m: Massa, w: number, y: number, seed: number) {
  m.cor(CREME, M.reboco).placa(w + 0.3, 0.2, 0.36, 0, y); m.cor(FERRO, M.metal);
  for (let i = 0; i <= 10; i++) m.ripa(0.035, 0.85, 0.035, -w / 2 + (w * i) / 10, y + 0.5, 0.29);
  m.placa(w + 0.12, 0.07, 0.08, 0, y + 0.95, 0.27, 0.025).placa(w + 0.06, 0.04, 0.05, 0, y + 0.24, 0.285, 0.015); jardineira(m, w * 0.8, y + 0.26, 0.02, '#b5643c', seed);
}
/** Lona listrada com barra de ondinhas, na cor de destaque. `fino` é a versão de perto. */
export function toldo(m: Massa, w: number, y: number, out: number, fall: number, fino = true) {
  const n = Math.round(w / 0.5), s = w / n, curve = (fino ? [0, 0.35, 0.7, 1] : [0, 1]).map((t) => [0.04 + out * t, y - fall * (t * 0.55 + t * t * 0.45)] as P2), ondas = fino ? 6 : 1;
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + i * s, x1 = x0 + s, c = (x0 + x1) / 2, [z, yy] = curve[curve.length - 1]; m.cor(i % 2 ? '#fff6e6' : 'destaque');
    for (let k = 0; k + 1 < curve.length; k++) {
      const [z0, y0] = curve[k], [z1, y1] = curve[k + 1];
      m.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], [0, 0.8, 0.6]);
      m.quad([[x0, y0 - 0.02, z0], [x1, y0 - 0.02, z0], [x1, y1 - 0.02, z1], [x0, y1 - 0.02, z1]], [0, -0.8, -0.6], [0.45, 0.45, 0.6, 0.6]);
    }
    const arc = Array.from({ length: ondas + 1 }, (_, q) => { const t = (q / ondas) * Math.PI; return [c - Math.cos(t) * s / 2, yy - 0.16 - (fino ? Math.sin(t) * 0.13 : 0.08)] as P2; });
    for (const [face, dz, sh] of fino ? [[1, 0.01, 1], [-1, -0.01, 0.55]] : [[1, 0.01, 1]]) for (let q = 0; q < ondas; q++)
      m.quad([[arc[q][0], yy, z + dz], [arc[q + 1][0], yy, z + dz], [arc[q + 1][0], arc[q + 1][1], z + dz], [arc[q][0], arc[q][1], z + dz]], [0, 0, face], [sh, sh, sh * 0.92, sh * 0.92]);
  }
}
/** Folha de veneziana. */
function ripas(m: Massa, x: number, y: number, w: number, h: number, cor: string) {
  m.cor(cor).placa(w, h, 0.09, x, y, 0, 0.03); for (let i = 0; i < 6; i++) m.ripa(w - 0.14, h / 6 - 0.1, 0.035, x, y - h / 2 + (h * (i + 0.5)) / 6, 0.085);
}
/** Térreo: vitrine ou porta entre duas pilastras, com a faixa do letreiro em cima. */
function loja(p: Massa, friso: string, porta: boolean) {
  const comum = { cor: 'destaque', cruz: [2, 1] as [number, number], loja: friso };
  janela(p, M.reboco, porta ? { ...comum, w: 1.7, h: 3.25, y: 0.05 } : { ...comum, w: 2.3, h: 2.6, y: 0.75, arch: 0.35 });
  for (const x of [-1, 1]) p.cor(friso, M.reboco).placa(0.26, 3.5, 0.14, x * 1.37, 1.95).placa(0.3, 0.5, 0.2, x * 1.35, 0.25).placa(0.3, 0.24, 0.2, x * 1.35, 3.72);
  if (porta) for (const x of [-1, 1]) {
    p.cor('destaque', M.madeira).placa(0.72, 0.95, 0.1, x * 0.4, 0.6, -0.26).placa(0.46, 0.6, 0.05, x * 0.4, 0.6, -0.16); p.cor('#f2c14e', M.metal).placa(0.07, 0.5, 0.09, x * 0.1, 1.5, -0.2, 0.03);
  } else {
    p.cor('destaque', M.madeira).placa(2.3, 0.5, 0.07, 0, 0.36).placa(1, 0.28, 0.05, -0.56, 0.36, 0.06).placa(1, 0.28, 0.05, 0.56, 0.36, 0.06); p.cor(CREME).placa(2.46, 0.12, 0.2, 0, 0.7);
  }
  p.cor('destaque').placa(VAO, 0.82, 0.1, 0, 4.34, 0, 0.02);
}
const subir = (prof: P2[], y: number) => prof.map(([o, v]) => [o, y + v] as P2), trilho = (w: number, d: number) => volta(w, d, RAIO, 2);

// ---- Tijolinho ------------------------------------------------------------
const faixaAndar = (m: Massa) => m.cor(CREME, M.reboco).placa(VAO, 0.16, 0.08, 0, 0.1, 0, 0.03);
function arco(p: Massa) {
  janela(p, M.tijolo, { w: 1.5, h: 2.25, y: 0.8, arch: 0.5, cor: 'destaque', cruz: [2, 2] }); moldura(p, CREME, vao(1.5, 2.25, 0.8, 0.5, 0.2), vao(1.5, 2.25, 0.8, 0.5), 0.1); faixaAndar(p);
  p.placa(2.1, 0.18, 0.26, 0, 0.7, 0, 0.06).placa(0.3, 0.42, 0.18, 0, 3.12, 0, 0.06).placa(0.2, 0.24, 0.16, -0.75, 0.52, 0, 0.05).placa(0.2, 0.24, 0.16, 0.75, 0.52, 0, 0.05);
}
const tijolo: Estilo = {
  material: M.tijolo, friso: CREME, pisos: [['#c98a58', M.madeira], ['#8fc45c', M.grama], ['#d8b48c', M.lajota]],
  cores: [['#e07a5c', '#3f8f7d', '#2f9a86'], ['#d98b5f', '#3d6f96', '#f0b440'], ['#c96a62', '#2f5f78', '#e8dcc0'], ['#e39a6e', '#7a4d6e', '#57a08a'], ['#b97868', '#4d8a55', '#e2574c']],
  janela: (r, andar, k, n) => (andar % 3 === 1 && (k === 1 || k === n - 2) ? 'sacada' : r() < 0.14 ? 'flor' : 'comum'),
  desenha: {
    comum: arco, flor: (p) => { arco(p); jardineira(p, 1.5, 0.82, 0.08, '#8a4b32', 5); },
    sacada: (p) => { janela(p, M.tijolo, { w: 1.5, h: 2.75, y: 0.3, arch: 0.5, cor: 'destaque', cruz: [2, 3] }); moldura(p, CREME, vao(1.5, 2.75, 0.3, 0.5, 0.2), vao(1.5, 2.75, 0.3, 0.5), 0.1); faixaAndar(p); sacada(p, 2, 0.14, 11); },
  },
  cornija: (m, w, d, y) => { m.cor(CREME, M.reboco).perfil(trilho(w, d), subir([[0, -1.9], [0.14, -1.82], [0.14, -1.55], [0.06, -1.45], [0.06, -0.75], [0.2, -0.62], [0.42, -0.4], [0.5, -0.32], [0.5, -0.32], [0.5, -0.1], [0.44, 0.06], [0.34, 0.1], [-0.3, 0.1], [-0.36, 0]], y), (_o, _v, k) => (k === 4 || k === 5 ? 0.66 : 1)); },
  suporte: { passo: 1, pecas: [(m) => m.cor(CREME, M.reboco).placa(0.26, 0.62, 0.3, 0, -0.98, 0.05, 0.07).placa(0.2, 0.22, 0.2, 0, -1.36, 0.05, 0.06)] },
};

// ---- Torre com dourado ----------------------------------------------------
function deco(p: Massa, leque: boolean) {
  janela(p, M.reboco, { w: 1.75, h: 2.35, y: 1.15, cor: 'destaque', cruz: [2, 3] });
  for (const s of [-1, 1]) p.cor('tom', M.reboco).placa(0.4, ANDAR, 0.26, s * 1.28, ANDAR / 2, 0, 0.11).placa(0.13, ANDAR, 0.12, s * 0.98, ANDAR / 2, 0, 0.05);
  p.cor('destaque').placa(1.85, 0.86, 0.07, 0, 0.56, 0, 0.04); p.cor(OURO, M.metal).placa(2.05, 0.09, 0.16, 0, 1.08, 0, 0.03);
  if (leque) for (let i = -3; i <= 3; i++) p.em(new THREE.Matrix4().makeRotationZ(-i * 0.42).setPosition(0, 0.2, 0.06), () => p.placa(0.07, 0.62, 0.05, 0, 0.36, 0, 0.02));
  else { // Patinha dourada embaixo de cada janela. Só a frente é desenhada.
    p.forma(new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI).scale(1.15, 0.85, 0.35).translate(0, 0.44, 0.07));
    for (const [x, y] of [[-0.23, 0.6], [-0.08, 0.72], [0.08, 0.72], [0.23, 0.6]]) p.forma(new THREE.SphereGeometry(0.068, 5, 4, 0, Math.PI).scale(0.85, 1.15, 0.5).translate(x, y, 0.07));
  }
}
const torre: Estilo = {
  material: M.reboco, friso: '#fbe8cc', pisos: [['#5fb0a5', M.lajota], ['#e8d3a8', M.lajota], ['#86a9c9', M.lajota]],
  cores: [['#fbe8cc', '#2f9694', '#e2574c'], ['#f08a72', '#2f6f8f', '#f0b440'], ['#f4d9c6', '#b5566a', '#4a8f8a'], ['#cfe3e2', '#4a6fa5', '#e8826a'], ['#f3dfa8', '#7d5a94', '#c25b8a']],
  janela: (_r, andar) => (andar % 6 === 5 ? 'leque' : 'comum'),
  desenha: { comum: (p) => deco(p, false), leque: (p) => deco(p, true) },
  cornija(m, w, d, y) {
    const path = trilho(w, d); m.cor('tom', M.reboco).perfil(path, subir([[0, -2.6], [0.1, -2.5], [0.1, -0.75], [0.26, -0.6], [0.26, -0.6], [0.26, -0.1], [0.2, 0.08], [0.1, 0.1], [-0.3, 0.1], [-0.36, 0]], y));
    m.cor(OURO, M.metal).perfil(path, subir([[0.08, -2.62], [0.2, -2.56], [0.2, -2.42], [0.08, -2.36]], y)).perfil(path, subir([[0.24, -0.5], [0.36, -0.44], [0.36, -0.3], [0.24, -0.24]], y));
  },
  suporte: { passo: 0.95, pecas: [(m) => m.cor(OURO, M.metal).placa(0.42, 1.45, 0.12, 0, -1.5, 0.08, 0.08), (m) => { m.cor('destaque').placa(0.42, 1.45, 0.12, 0, -1.5, 0.08, 0.08); m.cor(OURO, M.metal).placa(0.14, 0.5, 0.06, 0, -1.2, 0.19, 0.04); }] },
};

// ---- Sobrado com veneziana ------------------------------------------------
function veneziana(p: Massa) {
  janela(p, M.reboco, { w: 1.2, h: 2.05, y: 0.9, cor: '#fffaf0', cruz: [2, 3] }); moldura(p, '#fff6e6', vao(1.2, 2.05, 0.9, 0, 0.14), vao(1.2, 2.05, 0.9), 0.09); p.placa(1.62, 0.15, 0.24, 0, 0.78, 0, 0.05);
  for (const s of [-1, 1]) ripas(p, s * 1.08, 1.92, 0.56, 2.15, 'destaque');
}
const vila: Estilo = {
  material: M.reboco, friso: '#fff1d8', pisos: [['#e89a6c', M.lajota], ['#8fc45c', M.grama], ['#c98a58', M.madeira], ['#e9cfa6', M.lajota]],
  cores: [['#fac463', '#4f95b4', '#f0785f'], ['#f6a08c', '#4f8f86', '#f2c14e'], ['#a9d3c0', '#d9765c', '#e8826a'], ['#f5c9cf', '#7a72b0', '#f08a72'], ['#b9d6ea', '#e08a4e', '#f3c25a'], ['#fbe3b4', '#5f9a62', '#e2574c']],
  janela: (r) => { const t = r(); return t < 0.3 ? 'flor' : t < 0.42 ? 'lona' : 'comum'; },
  desenha: { comum: veneziana, flor: (p) => { veneziana(p); jardineira(p, 1.4, 0.72, 0.08, '#fff1d8', 23); }, lona: (p) => { veneziana(p); toldo(p, 1.75, 3.3, 0.33, 0.5); } },
  cornija(m, w, d, y) {
    const path = trilho(w, d); m.cor('#fff1d8', M.reboco).perfil(path, subir([[0, -1.75], [0.12, -1.65], [0.12, -1.4], [0.32, -1.16], [0.36, -1.1]], y));
    m.cor('#d9653f', M.telha).perfil(path, subir([[0.2, -1.12], [0.52, -1.08], [0.52, -1.08], [0.54, -0.96], [0.4, -0.62], [0.2, -0.2], [0.06, 0.06]], y), (_o, _v, k) => (k === 0 ? 0.5 : 1));
    m.cor('#e98157').perfil(path, subir([[0.08, -0.02], [0.1, 0.08], [0, 0.14], [-0.2, 0.1], [-0.26, 0]], y));
  },
};

// ---- Galpão virado em ateliê ----------------------------------------------
function janelao(p: Massa) {
  janela(p, M.tijolo, { w: 2.1, h: 2.6, y: 0.62, cor: 'destaque', cruz: [4, 4] }); for (const s of [-1, 1]) p.cor('tom', M.tijolo).placa(0.36, ANDAR, 0.16, s * 1.32, ANDAR / 2, 0, 0.05);
  p.cor('#e2dccf', M.reboco).placa(2.3, 0.2, 0.22, 0, 0.5, 0, 0.05).placa(2.3, 0.26, 0.12, 0, 3.36, 0, 0.04);
}
const loft: Estilo = {
  material: M.tijolo, friso: '#e2dccf', pisos: [['#b9b3a6', M.pedra], ['#8fc45c', M.grama], ['#a8785a', M.madeira]],
  cores: [['#efe3d2', '#3c4a57', '#e2574c'], ['#7fa3a0', '#33424d', '#f2b23e'], ['#c97f5f', '#2f3b46', '#3f8f9d'], ['#9fb0c4', '#3a4152', '#e8826a'], ['#e6b98a', '#4a4038', '#4f9a6a']],
  janela: (r, andar) => (andar === 0 ? 'comum' : r() < 0.12 ? 'lona' : r() < 0.12 ? 'flor' : 'comum'),
  desenha: { comum: janelao, lona: (p) => { janelao(p); toldo(p, 2.2, 3.3, 0.33, 0.55); }, flor: (p) => { janelao(p); jardineira(p, 2, 0.66, 0.06, '#8a5a3c', 41); } },
  cornija(m, w, d, y) { m.cor('tom', M.tijolo).perfil(trilho(w, d), subir([[0, -1.6], [0.1, -1.5], [0.1, -1.2], [0.2, -1.1], [0.2, -0.3]], y)); m.cor('#e2dccf', M.reboco).perfil(trilho(w, d), subir([[0.18, -0.32], [0.34, -0.28], [0.36, -0.2], [0.36, 0.02], [0.3, 0.1], [-0.3, 0.1], [-0.36, 0]], y)); },
  suporte: { passo: 0.8, pecas: [(m) => m.cor('#e2dccf', M.reboco).placa(0.34, 0.3, 0.12, 0, -0.72, 0.18, 0.04)] },
};

// ---- Moderno de praia -----------------------------------------------------
function fitas(p: Massa) { p.cor('#fffaf0').placa(VAO, 0.2, 0.3, 0, 0.82, 0, 0.09).placa(VAO, 0.16, 0.34, 0, 3.1, 0, 0.07); p.cor('destaque').placa(VAO, 0.1, 0.1, 0, 0.36, 0, 0.04); }
const moderno: Estilo = {
  material: M.reboco, friso: '#fffaf0', pisos: [['#f0dcc0', M.lajota], ['#7cc4cc', M.lajota], ['#e7a08c', M.lajota], ['#c98a58', M.madeira]],
  cores: [['#f7b5a7', '#2f9aa0', '#f2b23e'], ['#a8dccf', '#ef7f63', '#ef7f63'], ['#fff0d6', '#4a8fc0', '#f0785f'], ['#c9bfe8', '#f0a04b', '#6fb7c9'], ['#a9d4ee', '#e8657a', '#f7c04e'], ['#fbd88a', '#3f9c8c', '#e8657a']],
  janela: (r, andar, k, n) => (andar % 2 === 1 && k === Math.floor(n / 2) ? 'sacada' : r() < 0.08 ? 'sacada' : 'comum'),
  desenha: {
    comum: (p) => { janela(p, M.reboco, { w: 2.5, h: 1.95, y: 0.98, cor: '#fffaf0', cruz: [3, 1] }); fitas(p); },
    sacada: (p) => {
      janela(p, M.reboco, { w: 2.2, h: 2.7, y: 0.24, cor: '#fffaf0', cruz: [2, 1] }); p.cor('#fffaf0').placa(VAO, 0.16, 0.34, 0, 3.1, 0, 0.07).placa(2.7, 0.18, 0.36, 0, 0.14, 0, 0.07); p.cor('destaque').forma(new RoundedBoxGeometry(2.5, 0.66, 0.1, 2, 0.04).translate(0, 0.62, 0.29)); p.cor(FERRO, M.metal).placa(2.6, 0.07, 0.1, 0, 1.06, 0.25, 0.03);
    },
  },
  cornija(m, w, d, y) { const path = trilho(w, d); m.cor('#fffaf0', M.reboco).perfil(path, subir([[0, -1.5], [0.2, -1.42], [0.26, -1.3], [0.2, -1.18], [0, -1.1]], y)).perfil(path, subir([[0, -0.75], [0.3, -0.68], [0.4, -0.5], [0.4, -0.12], [0.3, 0.06], [0.1, 0.1], [-0.3, 0.1], [-0.36, 0]], y)); m.cor('destaque').perfil(path, subir([[0.02, -1.08], [0.06, -1], [0.06, -0.84], [0.02, -0.76]], y)); },
};

export const ESTILOS: Record<NomeEstilo, Estilo> = { vila, tijolo, torre, loft, moderno };
for (const e of Object.values(ESTILOS)) { e.desenha.vitrine = (p) => loja(p, e.friso, false); e.desenha.porta = (p) => loja(p, e.friso, true); }

export const LOJAS = ['SEBO DO RATO', 'CAFÉ BIGODE', 'OSSO & CIA', 'PADARIA MIOLO', 'BREJO BAR', 'LÃ & LINHA', 'PEIXARIA DO SAPO', 'PULGA ZERO', 'QUEIJARIA FURO', 'BARBEARIA PELO', 'CINE FOCINHO', 'HOTEL SETE VIDAS', 'MERCADO PATA', 'FLORA & FAUNA', 'PIZZARIA RONRON', 'OFICINA DO REX', 'LIVRARIA MIAU', 'ACADEMIA COICE'];
/** Todos os letreiros numa textura só, um por linha. */
export function letreiros() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 96 * LOJAS.length; const g = c.getContext('2d')!; g.fillStyle = '#ffedc4'; g.font = '800 74px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '7px';
  LOJAS.forEach((t, i) => g.fillText(t, 512, 96 * i + 54)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, roughness: 0.6, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, luz); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL_LUZ} attribute float aLuz; flat varying float vAceso;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvAceso = luzDe(int(aLuz + .5)) * energia(position.xz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vAceso;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vAceso;');
  }; return mat;
}
