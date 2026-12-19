import * as THREE from 'three';
import { anguloDaRoda, ESCALA, MOLDE, PERNA, RODAS } from '../sim/marcos';
import { anel, barra, bloco, bola, brilhos, cano, chapa, mangueira, pata, pintura, roda, type V3 } from './formas';
import { M, Massa, tintaViva, volta, type P2 } from './massa';
import { torno } from './relogio';

// As rodas-gigantes das praças, com cabines em forma de cabeça de bicho. São feitas nas medidas de `MOLDE` e aumentadas `ESCALA` vezes, o que dá as de `RODA`, em que os bichos batem.
// Tudo é feito de frente: z é o eixo da roda, y é para cima, e o meio dela é a origem. O que não tem colisão é fino: raios, fios e orelhas.

/** De longe, aros e cabines são os mesmos, com menos lados em cada bola e cano. */
let fina = true;
const CORAL = '#e2574c', TURQUESA = '#2f9694', OURO = '#f2bf55', CLARO = '#fff3dc', FERRO = '#39424f', ESCURO = '#2a2430', ROSA = '#f4a49a', LUZ = '#ffe6ae', R = MOLDE;
const gira = (a: number) => new THREE.Matrix4().makeRotationZ(a), V = (a: number, r: number, z: number): V3 => [-Math.sin(a) * r, Math.cos(a) * r, z];
/** Lâmpadas dos aros, dos raios e das pernas. */
const NO_ARO: V3[] = [-1, 1].flatMap((s) => Array.from({ length: 48 }, (_, i) => V(((i + 0.5) / 48) * Math.PI * 2, R.r, s * (R.x0 + R.w + 0.06)))), NO_RAIO: V3[] = [-1, 1].flatMap((s) => Array.from({ length: 12 }, (_, i) => [9, 14, 19].map((r) => V((i / 12) * Math.PI * 2, r, s * (R.x0 + 0.42 - r * 0.012)))).flat());

