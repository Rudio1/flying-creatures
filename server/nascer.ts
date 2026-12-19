import { Vector3 } from 'three';
import type { Triple } from '../src/net/protocol';
import { N, PITCH, raycast, type City } from '../src/sim/city';
import { findAnchor } from '../src/sim/hook';
import { newPlayer, noInput, stepPlayer, type MoveEvent } from '../src/sim/player';

/** Nascer voando: cai do céu já em velocidade, por cima de uma rua, na direção da briga. */
export const CEU = {
  /** Altura, velocidade para a frente e para baixo. A queda inteira cabe nos 2 segundos de proteção. */
  alto: 80, frente: 28, baixo: 22, queda: 2,
  /** Quanto antes da briga ele começa, e a menor distância de outra pessoa. */
  antes: [55, 95] as [number, number], folga: 35,
};
export interface Entrada { pos: Triple; vel: Triple }

const STEP = 1 / 60, sem = noInput();
/** Faz a queda sem apertar nada: precisa pousar na rua a tempo, sem bater em prédio, toldo, trilho, trem ou corrente de ar. */
export function quedaLivre(city: City, e: Entrada) {
  const p = newPlayer(...e.pos), ev: MoveEvent[] = [], hora = city.hora; p.vel.set(...e.vel); let t = 0; while (p.mode === 'ar' && t < CEU.queda + 1) { city.hora += STEP; stepPlayer(p, sem, city, STEP, ev); t += STEP; } city.hora = hora;
  const v = Math.hypot(...e.vel), livre = !raycast(city, ...e.pos, e.vel[0] / v, e.vel[1] / v, e.vel[2] / v, 300)?.box; // nem reto, nem caindo
  return { ok: livre && p.mode === 'chao' && p.pos.y < 3 && t <= CEU.queda && ev.every((o) => o.type === 'pousou'), t, p };
}
/** Já dá para grudar a teia no instante em que aparece? */
export function temFio(city: City, e: Entrada) { const p = newPlayer(...e.pos); p.vel.set(...e.vel); return !!findAnchor(p, { ...noInput(), yaw: Math.atan2(-e.vel[0], -e.vel[2]), pitch: -0.2, z: 1 }, city); }

/** Escolhe a rua e o sentido. A rua corta a cidade inteira, então nunca há prédio logo à frente. */
export function doCeu(city: City, briga: Vector3, outros: Triple[], random: () => number): Entrada {
  const lista: { e: Entrada; nota: number }[] = [], lim = city.half - 35;
  for (let i = 1; i < N; i++) for (const reta of [0, 2] as const) for (const s of [1, -1]) {
    const rua = (i - N / 2) * PITCH, lado = Math.abs(rua - (reta ? briga.x : briga.z)), c = reta ? briga.z : briga.x, de = c - s * (CEU.antes[0] + (CEU.antes[1] - CEU.antes[0]) * random()); if (Math.abs(de) > lim) continue;
    const pos: Triple = reta ? [rua, CEU.alto, de] : [de, CEU.alto, rua], vel: Triple = reta ? [0, -CEU.baixo, s * CEU.frente] : [s * CEU.frente, -CEU.baixo, 0], perto = Math.min(CEU.folga * 2, ...outros.map((o) => Math.hypot(o[0] - pos[0], o[1] - pos[1], o[2] - pos[2])));
    lista.push({ e: { pos, vel }, nota: -lado + perto * 0.5 - (perto < CEU.folga ? 200 : 0) + random() * 25 });
  }
  // Fica com a primeira que serve, da melhor para a pior. Quase sempre é uma das primeiras.
  lista.sort((a, b) => b.nota - a.nota); let boa: Entrada | null = null;
  for (const { e } of lista) if (quedaLivre(city, e).ok) { if (temFio(city, e)) return e; boa ??= e; }
  return boa ?? lista[0].e;
}
