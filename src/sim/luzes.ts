import { BLOCK, N, PITCH, type Awning, type City } from './city';
import { OBRA } from './moveis';

/** Postes e letreiros que apagam. O lugar de cada um sai da planta, sem sorteio, então navegador e servidor dão o mesmo número para a mesma luz. */
export const LUZ = {
  /** Segundos apagada. */
  tempo: 40,
  /** O que conta como acertar o poste: altura e grossura da coluna, e o tamanho da cabeça com as lâmpadas. */
  alto: 5.9, coluna: 0.32, cabeca: 0.85, lampada: 5,
  /** Trombada que apaga: distância e velocidade em m/s. */
  perto: 1.2, forte: 16,
};
/** Distância do meio da quadra até o poste da esquina, em cada eixo. */
export const POSTE = BLOCK / 2 - 0.9;
/** Meio da placa do letreiro: altura, metade da largura e metade da altura, já com uma folga para o tiro. */
const PLACA = { y: 4.34, w: 3.8, h: 0.5 };

export interface Poste { x: number; z: number }
export interface Luzes {
  postes: Poste[]; /** Números dos postes de cada quadra, na ordem de `city.blocks`. */ porQuadra: number[][]; letreiros: Awning[];
  /** Os números vão dos postes para os letreiros. */ total: number;
}
/** Os cantos de uma quadra sem prédio, que viram pracinha. */
export function cantosLivres(city: City, b: { x: number; z: number }): [number, number][] {
  if (city.obra && Math.hypot(OBRA.x - b.x, OBRA.z - b.z) < 1) return []; // ali é canteiro de obra
  const bases = city.boxes.filter((o) => o.y0 === 0 && Math.abs((o.x0 + o.x1) / 2 - b.x) < 23 && Math.abs((o.z0 + o.z1) / 2 - b.z) < 23);
  return ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]).filter(([sx, sz]) => !bases.some((o) => o.x0 < b.x + sx * 12 && o.x1 > b.x + sx * 12 && o.z0 < b.z + sz * 12 && o.z1 > b.z + sz * 12));
}
export function makeLuzes(city: City): Luzes {
  const postes: Poste[] = [], porQuadra: number[][] = city.blocks.map(() => []);
  // Primeiro as quatro esquinas de cada quadra, nesta ordem: o número sai de conta, e a placa de vídeo faz a mesma.
  city.blocks.forEach((b, q) => { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { porQuadra[q].push(postes.length); postes.push({ x: b.x + sx * POSTE, z: b.z + sz * POSTE }); } });
  // Depois os das pracinhas e dos parques. Os lugares são os mesmos de `calcada.ts`, e há teste para isso.
  city.blocks.forEach((b, q) => {
    const mais = city.parks.some((p) => p.x === b.x && p.z === b.z) ? [[-8, 2.6], [8, -2.6], [2.6, 8], [-2.6, -8]] : cantosLivres(city, b).flatMap(([sx, sz]) => [1.2, 3.9].map((a) => [sx * 12 + Math.cos(a) * 7.2, sz * 12 + Math.sin(a) * 7.2]));
    for (const [x, z] of mais) { porQuadra[q].push(postes.length); postes.push({ x: b.x + x, z: b.z + z }); }
  });
  return { postes, porQuadra, letreiros: city.awnings, total: postes.length + city.awnings.length };
}
/** Número da quadra onde está um ponto, ou -1. */
export function quadraEm(x: number, z: number) { const i = Math.round(x / PITCH) + (N - 1) / 2, j = Math.round(z / PITCH) + (N - 1) / 2; return i < 0 || j < 0 || i >= N || j >= N ? -1 : i * N + j; }
/** Onde fica a luz, ou null se o número não existe. */
export function lugarDaLuz(l: Luzes, id: number): [number, number, number] | null {
  if (!Number.isInteger(id) || id < 0 || id >= l.total) return null; const p = l.postes[id]; if (p) return [p.x, LUZ.lampada, p.z];
  const a = l.letreiros[id - l.postes.length]; return [a.x + a.nx * 0.12, PLACA.y, a.z + a.nz * 0.12];
}
/** O poste em que alguém está batendo agora, ou -1. */
export function posteEm(l: Luzes, x: number, y: number, z: number, raio = LUZ.perto) {
  const q = y < LUZ.alto ? quadraEm(x, z) : -1; if (q >= 0) for (const id of l.porQuadra[q]) if (Math.hypot(l.postes[id].x - x, l.postes[id].z - z) < raio) return id; return -1;
}
type V3 = { x: number; y: number; z: number };
/** A primeira luz na linha de um tiro que anda até `max`. Se ele para numa parede, o letreiro dela também conta. O poste não segura a bala. */
export function luzNoTiro(l: Luzes, o: V3, d: V3, max: number): { id: number; t: number } | null {
  let id = -1, t = max; const raso = d.x * d.x + d.z * d.z;
  // Só interessa a parte do caminho perto do chão.
  if (Math.min(o.y, o.y + d.y * max) < LUZ.alto + 0.3) l.postes.forEach((p, i) => {
    const dx = p.x - o.x, dz = p.z - o.z; if (raso > 1e-4) { const k = (dx * d.x + dz * d.z) / raso, y = o.y + d.y * k; if (k > 0 && k < t && y > 0 && y < LUZ.alto && Math.hypot(d.x * k - dx, d.z * k - dz) < LUZ.coluna) { id = i; t = k; return; } }
    const dy = LUZ.lampada - o.y, k = dx * d.x + dy * d.y + dz * d.z; if (k > 0 && k < t && Math.hypot(d.x * k - dx, d.y * k - dy, d.z * k - dz) < LUZ.cabeca) { id = i; t = k; }
  });
  if (id >= 0) return { id, t };
  const x = o.x + d.x * max, y = o.y + d.y * max, z = o.z + d.z * max; if (Math.abs(y - PLACA.y) > PLACA.h) return null;
  const n = l.letreiros.findIndex((a) => { const dx = x - a.x, dz = z - a.z; return Math.abs(dx * a.nx + dz * a.nz) < 0.3 && Math.abs(dx * a.nz - dz * a.nx) < PLACA.w; });
  return n < 0 ? null : { id: l.postes.length + n, t: max };
}
