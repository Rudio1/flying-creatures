import * as THREE from 'three';
import { rng, TORRE, type Box, type City } from '../sim/city';
import { giro, GUINDASTE, OBRA } from '../sim/moveis';
import { TREM } from '../sim/trilho';
import { anel, barra, bloco, bola, brilhos, cano, chapa, mangueira, pata, pintura, roda, type V3 } from './formas';
import { M, Massa, tintaViva, volta, type P2 } from './massa';

// O prédio em obra e o guindaste que gira em cima dele. As medidas são as de `OBRA`, `TORRE` e `GUINDASTE`, as mesmas em que os bichos batem.
// O que passa delas é fino (ferragem, cabos) ou baixo e encostado numa coluna (tijolo, saco de cimento, cone).

const CONCRETO = '#d2c5b1', CLARO = '#e6dac6', AMARELO = '#f2b51f', PRETO = '#2b2a33', FERRO = '#39424f', CORAL = '#e2574c', MADEIRA = '#c08a58', FERRUGEM = '#a8573a', OURO = '#f2bf55', VERMELHA = '#ff4a3d', LUZ = '#ffe6ae';
const listra = (m: Massa, x: number, z: number, w: number, d: number, y0: number, y1: number) => { const n = 5, h = (y1 - y0) / n; for (let i = 0; i < n; i++) m.cor(i % 2 ? PRETO : AMARELO).perfil(volta(w, d, 0.08, 1).map((t) => ({ ...t, x: t.x + x, z: t.z + z })), [[0.02, y0 + i * h], [0.02, y0 + (i + 1) * h]]); };
const planta = (w: number, d: number, r: number, x = 0, z = 0, n = 2) => volta(w, d, r, n).map((t) => ({ ...t, x: t.x + x, z: t.z + z }));

