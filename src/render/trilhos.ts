import * as THREE from 'three';
import { VIGA, type Apoio, type City } from '../sim/city';
import { caminho, QUARTO, TRILHO, type Ponto } from '../sim/trilho';
import { anel, barra, bloco, bola, brilhos, roda, type V3 } from './formas';
import { M, Massa, tintaViva, vao, type P2 } from './massa';

// O viaduto do trem: aço pintado com arcos, dormentes de madeira e uma fileira de luminárias por baixo, que de noite desenha o caminho no alto da rua.
// Um módulo reto e um curvo se repetem pela volta toda. As vigas que prendem nos prédios são feitas uma a uma.

const ACO = '#2c7f80', FUNDO = '#1f5a60', CREME = '#f6e6c8', OURO = '#f2bf55', MADEIRA = '#9c6843', LUZ = '#ffe6ae', { viga, meio, bitola, trilho, raio } = TRILHO;
/** Módulos em cada reta e em cada curva, e de que distância o detalhe some. */
const RETOS = 24, CURVOS = 7, PERTO = 95, ARCO = (Math.PI / 2) * raio, RETA = QUARTO - ARCO;

/** Um módulo deitado em z, com o alto do tabuleiro em y 0 e o lado de fora da curva em +x. `n` são os cortes, para poder entortar. */
function modulo(m: Massa, L: number, n: number, fino: boolean) {
  const faixa = (x0: number, y0: number, x1: number, y1: number, nor: V3, s0 = 1, s1 = s0) => { for (let i = 0; i < n; i++) { const a = -L / 2 + (i * L) / n, b = a + L / n; m.quad([[x0, y0, a], [x0, y0, b], [x1, y1, b], [x1, y1, a]], nor, [s0, s0, s1, s1]); } };
  // Tabuleiro: miolo claro, passarela de tábua dos dois lados e o fio amarelo da beirada.
  m.cor('#cbb894', M.reboco); faixa(-2.25, 0, 2.25, 0, [0, 1, 0]); m.cor('#d8a873', M.madeira);
  for (const s of [-1, 1]) {
    m.cor('#d8a873', M.madeira); faixa(s * 2.25, 0.04, s * 3.28, 0.04, [0, 1, 0]); m.cor(MADEIRA); faixa(s * 2.25, 0, s * 2.25, 0.04, [-s, 0, 0]);
    m.cor(OURO, M.metal); faixa(s * 3.28, 0.1, s * meio, 0.1, [0, 1, 0]); faixa(s * 3.28, 0.04, s * 3.28, 0.1, [-s, 0, 0]); faixa(s * meio, -0.12, s * meio, 0.1, [s, 0, 0]);
    // Trilhos: alma escura e cabeça polida.
    const c = s * bitola; m.cor('#5c6674', M.metal); if (fino) for (const k of [-1, 1]) { faixa(c + k * 0.12, 0.03, c + k * 0.035, 0.07, [k * 0.4, 0.9, 0]); faixa(c + k * 0.035, 0.07, c + k * 0.035, trilho - 0.07, [k, 0, 0], 0.7, 0.9); faixa(c + k * 0.035, trilho - 0.07, c + k * 0.075, trilho - 0.05, [k * 0.5, -0.8, 0], 0.6); faixa(c + k * 0.075, trilho - 0.05, c + k * 0.075, trilho, [k, 0, 0]); } else for (const k of [-1, 1]) faixa(c + k * 0.075, 0, c + k * 0.075, trilho, [k, 0, 0], 0.8);
    m.cor('#d3dbe4', M.metal); faixa(c - 0.075, trilho, c + 0.075, trilho, [0, 1, 0]);
  }
  if (fino) for (let i = 0; i < 8; i++) { const z = -L / 2 + ((i + 0.5) * L) / 8; m.cor(i % 2 ? MADEIRA : '#8a5a3a', M.madeira); bloco(m, -2, 2, 0.005, 0.1, z - 0.15, z + 0.15); m.cor('#6f7986', M.metal); for (const s of [-1, 1]) for (const k of [-1, 1]) bloco(m, s * bitola + k * 0.15 - 0.05, s * bitola + k * 0.15 + 0.05, 0.1, 0.15, z - 0.07, z + 0.07); }
  // Laterais de aço: três arcos por módulo, pilastra entre eles e aba creme em cima e embaixo.
  for (const s of [-1, 1]) {
    const X = s * (meio - 0.06), W = L / 3; m.cor(CREME, M.pintura); faixa(X, -0.34, s * (meio + 0.06), -0.3, [s, -0.3, 0], 0.75); faixa(s * (meio + 0.06), -0.3, s * (meio + 0.06), -0.14, [s, 0, 0]); faixa(s * (meio + 0.06), -0.14, s * meio, -0.12, [0, 1, 0]);
    m.cor(OURO, M.metal); faixa(X, -viga + 0.2, s * (meio + 0.05), -viga + 0.18, [0, 1, 0]); faixa(s * (meio + 0.05), -viga, s * (meio + 0.05), -viga + 0.18, [s, 0, 0], 0.8, 1); faixa(s * 2.9, -viga, s * (meio + 0.05), -viga, [0, -1, 0], 0.6); m.cor(ACO, M.pintura); faixa(s * 2.9, -viga, s * 2.9, -0.4, [-s, 0, 0], 0.5);
    if (!fino) { m.cor(ACO, M.pintura); faixa(X, -viga + 0.18, X, -0.32, [s, 0, 0], 0.86, 0.94); continue; }
    for (let i = 0; i < 3; i++) m.noLugar(X, -viga, -L / 2 + (i + 0.5) * W, (s * Math.PI) / 2, () => {
      const at = (g: number) => vao(W - 0.5, 0.98, 0.32, 0.42, g), fora: P2[] = [[-W / 2, 0.16], [W / 2, 0.16], [W / 2, viga - 0.32], [-W / 2, viga - 0.32]];
      m.cor(ACO, M.pintura).parede(fora, at(0)).faixa([{ p: at(0), z: 0, nz: 0 }, { p: at(0), z: -0.2, nz: 0, s: 0.6 }], -1).cor(FUNDO, M.pintura).parede(at(0), null, -0.2, 0.9); m.cor(CREME, M.pintura).faixa([{ p: at(0.09), z: 0, nz: 0.1, s: 0.8 }, { p: at(0.075), z: 0.045, nz: 0.8 }, { p: at(0), z: 0.03, nz: 0.8 }], 1);
      m.cor(ACO, M.pintura).placa(0.26, 1.28, 0.09, -W / 2, 0.82, 0, 0.03); m.cor(OURO, M.metal); for (const y of [0.34, 0.82, 1.3]) bola(m, -W / 2, y, 0.095, 0.045, 1, 1, 0.6, 6); roda(m, 0, 0.78, -0.17, 0.17, 0.06, 'z', 12);
    });
  }
  // Por baixo: travessas e a luminária.
  m.cor(FUNDO, M.pintura); faixa(-2.9, -0.55, 2.9, -0.55, [0, -1, 0], 0.62); if (fino) for (let i = 0; i < 3; i++) { const z = -L / 2 + (i + 0.5) * (L / 3); m.cor(ACO, M.pintura); bloco(m, -2.9, 2.9, -1.35, -0.55, z - 0.11, z + 0.11, 0.6); m.cor(OURO, M.metal); bloco(m, -2.9, 2.9, -1.42, -1.35, z - 0.2, z + 0.2, 0.7); }
  m.cor('#39424f', M.metal); if (fino) { barra(m, [0, -1.4, 0], [0, -1.72, 0], 0.06); roda(m, 0, -1.78, 0, 0.36, 0.16, 'y', 16, 0.1); m.cor(OURO, M.metal); anel(m, 0, -1.86, 0, 0.35, 0.035, 'y', 18); } m.cor(LUZ, M.luz); if (fino) bola(m, 0, -1.9, 0, 0.27, 1, 0.8, 1, 12); else bloco(m, -0.3, 0.3, -2.1, -1.75, -0.3, 0.3, 1);
}
/** Entorta um módulo no raio da curva. O centro fica em -x. */
function entorta(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const a = p.getZ(i) / raio, c = Math.cos(a), s = Math.sin(a), r = raio + p.getX(i), nx = n.getX(i), nz = n.getZ(i); p.setXYZ(i, r * c - raio, p.getY(i), r * s); n.setXYZ(i, nx * c - nz * s, n.getY(i), nx * s + nz * c); } return g;
}

