import { GUNS } from './combat';
import type { City } from './city';

/** Gerador no alto de um prédio. De noite, quem atirar até ele estourar apaga a cidade inteira. O servidor guarda a vida dele. */
export const GERADOR = {
  /** Número dele nas mensagens de acerto, logo depois do Pombão. */
  id: 251,
  /** Vida: 15 tiros de fuzil normal. */
  hp: GUNS.fuzil.damage[0][1] * 15,
  /** Raio do alvo e altura do meio dele acima do telhado. */
  raio: 1.75, meio: 1.6,
  /** Segundos de apagão, e velocidade da onda em m/s: cruza a cidade em cerca de um segundo. */
  tempo: 15, onda: 450,
};
export interface LugarGerador { x: number; y: number; z: number }
/** Quatro telhados, um em cada lado da cidade. A cada noite ele aparece em outro. */
export function geradores(city: City): LugarGerador[] {
  const lista: (LugarGerador & { nota: number; lado: number })[] = [];
  for (const b of city.boxes) {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0, longe = Math.hypot(x, z); if (b.y1 < 32 || b.y1 > 78 || w < 11 || d < 11 || longe < 70 || longe > 210) continue;
    if (city.boxes.some((o) => o !== b && o.seed === b.seed && o.y1 > b.y1) || city.drafts.some((v) => v.x > b.x0 && v.x < b.x1 && v.z > b.z0 && v.z < b.z1)) continue;
    // Fora do meio, que é onde os bots nascem, e longe das placas do telhado.
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const gx = x + sx * (w / 2 - 3.2), gz = z + sz * (d / 2 - 3.2); if (city.roofs.some((p) => p.y === b.y1 && Math.abs(p.x - gx) < p.w / 2 + 2 && Math.abs(p.z - gz) < p.d / 2 + 2)) continue;
      lista.push({ x: gx, y: b.y1, z: gz, nota: Math.abs(longe - 130) + Math.abs(b.y1 - 55) * 0.5, lado: (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0) }); break;
    }
  }
  return [0, 3, 1, 2].flatMap((q) => { const a = lista.filter((o) => o.lado === q).sort((p, r) => p.nota - r.nota)[0]; return a ? [{ x: a.x, y: a.y, z: a.z }] : []; });
}
/** Até onde a onda do apagão já chegou, `t` segundos depois do estouro. Antes de começar, -1. Depois de cobrir a cidade, dispara até o horizonte. */
const alcance = (t: number) => (t <= 0 ? -1 : t < 1 ? GERADOR.onda * t : GERADOR.onda + (t - 1) * 3000);
/** Distância até onde está apagado, e até onde já voltou. */
export const ondaDoApagao = (t: number) => ({ apaga: alcance(t), volta: alcance(t - GERADOR.tempo) });
/** O apagão acabou de vez, contando a volta da luz até o fundo da cidade. */
export const FIM_DO_APAGAO = GERADOR.tempo + 2;