/** Faixa de perigo amarela e preta, deitada numa linha. */
function perigo(m: Massa, a: [number, number], b: [number, number], y: number, w = 0.45) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.9), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, s = l / n, px = -dz * w / 2, pz = dx * w / 2; for (let i = 0; i < n; i++) { const at = (u: number, v: number): V3 => [a[0] + dx * u * s + px * v, y, a[1] + dz * u * s + pz * v]; m.cor(i % 2 ? PRETO : AMARELO).quad([at(i + 0.2, -1), at(i + 1.2 > n ? n : i + 1.2, -1), at(i + 1 > n ? n : i + 0.8, 1), at(Math.max(0, i - 0.2), 1)], [0, 1, 0]); } }
function cone(m: Massa, x: number, y: number, z: number, s = 1) { m.cor(CORAL); bloco(m, x - 0.28 * s, x + 0.28 * s, y, y + 0.06 * s, z - 0.28 * s, z + 0.28 * s); const p: P2[] = [[0.2, 0.06], [0.14, 0.3], [0.14, 0.3], [0.095, 0.48], [0.095, 0.48], [0.04, 0.74], [0, 0.76]]; for (const [i, j, c] of [[0, 2, CORAL], [2, 4, '#fff6e6'], [4, 7, CORAL]] as const) m.cor(c).forma(new THREE.LatheGeometry(p.slice(i, j).map(([a, b]) => new THREE.Vector2(a * s, b * s)), 12).translate(x, y, z)); }
/** Pilha de tijolos num estrado. */
function tijolos(m: Massa, x: number, y: number, z: number, r: () => number, alto = 5) { m.cor(MADEIRA, M.madeira); for (const k of [-0.5, 0, 0.5]) bloco(m, x - 0.7, x + 0.7, y, y + 0.1, z + k - 0.09, z + k + 0.09); bloco(m, x - 0.7, x + 0.7, y + 0.1, y + 0.15, z - 0.62, z + 0.62); for (let k = 0; k < alto; k++) { const n = k === alto - 1 ? 2 : 4; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { m.cor(['#cf6f4f', '#c4624a', '#dd8260'][Math.floor(r() * 3)]); const u = -0.45 + i * 0.3, v = -0.28 + j * 0.56; bloco(m, x + u - 0.135, x + u + 0.135, y + 0.15 + k * 0.17, y + 0.31 + k * 0.17, z + v - 0.26, z + v + 0.26); } } }
function sacos(m: Massa, x: number, y: number, z: number, r: () => number) { for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) { m.cor(i % 2 ? '#e9ddc8' : '#d9c8a8', M.reboco); bola(m, x - 0.55 + i * 0.55 + k * 0.27, y + 0.17 + k * 0.26, z + (r() - 0.5) * 0.12, 0.3, 0.95, 0.58, 1.35, 12); } }
function tambor(m: Massa, x: number, y: number, z: number, c: string) { m.cor(c, M.pintura); roda(m, x, y + 0.5, z, 0.36, 1, 'y', 18); for (const k of [0.05, 0.36, 0.67, 0.98]) anel(m, x, y + k, z, 0.37, 0.025, 'y', 18); m.cor(FERRO, M.metal); roda(m, x, y + 1.0, z, 0.33, 0.02, 'y', 18); }
function carrinho(m: Massa, x: number, y: number, z: number, a: number) { m.noLugar(x, y, z, a, () => { m.cor(CORAL, M.pintura); chapa(m, (u, v) => { const t = u * Math.PI * 2, r = 0.28 + v * 0.24; return [Math.cos(t) * r * 0.9, 0.32 + v * 0.36, Math.sin(t) * r * 1.3]; }, 14, 2, [0, 0.5, 0]); m.cor('#b9ab95', M.reboco); bola(m, 0, 0.66, 0, 0.46, 0.95, 0.42, 1.35); m.cor(FERRO, M.metal); for (const s of [-1, 1]) { cano(m, [s * 0.3, 0.42, 0.5], [s * 0.36, 0.62, -1.15], 0.03, 6); cano(m, [s * 0.3, 0.45, -0.45], [s * 0.32, 0, -0.55], 0.03, 6); } m.cor(PRETO); roda(m, 0, 0.2, 0.78, 0.2, 0.1, 'x', 16); m.cor(AMARELO); roda(m, 0, 0.2, 0.78, 0.1, 0.11, 'x', 10); }); }
/** Betoneira, com a patinha no tambor. */
function betoneira(m: Massa, x: number, y: number, z: number, a: number) {
  m.noLugar(x, y, z, a, () => { m.cor(FERRO, M.metal); for (const s of [-1, 1]) { barra(m, [s * 0.75, 0.05, -0.7], [s * 0.6, 1.2, 0], 0.1); barra(m, [s * 0.75, 0.05, 0.7], [s * 0.6, 1.2, 0], 0.1); barra(m, [s * 0.75, 0.1, -0.8], [s * 0.75, 0.1, 0.8], 0.1); m.cor(PRETO); roda(m, s * 0.86, 0.3, 0.55, 0.3, 0.14, 'x', 18); m.cor(AMARELO, M.pintura); roda(m, s * 0.87, 0.3, 0.55, 0.15, 0.15, 'x', 12); m.cor(FERRO, M.metal); }
    m.em(new THREE.Matrix4().makeRotationX(-0.75).setPosition(0, 1.35, 0), () => { m.cor(CORAL, M.pintura).forma(new THREE.LatheGeometry(([[0.3, -0.75], [0.62, -0.45], [0.72, -0.1], [0.72, 0.25], [0.45, 0.85], [0.38, 0.9], [0.34, 0.86], [0.3, 0.4]] as P2[]).map(([p, q]) => new THREE.Vector2(p, q)), 22)); m.cor(OURO, M.metal); anel(m, 0, 0.88, 0, 0.42, 0.045, 'y'); anel(m, 0, 0.08, 0, 0.735, 0.05, 'y', 28); m.cor('#b9ab95'); roda(m, 0, 0.5, 0, 0.36, 0.02, 'y', 16); }); m.cor(AMARELO, M.pintura); bloco(m, -0.95, -0.55, 0.75, 1.25, -0.35, 0.3); });
}
/** Ferros saindo do alto de uma coluna. */
function ferragem(m: Massa, x: number, z: number, y: number, w: number, r: () => number) { m.cor(FERRUGEM, M.metal); const n = 3; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== 1 || j !== 1) { const a = x + ((i / (n - 1)) - 0.5) * (w - 0.5), b = z + ((j / (n - 1)) - 0.5) * (w - 0.5), h = 1 + r() * 0.5; cano(m, [a, y, b], [a + (r() - 0.5) * 0.16, y + h, b + (r() - 0.5) * 0.16], 0.035, 5); } for (const h of [0.3, 0.62]) for (const s of [-1, 1]) { const k = (w - 0.5) / 2; barra(m, [x - k, y + h, z + s * k], [x + k, y + h, z + s * k], 0.035); barra(m, [x + s * k, y + h, z - k], [x + s * k, y + h, z + k], 0.035); } }
/** Coluna de concreto: marcas da fôrma, pé listrado e colarinho de madeira no alto. */
function coluna(m: Massa, x: number, z: number, w: number, y0: number, y1: number) {
  const p = planta(w, w, 0.14, x, z), H = y1 - y0; m.cor(CONCRETO, M.reboco).perfil(p, [[0, y0], [0, y1]], (_o, y) => (y === y0 ? 0.86 : 0.94)); m.cor('#b3a58f'); for (let k = 1; k < 7; k++) { const y = y0 + (H * k) / 7; m.perfil(p, [[0, y - 0.05], [0.012, y - 0.03], [0.012, y + 0.03], [0, y + 0.05]]); }
  listra(m, x, z, w, w, y0 + 0.02, y0 + 2.1); m.cor(CLARO, M.reboco).perfil(p, [[0, y0], [0.07, y0], [0.07, y0 + 0.1], [0, y0 + 0.14]]).perfil(p, [[0, y1 - 1.15], [0.12, y1 - 0.75], [0.24, y1 - 0.35], [0.24, y1]], (_o, _y, k) => (k < 2 ? 0.8 : 1)); m.cor(MADEIRA, M.madeira).perfil(p, [[0, y1 - 1.5], [0.07, y1 - 1.5], [0.07, y1 - 1.2], [0, y1 - 1.2]]);
}
/** Laje com o vão no meio: borda de concreto, vigas por baixo e o piso com juntas. */
function laje(m: Massa, b: Box, y: number, ultima: boolean, r: () => number) {
  const { grossa: g, vao, x, z } = OBRA, w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, lo = y - g, fora = planta(w, d, 0.2, cx, cz, 3), dentro = planta(vao * 2, vao * 2, 0.02, x, z, 1).map((t) => ({ ...t, nx: -t.nx, nz: -t.nz }));
  for (const p of [fora, dentro]) m.cor(CLARO, M.reboco).perfil(p, [[0, lo], [0, lo + 0.5]], () => 0.86).cor(CONCRETO, M.reboco).perfil(p, [[0, lo + 0.5], [0.05, lo + 0.54], [0.05, lo + 0.62], [0, lo + 0.66], [0, y - 0.3]]).cor(CORAL, M.pintura).perfil(p, [[0, y - 0.3], [0.05, y - 0.28], [0.05, y - 0.02], [0, y]]);
  const partes: [number, number, number, number][] = [[b.x0, b.x1, b.z0, z - vao], [b.x0, b.x1, z + vao, b.z1], [b.x0, x - vao, z - vao, z + vao], [x + vao, b.x1, z - vao, z + vao]];
  for (const [x0, x1, z0, z1] of partes) {
    m.cor(ultima ? '#cfc2ae' : '#d8ccb8', M.pedra).piso(x1 - x0 - 0.1, z1 - z0 - (x1 - x0 < w - 1 ? 0 : 0.1), y + 0.002, (x0 + x1) / 2, (z0 + z1) / 2); m.cor('#a89a86', M.reboco).quad([[x0, lo + 0.75, z0], [x1, lo + 0.75, z0], [x1, lo + 0.75, z1], [x0, lo + 0.75, z1]], [0, -1, 0], [0.86, 0.86, 0.86, 0.86]);
    // Grelha de vigas no teto do andar de baixo.
    m.cor(CONCRETO, M.reboco); const nx = Math.max(1, Math.round((x1 - x0) / 3.9)), nz = Math.max(1, Math.round((z1 - z0) / 3.9)); for (let i = 0; i <= nx; i++) { const u = x0 + 0.22 + ((x1 - x0 - 0.44) * i) / nx; bloco(m, u - 0.2, u + 0.2, lo, lo + 0.75, z0, z1, 0.62); } for (let i = 0; i <= nz; i++) { const u = z0 + 0.22 + ((z1 - z0 - 0.44) * i) / nz; bloco(m, x0, x1, lo + 0.1, lo + 0.75, u - 0.16, u + 0.16, 0.62); }
  }
  // Faixa de perigo em volta do vão e nas beiradas.
  const e = vao + 0.45; perigo(m, [x - e, z - e], [x + e, z - e], y + 0.012); perigo(m, [x + e, z + e], [x - e, z + e], y + 0.012); perigo(m, [x - e, z + e], [x - e, z - e], y + 0.012); perigo(m, [x + e, z - e], [x + e, z + e], y + 0.012);
  // Luminárias penduradas por baixo, perto do vão.
  for (const s of [-1, 1]) for (const t of [-1, 1]) { const lx = x + s * (vao + 4.6), lz = z + t * (vao + 4.6); m.cor(FERRO, M.metal); cano(m, [lx, lo, lz], [lx, lo - 1.1, lz], 0.03, 5); roda(m, lx, lo - 1.2, lz, 0.46, 0.26, 'y', 16, 0.12); m.cor(LUZ, M.luz); bola(m, lx, lo - 1.35, lz, 0.26, 1, 0.8, 1, 10); }
  // Material de obra encostado nas colunas.
  const i0 = vao + OBRA.coluna; let k = 0; for (const s of [-1, 1]) for (const t of [-1, 1]) { const px = x + s * (i0 + 0.85), pz = z + t * (i0 + 0.15), q = Math.floor(r() * 4 + k++) % 4; if (q === 0) tijolos(m, px, y, pz, r); else if (q === 1) sacos(m, px, y, pz, r); else if (q === 2) { tambor(m, px - s * 0.2, y, pz, '#2f9694'); tambor(m, px + s * 0.6, y, pz + t * 0.2, AMARELO); } else carrinho(m, px + s * 0.5, y, pz + t * 0.6, r() * 6); cone(m, x + s * (vao + 1.1), y, z - t * 2.4); }
}