/** Placa presa na parede, com parafusos. O lugar já vem virado: z sai da parede. */
function sapata(m: Massa, w: number, h: number, y: number) { m.cor(ACO, M.pintura).placa(w, h, 0.14, 0, y, 0, 0.04); m.cor(OURO, M.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) bola(m, a * (w / 2 - 0.16), y + b * (h / 2 - 0.16), 0.15, 0.08, 1, 1, 0.6, 7); }
/** Viga treliçada e reta, do viaduto até a parede. Por cima é uma passarela plana: é nela que os bichos pisam. */
function reta(m: Massa, p: Apoio) {
  const { y, alta, grossa } = VIGA, X = grossa / 2, D = p.d, n = Math.max(3, Math.round(D / 1.35)), w = D / n, lo = y - alta;
  m.noLugar(p.x, 0, p.z, Math.atan2(p.nx, p.nz), () => {
    m.cor(ACO, M.pintura); for (const s of [-1, 1]) { barra(m, [s * (X - 0.08), y - 0.12, 0], [s * (X - 0.08), y - 0.12, D], 0.16, 0.18); barra(m, [s * (X - 0.08), lo + 0.1, 0], [s * (X - 0.08), lo + 0.1, D], 0.16, 0.2); }
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a: V3 = [s * (X - 0.08), i % 2 ? y - 0.2 : lo + 0.18, i * w], b: V3 = [s * (X - 0.08), i % 2 ? lo + 0.18 : y - 0.2, (i + 1) * w]; m.cor(ACO, M.pintura); barra(m, a, b, 0.09, 0.11); if (i) { m.cor(OURO, M.metal); roda(m, s * (X - 0.02), a[1], a[2], 0.12, 0.05, 'x', 8); } }
    m.cor('#d8a873', M.madeira).quad([[-X, y, 0], [X, y, 0], [X, y, D], [-X, y, D]], [0, 1, 0]).cor(OURO, M.metal); for (const s of [-1, 1]) m.quad([[s * X, y - 0.1, 0], [s * X, y - 0.1, D], [s * X, y, D], [s * X, y, 0]], [s, 0, 0]);
    // Mão-francesa em arco nas duas pontas.
    m.cor(CREME, M.pintura); for (const [z, k] of [[0, 1], [D, -1]]) for (const s of [-1, 1]) { const q = Array.from({ length: 6 }, (_, i): V3 => { const a = (i / 5) * (Math.PI / 2); return [s * 0.2, lo - 0.75 * (1 - Math.sin(a)), z + k * 0.95 * (1 - Math.cos(a))]; }); for (let i = 0; i < 5; i++) barra(m, q[i], q[i + 1], 0.1); }
  });
  m.noLugar(p.x + p.nx * p.d, 0, p.z + p.nz * p.d, Math.atan2(-p.nx, -p.nz), () => sapata(m, 1.5, 2.3, lo + 0.3));
}
/** Prédio mais baixo que o viaduto: duas escoras inclinadas até o telhado. */
function escora(m: Massa, p: Apoio) {
  m.noLugar(p.x, 0, p.z, Math.atan2(p.nx, p.nz), () => {
    const a0: V3 = [0, TRILHO.y - viga + 0.1, -0.35], b0: V3 = [0, p.alto + 0.3, p.d + 1.3], em = (s: number, t: number): V3 => [s * (0.55 + 0.35 * t), a0[1] + (b0[1] - a0[1]) * t, a0[2] + (b0[2] - a0[2]) * t], n = Math.max(3, Math.round(Math.hypot(b0[1] - a0[1], b0[2] - a0[2]) / 2.2));
    for (const s of [-1, 1]) { m.cor(ACO, M.pintura); barra(m, em(s, 0), em(s, 1), 0.24, 0.3); } for (let i = 0; i < n; i++) { m.cor(CREME, M.pintura); barra(m, em(i % 2 ? 1 : -1, i / n), em(i % 2 ? -1 : 1, (i + 1) / n), 0.1, 0.12); }
    m.cor('#d9ccb4', M.pedra); bloco(m, -1.25, 1.25, p.alto, p.alto + 0.28, p.d + 0.6, p.d + 2); m.cor(OURO, M.metal); for (const s of [-1, 1]) for (const z of [0.85, 1.75]) bola(m, s * 1.05, p.alto + 0.29, p.d + z, 0.08, 1, 0.7, 1, 7);
  });
}

