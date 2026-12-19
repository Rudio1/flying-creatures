import { Vector3 } from 'three';
import type { Box, City, Feito, Hit } from './city';
import { caminho, PASSO, trem, TREM, TRILHO, type Ponto } from './trilho';

/**
 * Coisas que não estão alinhadas com a cidade: os pedaços curvos do trilho, que são parados, e os vagões, o guindaste, a roda-gigante e os ponteiros do relógio, que se mexem.
 * Cada uma é um punhado de caixas retas num lugar próprio, que gira. Para bater, atirar ou grudar, a conta é feita lá dentro e trazida de volta.
 */
export interface Giro { x: number; y: number; z: number; /** Cosseno e seno do giro. */ c: number; s: number; /** Velocidade do meio e giro por segundo. */ vx: number; vy: number; vz: number; w: number;
  /** Giro em pé, como o de uma roda, em torno do x da peça: cosseno, seno e quanto por segundo. Vem antes do outro. */ rc: number; rs: number; wr: number }
/** Argola em pé, com o eixo no x da peça: distância do meio, raio de dentro (zero é um disco), de fora, e metade da grossura. `box` é a caixa em volta, para dizer no que bateu. */
export interface Aro { x: number; r0: number; r1: number; w: number; box: Box }
export interface Peca {
  /** Lugar em `city.moveis`, ou -1 para o que é parado. */ id: number; tipo: 'curva' | 'vagao' | 'guindaste' | 'fixa' | 'ponteiro' | 'aro' | 'cabine';
  boxes: Box[]; aros: Aro[]; /** Inclinada ou girando em pé. Não carrega ninguém: só arrasta quem está em cima, e o fio anda com ela. */ rola: boolean; /** Alcance em volta do meio, para descartar logo quem está longe. */ raio: number; y0: number; y1: number; g: Giro; /** Esfera em volta da peça, para o que sobe e desce: altura do meio dela a partir de `g`, e o raio. */ bola?: [number, number];
  /** Em que hora `g` foi calculado, e a conta. */ t: number; em: ((t: number, g: Giro) => void) | null;
  /** Espaço em volta em que quem já estava em cima continua indo junto, mesmo num pulo. */ leva: { x: number; y0: number; y1: number; z0: number; z1: number };
}
export const giro = (x = 0, y = 0, z = 0, a = 0): Giro => ({ x, y, z, c: Math.cos(a), s: Math.sin(a), vx: 0, vy: 0, vz: 0, w: 0, rc: 1, rs: 0, wr: 0 });
/** Volta a ser uma peça em pé, que não sobe nem desce. As contas de `em` reaproveitam o mesmo `Giro`. */
const reta = (g: Giro) => { g.vy = g.rs = g.wr = 0; g.rc = 1; };
/** Do mundo para dentro da peça, e de volta. `n` é só direção. */
export function dentro(g: Giro, v: Vector3, out = v) { const x = v.x - g.x, y = v.y - g.y, z = v.z - g.z, q = x * g.s + z * g.c; return out.set(x * g.c - z * g.s, y * g.rc + q * g.rs, q * g.rc - y * g.rs); }
export function fora(g: Giro, v: Vector3, out = v) { const { x } = v, y = v.y * g.rc - v.z * g.rs, z = v.y * g.rs + v.z * g.rc; return out.set(g.x + x * g.c + z * g.s, g.y + y, g.z - x * g.s + z * g.c); }
export function dentroN(g: Giro, v: Vector3, out = v) { const { x, y, z } = v, q = x * g.s + z * g.c; return out.set(x * g.c - z * g.s, y * g.rc + q * g.rs, q * g.rc - y * g.rs); }
export function foraN(g: Giro, v: Vector3, out = v) { const { x } = v, y = v.y * g.rc - v.z * g.rs, z = v.y * g.rs + v.z * g.rc; return out.set(x * g.c + z * g.s, y, z * g.c - x * g.s); }
/** Velocidade de um ponto da peça. */
export function rapidez(g: Giro, x: number, y: number, z: number, out: Vector3) { const ax = x - g.x, az = z - g.z, ry = (y - g.y) * g.wr; return out.set(g.vx + g.w * az + ry * g.s, g.vy - (ax * g.s + az * g.c) * g.wr, g.vz - g.w * ax + ry * g.c); }

