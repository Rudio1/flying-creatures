import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, solid } from './heads';
import type { Look } from './looks';

const ACO = '#3d434d', ESCURO = '#24272e', CLARO = '#6d7480', PLASTICO = '#2d3139', PENTE = '#555c68', H = Math.PI / 2;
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

/** Fuzil com cara de M4A1: alça de transporte, guarda-mão redondo com anéis, massa de mira em triângulo, coronha retrátil e pente levemente curvo. O punho fica na origem. A fita no pente tem a cor do bicho. */
export function makeFuzil(look: Look) {
  const p: THREE.BufferGeometry[] = [], m: THREE.BufferGeometry[] = []; // `m` é o pente, que sai na recarga
  // Caixa de baixo, com o encaixe do pente, e caixa de cima.
  p.push(chapa([[-0.112, 0.04], [0.082, 0.036], [0.09, -0.012], [0.188, -0.02], [0.196, 0.094], [-0.112, 0.094]], 0.054, ACO, 0.007), chapa([[0.086, -0.004], [0.084, -0.022], [0.19, -0.03], [0.192, -0.012]], 0.062, ACO, 0.005));
  p.push(chapa([[-0.118, 0.09], [0.205, 0.09], [0.205, 0.138], [0.19, 0.146], [-0.1, 0.146], [-0.118, 0.135]], 0.058, '#464c57', 0.009));
  // Lado direito: janela de ejeção, defletor, empurrador do ferrolho e botão do pente. Lado esquerdo: seletor e retém. Pinos nos dois.
  p.push(bloco(0.008, 0.028, 0.085, -0.029, 0.116, 0.11, ESCURO), bloco(0.014, 0.024, 0.016, -0.032, 0.118, 0.056, ACO, 0.4), part(new THREE.CylinderGeometry(0.011, 0.011, 0.034, 10), CLARO, [-0.032, 0.11, -0.02], [0.5, 0, H]), bloco(0.012, 0.018, 0.018, -0.028, 0.05, 0.092, CLARO));
  p.push(bloco(0.01, 0.011, 0.04, 0.029, 0.062, -0.042, CLARO, 0.35), bloco(0.01, 0.036, 0.014, 0.029, 0.066, 0.094, CLARO)); for (const [z, y] of [[-0.085, 0.07], [0.02, 0.062], [0.17, 0.076]]) p.push(part(new THREE.CylinderGeometry(0.006, 0.006, 0.064, 8), CLARO, [0, y, z], [0, 0, H]));
  // Alavanca de manejo, atrás, em T.
  p.push(bloco(0.07, 0.012, 0.018, 0, 0.138, -0.126, CLARO), bloco(0.022, 0.011, 0.04, 0, 0.138, -0.112, ACO));
  // Alça de transporte, com a mira de trás dentro dela.
  p.push(chapa([[-0.1, 0.142], [-0.1, 0.205], [-0.07, 0.224], [0.0, 0.222], [0.16, 0.206], [0.186, 0.142], [0.15, 0.142], [0.134, 0.18], [-0.03, 0.193], [-0.048, 0.142]], 0.03, ACO, 0.006));
  p.push(part(new THREE.CylinderGeometry(0.013, 0.013, 0.052, 12), CLARO, [0, 0.206, -0.072], [0, 0, H]), bloco(0.01, 0.02, 0.008, 0, 0.231, -0.06, ESCURO), bloco(0.036, 0.012, 0.27, 0, 0.148, 0.045, ESCURO));
  // Tubo e coronha retrátil, com a soleira.
  p.push(tubo(0.022, 0.022, -0.36, -0.112, 0.1, ESCURO), tubo(0.029, 0.029, -0.128, -0.112, 0.1, CLARO));
  p.push(chapa([[-0.235, 0.13], [-0.4, 0.13], [-0.4, -0.045], [-0.372, -0.045], [-0.33, 0.03, -0.25, 0.062], [-0.228, 0.085]], 0.056, PLASTICO, 0.013), chapa([[-0.394, 0.134], [-0.414, 0.13], [-0.418, -0.046], [-0.394, -0.052]], 0.058, '#17191e', 0.005), bloco(0.06, 0.012, 0.09, 0, 0.092, -0.315, ACO), bloco(0.024, 0.014, 0.05, 0, 0.056, -0.262, CLARO, -0.35));
  // Punho, com ranhuras, guarda do gatilho e gatilho.
  p.push(chapa([[-0.056, 0.044], [0.006, 0.044], [-0.002, -0.004], [0.002, -0.032], [-0.016, -0.06], [-0.032, -0.116], [-0.084, -0.108], [-0.066, -0.02]], 0.048, PLASTICO, 0.012)); for (const y of [-0.05, -0.068, -0.086]) p.push(bloco(0.051, 0.005, 0.03, 0, y, -0.026 + (y + 0.02) * 0.3 - 0.015, ESCURO, 0.2));
  p.push(bloco(0.02, 0.006, 0.084, 0, -0.01, 0.046, ACO), part(new THREE.TorusGeometry(0.022, 0.0045, 6, 10, 1.6), CLARO, [0, 0.018, 0.028], [0, -H, 0]));
  // Pente de aço, um pouco curvo, com frisos, duas voltas de fita e a base.
  const lado = (a: number, b: number, w: number, cor: string, q: number) => chapa([[0.1 + a, 0.04], [0.098 + a, -0.09, 0.132 + a, -0.205], [0.212 - b, -0.182], [0.184 - b, -0.08, 0.182 - b, 0.04]], w, cor, q);
  m.push(lado(0, 0, 0.04, PENTE, 0.006), lado(0.014, 0.052, 0.046, '#6b7380', 0.003), lado(0.05, 0.016, 0.046, '#6b7380', 0.003));
  for (const [z, y, g] of [[0.147, -0.078, -0.12], [0.158, -0.13, -0.22]]) m.push(bloco(0.05, 0.02, 0.092, 0, y, z, look.trim, g)); m.push(bloco(0.048, 0.014, 0.094, 0, -0.197, 0.173, ESCURO, -0.28));
  // Guarda-mão redondo, mais fino na frente, com anéis e furos de ventilação.
  p.push(tubo(0.042, 0.048, 0.2, 0.222, CANO, CLARO, 0, 20), tubo(0.047, 0.04, 0.22, 0.445, CANO, PLASTICO, 0, 20), tubo(0.043, 0.04, 0.443, 0.456, CANO, ACO, 0, 20));
  for (let i = 0; i < 9; i++) { const z = 0.234 + i * 0.023, r = 0.0505 - i * 0.0007; p.push(tubo(r, r, z, z + 0.011, CANO, '#383d47', 0, 20)); } for (const z of [0.27, 0.316, 0.362, 0.408]) p.push(bloco(0.012, 0.004, 0.012, 0, CANO + 0.0475, z, '#0f1013'));
  // Cano, com o degrau do lançador, massa de mira em triângulo, argola da bandoleira e quebra-chama com fendas.
  p.push(tubo(0.0155, 0.0155, 0.45, 0.665, CANO, ESCURO), tubo(0.019, 0.019, 0.535, 0.575, CANO, ACO), tubo(0.024, 0.024, 0.472, 0.49, CANO, ACO), tubo(0.024, 0.024, 0.514, 0.53, CANO, ACO));
  p.push(chapa([[0.468, 0.122], [0.534, 0.122], [0.514, 0.208], [0.496, 0.212]], 0.02, ACO, 0.004), bloco(0.034, 0.02, 0.012, 0, 0.212, 0.505, ACO), bloco(0.006, 0.022, 0.006, 0, 0.226, 0.505, CLARO), part(new THREE.TorusGeometry(0.014, 0.0035, 6, 12), CLARO, [0, 0.079, 0.5], [0, H, 0]));
  p.push(tubo(0.02, 0.022, 0.648, PONTA, CANO, ACO), tubo(0.0135, 0.0135, PONTA - 0.004, PONTA + 0.001, CANO, '#0c0d10')); for (let i = 0; i < 5; i++) { const g = (i / 5) * Math.PI * 2; p.push(part(new THREE.BoxGeometry(0.006, 0.005, 0.034), '#0f1013', [Math.sin(g) * 0.0208, CANO + Math.cos(g) * 0.0208, 0.682], [0, 0, 0])); }
  const fuzil = solid(p, 0.45), pente = solid(m, 0.45); pente.material = fuzil.material; pente.name = 'pente'; fuzil.add(pente); return fuzil;
}