export class Trilhos {
  readonly group = new THREE.Group();
  constructor(city: City) {
    const P: Ponto = { x: 0, z: 0, dx: 0, dz: 0, curva: 0 }, lugares: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []], poe = (s: number, k: 0 | 1) => { caminho(s, P); lugares[k].push(new THREE.Matrix4().makeRotationY(Math.atan2(P.dx, P.dz)).setPosition(P.x, TRILHO.y, P.z)); };
    for (let q = 0; q < 4; q++) { for (let i = 0; i < RETOS; i++) poe(q * QUARTO + ((i + 0.5) * RETA) / RETOS, 0); for (let i = 0; i < CURVOS; i++) poe(q * QUARTO + RETA + ((i + 0.5) * ARCO) / CURVOS, 1); }
    // Separado por quarto da volta, para a placa de vídeo pular o que está atrás da câmera.
    for (const k of [0, 1] as const) for (const fino of [true, false]) {
      const m = new Massa(); modulo(m, k ? ARCO / CURVOS : RETA / RETOS, k ? 4 : 1, fino); const g = k ? entorta(m.pronta()) : m.pronta(), mat = tintaViva({ corte: fino ? 1 : -1, raio: PERTO, tinta: false, mexe: false }), N = k ? CURVOS : RETOS / 2;
      for (let i = 0; i < lugares[k].length; i += N) { const inst = new THREE.InstancedMesh(g, mat, N); for (let j = 0; j < N; j++) inst.setMatrixAt(j, lugares[k][i + j]); inst.computeBoundingSphere(); inst.receiveShadow = true; inst.castShadow = !fino; this.group.add(inst); }
    }
    // A sombra vem de uma faixa lisa, barata e igual de perto e de longe.
    const so = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); for (const c of this.group.children as THREE.InstancedMesh[]) c.castShadow = false;
    for (const k of [0, 1] as const) { const g = new THREE.BoxGeometry(meio * 2, viga - 0.3, (k ? ARCO / CURVOS : RETA / RETOS) + 0.1, 1, 1, k ? 4 : 1).translate(0, -viga / 2, 0); if (k) entorta(g); const inst = new THREE.InstancedMesh(g, so, lugares[k].length); lugares[k].forEach((mx, i) => inst.setMatrixAt(i, mx)); inst.castShadow = true; inst.frustumCulled = false; this.group.add(inst); }
    this.group.add(brilhos(lugares.flat().map((k): V3 => [k.elements[12], TRILHO.y - 1.9, k.elements[14]]), 2.4));
    const v = new Massa(); for (const p of city.apoios) (p.reta ? reta : escora)(v, p); const mesh = new THREE.Mesh(v.pronta(), tintaViva()); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }
}