/** O que gira: dois aros, raios, travessas e o miolo. */
function aros(m: Massa) {
  const r0 = R.r - R.aro, r1 = R.r + R.aro, n = fina ? 144 : 72;
  for (const s of [-1, 1]) {
    const z = (k: number) => s * R.x0 + k * R.w, meio: P2 = [R.r, s * R.x0]; m.cor(CORAL, M.pintura); torno(m, [[r1, z(-0.7)], [r1, z(0.7)]], n, meio); torno(m, [[r0, z(-0.7)], [r0, z(0.7)]], n, meio, () => 0.8);
    for (const k of [-1, 1]) { m.cor(OURO, M.metal); torno(m, [[r1, z(k * 0.7)], [r1 - 0.06, z(k)], [r1 - 0.2, z(k)]], n, meio); torno(m, [[r0, z(k * 0.7)], [r0 + 0.06, z(k)], [r0 + 0.2, z(k)]], n, meio); m.cor(k === s ? CLARO : TURQUESA, M.pintura); torno(m, [[r1 - 0.2, z(k * 0.92)], [r0 + 0.2, z(k * 0.92)]], n, meio); }
    for (let i = 0; i < 48; i++) m.em(gira(((i + 0.5) / 48) * Math.PI * 2), () => { m.cor(OURO, M.metal); roda(m, 0, R.r, s * (R.x0 + R.w), 0.2, 0.1, 'z', fina ? 12 : 6); m.cor(LUZ, M.luz); bola(m, 0, R.r, s * (R.x0 + R.w + 0.08), 0.15, 1, 1, 0.8, fina ? 8 : 5); });
    // Raios finos: de dois em dois, saindo do miolo, com um fio de lâmpadas no meio.
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.cor('#f4ead6', M.pintura); for (const d of [-1, 1]) cano(m, V(a + d * 0.16, R.miolo - 0.1, s * (R.mioloW - 0.35)), V(a + d * 0.018, r0 + 0.05, s * R.x0), 0.07, 6); for (const r of [9, 14, 19]) { const p = V(a, r, s * (R.x0 + 0.42 - r * 0.012)); m.cor(i % 3 ? (i % 3 === 1 ? TURQUESA : OURO) : CORAL, M.pintura); roda(m, p[0], p[1], p[2], 0.3, 0.1, 'z', fina ? 14 : 7); m.cor(LUZ, M.luz); bola(m, p[0], p[1], p[2] + s * 0.06, 0.17, 1, 1, 0.8, fina ? 8 : 5); } }
    m.cor(OURO, M.metal); for (const r of [12, 18.6]) anel(m, 0, 0, s * (R.x0 + 0.1), r, 0.06, 'z', fina ? 96 : 48);
    // Miolo: flor de pétalas com a patinha.
    const f = s * R.mioloW, mi: P2 = [0, 0]; m.cor(TURQUESA, M.pintura); torno(m, [[R.miolo, s * 0.4], [R.miolo, f - s * 0.35], [R.miolo - 0.25, f - s * 0.1]], 48, mi); m.cor(OURO, M.metal); torno(m, [[R.miolo - 0.25, f - s * 0.1], [R.miolo - 0.45, f], [R.miolo - 0.62, f - s * 0.04]], 48, mi); m.cor(CLARO, M.pintura); torno(m, [[R.miolo - 0.62, f - s * 0.04], [0.7, f - s * 0.04]], 48, mi);
    for (let i = 0; i < 12; i++) m.em(gira((i / 12) * Math.PI * 2), () => { m.cor(i % 2 ? CORAL : OURO, M.pintura); bola(m, 0, 1.36, f - s * 0.05, 0.3, 0.8, 1.3, 0.3, 10); });
  }
  m.cor(FERRO, M.metal); torno(m, [[R.miolo - 0.3, -0.42], [R.miolo - 0.3, 0.42]], 48, [0, 0]);
  // Travessas que ligam os dois aros: uma em cada cabine, e um xis fino entre elas.
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; m.cor(i % 2 ? '#f4ead6' : OURO, i % 2 ? M.pintura : M.metal); cano(m, V(a, R.r, -R.x0), V(a, R.r, R.x0), i % 2 ? 0.08 : 0.13, 8); }
}
/** Pernas, trava e eixo, que não se mexem. O chão fica em -R.y. */
function pernas(m: Massa, group: THREE.Group) {
  const l = PERNA.l, p = R.pw, zt = R.abre * (1 - R.trava / R.y), chao = -R.y;
  for (const k of [-1, 1]) {
    const z = k * R.px; for (const s of [-1, 1]) m.em(gira(s * PERNA.a), () => { // perna em caixa, com a quina dourada e losangos na frente
      m.cor(TURQUESA, M.pintura); bloco(m, -p + 0.06, p - 0.06, -l + 0.4, 0.5, z - p + 0.06, z + p - 0.06, 0.85); m.cor(OURO, M.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) barra(m, [a * (p - 0.08), -l + 0.4, z + b * (p - 0.08)], [a * (p - 0.08), 0.2, z + b * (p - 0.08)], 0.16);
      const n = 22; for (let i = 0; i < n; i++) { const y = -l + 2.2 + (i * (l - 5)) / (n - 1); for (const b of [-1, 1]) { const q = z + b * (p - 0.05); m.cor(i % 2 ? CORAL : CLARO, M.pintura).quad([[0, y - 0.72, q], [0.4, y, q], [0, y + 0.72, q], [-0.4, y, q]], [0, 0, b]); } if (i % 2) { m.cor(LUZ, M.luz); bola(m, 0, y, z + k * p, 0.13, 1, 1, 0.8, 8); } }
    });
    for (const s of [-1, 1]) { const x = s * R.abre; m.cor('#e9dcc2', M.pedra).perfil(volta(3.2, 3.2, 0.3, 3).map((t) => ({ ...t, x: t.x + x, z: t.z + z })), [[0, chao], [0, chao + 0.55], [-0.12, chao + 0.67]]).piso(2.9, 2.9, chao + 0.67, x, z); m.cor(OURO, M.metal); for (const a of [-1, 1]) for (const b of [-1, 1]) roda(m, x + a * 1.2, chao + 0.72, z + b * 1.2, 0.12, 0.16, 'y', 8); }
    // Trava entre as pernas, com o letreiro.
    const y = R.trava - R.y; m.cor(CORAL, M.pintura); bloco(m, -zt, zt, y - R.eixo * 0.7, y + R.eixo * 0.7, z - p + 0.05, z + p - 0.05); m.cor(OURO, M.metal); for (const b of [-1, 1]) for (const c of [-1, 1]) barra(m, [-zt, y + b * 0.44, z + c * (p - 0.06)], [zt, y + b * 0.44, z + c * (p - 0.06)], 0.12);
    // Mancal em que o eixo gira.
    m.cor(CORAL, M.pintura); roda(m, 0, 0, z, 1.25, p * 2 + 0.1, 'z', 32); m.cor(OURO, M.metal); anel(m, 0, 0, z + k * (p + 0.05), 1.12, 0.12, 'z', 32); m.cor(CLARO, M.pintura); roda(m, 0, 0, z + k * (p + 0.04), 0.95, 0.1, 'z', 32); m.noLugar(0, 0, 0, k < 0 ? Math.PI : 0, () => { m.cor(CORAL); pata(m, 0, 0, R.px + p + 0.1, 0.68); });
  }
  m.cor(FERRO, M.metal); roda(m, 0, 0, 0, R.eixo * 0.98, R.eixoW * 2, 'z', 24);
  const t = pintura(1024, 128, (g) => { g.fillStyle = '#27264a'; g.fillRect(0, 0, 1024, 128); g.strokeStyle = '#f2bf55'; g.lineWidth = 9; g.strokeRect(10, 10, 1004, 108); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff3dc'; g.font = '800 78px "Baloo 2", sans-serif'; g.fillText('RODA DA BICHARADA', 512, 70); }), mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 });
  for (const k of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.9), mat); q.position.set(0, R.trava - R.y, k * (R.px + p + 0.03)); q.rotation.y = k < 0 ? Math.PI : 0; group.add(q); }
}

