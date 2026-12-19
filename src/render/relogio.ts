import * as THREE from 'three';
import type { City } from '../sim/city';
import { RELOGIO } from '../sim/marcos';
import { giro, type Peca } from '../sim/moveis';
import { anel, bloco, bola, brilhos, cano, chapa, pata, pintura, roda, type V3 } from './formas';
import { M, Massa, tintaViva, volta, type P2 } from './massa';

// O relógio vazado, em cima de um prédio. As medidas são as de `RELOGIO`, as mesmas em que os bichos batem.
// Tudo é feito de frente: x para a direita, y para cima e z para quem olha. O meio do aro é a origem.

const TURQUESA = '#2f9694', CORAL = '#e2574c', OURO = '#f2bf55', CLARO = '#fff3dc', CREME = '#f1dfc0', NOITE = '#27264a', ROSA = '#f4a49a', LUZ = '#ffe6ae';
/** Passa um perfil (distância do meio, frente) em volta do eixo z. Cada trecho tem a sua cor. `dentro` é um ponto do miolo da peça. */
export function torno(m: Massa, p: P2[], n: number, miolo: P2, pinta?: (a: number) => number) {
  for (let i = 0; i + 1 < p.length; i++) { const [r0, z0] = p[i], [r1, z1] = p[i + 1]; let nr = z1 - z0, nz = -(r1 - r0); const l = Math.hypot(nr, nz); if (l < 1e-6) continue; nr /= l; nz /= l; if (nr * ((r0 + r1) / 2 - miolo[0]) + nz * ((z0 + z1) / 2 - miolo[1]) < 0) { nr = -nr; nz = -nz; }
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, at = (r: number, t: number, z: number): V3 => [Math.sin(t) * r, Math.cos(t) * r, z], no = (t: number): V3 => [Math.sin(t) * nr, Math.cos(t) * nr, nz], s = pinta?.((a + b) / 2) ?? 1; m.quad([at(r0, a, z0), at(r0, b, z0), at(r1, b, z1), at(r1, a, z1)], [no(a), no(b), no(b), no(a)], [s, s, s, s]); } }
  return m;
}
/** Desenho chapado e grosso, de quina macia, com a frente e as costas iguais. */
function recorte(m: Massa, s: THREE.Shape, g: number, quina: number, z = 0) { return m.forma(new THREE.ExtrudeGeometry(s, { depth: g * 2 - quina * 2, bevelEnabled: true, bevelThickness: quina, bevelSize: quina, bevelOffset: -quina, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, z - g + quina)); }

function aro(m: Massa) {
  const { r0, r1, w } = RELOGIO, n = 120, meio: P2 = [(r0 + r1) / 2, 0];
  m.cor(TURQUESA, M.pintura); torno(m, [[r1 - 0.5, w], [r1 - 0.12, w - 0.12], [r1, w - 0.5], [r1, 0.55]], n, meio); torno(m, [[r1 - 0.5, -w], [r1 - 0.12, -w + 0.12], [r1, -w + 0.5], [r1, -0.55]], n, meio); m.cor(CLARO, M.reboco); torno(m, [[r1, 0.55], [r1 - 0.14, 0.5], [r1 - 0.14, -0.5], [r1, -0.55]], n, [r1 + 1, 0]);
  // Por dentro: faixa clara com losangos dourados, que a pessoa vê ao atravessar.
  m.cor(CREME, M.reboco); torno(m, [[r0, w - 0.4], [r0, -w + 0.4]], n, meio); m.cor(TURQUESA, M.pintura); for (const s of [-1, 1]) torno(m, [[r0, s * (w - 0.4)], [r0 + 0.08, s * (w - 0.08)], [r0 + 0.3, s * w]], n, meio);
  for (const s of [-1, 1]) {
    // Mostrador de esmalte, afundado entre dois frisos dourados.
    m.cor(CLARO, M.pintura); torno(m, [[r0 + 0.3, s * (w - 0.16)], [r1 - 0.5, s * (w - 0.16)]], n, [meio[0], 0]); m.cor(OURO, M.metal); anel(m, 0, 0, s * (w - 0.06), r0 + 0.3, 0.13, 'z', n); anel(m, 0, 0, s * (w - 0.06), r1 - 0.5, 0.13, 'z', n); anel(m, 0, 0, s * (w - 0.12), r1 - 0.86, 0.035, 'z', n);
    const z = s * (w - 0.16); for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), hora = i % 5 === 0;
      if (!hora) { m.cor(NOITE); roda(m, q * (r1 - 0.68), c * (r1 - 0.68), z, 0.055, 0.08, 'z', 8); continue; }
      if (i % 15 === 0) { const R = (r0 + r1) / 2 - 0.08; m.cor(OURO, M.metal); roda(m, q * R, c * R, z + s * 0.05, 1, 0.22, 'z', 34); m.cor(i ? TURQUESA : CORAL, M.pintura); roda(m, q * R, c * R, z + s * 0.1, 0.86, 0.2, 'z', 34); m.noLugar(0, 0, 0, s < 0 ? Math.PI : 0, () => { m.cor(CLARO); pata(m, s * q * R, c * R, w + 0.06, 0.6); }); }
      else m.em(new THREE.Matrix4().makeRotationZ(-a), () => { m.cor(NOITE, M.pintura); bloco(m, -0.2, 0.2, r0 + 0.62, r1 - 1.02, Math.min(z, z + s * 0.14), Math.max(z, z + s * 0.14), 0.95); m.cor(OURO, M.metal); roda(m, 0, r0 + 0.62, z + s * 0.05, 0.2, 0.2, 'z', 16); roda(m, 0, r1 - 1.02, z + s * 0.05, 0.2, 0.2, 'z', 16); }); }
  }
  for (let i = 0; i < 48; i++) m.em(new THREE.Matrix4().makeRotationZ(-(i / 48) * Math.PI * 2), () => { m.cor(i % 2 ? OURO : CORAL, M.pintura); const y = r0 - 0.02; m.quad([[0, y, 0.62], [0.36, y, 0], [0, y, -0.62], [-0.36, y, 0]], [0, -1, 0]); });
}
/** Lâmpadas na beirada do aro, uma a cada 15 graus, dos dois lados. */
const LAMPADAS = Array.from({ length: 24 }, (_, i) => { const a = ((i + 0.5) / 24) * Math.PI * 2, r = RELOGIO.r1 - 0.24; return [Math.sin(a) * r, Math.cos(a) * r] as P2; });
function lampadas(m: Massa) { for (const [x, y] of LAMPADAS) for (const s of [-1, 1]) { const z = s * (RELOGIO.w - 0.06); m.cor(OURO, M.metal); roda(m, x, y, z, 0.2, 0.14, 'z', 14); m.cor(LUZ, M.luz); bola(m, x, y, z + s * 0.12, 0.16, 1, 1, 1, 10); } }
/** Orelhas de gato no alto do aro: o relógio inteiro vira uma cara. */
function orelhas(m: Massa) {
  const { r1, orelha, orelhas: [[w, a], [, , b]] } = RELOGIO, forma = (k: number, y0: number, alto: number) => { const s = new THREE.Shape(); s.moveTo(-w * k, y0); s.quadraticCurveTo(-w * 0.82 * k, y0 + alto * 0.62, -0.34 * k, y0 + alto * 0.97); s.quadraticCurveTo(0, y0 + alto * 1.04, 0.34 * k, y0 + alto * 0.97); s.quadraticCurveTo(w * 0.82 * k, y0 + alto * 0.62, w * k, y0); s.closePath(); return s; };
  for (const s of [-1, 1]) m.em(new THREE.Matrix4().makeRotationZ(s * orelha), () => { m.cor(TURQUESA, M.pintura); recorte(m, forma(1.12, r1 + a, b - a + 0.1), 0.8, 0.2); m.cor(ROSA, M.pintura); recorte(m, forma(0.66, r1 + 0.1, (b - 0.1) * 0.78), 0.87, 0.08); });
}
/** Ponteiros: o dos minutos é uma pata comprida, e o das horas um peixe. */
function pataPonteiro(m: Massa) {
  const { ate, atras, w, x, g } = RELOGIO.minuto, s = new THREE.Shape(), k = w; s.moveTo(-0.2, -atras + 0.5); s.lineTo(-0.3, ate - 1.9); s.quadraticCurveTo(-k, ate - 1.7, -k, ate - 1.05); s.quadraticCurveTo(-k, ate - 0.35, -0.28, ate - 0.12); s.quadraticCurveTo(0, ate + 0.02, 0.28, ate - 0.12); s.quadraticCurveTo(k, ate - 0.35, k, ate - 1.05); s.quadraticCurveTo(k, ate - 1.7, 0.3, ate - 1.9); s.lineTo(0.2, -atras + 0.5); s.closePath();
  m.cor(NOITE, M.pintura); recorte(m, s, g, 0.07, x); roda(m, 0, -atras + 0.5, x, 0.5, g * 2, 'z', 24); for (const d of [-1, 1]) m.noLugar(0, 0, 0, d < 0 ? Math.PI : 0, () => { const z = d * x + g; m.cor(LUZ, M.luz); bloco(m, -0.09, 0.09, 0.9, ate - 2.2, z - 0.02, z + 0.03); m.cor(ROSA); pata(m, 0, ate - 0.98, z + 0.012, 0.4); m.cor(OURO, M.metal); roda(m, 0, -atras + 0.5, z, 0.26, 0.06, 'z', 18); });
}
function peixePonteiro(m: Massa) {
  const { ate, atras, w, x, g } = RELOGIO.hora, s = new THREE.Shape(); s.moveTo(-w, -atras); s.quadraticCurveTo(0, -atras + 0.55, w, -atras); s.quadraticCurveTo(0.4, -0.7, 0.26, 0.2); s.lineTo(0.24, 2.2); s.quadraticCurveTo(w * 1.02, 3.1, w, 4.2); s.quadraticCurveTo(w * 0.86, 5.6, 0, ate); s.quadraticCurveTo(-w * 0.86, 5.6, -w, 4.2); s.quadraticCurveTo(-w * 1.02, 3.1, -0.24, 2.2); s.lineTo(-0.26, 0.2); s.quadraticCurveTo(-0.4, -0.7, -w, -atras);
  m.cor(CORAL, M.pintura); recorte(m, s, g, 0.07, x); for (const d of [-1, 1]) m.noLugar(0, 0, 0, d < 0 ? Math.PI : 0, () => { const z = d * x + g; m.cor(LUZ, M.luz); for (let i = 0; i < 4; i++) bloco(m, -0.36 + i * 0.03, 0.36 - i * 0.03, 2.9 + i * 0.5, 3.04 + i * 0.5, z - 0.02, z + 0.03); m.cor(CLARO); roda(m, d * 0.24, 5.25, z, 0.16, 0.05, 'z', 16); m.cor(NOITE); roda(m, d * 0.24, 5.28, z + 0.02, 0.08, 0.06, 'z', 12); });
}
/** Miolo e os tirantes finos que o seguram no aro. */
function miolo(m: Massa) {
  const { miolo: r, mioloW: w, r0 } = RELOGIO; for (const s of [-1, 1]) { m.cor(OURO, M.metal); torno(m, [[0.2, s * w], [r - 0.35, s * w], [r - 0.1, s * (w - 0.12)], [r - 0.1, s * (w - 0.16)]], 36, [0, 0]); m.cor(CORAL, M.pintura); chapa(m, (u, v) => { const t = u * Math.PI * 2, q = 0.7 * Math.sin(v * Math.PI / 2); return [Math.cos(t) * q, Math.sin(t) * q, s * (w - 0.05 + 0.24 * Math.cos(v * Math.PI / 2))]; }, 24, 5, [0, 0, 0]); m.cor('#8a95a5', M.metal); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; cano(m, [Math.sin(a) * (r - 0.15), Math.cos(a) * (r - 0.15), s * (w - 0.04)], [Math.sin(a) * (r0 + 0.05), Math.cos(a) * (r0 + 0.05), s * 1.15], 0.05, 6); } } m.cor(OURO, M.metal); roda(m, 0, 0, 0, 0.42, w * 2 - 0.1, 'z', 20);
}
const letreiro = () => pintura(1024, 160, (g) => { g.fillStyle = '#27264a'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#f2bf55'; g.lineWidth = 10; g.strokeRect(12, 12, 1000, 136); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3dc'; g.font = '800 92px "Baloo 2", sans-serif'; g.fillText('SETE VIDAS, 24 HORAS', 512, 88); });
/** O pé e os dois ombros. Aqui a origem é o telhado. */
function pe(m: Massa, group: THREE.Group) {
  const { pe: p, ombro: o } = RELOGIO, planta = (w: number, d: number, x = 0) => volta(w, d, 0.16, 2).map((t) => ({ ...t, x: t.x + x }));
  m.cor(CREME, M.pedra).perfil(planta(p.w * 2 - 0.3, p.z * 2 - 0.3), [[0.3, 0], [0.3, 0.35], [0.15, 0.5], [0.05, 0.55], [0.05, p.alto - 0.5], [0.15, p.alto - 0.42], [0.15, p.alto - 0.08], [0.1, p.alto]], (_o, _y, k) => (k < 2 ? 0.8 : 1)).piso(p.w * 2 - 0.2, p.z * 2 - 0.2, p.alto); const t = letreiro(), mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 });
  for (const s of [0, Math.PI]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.1875), mat); q.position.set(0, 1.12, (s ? -1 : 1) * (p.z - 0.02)); q.rotation.y = s; group.add(q); }
  for (const s of [-1, 1]) {
    const x = s * (o.de + o.ate) / 2, w = o.ate - o.de, d = o.z * 2; m.cor(CREME, M.pedra).perfil(planta(w - 0.4, d - 0.4, x), [[0.4, 0], [0.4, 0.5], [0.2, 0.75], [0.06, 0.8], [0.06, o.alto - 1], [0.2, o.alto - 0.8], [0.2, o.alto - 0.3], [0.1, o.alto - 0.3], [0.1, o.alto]], (_o, _y, k) => (k < 2 ? 0.8 : 1)).piso(w - 0.2, d - 0.2, o.alto, x);
    for (const f of [-1, 1]) m.noLugar(0, 0, 0, f < 0 ? Math.PI : 0, () => { const z = o.z - 0.14, cx = f * x; m.cor(TURQUESA, M.pintura).placa(w - 1, o.alto - 3, 0.1, cx, o.alto / 2, z, 0.04); m.cor(OURO, M.metal); for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 4.2, b = ((i + 1) / 30) * Math.PI * 4.2, q = (k: number): V3 => [cx + f * s * Math.cos(k) * (1.02 - k * 0.062), o.alto / 2 + 0.7 + Math.sin(k) * (1.02 - k * 0.062), z + 0.12]; cano(m, q(a), q(b), 0.075, 6); } m.cor(CORAL, M.pintura); roda(m, cx, o.alto / 2 - 1.35, z + 0.1, 0.5, 0.1, 'z', 24); m.cor(CLARO); pata(m, cx, o.alto / 2 - 1.37, z + 0.155, 0.32); });
  }
}

