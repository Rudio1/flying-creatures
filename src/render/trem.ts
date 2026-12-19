import * as THREE from 'three';
import { giro, VAGAO } from '../sim/moveis';
import type { City } from '../sim/city';
import { caminho, PASSO, trem, TREM, TRILHO, type Ponto } from '../sim/trilho';
import { anel, barra, bloco, bola, cano, chapa, mangueira, pata, pintura, roda, type V3 } from './formas';
import { cantos, M, Massa, tintaViva, vao, volta, type P2 } from './massa';

// O Expresso Bigode: locomotiva com cara de gato e três vagões com o meio aberto.
// As medidas são as de `VAGAO`, as mesmas em que os bichos batem. O que passa delas é fino ou macio: orelhas, bigodes, toldinho e rabo.

const CREME = '#f8ead0', OURO = '#f2bf55', FERRO = '#39424f', ESCURO = '#262a33', ROSA = '#ff9fa6', LUZ = '#ffe9b8', MADEIRA = '#b87c4c', V = VAGAO;
/** Cor de cada vagão. */
export const CORES = ['#e2574c', '#2f9694', '#efb02c', '#e2574c'];
/** Altura em que a cor vira creme, a da calha do teto e o raio dos cantos. */
const FAIXA = 2.5, CALHA = 5.05, RAIO = 0.5, PLANTA = volta(V.w * 2, V.z * 2, RAIO, 5), QUINAS = cantos(V.w * 2, V.z * 2, RAIO, RAIO, 5);
const n3 = (x: number, y: number, z: number): V3 => [x, y, z];

