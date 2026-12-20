import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, solid } from './heads';
import type { Look } from './looks';

const ACO = '#3b4049', ESCURO = '#23262d', CLARO = '#666d79', MADEIRA = '#b8642c', MADEIRA2 = '#8f4820', H = Math.PI / 2;
/** Altura do cano e onde ele termina. É de lá que sai o tiro. */
export const CANO = 0.112, PONTA = 0.71;
/** Ponto do perfil: frente e altura. Com quatro números, é curva: controle e fim. */
type Ponto = [number, number] | [number, number, number, number];

/** Recorte visto de lado, com `w` de grossura e quina macia. O cano aponta para +z. */
function chapa(pontos: Ponto[], w: number, cor: string, quina = 0.008, x = 0) {
  const s = new THREE.Shape(); pontos.forEach((p, i) => { if (!i) s.moveTo(p[0], p[1]); else if (p.length === 4) s.quadraticCurveTo(p[0], p[1], p[2], p[3]); else s.lineTo(p[0], p[1]); });
  const g = new THREE.ExtrudeGeometry(s, { depth: w - quina * 2, bevelEnabled: true, bevelThickness: quina, bevelSize: quina * 0.8, bevelOffset: -quina * 0.8, bevelSegments: 2, curveSegments: 10 });
  return part(toCreasedNormals(g.translate(0, 0, quina - w / 2).rotateY(-H), 0.75), cor, [x, 0, 0]);
}
/** Tubo deitado, de `z0` até `z1`. */
const tubo = (r0: number, r1: number, z0: number, z1: number, y: number, cor: string, x = 0, lados = 14) => part(new THREE.CylinderGeometry(r1, r0, z1 - z0, lados), cor, [x, y, (z0 + z1) / 2], [H, 0, 0]);
const bloco = (w: number, h: number, d: number, x: number, y: number, z: number, cor: string, gira = 0) => part(new THREE.BoxGeometry(w, h, d), cor, [x, y, z], [gira, 0, 0]);