const placaDaObra = () => pintura(1024, 512, (g) => {
  g.fillStyle = '#fff3dc'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#2f9694'; g.fillRect(0, 0, 1024, 150); g.save(); g.beginPath(); g.rect(0, 462, 1024, 50); g.clip(); for (let i = -1; i < 22; i++) { g.fillStyle = i % 2 ? '#2b2a33' : '#f2b51f'; g.beginPath(); g.moveTo(i * 50, 512); g.lineTo(i * 50 + 50, 512); g.lineTo(i * 50 + 90, 462); g.lineTo(i * 50 + 40, 462); g.fill(); } g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3dc'; g.font = '800 92px "Baloo 2", sans-serif'; g.fillText('TATU & FILHOS', 512, 82); g.fillStyle = '#e2574c'; g.font = '800 104px "Baloo 2", sans-serif'; g.fillText('EM OBRA', 512, 238); g.fillStyle = '#2b2a33'; g.font = '700 56px "Baloo 2", sans-serif'; g.fillText('Olhe para cima. E para os lados.', 512, 340); g.font = '600 44px "Baloo 2", sans-serif'; g.fillStyle = '#7a6a58'; g.fillText('entrega: quando der', 512, 410);
});

/** Perna ou viga de treliça, reta, do tamanho de uma caixa. */
function trelica(m: Massa, b: Box, eixo: 'x' | 'y' | 'z', cor: string, passo: number) {
  const L = eixo === 'x' ? b.x1 - b.x0 : eixo === 'y' ? b.y1 - b.y0 : b.z1 - b.z0, A = eixo === 'x' ? b.z1 - b.z0 : b.x1 - b.x0, B = eixo === 'y' ? b.z1 - b.z0 : b.y1 - b.y0, at = (u: number, a: number, c: number): V3 => (eixo === 'x' ? [b.x0 + u, b.y0 + B / 2 + c, b.z0 + A / 2 + a] : eixo === 'y' ? [b.x0 + A / 2 + a, b.y0 + u, b.z0 + B / 2 + c] : [b.x0 + A / 2 + a, b.y0 + B / 2 + c, b.z0 + u]);
  const t = 0.2, ha = A / 2 - t / 2, hb = B / 2 - t / 2, n = Math.max(2, Math.round(L / passo)), w = L / n; m.cor(cor, M.pintura); for (const i of [-1, 1]) for (const j of [-1, 1]) barra(m, at(0, i * ha, j * hb), at(L, i * ha, j * hb), t, t, true);
  for (let k = 0; k <= n; k++) { const u = Math.min(L - 0.05, Math.max(0.05, k * w)); for (const s of [-1, 1]) { barra(m, at(u, -ha, s * hb), at(u, ha, s * hb), 0.1); barra(m, at(u, s * ha, -hb), at(u, s * ha, hb), 0.1); } if (k === n) break; const o = k % 2 ? 1 : -1; for (const s of [-1, 1]) { barra(m, at(k * w, -ha * o, s * hb), at((k + 1) * w, ha * o, s * hb), 0.08); barra(m, at(k * w, s * ha, -hb * o), at((k + 1) * w, s * ha, hb * o), 0.08); } }
}
/** Pórtico em cima do vão e o mastro: a parte do guindaste que não gira. */
function torre(m: Massa, city: City) {
  const y = city.telhado, { x, z } = OBRA, { perna } = TORRE;
  for (const b of city.pecas) { if (b.kind !== 'guindaste') continue; const dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0, e = dy > dx && dy > dz ? 'y' : dx > dz ? 'x' : 'z'; trelica(m, b, e, AMARELO, e === 'y' ? 1.7 : 1.6); if (e !== 'y') m.cor('#d8a873', M.madeira).quad([[b.x0, b.y1 + 0.004, b.z0], [b.x1, b.y1 + 0.004, b.z0], [b.x1, b.y1 + 0.004, b.z1], [b.x0, b.y1 + 0.004, b.z1]], [0, 1, 0]); }
  for (const i of [-1, 1]) for (const j of [-1, 1]) { const px = x + i * perna, pz = z + j * perna; m.cor(CLARO, M.reboco).perfil(planta(2, 2, 0.1, px, pz), [[0, y], [0, y + 0.35], [-0.2, y + 0.45]]); m.cor(CLARO, M.reboco).piso(1.6, 1.6, y + 0.45, px, pz); listra(m, px, pz, 1.24, 1.24, y + 0.5, y + 2); m.cor(FERRO, M.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) roda(m, px + a * 0.78, y + 0.45, pz + b * 0.78, 0.07, 0.2, 'y', 8); }
  m.cor(FERRO, M.metal); roda(m, x, y + GUINDASTE.alto - 0.35, z, 1.35, 0.35, 'y', 28); m.cor(CORAL, M.pintura); roda(m, x, y + GUINDASTE.alto - 0.62, z, 1.2, 0.2, 'y', 28); m.cor(OURO, M.metal); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bola(m, x + Math.cos(a) * 1.28, y + GUINDASTE.alto - 0.16, z + Math.sin(a) * 1.28, 0.06, 1, 1, 1, 6); }
}