export class RelogioVisto {
  readonly group = new THREE.Group(); private ponteiros: THREE.Mesh[] = []; private pecas: Peca[]; private g = giro();
  constructor(city: City) {
    const grupo = city.grupos[0], teto = grupo.y - RELOGIO.meio, m = new Massa(), p = new Massa(), mat = tintaViva({ corte: 0, raio: 0, tinta: false, mexe: false, solto: true }); this.pecas = grupo.pecas.slice(0, 2);
    aro(m); lampadas(m); orelhas(m); miolo(m); const chao = new THREE.Group(); pe(p, chao); const corpo = new THREE.Mesh(m.pronta(), mat), base = new THREE.Mesh(p.pronta(), tintaViva()); chao.add(base); chao.position.y = -RELOGIO.meio;
    for (const faz of [peixePonteiro, pataPonteiro]) { const q = new Massa(); faz(q); const o = new THREE.Mesh(q.pronta(), mat); this.ponteiros.push(o); this.group.add(o); }
    for (const o of [corpo, base, ...this.ponteiros]) o.castShadow = o.receiveShadow = true; this.group.add(corpo, chao, brilhos(LAMPADAS.flatMap(([x, y]) => [-1, 1].map((s): V3 => [x, y, s * (RELOGIO.w + 0.1)])), 2));
    this.group.position.set(grupo.x, teto + RELOGIO.meio, grupo.z); this.group.rotation.y = RELOGIO.giro + Math.PI / 2;
  }
  /** @param hora relógio da sala, em segundos */
  update(hora: number) { this.pecas.forEach((p, i) => { p.em!(hora, this.g); this.ponteiros[i].rotation.z = Math.atan2(this.g.rs, this.g.rc); }); }
}