/** Fuzil com cara de AK-47: carregador curvo, madeira na coronha e no guarda-mão, tubo de gás e mira alta na ponta. O punho fica na origem. A fita no carregador tem a cor do bicho. */
export function makeFuzil(look: Look) {
  const p: THREE.BufferGeometry[] = [], m: THREE.BufferGeometry[] = []; // `m` é o carregador, que sai na recarga
  // Caixa da culatra, tampa arredondada com nervuras, janela de ejeção, alavanca e seletor.
  p.push(chapa([[-0.115, 0.035], [0.2, 0.035], [0.215, 0.05], [0.215, 0.122], [-0.115, 0.122]], 0.066, ACO, 0.007));
  p.push(part(new THREE.CylinderGeometry(0.033, 0.033, 0.28, 18, 1, false), '#474d58', [0, 0.122, 0.03], [H, 0, 0]), part(new THREE.SphereGeometry(0.033, 16, 8), '#474d58', [0, 0.122, -0.11]));
  for (const z of [-0.075, -0.045, -0.015, 0.015]) p.push(tubo(0.0355, 0.0355, z, z + 0.011, 0.122, ACO));
  p.push(bloco(0.01, 0.026, 0.085, -0.0315, 0.116, 0.12, ESCURO), tubo(0.008, 0.008, 0.085, 0.165, 0.118, CLARO, -0.034, 8), part(new THREE.CapsuleGeometry(0.009, 0.03, 4, 8), CLARO, [-0.052, 0.12, 0.15], [0, 0, H]));
  p.push(bloco(0.008, 0.014, 0.13, -0.036, 0.074, 0.04, CLARO, 0.12)); for (const z of [-0.09, 0.0, 0.185]) p.push(part(new THREE.CylinderGeometry(0.0065, 0.0065, 0.076, 8), CLARO, [0, 0.058, z], [0, 0, H]));
  // Coronha de madeira, com soleira de aço.
  p.push(chapa([[-0.1, 0.114], [-0.25, 0.094], [-0.385, 0.086], [-0.4, 0.01, -0.398, -0.075], [-0.37, -0.078], [-0.23, 0.012, -0.1, 0.034]], 0.056, MADEIRA, 0.016), chapa([[-0.386, 0.088], [-0.4, 0.086], [-0.416, 0.01, -0.412, -0.078], [-0.396, -0.078], [-0.4, 0.01]], 0.052, ESCURO, 0.005));
  // Punho, guarda do gatilho e gatilho.
  p.push(chapa([[-0.052, 0.042], [0.004, 0.042], [-0.002, -0.02, -0.034, -0.112], [-0.062, -0.122, -0.088, -0.108], [-0.07, -0.02]], 0.048, MADEIRA2, 0.012));
  p.push(bloco(0.02, 0.006, 0.078, 0, -0.012, 0.042, ACO), bloco(0.02, 0.05, 0.006, 0, 0.013, 0.08, ACO), part(new THREE.TorusGeometry(0.022, 0.0045, 6, 10, 1.6), CLARO, [0, 0.018, 0.028], [0, -H, 0]));
  // Carregador curvo, com nervuras que acompanham a curva e duas voltas de fita.
  const lado = (a: number, b: number, w: number, cor: string, q: number) => chapa([[0.088 + a, 0.05], [0.086 + a, -0.135, 0.212 + a, -0.25], [0.284 - b, -0.19], [0.178 - b, -0.075, 0.174 - b, 0.05]], w, cor, q);
  m.push(lado(0, 0, 0.046, ESCURO, 0.008), lado(0.016, 0.054, 0.053, '#30343d', 0.003), lado(0.053, 0.017, 0.053, '#30343d', 0.003));
  for (const [z, y, g] of [[0.156, -0.088, -0.42], [0.184, -0.139, -0.58]]) m.push(bloco(0.057, 0.022, 0.092, 0, y, z, look.trim, g));
  m.push(bloco(0.054, 0.016, 0.098, 0, -0.216, 0.246, ACO, -0.69));
  // Guarda-mão de madeira: embaixo barrigudo, em cima em volta do tubo de gás.
  p.push(chapa([[0.215, 0.072], [0.25, 0.05, 0.31, 0.052], [0.38, 0.058, 0.415, 0.08], [0.415, 0.125], [0.215, 0.125]], 0.074, MADEIRA, 0.018), tubo(0.033, 0.031, 0.245, 0.39, 0.15, MADEIRA), bloco(0.078, 0.008, 0.1, 0, 0.098, 0.315, MADEIRA2));
  p.push(bloco(0.08, 0.08, 0.016, 0, 0.095, 0.418, ACO), tubo(0.036, 0.036, 0.39, 0.402, 0.15, ACO));
  // Alça de mira, tubo de gás, cano, vareta, massa de mira e quebra-chama.
  p.push(chapa([[0.185, 0.12], [0.185, 0.165], [0.205, 0.176], [0.25, 0.168], [0.25, 0.12]], 0.05, ACO, 0.005), bloco(0.022, 0.008, 0.07, 0, 0.18, 0.222, CLARO, 0.1), bloco(0.03, 0.016, 0.008, 0, 0.187, 0.19, ESCURO));
  p.push(tubo(0.019, 0.019, 0.39, 0.465, 0.15, ACO), chapa([[0.445, 0.09], [0.505, 0.09], [0.505, 0.13], [0.472, 0.174], [0.445, 0.174]], 0.044, ACO, 0.006), tubo(0.017, 0.016, 0.41, 0.66, CANO, ESCURO), tubo(0.006, 0.006, 0.42, 0.63, 0.083, CLARO, 0, 6));
  p.push(tubo(0.026, 0.026, 0.585, 0.64, CANO, ACO), chapa([[0.59, 0.12], [0.636, 0.12], [0.628, 0.185], [0.6, 0.185]], 0.02, ACO, 0.004), part(new THREE.TorusGeometry(0.023, 0.0065, 6, 16, Math.PI * 1.5), ACO, [0, 0.205, 0.613], [0, 0, Math.PI * 0.75]), part(new THREE.CylinderGeometry(0.004, 0.004, 0.034, 6), CLARO, [0, 0.196, 0.613]));
  p.push(tubo(0.021, 0.024, 0.655, PONTA, CANO, ACO), tubo(0.0135, 0.0135, PONTA - 0.004, PONTA + 0.001, CANO, '#0c0d10'));
  const fuzil = solid(p, 0.45), pente = solid(m, 0.45); pente.material = fuzil.material; pente.name = 'pente'; fuzil.add(pente); return fuzil;
}