const caixa = (kind: Feito, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({ x0, x1, y0, y1, z0, z1, kind, style: 0, seed: 0, color: 0 });

// ---- Vagão -----------------------------------------------------------------
/** Medidas do vagão, a partir do meio dele e de cima do tabuleiro. O desenho usa os mesmos números. */
export const VAGAO = { w: 2.4, z: TREM.comp / 2, /** Embaixo do chão, chão, teto e em cima do teto. */ baixo: 0.25, chao: 1.35, teto: 5.35, cima: 5.7, /** Metade do meio aberto, grossura da parede e metade da porta da ponta. */ aberto: 3.4, parede: 0.3, porta: 1, /** A cabine do maquinista e o bico, só no primeiro. */ bico: 2.4, bicoAlto: 3.5, bicoW: 2 };
/** `i` 0 é a locomotiva. A frente é +z. */
export function caixasDoVagao(i: number): Box[] {
  const V = VAGAO, l: Box[] = [], k = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => l.push(caixa('trem', x0, x1, y0, y1, z0, z1));
  k(-V.w, V.w, V.baixo, V.chao, -V.z, V.z); k(-V.w, V.w, V.teto, V.cima, -V.z, V.z);
  for (const f of [-1, 1]) {
    const a = f > 0 ? V.aberto : -V.z, b = f > 0 ? V.z : -V.aberto;
    if (!i && f > 0) { k(-V.w, V.w, V.chao, V.teto, a, b); k(-V.bicoW, V.bicoW, V.baixo, V.bicoAlto, b, b + V.bico); continue; }
    for (const s of [-1, 1]) {
      k(s > 0 ? V.w - V.parede : -V.w, s > 0 ? V.w : -V.w + V.parede, V.chao, V.teto, a, b);
      k(s > 0 ? V.porta : -V.w, s > 0 ? V.w : -V.porta, V.chao, V.teto, f > 0 ? b - V.parede : a, f > 0 ? b : a + V.parede);
    }
  }
  return l;
}
const A: Ponto = { x: 0, z: 0, dx: 0, dz: 0, curva: 0 }, B: Ponto = { ...A };
/** Cada vagão se apoia em dois pares de rodas, e vira sozinho na curva. */
function lugarDoVagao(i: number) {
  return (t: number, g: Giro) => {
    reta(g); const { s, v } = trem(t), m = s - i * PASSO; caminho(m + TREM.rodas, A); caminho(m - TREM.rodas, B); const x = A.x - B.x, z = A.z - B.z, d = Math.hypot(x, z), ax = v * (A.dx - B.dx), az = v * (A.dz - B.dz);
    g.x = (A.x + B.x) / 2; g.y = TRILHO.y; g.z = (A.z + B.z) / 2; g.s = x / d; g.c = z / d; g.vx = (v * (A.dx + B.dx)) / 2; g.vz = (v * (A.dz + B.dz)) / 2; g.w = (ax * z - x * az) / (d * d);
  };
}

// ---- Guindaste -------------------------------------------------------------
/** Onde fica a obra, e o bloco que ela troca. */
export const OBRA = { x: -68, z: -68, /** Alto de cada laje, grossura dela com as vigas, metade do vão central, lado das colunas dos cantos e das do meio. */ lajes: [22, 44, 66], grossa: 2, vao: 7, canto: 2.4, coluna: 1.5 };
export const GUINDASTE = {
  /** Metros do meio até a ponta, segundos por volta e altura da base do braço acima do telhado em que ele está. */
  braco: 40, tempo: 16, alto: 18,
  /** Metade da grossura do braço, altura dele, o contrapeso para trás, e a carga: distância, quanto desce e metade do tamanho. */
  w: 0.9, h: 1.9, atras: 13, carga: 26.5, cabo: 10.5, cubo: 1.5,
};
export function caixasDoGuindaste(): Box[] {
  const G = GUINDASTE, k = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => caixa('guindaste', x0, x1, y0, y1, z0, z1);
  return [k(-G.w, G.w, 0, G.h, 1.2, G.braco), k(-1.2, 1.2, 0, 1, -G.atras, -1.2), k(-1.2, 1.2, 0, 7, -1.2, 1.2), k(-1.5, 1.5, -2.4, 0, -G.atras, -G.atras + 3.4), k(1.3, 3.3, -2.5, 0.1, 0.4, 3), k(-G.cubo, G.cubo, -G.cabo - G.cubo * 2, -G.cabo, G.carga - G.cubo, G.carga + G.cubo)];
}

/** O trem e o guindaste. O número de cada um é o lugar em `city.moveis`, e a roda e os ponteiros vêm depois deles. */
export function fazMoveis(telhado: number): Peca[] {
  const l: Peca[] = [], V = VAGAO;
  for (let i = 0; i < TREM.vagoes; i++) l.push({ id: i, tipo: 'vagao', aros: [], rola: false, boxes: caixasDoVagao(i), raio: 9.6, y0: TRILHO.y, y1: TRILHO.y + V.cima, g: giro(), t: NaN, em: lugarDoVagao(i), leva: { x: V.w + 0.7, y0: V.baixo, y1: V.cima + 4.5, z0: -V.z - (i === TREM.vagoes - 1 ? 3 : 0.7), z1: V.z + (i ? 0.7 : V.bico + 0.7) } });
  const G = GUINDASTE, w = (2 * Math.PI) / G.tempo, y = telhado + G.alto;
  l.push({ id: l.length, tipo: 'guindaste', aros: [], rola: false, boxes: caixasDoGuindaste(), raio: G.braco + 1, y0: y - G.cabo - G.cubo * 2, y1: y + 7, g: giro(OBRA.x, y, OBRA.z), t: NaN, em: (t, g) => { reta(g); const a = t * w; g.x = OBRA.x; g.y = y; g.z = OBRA.z; g.c = Math.cos(a); g.s = Math.sin(a); g.vx = g.vz = 0; g.w = w; }, leva: { x: 1.7, y0: -G.cabo - 0.5, y1: G.h + 4, z0: -G.atras - 0.5, z1: G.braco + 0.5 } });
  return l;
}
/** Curvas do trilho: pedaços retos e curtos em leque, com as pontas de fora encostadas. */
const FATIAS = 10;
export interface Canto { x: number; z: number; pecas: Peca[] }
export function fazCurvas(): Canto[] {
  const { longe, raio, y, viga, meio } = TRILHO, c = longe - raio, p: Ponto = { ...A }, half = (raio + meio) * Math.tan(Math.PI / 4 / FATIAS) + 0.01, leva = { x: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
  return [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sz], k) => ({ x: sx * c, z: sz * c, pecas: Array.from({ length: FATIAS }, (_, i): Peca => {
    caminho(k * (c * 2 + (Math.PI / 2) * raio) + c * 2 + ((i + 0.5) / FATIAS) * (Math.PI / 2) * raio, p); const g = giro(p.x, 0, p.z); g.c = p.dz; g.s = p.dx;
    return { id: -1, tipo: 'curva', aros: [], rola: false, boxes: [caixa('trilho', -meio, meio, y - viga, y, -half, half)], raio: meio + half, y0: y - viga, y1: y, g, t: 0, em: null, leva };
  }) }));
}

