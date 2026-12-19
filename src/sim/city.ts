import { acerta, fazCurvas, fazMoveis, GUINDASTE, OBRA, raioNosAros, type Canto, type Peca } from './moveis';
import { fazFuro, fazRelogio, fazRoda, FUROS, peDoRelogio, RELOGIO, RODAS, tetoDoFuro, type Furo, type Grupo } from './marcos';
import { TRILHO } from './trilho';

/** De que é uma caixa. `boxes` só tem prédio: o resto fica em `pecas`, e nas coisas tortas de `moveis.ts`. */
export type Feito = 'predio' | 'obra' | 'viga' | 'trilho' | 'trem' | 'guindaste' | 'relogio' | 'roda';
/** A cidade: caixas geradas por semente, com busca rápida por região. Nada de visual aqui. */
export interface Box {
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  kind: Feito;
  style: number; seed: number; color: number;
  /** Pedaço de um prédio furado: o prédio inteiro, que é o que está em `boxes`. */ mae?: Box;
}
export interface Hit { t: number; nx: number; ny: number; nz: number; box: Box | null; /** Em que peça torta bateu. A caixa dela está no lugar próprio da peça. */ peca: Peca | null }
/** Corrente de ar: coluna redonda de vento que sobe de `y0` até `y1`. Na rua, `y0` é zero. */
export interface Draft { x: number; z: number; y0: number; y1: number; r: number }
export interface City {
  boxes: Box[]; half: number; cells: Box[][]; side: number;
  parks: { x: number; z: number; size: number }[];
  blocks: { x: number; z: number; size: number }[];
  /** Placas baixas no telhado. Só enfeite: ninguém bate nelas. */
  roofs: { x: number; y: number; z: number; w: number; d: number }[];
  drafts: Draft[];
  awnings: Awning[];
  /** Caixas retas que não são prédio: obra, vigas e as retas do trilho. E as vigas que seguram o trilho, para desenhar. */
  pecas: Box[]; apoios: Apoio[];
  /** Curvas do trilho, e tudo que se mexe: vagões e guindaste. `hora` é o relógio da sala em segundos, e quem anda no tempo é que acerta. */
  curvas: Canto[]; moveis: Peca[]; hora: number;
  /** Quantos de `moveis` andam pela cidade (trem e guindaste). Os outros, e as peças tortas paradas, ficam em `grupos`, cada um num canto só. */ soltos: number; grupos: Grupo[];
  /** Para o relógio do prédio marcar a hora do jogo: segundos somados à hora da sala, e quantos segundos tem um dia. A sala é que diz. */ pulo: number; dia: number;
  /** Prédios com um vão de lado a lado. Em `boxes` eles estão inteiros, e quem bate e atira usa as partes. */ furos: Furo[];
  /** Alto do telhado em que o guindaste está. */ telhado: number; /** O prédio que a obra trocou, e o lugar que ele tinha em `boxes`. Null se ali é um prédio normal. */ obra: Box | null; obraLugar: number;
}
/** Uma viga do trilho até um prédio. `x` e `z` são a beirada do trilho, `nx` e `nz` para que lado fica a parede, `d` a distância e `alto` o telhado dela. De prédio baixo, sobe inclinada. */
export interface Apoio { x: number; z: number; nx: number; nz: number; d: number; alto: number; reta: boolean }
/** Toldo de loja: `x` e `z` são o meio dele na parede, `nx` e `nz` para onde ele aponta, e `half` a metade do comprimento. */
export interface Awning { x: number; z: number; nx: number; nz: number; half: number }
/** Forma da lona, igual para todos: altura na parede, quanto avança e quanto cai até a ponta. O desenho usa os mesmos números. */
export const LONA = { y: 3.95, out: 1.5, fall: 0.85, /** Sobra de parede em cada canto, sem toldo. */ corner: 0.75 };

