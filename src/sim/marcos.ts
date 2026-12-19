import type { Box, City, Feito } from './city';
import { giro, type Aro, type Giro, type Peca } from './moveis';

/**
 * Os marcos do mapa: o relógio vazado, a roda-gigante e os prédios furados.
 * Nada aqui empurra nem acelera ninguém: são só formas para grudar o fio, atravessar e se esconder. O desenho usa os mesmos números.
 */

// ---- Relógio ---------------------------------------------------------------
/** As horas do dia em cada fase, de 0 a 1. É a mesma tabela do céu, então o relógio do prédio marca a hora que aparece na tela. */
export const HORAS: [number, number][] = [[0, 9], [0.3, 15], [0.46, 17.5], [0.56, 18.5], [0.63, 19.2], [0.7, 20.5], [0.9, 28.5], [0.95, 30], [1, 33]];
/** Hora (pode passar de 24) numa fase do dia, e quantas horas passam por fase ali. */
export function horaDo(fase: number): { h: number; passa: number } {
  fase = ((fase % 1) + 1) % 1; let i = 0; while (i < HORAS.length - 2 && HORAS[i + 1][0] <= fase) i++; const [a, p] = HORAS[i], [b, q] = HORAS[i + 1], passa = (q - p) / (b - a); return { h: p + (fase - a) * passa, passa };
}
export const RELOGIO = {
  x: -68, z: 56, /** Raio de fora e de dentro do aro, e metade da grossura dele. */ r1: 13.2, r0: 10.6, w: 1.5, /** Do telhado até o meio. */ meio: 14.6,
  /** O pé do aro e os dois ombros que o seguram: metade da largura, altura, metade da grossura e onde começam. */ pe: { w: 7, alto: 2.2, z: 2.4 }, ombro: { de: 9, ate: 12.6, alto: 7.4, z: 1.7 },
  /** Ponteiros: comprimento, quanto passa para trás, metade da largura, e a distância do meio e metade da grossura no eixo. */
  minuto: { ate: 9.7, atras: 2.4, w: 0.5, x: 0.5, g: 0.28 }, hora: { ate: 6.4, atras: 1.7, w: 0.72, x: -0.5, g: 0.28 }, /** O miolo em que eles giram. */ miolo: 1.15, mioloW: 0.95,
  /** Orelhas: ângulo a partir do alto, e as caixas de cada uma, do aro para fora. */ orelha: 0.68, orelhas: [[2.3, -0.7, 1.5], [1.15, 1.5, 3.1]] as [number, number, number][],
  /** A frente olha para o norte, que é o lado da torre do centro. */ giro: Math.PI / 2,
};
/** Só girar em torno do eixo que aponta para o lado, o que põe ponteiro, raio e perna no lugar. */
const deita = (g: Giro, a: number, w = 0) => { g.rc = Math.cos(a); g.rs = Math.sin(a); g.wr = w; return g; };
const caixa = (kind: Feito, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({ x0, x1, y0, y1, z0, z1, kind, style: 0, seed: 0, color: 0 });
const parada = { x: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
/** Peça que não carrega ninguém: o alcance sai da parte mais distante do meio. */
function peca(id: number, tipo: Peca['tipo'], g: Giro, boxes: Box[], aros: Aro[], em: Peca['em'], rola: boolean): Peca {
  let r = 0, w = 0; for (const b of boxes) { for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) r = Math.max(r, Math.hypot(y, z)); w = Math.max(w, Math.abs(b.x0), Math.abs(b.x1)); } for (const a of aros) { r = Math.max(r, a.r1); w = Math.max(w, Math.abs(a.x) + a.w); }
  return { id, tipo, boxes, aros, rola, raio: Math.hypot(r, w), bola: [0, Math.hypot(r, w)], y0: g.y - r, y1: g.y + r, g, t: em ? NaN : 0, em, leva: parada };
}
/** Um conjunto de peças num canto só da cidade, para descartar tudo de uma vez quando está longe. */
export interface Grupo { x: number; y: number; z: number; r: number; pecas: Peca[] }

/** O pé e os ombros, que são caixas retas. */
export function peDoRelogio(teto: number): Box[] {
  const { x, z, pe, ombro: o } = RELOGIO; return [caixa('relogio', x - pe.w, x + pe.w, teto, teto + pe.alto, z - pe.z, z + pe.z), ...[-1, 1].map((s) => caixa('relogio', s > 0 ? x + o.de : x - o.ate, s > 0 ? x + o.ate : x - o.de, teto, teto + o.alto, z - o.z, z + o.z))];
}
/** `primeiro` é o número do ponteiro das horas em `city.moveis`. O dos minutos vem depois. */
export function fazRelogio(city: City, primeiro: number, teto: number): Grupo {
  const R = RELOGIO, y = teto + R.meio, lugar = () => giro(R.x, y, R.z, R.giro), pecas: Peca[] = [];
  const ponteiro = (id: number, c: typeof R.minuto, voltas: number) => peca(id, 'ponteiro', lugar(), [caixa('relogio', c.x - c.g, c.x + c.g, -c.atras, c.ate, -c.w, c.w)], [], (t, g) => {
    const { h, passa } = horaDo((t + city.pulo) / city.dia); g.x = R.x; g.y = y; g.z = R.z; g.c = Math.cos(R.giro); g.s = Math.sin(R.giro); g.vx = g.vy = g.vz = g.w = 0; deita(g, -(h / voltas) * Math.PI * 2, -((passa / city.dia / voltas) * Math.PI * 2));
  }, true);
  pecas.push(ponteiro(primeiro, R.hora, 12), ponteiro(primeiro + 1, R.minuto, 1));
  pecas.push(peca(-1, 'fixa', lugar(), [], [{ x: 0, r0: R.r0, r1: R.r1, w: R.w, box: caixa('relogio', -R.w, R.w, -R.r1, R.r1, -R.r1, R.r1) }, { x: 0, r0: 0, r1: R.miolo, w: R.mioloW, box: caixa('relogio', -R.mioloW, R.mioloW, -R.miolo, R.miolo, -R.miolo, R.miolo) }], null, true));
  for (const s of [-1, 1]) pecas.push(peca(-1, 'fixa', deita(lugar(), s * R.orelha), R.orelhas.map(([w, a, b]) => caixa('relogio', -0.8, 0.8, R.r1 + a, R.r1 + b, -w, w)), [], null, true));
  return { x: R.x, y, z: R.z, r: R.r1 + 4, pecas };
}

// ---- Roda-gigante ------------------------------------------------------------
/** Quantas vezes a roda é maior que o molde. Para mudar o tamanho dela, é só mexer aqui. */
export const ESCALA = 1.85;
/** O molde da roda, antes de crescer. O desenho é feito nestas medidas e depois aumentado. */
export const MOLDE = {
  /** Altura do eixo: com a escala, 70 m. */ y: 70 / ESCALA,
  /** Raio do meio do aro, metade da altura e da grossura dele, e a distância de cada um dos dois aros até o meio. */ r: 26, aro: 0.6, w: 0.42, x0: 2.7,
  /** Cabines: quantas, metade da largura nos dois sentidos, e quanto o teto e o chão ficam abaixo do pino. */ cabines: 12, cw: 1.95, cz: 2.1, teto: 0.75, chao: 4.85,
  /** Miolo, e a metade do eixo. */ miolo: 2.5, mioloW: 3.3, eixo: 0.7, eixoW: 5.8,
  /** Pernas: a distância do meio, quanto abrem no chão, metade da grossura, e a altura da trava entre elas. */ px: 5.2, abre: 10, pw: 0.65, trava: 12.5,
};
/** Inclinação e comprimento das pernas no molde. */
export const PERNA = { a: Math.atan2(MOLDE.abre, MOLDE.y), l: Math.hypot(MOLDE.abre, MOLDE.y) };
/** As medidas de verdade, em metros: de uns 13 a uns 119 m de altura, mais alta que qualquer prédio. */
export const RODA = { ...(Object.fromEntries(Object.entries(MOLDE).map(([k, v]) => [k, v * ESCALA])) as typeof MOLDE), cabines: MOLDE.cabines, /** Comprimento da perna. */ perna: PERNA.l * ESCALA, /** Segundos por volta. Na beirada dá uns 3 m/s, devagar para servir de apoio e de cobertura. */ tempo: 96 };
/** Uma roda de cada lado do mapa, em praças, na diagonal, que é onde ela cabe entre os prédios. A segunda fica um pouco virada para não encostar no trem. */
export const RODAS: { x: number; z: number; giro: number }[] = [{ x: 136, z: -136, giro: Math.PI / 4 }, { x: -136, z: 68, giro: (39 * Math.PI) / 180 }];
const VR = (2 * Math.PI) / RODA.tempo;
/** Ângulo das rodas, pelo relógio da sala. */
export const anguloDaRoda = (t: number) => (t % RODA.tempo) * VR;
/** `primeiro` é o número dos aros em `city.moveis`. As cabines vêm depois. */
export function fazRoda(primeiro: number, onde: { x: number; z: number; giro: number }): Grupo {
  const R = { ...RODA, ...onde }, a0 = R.giro, c0 = Math.cos(a0), s0 = Math.sin(a0), h = R.r + R.aro, lugar = () => giro(R.x, R.y, R.z, a0), pecas: Peca[] = [];
  pecas.push(peca(primeiro, 'aro', lugar(), [], [-1, 1].map((s) => ({ x: s * R.x0, r0: R.r - R.aro, r1: h, w: R.w, box: caixa('roda', s * R.x0 - R.w, s * R.x0 + R.w, -h, h, -h, h) })), (t, g) => { g.x = R.x; g.y = R.y; g.z = R.z; g.c = c0; g.s = s0; g.vx = g.vy = g.vz = g.w = 0; deita(g, anguloDaRoda(t), VR); }, true));
  // As cabines só sobem e descem em círculo, sempre em pé. Dá para pousar em cima e ser levado.
  for (let i = 0; i < R.cabines; i++) pecas.push({ id: primeiro + 1 + i, tipo: 'cabine', boxes: [caixa('roda', -R.cw, R.cw, -R.chao, -R.teto, -R.cz, R.cz)], aros: [], rola: false, raio: Math.hypot(R.cw, R.cz), bola: [-(R.chao + R.teto) / 2, Math.hypot(R.cw, R.cz, (R.chao - R.teto) / 2)], y0: R.y - R.r - R.chao, y1: R.y + R.r - R.teto, g: lugar(), t: NaN, leva: { x: R.cw + 0.5, y0: -R.chao - 0.5, y1: -R.teto + 4.5, z0: -R.cz - 0.5, z1: R.cz + 0.5 },
    em: (t, g) => { const a = anguloDaRoda(t) + (i / R.cabines) * Math.PI * 2, y = Math.cos(a) * R.r, z = Math.sin(a) * R.r; g.x = R.x + z * s0; g.y = R.y + y; g.z = R.z + z * c0; g.c = c0; g.s = s0; g.w = 0; g.vx = y * VR * s0; g.vy = -z * VR; g.vz = y * VR * c0; deita(g, 0); } });
  // O eixo e as pernas não se mexem.
  const p = R.pw, zt = R.abre * (1 - R.trava / R.y); pecas.push(peca(-1, 'fixa', lugar(), [caixa('roda', -R.eixoW, R.eixoW, -R.eixo, R.eixo, -R.eixo, R.eixo), ...[-1, 1].map((s) => caixa('roda', s * R.px - p, s * R.px + p, R.trava - R.y - R.eixo * 0.7, R.trava - R.y + R.eixo * 0.7, -zt, zt))], [{ x: 0, r0: 0, r1: R.miolo, w: R.mioloW, box: caixa('roda', -R.mioloW, R.mioloW, -R.miolo, R.miolo, -R.miolo, R.miolo) }], null, false));
  for (const s of [-1, 1]) pecas.push(peca(-1, 'fixa', deita(lugar(), s * PERNA.a), [-1, 1].map((k) => caixa('roda', k * R.px - p, k * R.px + p, -R.perna, R.aro, -p, p)), [], null, true));
  return { x: R.x, y: R.y, z: R.z, r: R.perna + 6, pecas };
}
/** Longe das pernas, no chão da praça: árvore não nasce em cima delas. */
export function pertoDaPerna(x: number, z: number, folga: number) {
  const R = RODA; return RODAS.some((o) => { const c = Math.cos(o.giro), s = Math.sin(o.giro); return [-1, 1].some((i) => [-1, 1].some((k) => { const lx = i * R.px, lz = k * R.abre; return Math.hypot(x - o.x - lx * c - lz * s, z - o.z + lx * s - lz * c) < folga; })); });
}

// ---- Prédios furados -----------------------------------------------------------
/** A grade das janelas, para o furo cair exatamente nas emendas: largura e altura de cada uma, térreo, sobra de canto, e o que fica para a cornija. */
export const GRADE = { vao: 3, andar: 3.6, terreo: 5, canto: 0.75, cornija: 1.5 };
/** Quantas janelas cabem numa parede, e a largura de cada. */
export function colunas(len: number) { const n = Math.max(1, Math.round((len - GRADE.canto * 2) / GRADE.vao)); return { n, g: (len - GRADE.canto * 2) / n }; }
/** Onde começam os andares de uma caixa, quantos são, e a altura de cada um. */
export function andaresDe(b: { y0: number; y1: number }) { const y0 = b.y0 + (b.y0 === 0 ? GRADE.terreo : 0), fim = b.y1 - GRADE.cornija, n = Math.max(1, Math.round((fim - y0) / GRADE.andar)); return { y0, fim, n, h: (fim - y0) / n }; }
export interface Furo {
  /** O prédio inteiro, como está em `city.boxes`. Na física, ele vira as `partes`. */ box: Box; partes: Box[]; /** O túnel corre neste eixo. */ eixo: 'x' | 'z';
  /** Janelas tiradas: da coluna `i0` até antes da `i1`, e do andar `k0` até antes do `k1`. */ i0: number; i1: number; k0: number; k1: number;
  /** O vão: de lado a lado, e do chão ao teto. */ u0: number; u1: number; y0: number; y1: number;
}
/** Onde furar: a quadra e para que lado corre o túnel. Quando a quadra tem dois prédios, os dois são furados na mesma altura, um de frente para o outro. */
export const FUROS: { x: number; z: number; eixo: 'x' | 'z' }[] = [
  { x: 68, z: 0, eixo: 'x' }, { x: 0, z: -136, eixo: 'z' }, { x: -68, z: 68, eixo: 'z' }, { x: 0, z: 136, eixo: 'x' }, { x: 136, z: -204, eixo: 'z' },
  { x: -68, z: 0, eixo: 'x' }, { x: 136, z: 0, eixo: 'z' }, { x: -68, z: 136, eixo: 'x' }, { x: 68, z: 136, eixo: 'x' }, { x: 0, z: -204, eixo: 'x' }, { x: 68, z: -204, eixo: 'x' }, { x: -136, z: -204, eixo: 'z' },
  { x: -204, z: -68, eixo: 'z' }, { x: -204, z: 0, eixo: 'z' }, { x: 204, z: 68, eixo: 'z' }, { x: 136, z: 204, eixo: 'x' },
];
/** Menor largura e menor altura de um furo, em metros. */
export const LARGO = 21, ALTO = 20.5;
/** Até que altura pode ir o furo de um prédio: sobra um andar em cima. */
export const tetoDoFuro = (b: Box) => { const a = andaresDe(b); return a.y0 + (a.n - 1) * a.h; };
/** @param teto o mais alto que o furo pode chegar: o dele, ou o do vizinho mais baixo */
export function fazFuro(b: Box, eixo: 'x' | 'z', teto = tetoDoFuro(b)): Furo {
  const a0 = eixo === 'x' ? b.z0 : b.x0, len = eixo === 'x' ? b.z1 - b.z0 : b.x1 - b.x0, c = colunas(len), a = andaresDe(b); let q = Math.ceil(LARGO / c.g); if ((c.n - q) % 2) q++;
  const i0 = (c.n - q) / 2, k1 = Math.min(a.n - 1, Math.round((teto - a.y0) / a.h)), andar = k1 - Math.ceil(ALTO / a.h), u0 = a0 + GRADE.canto + i0 * c.g, u1 = u0 + q * c.g, y0 = a.y0 + andar * a.h, y1 = a.y0 + k1 * a.h;
  const p = (o: Partial<Box>): Box => ({ ...b, ...o, mae: b }), lado = (x: number, z: number): Partial<Box> => (eixo === 'x' ? { z0: x, z1: z } : { x0: x, x1: z });
  return { box: b, eixo, i0, i1: i0 + q, k0: andar, k1, u0, u1, y0, y1, partes: [p({ y1: y0 }), p({ y0: y1 }), p({ y0, y1, ...lado(a0, u0) }), p({ y0, y1, ...lado(u1, a0 + len) })] };
}