// ---- Procurar ----------------------------------------------------------------
/** Põe uma peça no lugar da hora atual da cidade. */
export const acerta = (p: Peca, hora: number) => { if (p.em && p.t !== hora) { p.em(hora, p.g); p.t = hora; } return p; };
/** Põe tudo que se mexe no lugar da hora atual da cidade. */
export function arruma(city: City) { for (const p of city.moveis) acerta(p, city.hora); return city.moveis; }
const achadas: Peca[] = [];
/** Peças tortas perto de um ponto. O resultado é reaproveitado, como em `near`. */
export function tortas(city: City, x: number, y: number, z: number, r: number): Peca[] {
  achadas.length = 0; const { y: alto, viga, raio, meio } = TRILHO;
  if (y > alto - viga - r && y < alto + r) for (const c of city.curvas) if (Math.hypot(x - c.x, z - c.z) < raio + meio + r) for (const p of c.pecas) if (Math.hypot(x - p.g.x, z - p.g.z) < p.raio + r) achadas.push(p);
  const olha = (p: Peca) => { if (y < p.y0 - r || y > p.y1 + r) return; acerta(p, city.hora); if (Math.hypot(x - p.g.x, z - p.g.z) < p.raio + r) achadas.push(p); };
  for (let i = 0; i < city.soltos; i++) olha(city.moveis[i]); for (const g of city.grupos) if (Math.hypot(x - g.x, y - g.y, z - g.z) < g.r + r) for (const p of g.pecas) olha(p);
  return achadas;
}
const l1 = new Vector3(), g1 = giro();
/** Está dentro do espaço que a peça leva junto? `p` já vem no lugar próprio da peça. */
const cabe = ({ leva: q }: Peca, p: Vector3) => Math.abs(p.x) < q.x && p.y > q.y0 && p.y < q.y1 && p.z > q.z0 && p.z < q.z1;
export const vaiJunto = (p: Peca, pos: Vector3) => cabe(p, dentro(p.g, pos, l1));
/**
 * Quem está em cima de uma coisa que anda: o lugar dele em relação a ela, para saber se ficou parado. Cada peça fica num canto só dela, bem longe do mundo.
 * Fora dela, é o próprio lugar no mundo.
 */
