import * as THREE from 'three';
import { shared } from './daylight';
import { GLSL_LUZ, luz } from './luzes';
import type { Massa } from './massa';

// Peças de oficina: barras, canos e chapas curvas, para o trem, o trilho, o guindaste e a obra.

export type V3 = [number, number, number];
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), cima = new THREE.Vector3(0, 1, 0), lado = new THREE.Vector3(1, 0, 0);
/** Barra quadrada de um ponto a outro. `h` é a grossura em pé. */
export function barra(m: Massa, a: V3, b: V3, w: number, h = w, pontas = false) {
  A.set(...a); B.set(...b); D.subVectors(B, A).normalize(); S.crossVectors(Math.abs(D.y) > 0.95 ? lado : cima, D).normalize(); U.crossVectors(D, S);
  const p = (o: THREE.Vector3, x: number, y: number): V3 => [o.x + S.x * x + U.x * y, o.y + S.y * x + U.y * y, o.z + S.z * x + U.z * y], X = w / 2, Y = h / 2, c: [number, number][] = [[X, -Y], [X, Y], [-X, Y], [-X, -Y]];
  for (const [i, [nx, ny]] of ([[1, 0], [0, 1], [-1, 0], [0, -1]] as [number, number][]).entries()) { const [x0, y0] = c[i], [x1, y1] = c[(i + 1) % 4], n: V3 = [S.x * nx + U.x * ny, S.y * nx + U.y * ny, S.z * nx + U.z * ny], s = n[1] < -0.5 ? 0.66 : n[1] > 0.5 ? 1.06 : 0.92; m.quad([p(A, x0, y0), p(A, x1, y1), p(B, x1, y1), p(B, x0, y0)], n, [s, s, s, s]); }
  if (pontas) { m.quad(c.map(([x, y]) => p(A, x, y)) as [V3, V3, V3, V3], [-D.x, -D.y, -D.z]); m.quad(c.map(([x, y]) => p(B, x, y)) as [V3, V3, V3, V3], [D.x, D.y, D.z]); }
  return m;
}
const Q = new THREE.Quaternion();
/** Cano redondo de um ponto a outro. */
export function cano(m: Massa, a: V3, b: V3, r: number, lados = 8) { A.set(...a); B.set(...b); const l = A.distanceTo(B); D.subVectors(B, A).normalize(); Q.setFromUnitVectors(cima, D); return m.forma(new THREE.CylinderGeometry(r, r, l, lados, 1, true).applyQuaternion(Q).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)); }
/** Cano que passa por vários pontos, macio. */
export const mangueira = (m: Massa, p: V3[], r: number, passos = 14, lados = 6) => m.forma(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v))), passos, r, lados));
export const bola = (m: Massa, x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, n = 14) => m.forma(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(sx, sy, sz).translate(x, y, z), (t) => 0.78 + 0.26 * t);
/** Cilindro deitado ou em pé. `eixo` diz para onde ele aponta. */
export function roda(m: Massa, x: number, y: number, z: number, r: number, l: number, eixo: 'x' | 'y' | 'z', n = 18, r2 = r) { const g = new THREE.CylinderGeometry(r2, r, l, n); if (eixo === 'x') g.rotateZ(-Math.PI / 2); if (eixo === 'z') g.rotateX(Math.PI / 2); return m.forma(g.translate(x, y, z)); }
export function anel(m: Massa, x: number, y: number, z: number, r: number, fio: number, eixo: 'x' | 'y' | 'z', n = 24) { const g = new THREE.TorusGeometry(r, fio, 8, n); if (eixo === 'x') g.rotateY(Math.PI / 2); if (eixo === 'y') g.rotateX(Math.PI / 2); return m.forma(g.translate(x, y, z)); }
/** Caixa com as seis faces, de canto a canto. */
export function bloco(m: Massa, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, baixo = 0.7) {
  m.quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]).quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [baixo, baixo, baixo, baixo]);
  for (const s of [-1, 1]) { const x = s > 0 ? x1 : x0, z = s > 0 ? z1 : z0; m.quad([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [s, 0, 0], [baixo, baixo, 1, 1]).quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, s], [baixo, baixo, 1, 1]); }
  return m;
}
/** Chapa curva: `f` dá o ponto para `u` e `v` de 0 a 1. A normal sai da própria forma, e `pinta` troca a cor antes de cada fileira. `fora` é um ponto de dentro da peça, para saber que lado é o de fora. */
export function chapa(m: Massa, f: (u: number, v: number) => V3, nu: number, nv: number, dentro: V3, pinta?: (v: number) => void, shade: (p: V3) => number = () => 1) {
  const e = 1e-3, n = (u: number, v: number): V3 => {
    const a = f(Math.max(0, u - e), v), b = f(Math.min(1, u + e), v), c = f(u, Math.max(0, v - e)), d = f(u, Math.min(1, v + e)), p = f(u, v); A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]); D.crossVectors(A, B);
    if (D.lengthSq() < 1e-16) D.set(p[0] - dentro[0], p[1] - dentro[1], p[2] - dentro[2]); D.normalize(); if (D.x * (p[0] - dentro[0]) + D.y * (p[1] - dentro[1]) + D.z * (p[2] - dentro[2]) < 0) D.negate(); return [D.x, D.y, D.z];
  };
  const P = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => f(i / nu, j / nv))), N = P.map((l, j) => l.map((_, i) => n(i / nu, j / nv)));
  for (let j = 0; j < nv; j++) { pinta?.((j + 0.5) / nv); for (let i = 0; i < nu; i++) m.quad([P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]], [N[j][i], N[j][i + 1], N[j + 1][i + 1], N[j + 1][i]], [shade(P[j][i]), shade(P[j][i + 1]), shade(P[j + 1][i + 1]), shade(P[j + 1][i])]); }
  return m;
}
/** Patinha, a marca da cidade, deitada no plano da frente (z). */
export function pata(m: Massa, x: number, y: number, z: number, s: number) { for (const [a, b, rx, ry] of [[0, -0.25, 0.62, 0.5], [-0.72, 0.28, 0.24, 0.32], [-0.26, 0.66, 0.25, 0.34], [0.26, 0.66, 0.25, 0.34], [0.72, 0.28, 0.24, 0.32]]) for (let i = 0; i < 12; i++) { const at = (k: number): V3 => { const t = (k / 12) * Math.PI * 2; return [x + (a + Math.cos(t) * rx) * s, y + (b + Math.sin(t) * ry) * s, z]; }; m.tri([[x + a * s, y + b * s, z], at(i), at(i + 1)], [[0, 0, 1], [0, 0, 1], [0, 0, 1]]); } return m; }
/** Letreiro pintado num quadro transparente. */
export function pintura(w: number, h: number, desenha: (g: CanvasRenderingContext2D) => void) { const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** Altura, em pixels, da imagem que está sendo desenhada. O telão desenha numa menor. */
export const tela = { value: 900 };
/** Brilho em volta de muitas lâmpadas de uma vez, só de noite. `rede` é se elas apagam junto com a energia da rua. */
export function brilhos(p: V3[], tam: number, cor = '#ffd08a', rede = true) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)), m = new THREE.ShaderMaterial({ uniforms: { ...shared, ...luz, uCor: { value: new THREE.Color(cor) }, uTam: { value: tam }, uAlto: tela }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTam, uNight, uAlto; ${GLSL_LUZ} varying float k; void main() { vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; float d = -v.z; k = uNight * ${rede ? 'energia(w.xz)' : '1.'} * smoothstep(420., 60., d); gl_Position = projectionMatrix * v; gl_PointSize = k < .01 ? 0. : max(uTam * .7 * uAlto / max(d, 1.), uAlto * .0055); }`,
    fragmentShader: 'uniform vec3 uCor; varying float k; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(uCor * k * (pow(1. - d, 2.) * 1.1 + smoothstep(.26, .12, d) * .8), 1.); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 3; return o;
}