/** Saia, chão, teto e tudo que é igual nos quatro. */
function chassi(m: Massa, cor: string) {
  m.cor(cor, M.pintura).perfil(PLANTA, [[-0.3, 0.6], [-0.04, 0.6], [0, 0.66], [0, 1.16]], (_o, y) => (y < 0.65 ? 0.6 : 0.92));
  m.cor(OURO, M.metal).perfil(PLANTA, [[0, 1.16], [0.05, 1.18], [0.05, 1.28], [0, V.chao]]).perfil(PLANTA, [[0, 0.72], [0.035, 0.74], [0.035, 0.8], [0, 0.82]]);
  m.cor('#c08a58', M.madeira).piso(V.w * 2 - 0.02, V.z * 2 - RAIO * 2, V.chao).piso(V.w * 2 - RAIO, 0.5, V.chao, 0, V.z - 0.25).piso(V.w * 2 - RAIO, 0.5, V.chao, 0, 0.25 - V.z);
  m.cor(ESCURO, M.metal).quad([n3(-2.1, 0.62, -6.2), n3(2.1, 0.62, -6.2), n3(2.1, 0.62, 6.2), n3(-2.1, 0.62, 6.2)], [0, -1, 0]);
  // Caixas e tanques pendurados entre as rodas, e os rebites da saia.
  for (const s of [-1, 1]) { m.cor(FERRO, M.metal); bloco(m, s * 1.2 - 0.6, s * 1.2 + 0.6, 0.28, 0.64, -1.6, 1.3); m.cor('#566273', M.metal); roda(m, s * 1.5, 0.45, 2.1, 0.2, 1, 'z', 12); for (let z = -5.8; z <= 5.81; z += 0.58) if (Math.abs(z) > 3.2) { m.cor(OURO, M.metal); bola(m, s * (V.w + 0.005), 0.98, z, 0.045, 0.5, 1, 1, 6); } }
  // Teto: calha dourada, curva macia e em cima plano, que é onde se anda.
  m.cor(OURO, M.metal).perfil(PLANTA, [[0, CALHA - 0.05], [0.08, CALHA - 0.02], [0.08, CALHA + 0.1], [0.02, CALHA + 0.13]]);
  m.cor(cor, M.pintura).perfil(PLANTA, [[0.02, CALHA + 0.13], [0.03, CALHA + 0.22], [0, CALHA + 0.38], [-0.08, V.cima - 0.12], [-0.22, V.cima - 0.03], [-RAIO + 0.02, V.cima]]).cor(cor, M.liso).piso(V.w * 2 - RAIO * 2 + 0.04, V.z * 2 - RAIO * 2 + 0.04, V.cima);
  for (let z = -5; z <= 5.01; z += 1) m.em(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, V.cima, z), () => { for (const s of [-1, 1]) m.cor(cor, M.pintura).ripa(0.95, 0.1, 0.035, s * 1.5, 0); });
  // Passarela com listras, para ver do alto onde é firme, e respiros baixinhos.
  m.em(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, V.cima, 0), () => { m.cor('#f4dcae', M.reboco).placa(1.75, 11.4, 0.04, 0, 0, 0, 0.015); for (let y = -5.2; y <= 5.21; y += 0.4) m.cor('#d9b67c').ripa(1.5, 0.07, 0.02, 0, y, 0.04); });
  for (const s of [-1, 1]) for (const z of [-3.5, 0, 3.5]) { m.cor(CREME, M.pintura); bola(m, s * 1.5, V.cima + 0.01, z + 0.5, 0.36, 1, 0.42, 1, 14); m.cor(OURO, M.metal); anel(m, s * 1.5, V.cima + 0.03, z + 0.5, 0.37, 0.03, 'y', 18); }
  // Forro com luminárias.
  m.cor('#fff3da', M.dentro).quad([n3(-2.12, V.teto, -6.2), n3(2.12, V.teto, -6.2), n3(2.12, V.teto, 6.2), n3(-2.12, V.teto, 6.2)], [0, -1, 0]);
  for (const s of [-1, 1]) { m.cor('#fff3da', M.dentro).quad([n3(s * 2.1, CALHA - 0.05, -6.2), n3(s * 2.1, CALHA - 0.05, 6.2), n3(s * 2.1, V.teto, 6.2), n3(s * 2.1, V.teto, -6.2)], [-s, 0, 0]).cor(cor, M.pintura).quad([n3(s * 2.1, CALHA - 0.05, -3.4), n3(s * 2.1, CALHA - 0.05, 3.4), n3(s * V.w, CALHA - 0.05, 3.4), n3(s * V.w, CALHA - 0.05, -3.4)], [0, -1, 0], [0.6, 0.6, 0.6, 0.6]); }
  for (const z of [-5, -2.4, 0, 2.4]) { m.cor(OURO, M.metal); roda(m, 0, V.teto - 0.05, z, 0.34, 0.1, 'y', 16); m.cor(LUZ, M.luz); bola(m, 0, V.teto - 0.1, z, 0.27, 1, 0.5, 1, 12); }
}
/** Pedaço de parede com janela, de `z0` a `z1` (a distância do meio do vagão), do lado `s` e da ponta `f`. */
function parede(m: Massa, vidro: Massa, s: number, f: number, cor: string, liso: boolean) {
  const c = (V.aberto + V.z - RAIO) / 2, L = V.z - RAIO - V.aberto, X = L / 2, furo = vao(1.72, 1.75, 2.86, 0.5), at = (g: number) => vao(1.72, 1.75, 2.86, 0.5, g);
  m.noLugar(s * V.w, 0, f * c, (s * Math.PI) / 2, () => {
    m.cor(cor, M.pintura).quad([n3(-X, V.chao, 0), n3(X, V.chao, 0), n3(X, FAIXA, 0), n3(-X, FAIXA, 0)], [0, 0, 1], [0.92, 0.92, 1, 1]).cor(CREME, M.pintura).parede([[-X, FAIXA], [X, FAIXA], [X, CALHA], [-X, CALHA]], furo);
    m.cor(OURO, M.metal).placa(L, 0.13, 0.045, 0, FAIXA, 0, 0.02); m.cor(cor, M.pintura).placa(L - 0.5, 0.62, 0.04, 0, 1.92, 0, 0.02);
    m.cor(OURO, M.metal).faixa([{ p: at(0.13), z: 0, nz: 0.1, s: 0.85 }, { p: at(0.11), z: 0.05, nz: 0.7 }, { p: at(0.02), z: 0.05, nz: 1 }, { p: at(0), z: 0.02, nz: 0.4 }], 1); m.faixa([{ p: furo, z: 0.02, nz: 0 }, { p: furo, z: -V.parede - 0.02, nz: 0, s: 0.75 }], -1);
    if (liso) m.cor('#2d4a5c', M.vidroLiso).parede(at(0), null, -0.1); else for (const z of [-0.14, -0.16]) vidro.cor('#ffffff').parede(at(0), null, z);
    m.cor(OURO, M.metal).ripa(1.72, 0.07, 0.05, 0, 3.95, -0.14); m.cor('#f2c14e', M.metal); pata(m, 0, 1.92, 0.05, 0.24);
  });
  if (liso) return;
  // Por dentro: madeira embaixo, creme em cima e um banco dobrado.
  const a = V.aberto, b = V.z - V.parede, k = (a + b) / 2, W = (b - a) / 2, desvio = (c - k) * f, quina = vao(1.72, 1.75, 2.86, 0.5).map(([x, y]) => [x + desvio * -s, y] as P2);
  m.noLugar(s * (V.w - V.parede), 0, f * k, (-s * Math.PI) / 2, () => {
    const p = quina.map(([x, y]) => [-x, y] as P2); m.cor(MADEIRA, M.dentro).quad([n3(-W, V.chao, 0), n3(W, V.chao, 0), n3(W, FAIXA, 0), n3(-W, FAIXA, 0)], [0, 0, 1], [0.7, 0.7, 1, 1]).cor('#fff3da', M.dentro).parede([[-W, FAIXA], [W, FAIXA], [W, V.teto], [-W, V.teto]], p).cor(OURO, M.metal).placa(W * 2, 0.08, 0.05, 0, FAIXA, 0, 0.02);
    m.cor(cor, M.dentro).placa(2, 0.75, 0.13, 0, 1.92, 0, 0.05); for (const x of [-0.5, 0, 0.5]) m.cor(OURO).ripa(0.04, 0.6, 0.015, x, 1.92, 0.13);
  });
  // Batente do meio aberto, com corrimão.
  m.cor(OURO, M.metal).quad([n3(s * (V.w - V.parede), V.chao, f * a), n3(s * V.w, V.chao, f * a), n3(s * V.w, CALHA, f * a), n3(s * (V.w - V.parede), CALHA, f * a)], [0, 0, -f]); cano(m, n3(s * (V.w - 0.15), 1.7, f * (a - 0.1)), n3(s * (V.w - 0.15), 4.5, f * (a - 0.1)), 0.04, 8); for (const y of [1.75, 4.45]) barra(m, n3(s * (V.w - 0.15), y, f * (a - 0.1)), n3(s * (V.w - 0.15), y, f * a), 0.06);
}
/** Quina redonda, por fora. */
function quina(m: Massa, s: number, f: number, cor: string) { const q = QUINAS[f > 0 ? (s > 0 ? 0 : 1) : s < 0 ? 2 : 3]; m.cor(cor, M.pintura).perfil(q, [[0, V.chao], [0, FAIXA - 0.065]], (_o, y) => (y < 1.5 ? 0.92 : 1)).cor(OURO, M.metal).perfil(q, [[0, FAIXA - 0.065], [0.045, FAIXA - 0.045], [0.045, FAIXA + 0.045], [0, FAIXA + 0.065]]).cor(CREME, M.pintura).perfil(q, [[0, FAIXA + 0.065], [0, CALHA]]); }
/** Ponta com porta aberta. */
function ponta(m: Massa, f: number, cor: string, escada = true) {
  for (const s of [-1, 1]) {
    quina(m, s, f, cor); const x0 = V.porta, x1 = V.w - RAIO, z = f * V.z, zi = f * (V.z - V.parede);
    m.cor(cor, M.pintura).quad([n3(s * x0, V.chao, z), n3(s * x1, V.chao, z), n3(s * x1, FAIXA, z), n3(s * x0, FAIXA, z)], [0, 0, f]).cor(CREME, M.pintura).quad([n3(s * x0, FAIXA, z), n3(s * x1, FAIXA, z), n3(s * x1, CALHA, z), n3(s * x0, CALHA, z)], [0, 0, f]);
    m.cor(MADEIRA, M.dentro).quad([n3(s * x0, V.chao, zi), n3(s * 2.1, V.chao, zi), n3(s * 2.1, FAIXA, zi), n3(s * x0, FAIXA, zi)], [0, 0, -f], [0.7, 0.7, 1, 1]).cor('#fff3da', M.dentro).quad([n3(s * x0, FAIXA, zi), n3(s * 2.1, FAIXA, zi), n3(s * 2.1, V.teto, zi), n3(s * x0, V.teto, zi)], [0, 0, -f]);
    m.cor(OURO, M.metal).quad([n3(s * x0, V.chao, zi), n3(s * x0, V.chao, z), n3(s * x0, CALHA, z), n3(s * x0, CALHA, zi)], [-s, 0, 0]); m.noLugar(0, 0, z, f > 0 ? 0 : Math.PI, () => m.placa(0.14, CALHA - V.chao, 0.05, s * (x0 + 0.07), (CALHA + V.chao) / 2, 0, 0.02).placa(0.75, 0.13, 0.045, s * 1.5, FAIXA, 0, 0.02));
    // Escadinha para o teto.
    if (s > 0 && escada) { m.cor(FERRO, M.metal); for (const x of [1.32, 1.72]) cano(m, n3(x, 1.5, z + f * 0.1), n3(x, 5.2, z + f * 0.1), 0.028, 6); for (let y = 1.7; y < 5.1; y += 0.42) cano(m, n3(1.32, y, z + f * 0.1), n3(1.72, y, z + f * 0.1), 0.022, 6); }
  }
  m.cor('#fff3da', M.dentro).quad([n3(-V.porta, CALHA - 0.05, f * (V.z - V.parede)), n3(V.porta, CALHA - 0.05, f * (V.z - V.parede)), n3(V.porta, V.teto, f * (V.z - V.parede)), n3(-V.porta, V.teto, f * (V.z - V.parede))], [0, 0, -f]);
}
/** Engate e para-choques. */
function engate(m: Massa, f: number) { m.cor(FERRO, M.metal); barra(m, n3(0, 0.85, f * 6.3), n3(0, 0.85, f * 7.1), 0.22, 0.2, true); for (const s of [-1, 1]) { roda(m, s * 1.45, 0.9, f * 6.66, 0.1, 0.34, 'z', 10); m.cor(OURO, M.metal); roda(m, s * 1.45, 0.9, f * 6.86, 0.25, 0.09, 'z', 16); m.cor(FERRO, M.metal); mangueira(m, [n3(s * 0.5, 0.95, f * 6.5), n3(s * 0.52, 0.6, f * 6.8), n3(s * 0.5, 0.7, f * 7.1)], 0.045, 8, 6); } }
/** Toldinho recortado em cima do meio aberto, e as alças do teto. */
function enfeites(m: Massa, cor: string) {
  const n = 10, w = (V.aberto * 2) / n; for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const z = -V.aberto + (i + 0.5) * w; m.cor(i % 2 ? CREME : cor); const p = (t: number): V3 => n3(s * (V.w + 0.1 + 0.03 * Math.sin(t * Math.PI)), CALHA - 0.28 - Math.sin(t * Math.PI) * 0.17, z + (t - 0.5) * w), topo = [n3(s * (V.w + 0.04), CALHA, z - w / 2), n3(s * (V.w + 0.04), CALHA, z + w / 2)];
    for (const o of [1, -1]) { const N = n3(s * o, 0.1, 0), k = o > 0 ? 1 : 0.6, q = (v: V3) => n3(v[0] + s * o * 0.008, v[1], v[2]); for (let j = 0; j < 6; j++) { const a = p(j / 6), b = p((j + 1) / 6); m.quad([q(n3(topo[0][0], CALHA, a[2])), q(n3(topo[0][0], CALHA, b[2])), q(b), q(a)], N, [k * 0.9, k * 0.9, k, k]); } }
  }
  for (const s of [-1, 1]) { m.cor(OURO, M.metal); cano(m, n3(s * 1.35, 5.02, -3.3), n3(s * 1.35, 5.02, 3.3), 0.035, 8); for (const z of [-3.2, 0, 3.2]) cano(m, n3(s * 1.35, 5.02, z), n3(s * 1.35, V.teto, z), 0.025, 6); for (const z of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) { m.cor(MADEIRA); barra(m, n3(s * 1.35, 5.02, z), n3(s * 1.35, 4.78, z), 0.06, 0.02); m.cor(cor); anel(m, s * 1.35, 4.67, z, 0.1, 0.022, 'x', 12); } }
}