export function relativo(city: City, pos: Vector3, out: Vector3) { for (const p of arruma(city)) if (!p.rola && pos.y > p.y0 - 3 && pos.y < p.y1 + 6 && cabe(p, dentro(p.g, pos, l1))) return out.copy(l1).setY(l1.y + 5000 * (p.id + 1)); return out.copy(pos); }
/** Quem a tela mostra um pouco atrasado, mas está em cima do trem, precisa aparecer no lugar certo dele. Diz que peça o leva, na hora `de`, pelo ponto `quem`. */
export function quemLeva(city: City, quem: Vector3, de: number, folga = 0): Peca | null { for (const p of city.moveis) { if (quem.y < p.y0 - 12 || quem.y > p.y1 + 6 || (p.id >= city.soltos && Math.hypot(quem.x - p.g.x, quem.z - p.g.z) > p.raio + 12)) continue; p.em!(de, g1); if (cabe(p, dentro(g1, quem, l1)) || (folga && p.boxes.some((b) => l1.x > b.x0 - folga && l1.x < b.x1 + folga && l1.y > b.y0 - folga && l1.y < b.y1 + folga && l1.z > b.z0 - folga && l1.z < b.z1 + folga)) || (folga && p.aros.some((a) => distAro(a, l1) < folga))) return p; } return null; }
/** Leva um ponto junto com a peça, da hora `de` até a hora `ate`. */
export function transporta(p: Peca, v: Vector3, de: number, ate: number, out = v) { p.em!(de, g1); dentro(g1, v, l1); p.em!(ate, g1); return fora(g1, l1, out); }

// ---- Argolas e peças inclinadas --------------------------------------------------
/** Distância de um ponto, no lugar próprio da peça, até a argola. `para`, se vier, recebe o sentido para fora dela. */
export function distAro(a: Aro, p: Vector3, para?: Vector3) {
  const q = Math.hypot(p.y, p.z) || 1e-6, dr = q > a.r1 ? q - a.r1 : q < a.r0 ? q - a.r0 : 0, ax = p.x - a.x, dx = Math.abs(ax) > a.w ? ax - Math.sign(ax) * a.w : 0, d = Math.hypot(dr, dx);
  if (para) { if (d > 1e-6) para.set(dx / d, (dr / d) * (p.y / q), (dr / d) * (p.z / q)); else para.set(Math.sign(ax) || 1, 0, 0); } return d;
}
/** Raio contra a argola, no lugar próprio da peça. Entra pela face, por fora ou por dentro do vão. `out` recebe a normal. Devolve a distância, ou Infinity. */
export function raioNoAro(a: Aro, o: Vector3, d: Vector3, max: number, out: Vector3) {
  const ox = o.x - a.x; let t = max, achou = false; const fica = (k: number) => k > 0 && k < t;
  if (Math.abs(ox) > a.w && ox * d.x < 0) { const k = (Math.sign(ox) * a.w - ox) / d.x, r = Math.hypot(o.y + d.y * k, o.z + d.z * k); if (fica(k) && r >= a.r0 && r <= a.r1) { t = k; achou = true; out.set(Math.sign(ox), 0, 0); } }
  const A = d.y * d.y + d.z * d.z; if (A > 1e-9) {
    const B = o.y * d.y + o.z * d.z, r2 = o.y * o.y + o.z * o.z, lado = (k: number, r: number, s: number) => { if (fica(k) && Math.abs(ox + d.x * k) <= a.w) { t = k; achou = true; out.set(0, (s * (o.y + d.y * k)) / r, (s * (o.z + d.z * k)) / r); } };
    const D1 = B * B - A * (r2 - a.r1 * a.r1); if (r2 > a.r1 * a.r1 && B < 0 && D1 > 0) lado((-B - Math.sqrt(D1)) / A, a.r1, 1);
    if (a.r0 > 0) { const D0 = B * B - A * (r2 - a.r0 * a.r0); if (D0 > 0) lado((-B + Math.sqrt(D0)) / A, a.r0, -1); }
  }
  return achou ? t : Infinity;
}
const ro = new Vector3(), rd = new Vector3(), rn = new Vector3();
/** Raio contra as argolas de uma peça. O giro em pé não muda nada numa argola. */
export function raioNosAros(p: Peca, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, best: Hit) {
  let hit = false; dentro(p.g, ro.set(ox, oy, oz)); dentroN(p.g, rd.set(dx, dy, dz)); for (const a of p.aros) { const t = raioNoAro(a, ro, rd, best.t, rn); if (t >= best.t) continue; foraN(p.g, rn); best.t = t; best.box = a.box; best.peca = p; best.nx = rn.x; best.ny = rn.y; best.nz = rn.z; hit = true; } return hit;
}
