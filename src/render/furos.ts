import * as THREE from 'three';
import type { Furo } from '../sim/marcos';
import { anel, bloco, bola, chapa, pata, roda, type V3 } from './formas';
import { M, type Massa, type Material, type P2 } from './massa';

// Por dentro dos prédios furados: o portal dos dois lados, e uma galeria com piso de ladrilho, pilastras, painéis e luz no teto.
// O vão da física é reto, de `u0` a `u1` e de `y0` a `y1`. Nada aqui entra mais de uns 35 cm nele.

const CREME = '#f6e6c8', CLARO = '#fff3dc', OURO = '#f2bf55', LUZ = '#ffe6ae';
export interface CorDoFuro { friso: string; destaque: string; tom: string; material: Material }
/** Piso da galeria, para o tiro saber do que ele é. */
export const PISO_DO_FURO: [string, Material] = ['#e9d3b0', M.lajota];

const ret = (w: number, y0: number, y1: number, g = 0): P2[] => [[-w / 2 - g, y0 - g], [w / 2 + g, y0 - g], [w / 2 + g, y1 + g], [-w / 2 - g, y1 + g]];
/** Faz a galeria de um furo. Devolve onde ficam as lâmpadas. */
export function galeria(m: Massa, f: Furo, c: CorDoFuro): V3[] {
  const b = f.box, x = f.eixo === 'x', W = f.u1 - f.u0, L = x ? b.x1 - b.x0 : b.z1 - b.z0, { y0, y1 } = f, H = y1 - y0, meio = (f.u0 + f.u1) / 2, cx = x ? (b.x0 + b.x1) / 2 : meio, cz = x ? meio : (b.z0 + b.z1) / 2, giro = x ? Math.PI / 2 : 0, luzes: V3[] = [];
  m.noLugar(cx, 0, cz, giro, () => {
    // Portal: moldura larga em três degraus, com uma pedra no alto e as patinhas.
    for (const s of [0, 1]) m.noLugar(0, 0, 0, s * Math.PI, () => {
      const z = L / 2, o = (g: number) => ret(W, y0, y1, g);
      m.cor(c.friso, M.reboco).faixa([{ p: o(0), z: z - 0.02, nz: 0, s: 0.8 }, { p: o(0), z: z + 0.26, nz: 0.5 }, { p: o(0.06), z: z + 0.32, nz: 1 }, { p: o(0.42), z: z + 0.32, nz: 1 }], -1).faixa([{ p: o(0.42), z: z + 0.32, nz: 0.8 }, { p: o(0.46), z: z + 0.24, nz: 1 }, { p: o(0.78), z: z + 0.24, nz: 1 }, { p: o(0.84), z: z + 0.16, nz: 0.4 }, { p: o(0.84), z, nz: 0, s: 0.72 }], 1);
      m.cor(OURO, M.metal).faixa([{ p: o(0.5), z: z + 0.24, nz: 0.3 }, { p: o(0.53), z: z + 0.28, nz: 1 }, { p: o(0.6), z: z + 0.28, nz: 1 }, { p: o(0.63), z: z + 0.24, nz: 0.3 }], 1);
      m.cor(c.destaque, M.pintura); m.placa(3.2, 1.5, 0.35, 0, y1 + 0.55, z, 0.1); m.cor(OURO, M.metal); anel(m, 0, y1 + 0.55, z + 0.33, 0.58, 0.06, 'z', 30); m.cor(CLARO); pata(m, 0, y1 + 0.53, z + 0.36, 0.44);
      for (const k of [-1, 1]) { m.cor(CREME, M.reboco).placa(1.1, 1.1, 0.35, k * (W / 2 + 0.42), y1 + 0.42, z, 0.08).placa(1.1, 1.1, 0.35, k * (W / 2 + 0.42), y0 - 0.42, z, 0.08); m.cor(c.destaque, M.pintura); roda(m, k * (W / 2 + 0.42), y1 + 0.42, z + 0.34, 0.3, 0.06, 'z', 20); roda(m, k * (W / 2 + 0.42), y0 - 0.42, z + 0.34, 0.3, 0.06, 'z', 20); }
      // Canto macio no alto do vão.
      m.cor(c.friso, M.reboco); for (const k of [-1, 1]) { const r = 1, N = 6, px = (t: number): P2 => [k * (W / 2 - r + Math.cos(t) * r), y1 - r + Math.sin(t) * r]; for (let i = 0; i < N; i++) { const p = px((i / N) * Math.PI / 2), q = px(((i + 1) / N) * Math.PI / 2), a = (i + 0.5) / N * Math.PI / 2; m.tri([[k * W / 2, y1, z + 0.2], [...p, z + 0.2], [...q, z + 0.2]], [[0, 0, 1], [0, 0, 1], [0, 0, 1]]); m.quad([[...p, z + 0.2], [...q, z + 0.2], [...q, z - 0.9], [...p, z - 0.9]], [-k * Math.cos(a), -Math.sin(a), 0], [0.8, 0.8, 0.6, 0.6]); m.tri([[k * W / 2, y1, z - 0.9], [...p, z - 0.9], [...q, z - 0.9]], [[0, 0, -1], [0, 0, -1], [0, 0, -1]], [0.6, 0.6, 0.6]); } }
    });
    // Piso: ladrilho em dois tons, com tapete no meio e faixa dourada na beirada.
    const passo = W / Math.round(W / 1.45), nx = Math.round(W / passo), nz = Math.round(L / passo), pz = L / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const u = -W / 2 + i * passo, v = -L / 2 + j * pz, beira = i === 0 || i === nx - 1; m.cor(beira ? c.destaque : (i + j) % 2 ? '#f3e2c4' : '#d9a97f', beira ? M.liso : M.lajota).quad([[u, y0 + 0.004, v], [u + passo, y0 + 0.004, v], [u + passo, y0 + 0.004, v + pz], [u, y0 + 0.004, v + pz]], [0, 1, 0]); }
    for (const s of [-1, 1]) { m.cor(OURO, M.metal); bloco(m, -W / 2, W / 2, y0, y0 + 0.03, s * (L / 2 - 0.32) - 0.09, s * (L / 2 - 0.32) + 0.09); for (const k of [-1, 1]) bloco(m, k * (W / 2 - passo) - 0.04, k * (W / 2 - passo) + 0.04, y0, y0 + 0.02, -L / 2 + 0.3, L / 2 - 0.3); }
    // Medalhão com a patinha, bem no meio.
    for (const [r, cor, h, k] of [[4.7, OURO, 0.012, M.metal], [4.5, c.destaque, 0.016, M.liso], [3.5, CLARO, 0.02, M.liso]] as const) { m.cor(cor, k); const at = (i: number): V3 => [Math.cos((i / 40) * Math.PI * 2) * r, y0 + h, Math.sin((i / 40) * Math.PI * 2) * r]; for (let i = 0; i < 40; i++) m.tri([[0, y0 + h, 0], at(i), at(i + 1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]); }
    m.em(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y0 + 0.026, 0), () => { m.cor(c.destaque); pata(m, 0, 0, 0, 2.4); });
    // Tramos: pilastras nas paredes e vigas no teto, sempre no mesmo lugar.
    const n = Math.max(2, Math.round(L / 6.2)), T = L / n, e = 0.02;
    for (const s of [-1, 1]) m.noLugar(0, 0, 0, s * Math.PI / 2, () => { // parede: x corre ao longo do túnel e z aponta para dentro dela
      const z = -W / 2, P = (w: number, h: number, d: number, a: number, y: number, o = 0, q?: number) => m.placa(w, h, d, a, y0 + y, z + o, q);
      m.cor(c.tom, M.dentro).quad([[-L / 2, y0, z + e], [L / 2, y0, z + e], [L / 2, y1, z + e], [-L / 2, y1, z + e]], [0, 0, 1], [0.72, 0.72, 0.9, 0.9]);
      m.cor(c.friso, M.dentro); P(L - 0.2, 0.7, 0.16, 0, 0.35, 0, 0.04); P(L - 0.2, 0.42, 0.3, 0, H - 0.21, 0, 0.1); P(L - 0.2, 0.16, 0.12, 0, H - 1.3, 0, 0.04); m.cor(OURO, M.metal); P(L - 0.2, 0.07, 0.2, 0, 0.74, 0, 0.02); P(L - 0.2, 0.08, 0.17, 0, H - 1.16, 0, 0.02);
      for (let i = 0; i <= n; i++) { const a = -L / 2 + (i ? (i === n ? L - 0.75 : i * T) : 0.75); m.cor(c.friso, M.dentro); P(1, H - 0.5, 0.22, a, H / 2 - 0.2, 0, 0.06); P(1.24, 0.9, 0.3, a, 0.45, 0, 0.06); P(1.3, 0.5, 0.32, a, H - 0.66, 0, 0.08); m.cor(c.destaque, M.pintura); P(0.42, H - 3.4, 0.05, a, H / 2 - 0.1, 0.22, 0.02); }
      for (let i = 0; i < n; i++) {
        const a = -L / 2 + (i + 0.5) * T, w = T - 1.9, h = H - 3.6, y = H / 2 - 0.2; m.cor(OURO, M.metal); P(w, h, 0.1, a, y, 0, 0.05); m.cor(i % 2 ? c.destaque : CLARO, M.dentro); P(w - 0.24, h - 0.24, 0.12, a, y, 0, 0.03); m.cor(i % 2 ? CLARO : c.destaque, M.dentro); P(w - 0.7, h - 0.7, 0.14, a, y, 0, 0.03); m.cor(i % 2 ? c.destaque : CLARO); pata(m, a, y0 + y + 0.1, z + 0.15, Math.min(1.5, w * 0.34));
        // Arandela dos dois lados do painel.
        for (const k of [-1, 1]) { const q = a + k * (T / 2); if (Math.abs(q) > L / 2 - 1 || (k < 0 && i)) continue; m.cor(OURO, M.metal); bola(m, q, y0 + H * 0.62, z + 0.28, 0.2, 1, 1.3, 0.4, 10); m.cor(LUZ, M.luz); bola(m, q, y0 + H * 0.62 + 0.42, z + 0.3, 0.2, 1, 1.15, 0.55, 12); }
      }
    });
    // Teto em caixotões, com um disco de luz em cada um.
    m.cor(CLARO, M.dentro).quad([[-W / 2, y1 - 0.01, -L / 2], [W / 2, y1 - 0.01, -L / 2], [W / 2, y1 - 0.01, L / 2], [-W / 2, y1 - 0.01, L / 2]], [0, -1, 0], [0.9, 0.9, 0.9, 0.9]); const col = Math.max(3, Math.round(W / 10) * 2 + 1), C = W / col;
    m.cor(c.friso, M.dentro); for (let i = 0; i <= n; i++) { const v = -L / 2 + (i ? (i === n ? L - 0.35 : i * T) : 0.35); bloco(m, -W / 2, W / 2, y1 - 0.34, y1, v - 0.3, v + 0.3, 0.9); } for (let i = 1; i < col; i++) { const u = -W / 2 + i * C; bloco(m, u - 0.22, u + 0.22, y1 - 0.28, y1, -L / 2 + 0.1, L / 2 - 0.1, 0.9); }
    for (let i = 0; i < n; i++) for (let j = 0; j < col; j++) { const u = -W / 2 + (j + 0.5) * C, v = -L / 2 + (i + 0.5) * T; m.cor(OURO, M.metal); anel(m, u, y1 - 0.1, v, 0.86, 0.09, 'y', 28); m.cor(LUZ, M.luz); chapa(m, (p, q) => { const t = p * Math.PI * 2, r = 0.84 * Math.sin((q * Math.PI) / 2); return [u + Math.cos(t) * r, y1 - 0.1 - 0.2 * Math.cos((q * Math.PI) / 2), v + Math.sin(t) * r]; }, 24, 4, [u, y1 + 1, v]); if (j === (col - 1) / 2) luzes.push(x ? [cx + v, y1 - 0.5, cz - u] : [cx + u, y1 - 0.5, cz + v]); }
  });
  return luzes;
}