export const CELL = 34, STREET = 22, BLOCK = 46, N = 9, PITCH = STREET + BLOCK;
/** Altura da torre vermelha do centro. Fica abaixo das vizinhas de propósito: com 172, quem subia acampava lá sem ninguém alcançar. */
const CENTER = 80;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param obra põe o que veio depois da planta: a obra, o relógio, a roda-gigante e os prédios furados. Sem isso, fica a cidade de antes, com o guindaste num telhado. */
export function makeCity(seed = 7, obra = true): City {
  const r = rng(seed), half = (N * PITCH) / 2 + 4, boxes: Box[] = [];
  const parks: City['parks'] = [], blocks: City['blocks'] = [], roofs: City['roofs'] = [];
  const between = (a: number, b: number) => a + (b - a) * r();
  const parkAt = new Set(['2,5', '6,2', '4,7', '1,1', '7,6']);

  const building = (x: number, z: number, w: number, d: number, h: number) => {
    const style = Math.floor(r() * 4), color = Math.floor(r() * 8), s = r();
    const add = (bw: number, bd: number, y0: number, y1: number) =>
      boxes.push({ x0: x - bw / 2, x1: x + bw / 2, z0: z - bd / 2, z1: z + bd / 2, y0, y1, kind: 'predio', style, seed: s, color });
    let tw = w, td = d;
    if (h > 55 && r() < 0.75) {
      const mid = h * between(0.55, 0.75);
      add(w, d, 0, mid);
      tw = w * between(0.62, 0.8); td = d * between(0.62, 0.8);
      if (h > 105) {
        const up = h * 0.88;
        add(tw, td, mid, up); tw *= 0.6; td *= 0.6; add(tw, td, up, h);
      } else add(tw, td, mid, h);
    } else add(w, d, 0, h);
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const bw = between(1.8, 4), bd = between(1.8, 4);
      r(); // mantém o sorteio, para a planta da cidade não mudar
      roofs.push({ x: x + between(-0.3, 0.3) * tw, y: h, z: z + between(-0.3, 0.3) * td, w: bw, d: bd });
    }
  };

  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = (i - (N - 1) / 2) * PITCH, z = (j - (N - 1) / 2) * PITCH;
    blocks.push({ x, z, size: BLOCK });
    if (parkAt.has(`${i},${j}`)) { parks.push({ x, z, size: BLOCK }); continue; }
    const far = Math.min(1, Math.hypot(i - 4, j - 4) / 5.2), base = 108 - 66 * far;
    const h = () => base * between(0.62, 1.3);
    if (i === 4 && j === 4) { building(x, z, 36, 36, CENTER); continue; }
    const kind = r();
    if (kind < 0.2) building(x, z, between(34, 42), between(34, 42), h() * 1.12);
    else if (kind < 0.5) {
      const flip = r() < 0.5;
      for (const s of [-1, 1]) if (flip) building(x + s * 12, z, 18.5, 42, h()); else building(x, z + s * 12, 42, 18.5, h());
    } else for (const s of [-1, 1]) for (const t of [-1, 1]) {
      if (r() < 0.1) continue;
      building(x + s * 12.2, z + t * 12.2, between(16, 19), between(16, 19), h());
    }
  }

  const side = Math.ceil((half * 2) / CELL) + 1, cells: Box[][] = Array.from({ length: side * side }, () => []);
  for (const b of boxes)
    for (let i = Math.floor((b.x0 + half) / CELL); i <= Math.floor((b.x1 + half) / CELL); i++)
      for (let j = Math.floor((b.z0 + half) / CELL); j <= Math.floor((b.z1 + half) / CELL); j++) cells[j * side + i].push(b);
  const city: City = { boxes, half, cells, side, parks, blocks, roofs, drafts: [], awnings: [], pecas: [], apoios: [], curvas: fazCurvas(), moveis: [], hora: 0, telhado: 0, obra: null, obraLugar: -1, soltos: 0, grupos: [], pulo: 0, dia: 600, furos: [] };
  city.drafts = makeDrafts(city, seed); city.awnings = makeAwnings(city);
  // Daqui para baixo a planta já está pronta, e nada é sorteado.
  city.drafts = city.drafts.map((d) => (!noTrilho(d) ? d : Math.abs(d.x) > Math.abs(d.z) ? { ...d, x: d.x + (Math.sign(d.x) * PITCH) / 2 } : { ...d, z: d.z + (Math.sign(d.z) * PITCH) / 2 }));
  const bloco = city.boxes.find((b) => b.x0 < OBRA.x && b.x1 > OBRA.x && b.z0 < OBRA.z && b.z1 > OBRA.z); city.telhado = bloco ? Math.max(...near(city, OBRA.x, OBRA.z, 1).map((b) => b.y1)) : 0;
  if (obra && bloco) fazObra(city, bloco); city.pecas.push(...torre(city.telhado)); city.apoios = fazApoios(city); city.pecas.push(...trilhos(city)); for (const b of city.pecas) poe(city, b);
  city.moveis = fazMoveis(city.telhado); city.soltos = city.moveis.length; if (obra) fazMarcos(city); for (const p of city.moveis) acerta(p, city.hora); return city;
}
/** Relógio, roda-gigante e prédios furados, por cima da planta pronta. */
function fazMarcos(city: City) {
  const R = RELOGIO, teto = Math.max(...near(city, R.x, R.z, 1).map((b) => b.y1)); city.roofs = city.roofs.filter((p) => p.y !== teto || Math.abs(p.x - R.x) > 16 || Math.abs(p.z - R.z) > 8);
  for (const b of peDoRelogio(teto)) { city.pecas.push(b); poe(city, b); }
  for (const faz of [(n: number) => fazRelogio(city, n, teto), ...RODAS.map((onde) => (n: number) => fazRoda(n, onde))]) { const g = faz(city.moveis.length); city.grupos.push(g); city.moveis.push(...g.pecas.filter((p) => p.id >= 0)); }
  // O prédio inteiro sai só da busca, e as partes dele entram no lugar.
  for (const f of FUROS) { const daqui = city.boxes.filter((b) => b.y0 === 0 && Math.abs((b.x0 + b.x1) / 2 - f.x) < 23 && Math.abs((b.z0 + b.z1) / 2 - f.z) < 23), alto = Math.min(...daqui.map(tetoDoFuro)); for (const b of daqui) { const furo = fazFuro(b, f.eixo, alto); city.furos.push(furo); for (const c of city.cells) { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); } for (const p of furo.partes) poe(city, p); } }
}
/** Corrente de ar que passaria por dentro do trilho. Ela vai meia quadra para fora, na mesma rua. */
const noTrilho = (d: Draft) => Math.abs(Math.max(Math.abs(d.x), Math.abs(d.z)) - TRILHO.longe) < 1 && Math.min(Math.abs(d.x), Math.abs(d.z)) < TRILHO.longe - TRILHO.raio;
function poe({ cells, side, half }: City, b: Box) {
  for (let i = Math.floor((b.x0 + half) / CELL); i <= Math.floor((b.x1 + half) / CELL); i++) for (let j = Math.floor((b.z0 + half) / CELL); j <= Math.floor((b.z1 + half) / CELL); j++) cells[j * side + i].push(b);
}
const peca = (kind: Feito, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({ x0, x1, y0, y1, z0, z1, kind, style: 0, seed: 0, color: 0 });
/** Troca o prédio por três andares abertos e bem altos: lajes com um vão no meio, e colunas só nos cantos e em volta do vão. */
function fazObra(city: City, b: Box) {
  const { x, z, lajes, grossa, vao, canto, coluna } = OBRA, dentro = (o: { x: number; z: number }) => o.x >= b.x0 - 0.01 && o.x <= b.x1 + 0.01 && o.z >= b.z0 - 0.01 && o.z <= b.z1 + 0.01;
  city.obraLugar = city.boxes.indexOf(b); city.boxes = city.boxes.filter((o) => o !== b); for (const c of city.cells) { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); } city.awnings = city.awnings.filter((a) => !dentro(a)); city.roofs = city.roofs.filter((r) => !dentro(r)); city.obra = b; city.telhado = lajes[lajes.length - 1];
  const l = (...k: [number, number, number, number, number, number]) => city.pecas.push(peca('obra', ...k));
  for (const y of lajes) { const a = y - grossa; l(b.x0, b.x1, a, y, b.z0, z - vao); l(b.x0, b.x1, a, y, z + vao, b.z1); l(b.x0, x - vao, a, y, z - vao, z + vao); l(x + vao, b.x1, a, y, z - vao, z + vao); }
  let chao = 0; for (const y of lajes) {
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      l(i < 0 ? b.x0 : b.x1 - canto, i < 0 ? b.x0 + canto : b.x1, chao, y - grossa, j < 0 ? b.z0 : b.z1 - canto, j < 0 ? b.z0 + canto : b.z1);
      const cx = x + i * (vao + coluna / 2), cz = z + j * (vao + coluna / 2); l(cx - coluna / 2, cx + coluna / 2, chao, y - grossa, cz - coluna / 2, cz + coluna / 2);
    } chao = y;
  }
}
/** A parte parada do guindaste: quatro pernas por cima do vão, para dar para sair voando por ele, duas vigas em cruz e o mastro. Medidas a partir do telhado. */
export const TORRE = { perna: OBRA.vao + 0.7, grossa: 0.6, alto: 10, viga: 1.5, mastro: 1.1 };
function torre(y: number): Box[] {
  const { perna, grossa: g, alto, viga, mastro } = TORRE, { x, z } = OBRA, l: Box[] = [], k = (...a: [number, number, number, number, number, number]) => l.push(peca('guindaste', ...a));
  for (const i of [-1, 1]) { for (const j of [-1, 1]) k(x + i * perna - g, x + i * perna + g, y, y + alto, z + j * perna - g, z + j * perna + g); k(x - perna - g, x + perna + g, y + alto - viga, y + alto, z + i * perna - g, z + i * perna + g); k(x + i * perna - g, x + i * perna + g, y + alto - viga, y + alto, z - perna + g, z + perna - g); }
  k(x - perna + g, x + perna - g, y + alto - viga, y + alto, z - mastro, z + mastro); k(x - mastro, x + mastro, y + alto, y + GUINDASTE.alto, z - mastro, z + mastro); return l;
}
/** As quatro retas do trilho e as vigas retas que chegam nele. As curvas estão em `moveis.ts`. */
function trilhos(city: City): Box[] {
  const { longe: a, raio, y, viga, meio: m } = TRILHO, c = a - raio, l: Box[] = []; for (const s of [-1, 1]) { l.push(peca('trilho', -c, c, y - viga, y, s * a - m, s * a + m)); l.push(peca('trilho', s * a - m, s * a + m, y - viga, y, -c, c)); }
  for (const p of city.apoios) if (p.reta) { const x1 = p.x + p.nx * p.d, z1 = p.z + p.nz * p.d, e = VIGA.grossa / 2, ex = p.nx ? 0 : e, ez = p.nz ? 0 : e; l.push(peca('viga', Math.min(p.x, x1) - ex, Math.max(p.x, x1) + ex, VIGA.y - VIGA.alta, VIGA.y, Math.min(p.z, z1) - ez, Math.max(p.z, z1) + ez)); }
  return l;
}
/** Vigas do trilho: cada quantos metros, a distância máxima, e a altura e a grossura das retas. */
export const VIGA = { cada: 18, max: 17.5, y: 59.6, alta: 1.1, grossa: 0.9, /** Prédio mais baixo que isto não segura nada. */ menor: 42 };
/** Presas nos prédios dos dois lados, sem nada apoiado na rua. */
function fazApoios(city: City): Apoio[] {
  const out: Apoio[] = [], a = TRILHO.longe, c = a - TRILHO.raio;
  for (const s of [-1, 1]) for (const emX of [true, false]) for (const lado of [-1, 1]) for (const b of [...city.boxes, ...(city.obra ? [{ ...city.obra, y1: city.telhado }] : [])]) {
    const de = emX ? b.x0 : b.z0, ate = emX ? b.x1 : b.z1, parede = lado > 0 ? (emX ? b.z0 : b.x0) : emX ? b.z1 : b.x1, borda = s * a + lado * TRILHO.meio, d = (parede - borda) * lado, reta = b.y1 > VIGA.y + 1.5; if (d < 0 || d > VIGA.max || b.y1 < VIGA.menor || b.y0 > VIGA.y - 4) continue;
    // Outra parte do mesmo prédio, mais alta, já segura.
    if (!reta && city.boxes.some((o) => o !== b && o.seed === b.seed && o.y1 > b.y1)) continue;
    // Na obra só existe onde prender nas colunas dos cantos.
    if (city.obra && b.seed === city.obra.seed && b.x0 === city.obra.x0) { for (const u of [de + OBRA.canto / 2, ate - OBRA.canto / 2]) if (Math.abs(u) < c) out.push(emX ? { x: u, z: borda, nx: 0, nz: lado, d, alto: b.y1, reta } : { x: borda, z: u, nx: lado, nz: 0, d, alto: b.y1, reta }); continue; }
    const i = Math.max(de + 2.2, -c), f = Math.min(ate - 2.2, c); if (f - i < 1) continue; const n = Math.max(1, Math.round((f - i) / VIGA.cada));
    for (let k = 0; k < n; k++) { const u = n === 1 ? (i + f) / 2 : i + ((f - i) * k) / (n - 1); out.push(emX ? { x: u, z: borda, nx: 0, nz: lado, d, alto: b.y1, reta } : { x: borda, z: u, nx: lado, nz: 0, d, alto: b.y1, reta }); }
  }
  return out;
}