/** O que gira. A ponta do braço olha para +z, e o chão dele é a base do braço. */
function braco(m: Massa, vidro: Massa) {
  const G = GUINDASTE, b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => ({ x0, x1, y0, y1, z0, z1 }) as Box;
  trelica(m, b(-G.w, G.w, 0, G.h, 1.2, G.braco), 'z', AMARELO, 2); trelica(m, b(-1.2, 1.2, 0, 1, -G.atras, -1.2), 'z', AMARELO, 1.8); trelica(m, b(-1.2, 1.2, 0, 7, -1.2, 1.2), 'y', AMARELO, 1.75);
  // Passarela em cima do braço, de tábua, com a beirada pintada.
  for (const [w, y, z0, z1] of [[G.w, G.h, 1.2, G.braco], [1.2, 1, -G.atras, -1.2]] as const) { m.cor('#d8a873', M.madeira).quad([[-w, y + 0.004, z0], [w, y + 0.004, z0], [w, y + 0.004, z1], [-w, y + 0.004, z1]], [0, 1, 0]); for (const s of [-1, 1]) { const n = Math.round((z1 - z0) / 1.5); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n, c = z0 + ((z1 - z0) * (i + 1)) / n; m.cor(i % 2 ? CORAL : '#fff3dc', M.pintura).quad([[s * (w + 0.02), y - 0.22, a], [s * (w + 0.02), y - 0.22, c], [s * (w + 0.02), y + 0.006, c], [s * (w + 0.02), y + 0.006, a]], [s, 0, 0]); } } }
  // Tirantes, do alto da torre até o braço e o contrapeso.
  m.cor(FERRO, M.metal); for (const s of [-1, 1]) { cano(m, [s * 0.5, 6.9, 0.6], [s * 0.75, G.h, G.carga + 3], 0.055, 6); cano(m, [s * 0.5, 6.9, 0.6], [s * 0.75, G.h, 13.5], 0.055, 6); cano(m, [s * 0.5, 6.9, -0.6], [s * 1, 1, -G.atras + 1.2], 0.055, 6); }
  m.cor(CORAL, M.pintura); bloco(m, -1.25, 1.25, 6.85, 7, -1.25, 1.25); m.cor(FERRO, M.metal); cano(m, [0, 7, 0], [0, 7.7, 0], 0.05, 6); m.cor(VERMELHA, M.luz); bola(m, 0, 7.8, 0, 0.2); bola(m, 0, G.h + 0.35, G.braco - 0.4, 0.16); m.cor(FERRO, M.metal); cano(m, [0, G.h, G.braco - 0.4], [0, G.h + 0.25, G.braco - 0.4], 0.04, 6);
  // Lâmpadas por baixo do braço: de noite, ele risca o céu.
  for (let z = 5; z < G.braco; z += 5) { m.cor(FERRO, M.metal); roda(m, 0, -0.06, z, 0.2, 0.12, 'y', 10); m.cor(LUZ, M.luz); bola(m, 0, -0.14, z, 0.15, 1, 0.7, 1, 8); }
  // Contrapeso: três blocos de concreto com a patinha.
  for (let i = 0; i < 3; i++) { const z0 = -G.atras + i * 1.14; m.cor(i % 2 ? CLARO : CONCRETO, M.reboco); bloco(m, -1.5, 1.5, -2.4, 0, z0 + 0.03, z0 + 1.1); } m.noLugar(0, -1.2, -G.atras + 0.03, Math.PI, () => { m.cor(CORAL); pata(m, 0, 0, 0.012, 0.85); }); m.cor(FERRO, M.metal); for (const s of [-1, 1]) for (const z of [-G.atras + 0.6, -G.atras + 2.8]) bloco(m, s * 1.5 - 0.06, s * 1.5 + 0.06, -2.2, 0.5, z - 0.12, z + 0.12);
  // Motor do guincho, no contrabraço.
  m.cor(CORAL, M.pintura); bloco(m, -0.8, 0.8, 1, 1.9, -5.4, -3.6); m.cor(FERRO, M.metal); roda(m, 0, 1.45, -6.2, 0.45, 1.5, 'x', 20); m.cor('#8a95a5', M.metal); for (let i = -3; i <= 3; i++) anel(m, i * 0.19, 1.45, -6.2, 0.46, 0.05, 'x', 18);
  // Cabine redondinha, com o tatu de capacete.
  const [cx, cy, cz] = [2.3, -1.2, 1.7], casca = (u: number, v: number, k = 1): V3 => { const a = u * Math.PI * 2, e = 0.55, s = Math.sin(a), c = Math.cos(a), y = v * 2 - 1, r = (1 - Math.abs(y) ** 5) ** 0.3; return [cx + Math.sign(s) * Math.abs(s) ** e * 1 * k * r, cy + y * 1.3 * k, cz + Math.sign(c) * Math.abs(c) ** e * 1.3 * k * r]; };
  chapa(m, (u, v) => casca(u, v * 0.4), 28, 8, [cx, cy, cz], () => m.cor(CORAL, M.pintura)); chapa(m, (u, v) => casca(u, 0.82 + v * 0.18), 28, 5, [cx, cy, cz], () => m.cor(AMARELO, M.pintura)); chapa(vidro, (u, v) => casca(u, 0.4 + v * 0.42, 0.98), 28, 4, [cx, cy, cz]); m.cor(OURO, M.metal); for (const v of [0.4, 0.82]) mangueira(m, Array.from({ length: 33 }, (_, i) => casca((i % 32) / 32, v, 1.01)), 0.05, 64, 6); m.cor(AMARELO, M.pintura); for (const u of [0.12, 0.38, 0.62, 0.88]) mangueira(m, [0.4, 0.5, 0.6, 0.7, 0.82].map((v) => casca(u, v)), 0.055, 8, 6); barra(m, [1.15, -0.1, 1.7], [2.3, -0.02, 1.7], 0.5, 0.16);
  m.cor('#8a6f5e'); bola(m, cx, cy - 0.15, cz, 0.42, 1, 1.15, 0.9); bola(m, cx, cy + 0.42, cz + 0.12, 0.33); m.cor('#b08d76'); bola(m, cx, cy + 0.33, cz + 0.45, 0.16, 0.8, 0.8, 1.5, 10); m.cor('#e89a92'); bola(m, cx, cy + 0.34, cz + 0.68, 0.06, 1, 1, 1, 8); m.cor(PRETO); for (const s of [-1, 1]) bola(m, cx + s * 0.14, cy + 0.5, cz + 0.4, 0.045, 1, 1, 1, 8); m.cor(AMARELO, M.pintura); bola(m, cx, cy + 0.62, cz + 0.1, 0.36, 1, 0.75, 1.08); roda(m, cx, cy + 0.6, cz + 0.16, 0.43, 0.04, 'y', 20);
  // Carrinho do cabo, moitão, gancho e a carga.
  const c = G.carga, topo = -G.cabo; m.cor(CORAL, M.pintura); bloco(m, -0.95, 0.95, -0.3, -0.02, c - 0.9, c + 0.9); m.cor(PRETO); for (const s of [-1, 1]) for (const t of [-1, 1]) roda(m, s * 0.8, -0.05, c + t * 0.6, 0.16, 0.14, 'x', 12);
  m.cor(FERRO, M.metal); for (const s of [-1, 1]) cano(m, [s * 0.3, -0.3, c], [s * 0.3, topo + 3.3, c], 0.04, 6); m.cor(AMARELO, M.pintura); roda(m, 0, topo + 3, c, 0.55, 0.5, 'x', 22); m.cor(PRETO); roda(m, 0, topo + 3, c, 0.36, 0.52, 'x', 18); m.cor(OURO, M.metal); roda(m, 0, topo + 3, c, 0.12, 0.6, 'x', 10); m.cor(FERRO, M.metal); mangueira(m, [[0, topo + 2.5, c], [0, topo + 2.15, c], [0.02, topo + 1.85, c + 0.22], [0, topo + 1.7, c], [0, topo + 1.85, c - 0.24]], 0.08, 16, 8);
  const q = G.cubo, y0 = topo - q * 2; for (const s of [-1, 1]) for (const t of [-1, 1]) { m.cor('#e9ddc8'); cano(m, [0, topo + 1.75, c], [s * (q - 0.12), topo, c + t * (q - 0.12)], 0.045, 6); cano(m, [s * (q + 0.02), topo, c + t * (q - 0.3)], [s * (q + 0.02), y0, c + t * (q - 0.3)], 0.045, 6); }
  // Caixote de tábua, com cantoneira e a marca.
  m.cor('#c9935c', M.madeira); bloco(m, -q + 0.06, q - 0.06, y0 + 0.06, topo - 0.02, c - q + 0.06, c + q - 0.06, 0.85); m.cor('#9c6843'); for (const a of [-1, 1]) for (const b2 of [-1, 1]) { const u = q - 0.14; barra(m, [a * u, y0, c + b2 * u], [a * u, topo, c + b2 * u], 0.28, 0.28, true); for (const y of [y0 + 0.14, topo - 0.14]) { barra(m, [-u, y, c + b2 * u], [u, y, c + b2 * u], 0.26); barra(m, [b2 * u, y, c - u], [b2 * u, y, c + u], 0.26); } }
  for (const t of [0, 1, 2, 3]) m.noLugar(0, 0, c, (t * Math.PI) / 2, () => { barra(m.cor('#9c6843'), [-q + 0.3, y0 + 0.3, q - 0.06], [q - 0.3, topo - 0.3, q - 0.06], 0.2, 0.1); m.cor(CORAL); roda(m, 0, topo - q, q - 0.02, 0.72, 0.05, 'z', 26); m.cor('#fff3dc'); pata(m, 0, topo - q, q + 0.012, 0.46); });
}