// ---- Cara da locomotiva ------------------------------------------------------
const CURVA = new THREE.CatmullRomCurve3(([[2.02, 0.32, 1.85], [2.12, 0.62, 2.2], [2.18, 1.1, 2.38], [2.2, 1.75, 2.4], [2.18, 2.35, 2.24], [2.08, 2.9, 1.82], [1.9, 3.28, 1.2], [1.62, 3.48, 0.45], [1.5, 3.5, 0]] as V3[]).map((p) => new THREE.Vector3(...p))), CP = new THREE.Vector3();
const focinho = (u: number, v: number, sai = 0): V3 => { const p = CURVA.getPoint(v, CP), a = (u - 0.5) * Math.PI, s = Math.sin(a), c = Math.max(0, Math.cos(a)), e = 0.72, x = Math.sign(s) * Math.abs(s) ** e, z = c ** e; return [x * (p.x + sai), p.y, V.z - 0.05 + z * (p.z + sai)]; };
/** Ponto da cara em (x, y), para colar coisas nela. */
function naCara(x: number, y: number, sai = 0): V3 { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (CURVA.getPoint(m, CP).y < y) a = m; else b = m; } const v = (a + b) / 2; let l = 0, r = 1; for (let i = 0; i < 24; i++) { const u = (l + r) / 2; if (focinho(u, v)[0] < x) l = u; else r = u; } return focinho((l + r) / 2, v, sai); }
function cara(m: Massa, cor: string) {
  chapa(m, (u, v) => focinho(u, v), 30, 26, [0, 1.6, V.z], (v) => { const y = CURVA.getPoint(v).y; m.cor(y < FAIXA - 0.02 ? cor : y < FAIXA + 0.16 ? OURO : CREME, M.pintura); }, (p) => 0.78 + 0.24 * Math.min(1, p[1] / 1.3));
  // Olhos: dois faróis com a pupila em pé.
  for (const s of [-1, 1]) { const [x, y, z] = naCara(s * 1.02, 1.98); m.cor(OURO, M.metal); roda(m, x, y, z - 0.12, 0.62, 0.5, 'z', 28, 0.55); anel(m, x, y, z + 0.13, 0.53, 0.06, 'z', 30); m.cor(LUZ, M.luz); bola(m, x, y, z + 0.1, 0.49, 1, 1, 0.34, 22); m.cor(ESCURO); bola(m, x, y, z + 0.14, 0.3, 0.3, 1.16, 0.52, 14); m.cor('#ffffff', M.luz); bola(m, x - 0.16, y + 0.18, z + 0.24, 0.07, 1, 1, 0.5, 8); }
  // Focinho, boca e bigodes cromados.
  const n = naCara(0, 1.42); m.cor(CREME, M.pintura); for (const s of [-1, 1]) { const b = naCara(s * 0.34, 1.12); bola(m, b[0], b[1], b[2] - 0.08, 0.44, 1, 0.78, 0.5, 18); m.cor(ESCURO); for (const [dx, dy] of [[0.08, 0.05], [0.2, -0.04], [0.06, -0.12]]) bola(m, b[0] + s * dx, b[1] + dy, b[2] + 0.135, 0.028, 1, 1, 1, 6); m.cor(CREME, M.pintura); }
  m.cor(ROSA); bola(m, 0, n[1] + 0.02, n[2] + 0.1, 0.25, 1.1, 0.72, 0.7, 16); m.cor('#ffd3d2'); bola(m, -0.07, n[1] + 0.09, n[2] + 0.24, 0.06, 1.4, 0.7, 0.5, 8);
  for (const s of [-1, 1]) for (const [k, y0, y1] of [[0, 1.26, 1.5], [1, 1.14, 1.12], [2, 1.02, 0.78]]) { m.cor(OURO, M.metal); mangueira(m, [0.72, 1.15, 1.6, 1.95, 2.14].map((x, i) => { const p = naCara(s * x, y0 + ((y1 - y0) * i) / 4, 0.09 + (i === 4 ? 0.1 : 0)); return p; }), 0.034 - k * 0.003, 16, 6); }
  // Limpa-trilhos, em leque.
  m.cor(FERRO, M.metal); for (let i = -6; i <= 6; i++) { const a = naCara(i * 0.29, 0.72, 0.03), b = naCara(i * 0.29, 0.36, 0.16); b[1] = 0.27; barra(m, a, b, 0.11, 0.08, true); } m.cor(OURO, M.metal); mangueira(m, Array.from({ length: 15 }, (_, i) => naCara(-1.95 + i * 0.2786, 0.74, 0.06)), 0.06, 40, 8);
  // Para-brisa em duas folhas, com sobrancelha.
  m.noLugar(0, 0, V.z, 0, () => {
    m.cor(CREME, M.pintura).quad([n3(-1.9, 2.4, 0), n3(1.9, 2.4, 0), n3(1.9, CALHA, 0), n3(-1.9, CALHA, 0)], [0, 0, 1]);
    for (const s of [-1, 1]) m.noLugar(s * 0.9, 0, 0, 0, () => { const at = (g: number) => vao(1.5, 1.12, 3.72, 0.28, g); m.cor('#22394a', M.vidroLiso).parede(at(0), null, 0.015).cor(OURO, M.metal).faixa([{ p: at(0.11), z: 0, nz: 0.1 }, { p: at(0.09), z: 0.07, nz: 0.8 }, { p: at(0), z: 0.06, nz: 1 }, { p: at(0), z: 0.01, nz: 0 }], 1); m.cor(ESCURO); barra(m, n3(s * 0.45, 3.76, 0.07), n3(-s * 0.25, 4.45, 0.07), 0.04, 0.03); });
    m.cor(OURO, M.metal); mangueira(m, [n3(-1.75, 4.88, 0.04), n3(-0.9, 4.98, 0.12), n3(0, 4.92, 0.14), n3(0.9, 4.98, 0.12), n3(1.75, 4.88, 0.04)], 0.06, 20, 8);
  });
  // Orelhas, buzinas e número.
  for (const s of [-1, 1]) {
    const o = n3(s * 1.5, V.cima - 0.12, V.z - 0.95), orelha = (k: number, z: number, c: string) => { m.cor(c, M.liso); chapa(m, (u, v) => { const a = (u - 0.5) * Math.PI * 2, r = (1 - v) ** 0.8; return [o[0] + Math.sin(a) * 0.56 * r * k + s * v * 0.16, o[1] + v * 0.98 * k + (1 - k) * 0.12, o[2] + Math.cos(a) * 0.2 * r * k + z]; }, 18, 7, [o[0], o[1] + 0.3, o[2] + z]); };
    orelha(1, 0, cor); orelha(0.68, 0.09, ROSA);
    m.cor(OURO, M.metal); roda(m, s * 0.24, V.cima + 0.2, V.z - 0.75, 0.05, 0.6, 'z', 10); roda(m, s * 0.24, V.cima + 0.2, V.z - 0.36, 0.06, 0.24, 'z', 14, 0.17); barra(m, n3(s * 0.24, V.cima, V.z - 0.85), n3(s * 0.24, V.cima + 0.2, V.z - 0.85), 0.06);
  }
}
/** Frente fechada da locomotiva: cabine do maquinista, com porta e quadro de aviso do lado de dentro. */
function cabine(m: Massa, cor: string) {
  for (const s of [-1, 1]) quina(m, s, 1, cor); const z = V.aberto;
  m.noLugar(0, 0, z, Math.PI, () => {
    m.cor(MADEIRA, M.dentro).quad([n3(-V.w, V.chao, 0), n3(V.w, V.chao, 0), n3(V.w, FAIXA, 0), n3(-V.w, FAIXA, 0)], [0, 0, 1], [0.7, 0.7, 1, 1]).cor('#fff3da', M.dentro).quad([n3(-V.w, FAIXA, 0), n3(V.w, FAIXA, 0), n3(V.w, V.teto, 0), n3(-V.w, V.teto, 0)], [0, 0, 1]).cor(OURO, M.metal).placa(V.w * 2, 0.08, 0.05, 0, FAIXA, 0, 0.02);
    m.cor(cor, M.dentro).placa(1.5, 3.3, 0.08, 0, 3.02, 0, 0.03); const at = (g: number) => vao(0.8, 0.8, 3.4, 0.4, g); m.cor('#22394a', M.vidroLiso).parede(at(0), null, 0.1).cor(OURO, M.metal).faixa([{ p: at(0.1), z: 0.08, nz: 0.2 }, { p: at(0.08), z: 0.13, nz: 0.9 }, { p: at(0), z: 0.12, nz: 1 }, { p: at(0), z: 0.09, nz: 0 }], 1); bola(m, 0.55, 2.7, 0.14, 0.08);
    for (const [x, c, t] of [[-1.55, '#2f9694', 0.2], [1.55, '#efb02c', -0.15]] as const) { m.cor('#fff8e8', M.dentro).placa(0.95, 1.25, 0.04, x, 3.75, 0, 0.015); m.cor(c, M.dentro).placa(0.8, 0.72, 0.015, x, 3.95, 0.04, 0.005); m.cor('#fff3da', M.dentro); pata(m, x + t * 0.2, 3.95, 0.06, 0.22); for (const y of [3.46, 3.32]) m.cor(ESCURO).ripa(0.6, 0.05, 0.005, x, y, 0.04); }
  });
}
/** Traseira do último vagão: lanternas. O rabo é uma peça à parte, que balança. */
function traseira(m: Massa) { for (const s of [-1, 1]) for (const y of [2.05, 4.6]) { m.cor(OURO, M.metal); roda(m, s * 1.55, y, -V.z - 0.04, 0.24, 0.12, 'z', 18); m.cor('#ff4a3d', M.luz); bola(m, s * 1.55, y, -V.z - 0.1, 0.18, 1, 1, 0.5, 12); } }
function rabo(m: Massa, cor: string) { const p: V3[] = [[0, 0, 0], [0, 0.12, -0.5], [0, 0.62, -0.95], [0, 1.35, -1.02], [0, 1.95, -0.72], [0, 2.2, -0.28]], c = new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))), n = 9; for (let i = 0; i < n; i++) { const k = new THREE.CatmullRomCurve3(Array.from({ length: 4 }, (_, j) => c.getPoint((i + j / 3) / n))); m.cor(i === n - 1 ? CREME : i % 2 ? '#f08a72' : cor).forma(new THREE.TubeGeometry(k, 5, 0.17, 10)); } const f = c.getPoint(1); m.cor(CREME); bola(m, f.x, f.y, f.z, 0.17, 1, 1, 1, 12); }
/** Truque: a armação das quatro rodas. O meio fica entre elas, na altura do trilho. */
function truque(m: Massa) {
  const y = TRILHO.trilho + 0.5; m.cor(FERRO, M.metal); bloco(m, -1, 1, y - 0.12, y + 0.16, -0.28, 0.28);
  for (const s of [-1, 1]) { barra(m, n3(s * 1.52, y + 0.02, -1.5), n3(s * 1.52, y + 0.02, 1.5), 0.13, 0.2, true); for (const z of [-0.95, 0.95]) { m.cor(OURO, M.metal); roda(m, s * 1.6, y, z, 0.13, 0.1, 'x', 12); m.cor(FERRO, M.metal); } m.cor('#e2574c', M.metal); for (let i = 0; i < 4; i++) anel(m, s * 1.52, y + 0.02 - 0.18 + i * 0.1, 0, 0.13, 0.03, 'y', 12); m.cor(FERRO, M.metal); }
}
function eixo(m: Massa) { m.cor(FERRO, M.metal); cano(m, n3(-1.4, 0, 0), n3(1.4, 0, 0), 0.07, 8); for (const s of [-1, 1]) { m.cor('#8a95a5', M.metal); roda(m, s * TRILHO.bitola, 0, 0, 0.5, 0.2, 'x', 24); roda(m, s * (TRILHO.bitola - 0.12), 0, 0, 0.56, 0.06, 'x', 24); m.cor(ESCURO); roda(m, s * (TRILHO.bitola + 0.005), 0, 0, 0.37, 0.205, 'x', 20); m.cor(OURO, M.metal); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, x = s * (TRILHO.bitola + 0.115); barra(m, n3(x, 0, 0), n3(x, Math.cos(a) * 0.4, Math.sin(a) * 0.4), 0.09, 0.03); } roda(m, s * (TRILHO.bitola + 0.12), 0, 0, 0.12, 0.06, 'x', 12); } }

