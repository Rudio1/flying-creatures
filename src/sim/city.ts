/** A cidade: caixas geradas por semente, com busca rápida por região. Nada de visual aqui. */
export interface Box {
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  kind: 'predio';
  style: number; seed: number; color: number;
}
export interface Hit { t: number; nx: number; ny: number; nz: number; box: Box | null }
export interface City {
  boxes: Box[]; half: number; cells: Box[][]; side: number;
  parks: { x: number; z: number; size: number }[];
  blocks: { x: number; z: number; size: number }[];
  /** Placas baixas no telhado. Só enfeite: ninguém bate nelas. */
  roofs: { x: number; y: number; z: number; w: number; d: number }[];
}

export const CELL = 34, STREET = 22, BLOCK = 46, N = 9, PITCH = STREET + BLOCK;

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
    if (i === 4 && j === 4) { building(x, z, 36, 36, 172); continue; }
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
  return { boxes, half, cells, side, parks, blocks, roofs };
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