export class Obra {
  readonly group = new THREE.Group(); private gira = new THREE.Group();
  constructor(private city: City) {
    const m = new Massa(), g = new Massa(), v = new Massa(), b = city.obra, mat = tintaViva(), r = rng(611);
    if (b) {
      let y0 = 0; OBRA.lajes.forEach((y, i) => { laje(m, b, y, i === OBRA.lajes.length - 1, r); for (const s of [-1, 1]) for (const t of [-1, 1]) { coluna(m, s < 0 ? b.x0 + OBRA.canto / 2 : b.x1 - OBRA.canto / 2, t < 0 ? b.z0 + OBRA.canto / 2 : b.z1 - OBRA.canto / 2, OBRA.canto, y0, y - OBRA.grossa); coluna(m, OBRA.x + s * (OBRA.vao + OBRA.coluna / 2), OBRA.z + t * (OBRA.vao + OBRA.coluna / 2), OBRA.coluna, y0, y - OBRA.grossa); } y0 = y; });
      for (const s of [-1, 1]) for (const t of [-1, 1]) ferragem(m, s < 0 ? b.x0 + OBRA.canto / 2 : b.x1 - OBRA.canto / 2, t < 0 ? b.z0 + OBRA.canto / 2 : b.z1 - OBRA.canto / 2, city.telhado, OBRA.canto, r);
      // Canteiro no chão: terra batida, betoneira, areia, cones e cavaletes nas quinas.
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; m.cor('#c9a878', M.grama).piso(b.x1 - b.x0, b.z1 - b.z0, 0.06, cx, cz).cor(CLARO, M.reboco).perfil(planta(b.x1 - b.x0, b.z1 - b.z0, 0.2, cx, cz), [[0.12, 0], [0.12, 0.1], [-0.1, 0.1], [-0.1, 0.06]]);
      betoneira(m, OBRA.x - 11.4, 0.06, OBRA.z + 6.5, 0.7); tijolos(m, OBRA.x + 11.5, 0.06, OBRA.z - 8, r, 6); tijolos(m, OBRA.x + 13.2, 0.06, OBRA.z - 8.2, r, 4); sacos(m, OBRA.x - 11, 0.06, OBRA.z + 9.4, r); carrinho(m, OBRA.x - 9.2, 0.06, OBRA.z + 4.6, 2.2); for (const [a, c] of [[-13.6, 5.8], [12.6, 11]]) { m.cor('#dcbf8c', M.reboco); bola(m, OBRA.x + a, 0.02, OBRA.z + c, 1.5, 1.2, 0.62, 1, 20); }
      for (const s of [-1, 1]) for (const t of [-1, 1]) for (const [px, pz, a] of [[cx + s * ((b.x1 - b.x0) / 2 - 4.4), cz + t * ((b.z1 - b.z0) / 2 - 0.6), 0], [cx + s * ((b.x1 - b.x0) / 2 - 0.6), cz + t * ((b.z1 - b.z0) / 2 - 4.4), Math.PI / 2]]) { m.noLugar(px, 0.06, pz, a, () => { m.cor(FERRO, M.metal); for (const k of [-1, 1]) { barra(m, [k * 0.85, 0, -0.3], [k * 0.85, 0.95, 0], 0.07); barra(m, [k * 0.85, 0, 0.3], [k * 0.85, 0.95, 0], 0.07); } for (const y of [0.5, 0.85]) for (let i = 0; i < 6; i++) { m.cor(i % 2 ? '#fff6e6' : CORAL); bloco(m, -1.05 + i * 0.35, -0.7 + i * 0.35, y - 0.1, y + 0.1, -0.05, 0.05); } m.cor('#ffb02e', M.luz); bola(m, 0.85, 1.06, 0, 0.1, 1, 1, 1, 8); }); cone(m, px + (a ? 0 : s * -1.7), 0.06, pz + (a ? t * -1.7 : 0)); }
      // Placa da construtora, colada na borda da laje, dos dois lados de fora.
      const tex = placaDaObra(), pl = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.05 });
      for (const [x, z, a] of [[OBRA.x + 10.5, b.z1 + 0.16, 0], [b.x1 + 0.16, OBRA.z - 10.5, Math.PI / 2], [OBRA.x - 10.5, b.z0 - 0.16, Math.PI], [b.x0 - 0.16, OBRA.z + 10.5, -Math.PI / 2]]) { const y = OBRA.lajes[0] - 0.4; m.noLugar(x, y, z, a, () => { m.cor(FERRO, M.metal).placa(7.4, 3.8, 0.1, 0, 0, -0.13, 0.03); }); const p = new THREE.Mesh(new THREE.PlaneGeometry(7.1, 3.55), pl); p.position.set(x, y, z).add(new THREE.Vector3(Math.sin(a) * 0.01, 0, Math.cos(a) * 0.01)); p.rotation.y = a; this.group.add(p); }
    }
    torre(m, city); braco(g, v); const fixo = new THREE.Mesh(m.pronta(), mat), anda = new THREE.Mesh(g.pronta(), tintaViva({ corte: 0, raio: 0, tinta: false, mexe: false, solto: true })), vidro = new THREE.Mesh(v.pronta(), new THREE.MeshStandardMaterial({ color: '#cfeaf2', roughness: 0.08, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); for (const q of [fixo, anda]) q.castShadow = q.receiveShadow = true; this.gira.add(anda, vidro, brilhos([1, 2, 3, 4, 5, 6, 7].map((k): V3 => [0, -0.14, k * 5]), 1.5), brilhos([[0, 7.8, 0], [0, GUINDASTE.h + 0.35, GUINDASTE.braco - 0.4]], 3.4, '#ff4a3d', false));
    if (b) this.group.add(brilhos(OBRA.lajes.flatMap((y) => [-1, 1].flatMap((s) => [-1, 1].map((t): V3 => [OBRA.x + s * (OBRA.vao + 4.6), y - OBRA.grossa - 1.35, OBRA.z + t * (OBRA.vao + 4.6)]))), 3)); this.group.add(fixo, this.gira);
  }
  private g = giro();
  /** @param hora relógio da sala, em segundos */
  update(hora: number) { const { g } = this; this.city.moveis[TREM.vagoes].em!(hora, g); this.gira.position.set(g.x, g.y, g.z); this.gira.rotation.y = Math.atan2(g.s, g.c); }
}