const DRAFT = { roofs: 12, streets: 10, rise: 35, top: 150, roofR: 3, streetR: 3.6, reach: 210, /** Distância mínima entre duas correntes. */ apart: 62 };
/** Espalha as correntes com a cidade já pronta e um sorteio só delas, para a planta nunca mudar. */
function makeDrafts(city: City, seed: number): Draft[] {
  const r = rng(seed * 7919 + 31), out: Draft[] = [];
  const shuffle = <A>(list: A[]) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  // Distância do centro da coluna até a caixa, vista de cima.
  const gap = (b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
  const fits = (d: Draft, room: number) => out.every((o) => Math.hypot(o.x - d.x, o.z - d.z) >= DRAFT.apart) && near(city, d.x, d.z, d.r + room).every((b) => b.y1 <= d.y0 + 0.01 || gap(b, d.x, d.z) > d.r + room);
  const take = (list: Draft[], room: number, many: number) => { for (const d of shuffle(list)) { if (many <= 0) break; if (fits(d, room)) { out.push(d); many--; } } };

  // Telhados: sempre num canto, porque no centro é onde as pessoas nascem.
  const roofs: Draft[] = [];
  for (const b of city.boxes) {
    const ex = (b.x1 - b.x0) / 2 - DRAFT.roofR - 0.7, ez = (b.z1 - b.z0) / 2 - DRAFT.roofR - 0.7;
    if (Math.abs(b.x0 + b.x1) < 1 && Math.abs(b.z0 + b.z1) < 1) continue; // a torre do centro fica sem vento: ninguém acampa flutuando nela
    if (b.y1 < 25 || b.y1 > 90 || ex < 0 || ez < 0 || Math.hypot(ex, ez) < DRAFT.roofR + 2) continue;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const d = { x: (b.x0 + b.x1) / 2 + sx * ex, z: (b.z0 + b.z1) / 2 + sz * ez, y0: b.y1, y1: Math.min(DRAFT.top, b.y1 + DRAFT.rise), r: DRAFT.roofR };
      if (city.roofs.every((p) => p.y !== b.y1 || gap({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 }, d.x, d.z) > d.r + 0.3)) roofs.push(d);
    }
  }
  // Rua: cruzamentos e o vão em cruz entre os quatro prédios de um quarteirão. São a saída de quem caiu.
  const street = (x: number, z: number): Draft => {
    const tops = near(city, x, z, 24).filter((b) => b.y0 === 0).map((b) => near(city, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0.1).reduce((m, o) => Math.max(m, o.y1), 0));
    return { x, z, y0: 0, y1: Math.max(35, Math.min(110, tops.length ? tops.reduce((a, b) => a + b, 0) / tops.length : 0)), r: DRAFT.streetR };
  };
  const cross: Draft[] = [], yards: Draft[] = [];
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) { const x = (i - N / 2) * PITCH, z = (j - N / 2) * PITCH; if (Math.max(Math.abs(x), Math.abs(z)) < DRAFT.reach) cross.push(street(x, z)); }
  // Só longe da borda, onde a briga acontece.
  for (const b of city.blocks) if (Math.max(Math.abs(b.x), Math.abs(b.z)) < DRAFT.reach && !city.parks.some((p) => p.x === b.x && p.z === b.z)) yards.push(street(b.x, b.z));
  take(yards, 0.5, DRAFT.streets / 2); take(cross, 0.5, DRAFT.streets - out.length); take(roofs, 0.6, DRAFT.roofs);
  return out;
}