/** Monta as formas de um vagão. Separado da classe para a foto de teste usar também. */
function vagao(i: number) {
  const m = new Massa(), vidro = new Massa(), cor = CORES[i]; chassi(m, cor);
  for (const f of [-1, 1]) { if (!i && f > 0) { cabine(m, cor); for (const s of [-1, 1]) parede(m, vidro, s, f, cor, true); continue; } const fim = f < 0 && i === TREM.vagoes - 1; ponta(m, f, cor, !fim); if (!fim) engate(m, f); for (const s of [-1, 1]) parede(m, vidro, s, f, cor, false); }
  if (!i) cara(m, cor); if (i === TREM.vagoes - 1) traseira(m); enfeites(m, cor); return { m, vidro };
}

const P: Ponto = { x: 0, z: 0, dx: 0, dz: 0, curva: 0 }, MX = new THREE.Matrix4(), MY = new THREE.Matrix4();
/** O trem inteiro. Tudo sai da hora da sala. */
export class TremVisto {
  readonly group = new THREE.Group(); private g = Array.from({ length: TREM.vagoes }, () => giro()); private vagoes: THREE.Group[] = []; private truques: THREE.InstancedMesh; private eixos: THREE.InstancedMesh; private rabo: THREE.Mesh; private luz: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private poca: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private piso: THREE.ShaderMaterial; private olhos: THREE.Sprite[] = []; private vidro = new THREE.MeshStandardMaterial({ color: '#cfeaf2', roughness: 0.08, transparent: true, opacity: 0.24, depthWrite: false });
  constructor(private city: City) {
    const tinta = tintaViva({ corte: 0, raio: 0, tinta: false, mexe: false, solto: true }), nome = pintura(1024, 96, (g) => { g.fillStyle = '#fff1c9'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 78px "Baloo 2", sans-serif'; g.letterSpacing = '14px'; g.fillText('EXPRESSO BIGODE', 512, 54); }), letra = new THREE.MeshStandardMaterial({ map: nome, transparent: true, roughness: 0.5, emissive: '#ffffff', emissiveMap: nome, emissiveIntensity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    for (let i = 0; i < TREM.vagoes; i++) {
      const { m, vidro } = vagao(i), g = new THREE.Group(), corpo = new THREE.Mesh(m.pronta(), tinta); corpo.castShadow = corpo.receiveShadow = true; g.add(corpo); if (vidro.tris) { const v = new THREE.Mesh(vidro.pronta(), this.vidro); v.renderOrder = 2; g.add(v); }
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.4875), letra); p.position.set(s * (V.w + 0.045), 0.985, 0); p.rotation.y = (s * Math.PI) / 2; g.add(p); } this.vagoes.push(g); this.group.add(g);
    }
    const r = new Massa(); rabo(r, CORES[3]); this.rabo = new THREE.Mesh(r.pronta(), tinta); this.rabo.castShadow = true; this.rabo.position.set(0, 0.95, -V.z + 0.05); const cabo = new Massa(); cabo.cor(OURO, M.metal); anel(cabo, 0, 0.95, -V.z - 0.03, 0.26, 0.08, 'z', 20); for (const s of [-1, 1]) roda(cabo, s * 1.45, 0.95, -V.z - 0.04, 0.2, 0.1, 'z', 16); this.vagoes[3].add(this.rabo, new THREE.Mesh(cabo.pronta(), tinta));
    const t = new Massa(), e = new Massa(); truque(t); eixo(e); this.truques = new THREE.InstancedMesh(t.pronta(), tinta, TREM.vagoes * 2); this.eixos = new THREE.InstancedMesh(e.pronta(), tinta, TREM.vagoes * 4); for (const q of [this.truques, this.eixos]) { q.frustumCulled = false; this.group.add(q); }
    // Farol: dois fachos, a mancha de luz no trilho e o brilho dos olhos.
    const facho = (frag: string) => new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec2 u; varying vec3 n, o; void main() { u = uv; vec4 w = modelMatrix * vec4(position, 1.); o = cameraPosition - w.xyz; n = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform float k; varying vec2 u; varying vec3 n, o; void main() { ${frag} }` });
    const cone = new THREE.CylinderGeometry(0.42, 5.2, 34, 28, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 17); this.luz = new THREE.Mesh(cone, facho('float b = abs(dot(normalize(n), normalize(o))); gl_FragColor = vec4(vec3(1., .88, .62) * k * pow(u.y, 2.2) * smoothstep(0., .75, b) * .34, 1.);')); this.luz.position.set(0, 1.98, V.z + 2.2); this.luz.rotation.x = 0.035;
    this.poca = new THREE.Mesh(new THREE.PlaneGeometry(7, 30).rotateX(-Math.PI / 2).translate(0, 0, 15), facho('float x = abs(u.x - .5) * 2.; gl_FragColor = vec4(vec3(1., .86, .58) * k * smoothstep(1., .2, x) * smoothstep(0., .35, u.y) * u.y * .5, 1.);')); this.poca.position.set(0, 0.26, V.z + 2.6);
    const halo = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgb(255 240 205 / .9)'); f.addColorStop(0.3, 'rgb(255 220 150 / .28)'); f.addColorStop(1, 'rgb(255 210 130 / 0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return c; })());
    for (const s of [-1, 1]) { const [x, y, z] = naCara(s * 1.02, 1.98), o = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); o.position.set(x, y, z + 0.55); this.olhos.push(o); this.vagoes[0].add(o); } this.vagoes[0].add(this.luz, this.poca);
    // Claridade das lâmpadas no chão de cada vagão.
    this.piso = facho('vec2 q = abs(u - .5) * 2.; gl_FragColor = vec4(vec3(1., .72, .42) * k * smoothstep(1.05, .2, q.x) * smoothstep(1.02, .7, q.y) * .3, 1.);'); for (const v of this.vagoes) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 12.4).rotateX(-Math.PI / 2), this.piso); p.position.y = V.chao + 0.015; v.add(p); }
  }
  /** @param hora relógio da sala, em segundos @param noite de 0 a 1 */
  update(hora: number, noite: number, olho: THREE.Vector3) {
    const { s } = trem(hora), L = this.city.moveis; for (let i = 0; i < TREM.vagoes; i++) { const g = this.g[i], v = this.vagoes[i]; L[i].em!(hora, g); v.position.set(g.x, g.y, g.z); v.rotation.y = Math.atan2(g.s, g.c); }
    const gira = (s / 0.5) % (Math.PI * 2); let k = 0, e = 0;
    for (let i = 0; i < TREM.vagoes; i++) for (const f of [1, -1]) { caminho(s - i * PASSO + f * TREM.rodas, P); MX.makeRotationY(Math.atan2(P.dx, P.dz)).setPosition(P.x, TRILHO.y, P.z); this.truques.setMatrixAt(k++, MX); for (const z of [0.95, -0.95]) this.eixos.setMatrixAt(e++, MY.makeRotationX(gira).setPosition(0, TRILHO.trilho + 0.5, z).premultiply(MX)); }
    this.truques.instanceMatrix.needsUpdate = this.eixos.instanceMatrix.needsUpdate = true; this.rabo.rotation.set(Math.sin(hora * 2.1) * 0.06, Math.sin(hora * 3.1) * 0.3, Math.sin(hora * 2.4) * 0.14);
    this.luz.material.uniforms.k.value = noite; this.poca.material.uniforms.k.value = this.piso.uniforms.k.value = noite; this.luz.visible = this.poca.visible = noite > 0.02;
    const d = olho.distanceTo(this.vagoes[0].position), frente = Math.max(0, ((olho.x - this.vagoes[0].position.x) * this.g[0].s + (olho.z - this.vagoes[0].position.z) * this.g[0].c) / Math.max(1, d)); for (const o of this.olhos) { o.material.opacity = (0.12 + 0.88 * noite) * frente; o.scale.setScalar(Math.max(2.2, d * 0.045)); }
  }
}