// ---- Cabines ---------------------------------------------------------------
/** A menos de `LONGE` metros da câmera, a peça é desenhada com todos os lados. */
const LONGE = 70, lados = (n: number) => (fina ? n : Math.max(5, Math.round(n * 0.45)));
const esfera = (m: Massa, x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1, n = 14) => bola(m, x, y, z, r, sx, sy, sz, lados(n)), tubo = (m: Massa, p: V3[], r: number, passos = 14, n = 6) => mangueira(m, p, r, lados(passos), fina ? n : 3);
const CY = -(R.chao + R.teto) / 2, CH = (R.chao - R.teto) / 2, E = 0.5, PX = 2 / E;
/** Cabeça de quina macia que enche a caixa da física: `v` sobe do chão ao teto. */
const raioEm = (y: number) => Math.max(0, 1 - Math.abs(y) ** 7) ** 0.22, casca = (u: number, v: number, k = 1): V3 => { const a = u * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), y = v * 2 - 1, r = raioEm(y); return [Math.sign(s) * Math.abs(s) ** E * R.cz * k * r, CY + y * CH * k, Math.sign(c) * Math.abs(c) ** E * R.cw * k * r]; };
/** Frente da cabeça no ponto (x, y), com `y` contado do meio dela. */
const frente = (x: number, y: number) => R.cw * Math.max(0, raioEm(y / CH) ** PX - Math.abs(x / R.cz) ** PX) ** (1 / PX);
interface Cara { pelo: string; barriga: string; gola: string; friso: string; extra(m: Massa): void; rosto(m: Massa): void }
const olho = (m: Massa, x: number, y: number, r: number, cor: string, fenda = false) => { const z = frente(x, y); m.cor('#ffffff', M.pintura); esfera(m, x, CY + y, z - 0.02, r, 0.92, 1.12, 0.34, 18); m.cor(cor, M.pintura); esfera(m, x * 0.93, CY + y - 0.02, z + r * 0.2, r * 0.68, fenda ? 0.9 : 1, 1.05, 0.24, 16); m.cor(ESCURO, M.pintura); esfera(m, x * 0.92, CY + y - 0.02, z + r * 0.28, r * 0.42, fenda ? 0.55 : 1, 1.15, 0.24, 14); m.cor('#ffffff', M.luz); esfera(m, x * 0.92 + r * 0.16, CY + y + r * 0.26, z + r * 0.37, r * 0.14, 1, 1, 0.5, 8); };
const boca = (m: Massa, w: number, y: number, z: number, cor = ESCURO) => { m.cor(cor, M.pintura); for (const s of [-1, 1]) tubo(m, [[0, CY + y + 0.12, z + 0.02], [s * w * 0.25, CY + y - 0.06, z], [s * w * 0.7, CY + y - 0.05, z - 0.04], [s * w, CY + y + 0.1, z - 0.14]], 0.045, 12, 6); };
const orelha = (m: Massa, x: number, w: number, h: number, vira: number, cor: string, dentro: string) => m.em(gira(vira).setPosition(x, -R.teto - 0.28, 0), () => { for (const [k, c, g] of [[1, cor, 0.4], [0.62, dentro, 0.46]] as const) { const s = new THREE.Shape(); s.moveTo(-w * k, 0); s.quadraticCurveTo(-w * 0.75 * k, h * 0.6 * k, 0, h * (k === 1 ? 1 : 0.76)); s.quadraticCurveTo(w * 0.75 * k, h * 0.6 * k, w * k, 0); s.closePath(); m.cor(c, M.pintura).forma(new THREE.ExtrudeGeometry(s, { depth: g * 2 - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelOffset: -0.08, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -g + 0.08)); } });
const CARAS: Cara[] = [
  { pelo: '#f1e2c8', barriga: '#fffaf0', gola: '#2c7da0', friso: '#ff5d73', // gato
    extra: (m) => { for (const s of [-1, 1]) orelha(m, s * 1.18, 0.72, 1.35, -s * 0.2, '#8a5f4a', ROSA); },
    rosto: (m) => { for (const s of [-1, 1]) { olho(m, s * 0.82, 0.42, 0.44, '#5cb85c', true); m.cor('#8a5f4a', M.pintura); for (const [x, y, a] of [[0.34, 1.32, 0.1]]) m.em(gira(-s * a).setPosition(s * x, CY + y, frente(s * x, y)), () => m.placa(0.17, 0.75, 0.06, 0, 0, -0.02, 0.03)); m.cor('#fffaf0', M.pintura); esfera(m, s * 0.3, CY - 0.42, frente(0.3, -0.42) - 0.04, 0.4, 1, 0.78, 0.55, 14); m.cor('#6d5548'); for (const k of [-1, 0, 1]) cano(m, [s * 0.75, CY - 0.4 + k * 0.1, frente(0.75, -0.4) + 0.06], [s * 1.75, CY - 0.34 + k * 0.27, frente(1.6, -0.3) + 0.22], 0.022, 5); } m.cor('#8a5f4a', M.pintura); m.placa(0.17, 0.9, 0.06, 0, CY + 1.3, frente(0, 1.3) - 0.02, 0.03); m.cor('#ff8fa0', M.pintura); esfera(m, 0, CY - 0.18, frente(0, -0.18) + 0.17, 0.17, 1.25, 0.85, 0.7, 12); boca(m, 0.5, -0.66, frente(0, -0.6) + 0.14); } },
  { pelo: '#e2974c', barriga: '#fff1d8', gola: '#2b3040', friso: '#e0b13c', // cachorro
    extra: (m) => { for (const s of [-1, 1]) { m.cor('#a8622b', M.pintura); chapa(m, (u, v) => { const a = u * Math.PI * 2, t = v * Math.PI, w = Math.sin(t) ** 0.7, y = Math.cos(t); return [s * (R.cz + 0.02 + 0.12 * (1 - y) * 0.5 + Math.cos(a) * 0.17 * w), CY + 0.75 + y * 1.15, Math.sin(a) * (0.62 - 0.1 * y) * w]; }, lados(18), lados(12), [s * (R.cz + 0.08), CY + 0.75, 0]); m.cor('#a8622b', M.pintura); esfera(m, s * (R.cz - 0.25), CY + CH - 0.2, 0, 0.42, 1, 0.7, 1.35, 12); } },
    rosto: (m) => { m.cor('#a8622b', M.pintura); esfera(m, 0.8, CY + 0.5, frente(0.8, 0.5) - 0.06, 0.72, 0.9, 1.05, 0.24, 18); for (const s of [-1, 1]) { olho(m, s * 0.78, 0.5, 0.38, '#5a3a22'); m.cor(ESCURO, M.pintura); m.em(gira(s * 0.22).setPosition(s * 0.78, CY + 1.12, frente(0.78, 1.12)), () => m.placa(0.6, 0.13, 0.08, 0, 0, -0.02, 0.04)); } m.cor('#fff1d8', M.pintura); esfera(m, 0, CY - 0.48, frente(0, -0.48) - 0.04, 0.86, 1.05, 0.72, 0.5, 20); m.cor(ESCURO, M.pintura); esfera(m, 0, CY - 0.18, frente(0, -0.18) + 0.36, 0.25, 1.3, 0.85, 0.7, 14); m.cor('#ff7f8c', M.pintura); esfera(m, 0, CY - 0.98, frente(0, -0.9) + 0.2, 0.24, 0.95, 1.1, 0.35, 12); boca(m, 0.58, -0.78, frente(0, -0.7) + 0.35); } },
  { pelo: '#6fc24c', barriga: '#f3f0b4', gola: '#ffc928', friso: '#ffffff', // sapo
    extra: (m) => { for (const s of [-1, 1]) { m.cor('#6fc24c', M.pintura); esfera(m, s * 1.05, CY + CH - 0.12, 0, 0.82, 1, 0.95, 1.5, 20); for (const f of [-1, 1]) { m.cor('#ffffff', M.pintura); esfera(m, s * 1.05, CY + CH + 0.12, f * 0.92, 0.5, 1, 1, 0.6, 16); m.cor('#e8a020', M.pintura); esfera(m, s * 1.03, CY + CH + 0.12, f * 1.12, 0.34, 1, 1, 0.4, 14); m.cor(ESCURO, M.pintura); esfera(m, s * 1.02, CY + CH + 0.12, f * 1.2, 0.25, 1.15, 0.6, 0.4, 12); } } },
    rosto: (m) => { m.cor('#f3f0b4', M.pintura); esfera(m, 0, CY - 0.55, frente(0, -0.55) - 0.08, 1.35, 1.1, 0.52, 0.16, 22); m.cor('#4c9a3a', M.pintura); for (const s of [-1, 1]) { esfera(m, s * 0.2, CY + 0.42, frente(0.2, 0.42), 0.06, 1, 1.3, 0.6, 8); for (const [x, y, r] of [[1.3, 0.9, 0.16], [1.5, 0.45, 0.1], [0.9, 1.15, 0.1]]) esfera(m, s * x, CY + y, frente(x, y), r, 1, 1, 0.4, 10); m.cor(ROSA, M.pintura); esfera(m, s * 1.3, CY - 0.06, frente(1.3, -0.06), 0.22, 1.2, 0.8, 0.25, 12); m.cor('#4c9a3a', M.pintura); } m.cor('#2f6a26', M.pintura); tubo(m, [-1.45, -0.9, -0.3, 0.3, 0.9, 1.45].map((x) => [x, CY + 0.02 - 0.34 * (1 - (x / 1.45) ** 2), frente(x, -0.1) + 0.03]), 0.07, 24, 6); } },
  { pelo: '#8d95a3', barriga: '#dfe3ea', gola: '#6b3fa0', friso: '#b6f04a', // rato
    extra: (m) => { for (const s of [-1, 1]) { m.cor('#8d95a3', M.pintura); esfera(m, s * 1.42, CY + CH + 0.28, 0, 0.86, 1, 1, 0.34, 22); m.cor('#efa2ab', M.pintura); esfera(m, s * 1.42, CY + CH + 0.26, 0, 0.62, 1, 1, 0.56, 18); } },
    rosto: (m) => { for (const s of [-1, 1]) { olho(m, s * 0.72, 0.5, 0.34, '#3a2a30'); m.cor('#dfe3ea', M.pintura); esfera(m, s * 0.28, CY - 0.36, frente(0.28, -0.36) + 0.02, 0.4, 1, 0.8, 0.62, 14); m.cor('#4a505c'); for (const k of [-1, 0, 1]) cano(m, [s * 0.6, CY - 0.36 + k * 0.1, frente(0.6, -0.4) + 0.12], [s * 1.6, CY - 0.3 + k * 0.26, frente(1.5, -0.3) + 0.26], 0.02, 5); } m.cor('#efa2ab', M.pintura); esfera(m, 0, CY - 0.1, frente(0, -0.1) + 0.26, 0.22, 1.15, 0.95, 0.8, 14); m.cor('#fffdf2', M.pintura); for (const s of [-1, 1]) m.placa(0.2, 0.4, 0.1, s * 0.115, CY - 0.86, frente(0, -0.86) + 0.04, 0.04); boca(m, 0.5, -0.62, frente(0, -0.6) + 0.2); } },
];
function cabine(m: Massa, c: Cara) {
  // Corpo: gola da roupa embaixo, rosto no meio e o alto da cabeça, que é onde se pousa.
  const faixa = 0.2; chapa(m, (u, v) => casca(u, v * faixa), fina ? 36 : 16, fina ? 6 : 3, [0, CY, 0], () => m.cor(c.gola, M.pintura), (p) => 0.75 + 0.25 * Math.min(1, (p[1] - CY + CH) / 0.5)); chapa(m, (u, v) => casca(u, faixa + v * (1 - faixa)), fina ? 36 : 16, fina ? 14 : 7, [0, CY, 0], () => m.cor(c.pelo, M.pintura));
  m.cor(c.friso, M.pintura); tubo(m, Array.from({ length: 37 }, (_, i) => casca((i % 36) / 36, faixa, 1.005)), 0.1, 72, 8); m.cor(OURO, M.metal); tubo(m, Array.from({ length: 37 }, (_, i) => casca((i % 36) / 36, faixa - 0.055, 1.005)), 0.035, 72, 6);
  for (const f of [0, Math.PI]) m.noLugar(0, 0, 0, f, () => { c.rosto(m); m.cor(OURO, M.metal); roda(m, 0, CY - CH * 0.78, frente(0, -CH * 0.78) + 0.04, 0.24, 0.12, 'z', 18); m.cor(c.friso); pata(m, 0, CY - CH * 0.78, frente(0, -CH * 0.78) + 0.11, 0.15); });
  // Janela redonda dos dois lados, com a luz de dentro.
  for (const s of [-1, 1]) m.noLugar(0, 0, 0, (s * Math.PI) / 2, () => { const x = R.cz - 0.01; m.cor(OURO, M.metal); anel(m, 0, CY - 0.42, x, 0.72, 0.1, 'z', lados(30)); m.cor('#2d4a5c', M.vidroLiso); roda(m, 0, CY - 0.42, x - 0.04, 0.7, 0.1, 'z', 30); m.cor(OURO, M.metal); bloco(m, -0.7, 0.7, CY - 0.45, CY - 0.39, x, x + 0.06); bloco(m, -0.03, 0.03, CY - 1.12, CY + 0.28, x, x + 0.06); });
  c.extra(m);
  // Alça que prende a cabine na travessa.
  m.cor(FERRO, M.metal); for (const s of [-1, 1]) { const z = s * (R.cw + 0.12); tubo(m, [[-0.75, -R.teto - 0.55, z * 0.9], [-0.6, -0.42, z], [0, 0.02, z], [0.6, -0.42, z], [0.75, -R.teto - 0.55, z * 0.9]], 0.07, 18, 7); m.cor(OURO, M.metal); roda(m, 0, 0, z, 0.24, 0.16, 'z', 16); m.cor(FERRO, M.metal); }
}

const meio = new THREE.Vector3();
interface Uma { group: THREE.Group; volta: THREE.Group; aros: THREE.Mesh; cabines: THREE.Mesh[] }
/** Todas as rodas da cidade. As peças são feitas uma vez só e repetidas em cada praça. */
export class RodasVistas {
  readonly group = new THREE.Group(); private rodas: Uma[]; /** Aros e cabeças, de perto e de longe. */ private aro: THREE.BufferGeometry[]; private caras: THREE.BufferGeometry[][];
  constructor() {
    const solta = tintaViva({ corte: 0, raio: 0, tinta: false, mexe: false, solto: true }), f = new Massa(), placa = new THREE.Group(), duas = (faz: (m: Massa) => void) => [true, false].map((perto) => { const q = new Massa(); fina = perto; faz(q); fina = true; return q.pronta(); });
    this.aro = duas(aros); this.caras = CARAS.map((c) => duas((m) => cabine(m, c))); pernas(f, placa); const pe = f.pronta(), mat = tintaViva({ corte: 0, raio: 0, tinta: false, mexe: false, solto: true });
    this.rodas = RODAS.map((o) => {
      const group = new THREE.Group(), volta = new THREE.Group(), aro = new THREE.Mesh(this.aro[1], solta), fixo = new THREE.Mesh(pe, mat), cabines = Array.from({ length: R.cabines }, (_, i) => new THREE.Mesh(this.caras[i % CARAS.length][1], solta));
      for (const q of [aro, fixo, ...cabines]) q.castShadow = q.receiveShadow = true; volta.add(aro, brilhos(NO_ARO, 2.2 * ESCALA), brilhos(NO_RAIO, 1.8 * ESCALA, '#ffb48a')); group.add(volta, fixo, placa.clone(), ...cabines);
      group.position.set(o.x, R.y * ESCALA, o.z); group.rotation.y = o.giro + Math.PI / 2; group.scale.setScalar(ESCALA); this.group.add(group); return { group, volta, aros: aro, cabines };
    });
  }
  /** @param hora relógio da sala, em segundos @param olho a câmera, que decide o que é desenhado com detalhe */
  update(hora: number, olho: THREE.Vector3) {
    const a = anguloDaRoda(hora); for (const { group, volta, aros, cabines } of this.rodas) { volta.rotation.z = a; aros.geometry = this.aro[group.position.distanceTo(olho) < LONGE + R.r * ESCALA ? 0 : 1]; cabines.forEach((c, i) => { const p = V(a + (i / R.cabines) * Math.PI * 2, R.r, 0); c.position.set(p[0], p[1], 0); c.geometry = this.caras[i % CARAS.length][group.localToWorld(meio.copy(c.position)).distanceTo(olho) < LONGE ? 0 : 1]; }); }
  }
}