/** Só tem toldo a parede que dá para a rua, e não para o miolo do quarteirão. */
export const facesStreet = (block: { x: number; z: number }, wallX: number, wallZ: number, nx: number, nz: number) => nx * (wallX - block.x) + nz * (wallZ - block.z) > 14;
/** Sai direto da planta pronta, sem sorteio nenhum. */
function makeAwnings(city: City): Awning[] {
  const out: Awning[] = [];
  for (const b of city.boxes) {
    if (b.y0 !== 0) continue; const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, block = city.blocks.find((q) => Math.abs(cx - q.x) < BLOCK / 2 && Math.abs(cz - q.z) < BLOCK / 2)!;
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = nx ? (nx > 0 ? b.x1 : b.x0) : cx, z = nz ? (nz > 0 ? b.z1 : b.z0) : cz;
      if (facesStreet(block, x, z, nx, nz)) out.push({ x, z, nx, nz, half: (nx ? b.z1 - b.z0 : b.x1 - b.x0) / 2 - LONA.corner });
    }
  }
  return out;
}
/** Altura da lona embaixo de um ponto, ou null se ali não há toldo. `reach` é a folga para o tamanho do corpo. */
export function awningAt(city: City, x: number, z: number, reach = 0): { awning: Awning; y: number } | null {
  for (const a of city.awnings) {
    const dx = x - a.x, dz = z - a.z, d = dx * a.nx + dz * a.nz; if (d < -0.5 || d > LONA.out + reach || Math.abs(dx * a.nz - dz * a.nx) > a.half + reach) continue;
    const t = Math.max(0, Math.min(1, d / LONA.out)); return { awning: a, y: LONA.y - LONA.fall * (t * 0.55 + t * t * 0.45) };
  }
  return null;
}

