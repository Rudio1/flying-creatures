/** A cidade: caixas geradas por semente, com busca rápida por região. Nada de visual aqui. */
export interface Box {
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  kind: 'predio';
  style: number; seed: number; color: number;
}
export interface Hit { t: number; nx: number; ny: number; nz: number; box: Box | null }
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
}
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

export function makeCity(seed = 7): City {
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
  const city: City = { boxes, half, cells, side, parks, blocks, roofs, drafts: [], awnings: [] };
  city.drafts = makeDrafts(city, seed); city.awnings = makeAwnings(city);
  return city;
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
  const best: Hit = { t: max, nx: 0, ny: 0, nz: 0, box: null };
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
  return hit ? best : null;
}