/** A corrente em volta de um ponto, ou null. */
export function draftAt(city: City, x: number, y: number, z: number): Draft | null {
  for (const d of city.drafts) { const dx = x - d.x, dz = z - d.z; if (y >= d.y0 && y < d.y1 && dx * dx + dz * dz < d.r * d.r) return d; }
  return null;
}

const found: Box[] = [];
/** Caixas perto de um ponto. O resultado é reaproveitado: use antes da próxima busca. */
export function near(city: City, x: number, z: number, radius: number): Box[] {
  found.length = 0;
  const { half, side, cells } = city, c = (v: number) => Math.max(0, Math.min(side - 1, Math.floor((v + half) / CELL)));
  const i1 = c(x + radius), j1 = c(z + radius);
  for (let i = c(x - radius); i <= i1; i++) for (let j = c(z - radius); j <= j1; j++)
    for (const b of cells[j * side + i]) {
      if (b.x1 < x - radius || b.x0 > x + radius || b.z1 < z - radius || b.z0 > z + radius || found.includes(b)) continue;
      found.push(b);
    }
  return found;
}

export const overLand = (city: City, x: number, z: number) => Math.abs(x) < city.half + 8 && Math.abs(z) < city.half + 8;

/** Raio contra prédios e chão. A direção vem normalizada. */
export function raycast(city: City, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): Hit | null {
  const best: Hit = { t: max, nx: 0, ny: 0, nz: 0, box: null, peca: null };
  let hit = false;
  if (dy < 0 && oy > 0) {
    const t = -oy / dy;
    if (t < best.t && overLand(city, ox + dx * t, oz + dz * t)) { best.t = t; best.ny = 1; hit = true; }
  }
  const { half, side, cells } = city;
  let i = Math.floor((ox + half) / CELL), j = Math.floor((oz + half) / CELL);
  const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
  const di = dx ? Math.abs(CELL / dx) : Infinity, dj = dz ? Math.abs(CELL / dz) : Infinity;
  let ti = dx ? ((dx > 0 ? i + 1 : i) * CELL - half - ox) / dx : Infinity;
  let tj = dz ? ((dz > 0 ? j + 1 : j) * CELL - half - oz) / dz : Infinity;
  for (let t = 0; t < best.t;) {
    if (i >= 0 && j >= 0 && i < side && j < side) for (const b of cells[j * side + i]) {
      let t0 = 0, t1 = best.t, ax = -1, ok = true;
      for (let a = 0; a < 3; a++) {
        const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz;
        const lo = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0, hi = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
        const p = (lo - o) / d, q = (hi - o) / d, n = Math.min(p, q), f = Math.max(p, q);
        if (n > t0) { t0 = n; ax = a; }
        if (f < t1) t1 = f;
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && ax >= 0 && t0 < best.t) {
        best.t = t0; best.box = b; hit = true;
        best.nx = ax === 0 ? -Math.sign(dx) : 0; best.ny = ax === 1 ? -Math.sign(dy) : 0; best.nz = ax === 2 ? -Math.sign(dz) : 0;
      }
    }
    if (ti < tj) { t = ti; ti += di; i += si; } else { t = tj; tj += dj; j += sj; }
    if (!Number.isFinite(t)) break;
  }
  // Curvas do trilho, vagões e guindaste: só entra na conta o que o raio alcança.
  const perto = (x: number, y: number, z: number, r: number) => { const ax = x - ox, ay = y - oy, az = z - oz, k = Math.max(0, Math.min(best.t, ax * dx + ay * dy + az * dz)); return (ax - dx * k) ** 2 + (ay - dy * k) ** 2 + (az - dz * k) ** 2 < r * r; };
  for (const c of city.curvas) if (perto(c.x + Math.sign(c.x) * 14, TRILHO.y, c.z + Math.sign(c.z) * 14, 26)) for (const p of c.pecas) if (perto(p.g.x, TRILHO.y - 0.9, p.g.z, p.raio + 0.7) && naPeca(p, ox, oy, oz, dx, dy, dz, best)) hit = true;
  const ve = (p: Peca) => { acerta(p, city.hora); if (!perto(p.g.x, p.bola ? p.g.y + p.bola[0] : (p.y0 + p.y1) / 2, p.g.z, p.bola ? p.bola[1] : p.raio + (p.y1 - p.y0) / 2)) return; if (p.boxes.length && naPeca(p, ox, oy, oz, dx, dy, dz, best)) hit = true; if (p.aros.length && raioNosAros(p, ox, oy, oz, dx, dy, dz, best)) hit = true; };
  for (let i = 0; i < city.soltos; i++) ve(city.moveis[i]); for (const g of city.grupos) if (perto(g.x, g.y, g.z, g.r)) for (const p of g.pecas) ve(p);
  return hit ? best : null;
}
/** O mesmo raio, dentro de uma peça torta. Quem começa dentro de uma caixa dela não conta, como nos prédios. */
function naPeca(p: Peca, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, best: Hit) {
  const { x, y, z, c, s, rc, rs } = p.g, ax = ox - x, ay = oy - y, az = oz - z, aq = ax * s + az * c, eq = dx * s + dz * c, lx = ax * c - az * s, ly = ay * rc + aq * rs, lz = aq * rc - ay * rs, ex = dx * c - dz * s, ey = dy * rc + eq * rs, ez = eq * rc - dy * rs; let hit = false;
  for (const b of p.boxes) {
    let t0 = 0, t1 = best.t, eixo = -1, ok = true;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? lx : a === 1 ? ly : lz, d = a === 0 ? ex : a === 1 ? ey : ez, lo = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0, hi = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
      const q = (lo - o) / d, r = (hi - o) / d, n = Math.min(q, r); if (n > t0) { t0 = n; eixo = a; } t1 = Math.min(t1, Math.max(q, r)); if (t0 > t1) { ok = false; break; }
    }
    if (!ok || eixo < 0 || t0 >= best.t) continue; const nx = eixo === 0 ? -Math.sign(ex) : 0, my = eixo === 1 ? -Math.sign(ey) : 0, mz = eixo === 2 ? -Math.sign(ez) : 0, nz = my * rs + mz * rc;
    best.t = t0; best.box = b; best.peca = p; best.nx = nx * c + nz * s; best.ny = my * rc - mz * rs; best.nz = nz * c - nx * s; hit = true;
  }
  return hit;
}
