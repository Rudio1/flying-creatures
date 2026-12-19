import { Vector3 } from 'three';
import { near, rng, type City } from './city';

/** Pombo gigante. O servidor diz quando ele chega, quanta vida tem e quem derrubou. O caminho sai da mesma conta nos dois lados, então não viaja pela rede. */
export const GIANT = {
  /** Número dele nas mensagens de acerto. Pessoas vão até 50 e bots começam em 201. */
  id: 250,
  /** Quantas vezes maior que um pombo comum, e o raio do corpo para o tiro. */
  size: 4.2, radius: 6.6,
  /** Vida: a base e o que soma para cada pessoa além da primeira. Uma pessoa tem 12. */
  hp: 272, more: 136,
  /** Segundos: quanto dura a visita, quando vem o primeiro e o intervalo até o próximo. */
  stay: 85, first: 75, every: [150, 210] as [number, number],
  /** Dano de cada tiro de bot nele. Bot ajuda, mas nunca dá o tiro final. */
  botDamage: 0.2, botMax: 2,
};
export interface Flight { seed: number; x: number; z: number }

const STEP = 0.5, EDGE = 18, FAR = 330, ROOM = 18, LOW = 78;
/** Chega de fora da cidade, dá voltas em torno da briga passando por cima dos telhados e vai embora. */
export class GiantPath {
  private high: number[] = []; private a0: number; private dir: number; private r: number;
  constructor(city: City, private f: Flight) {
    const rand = rng(f.seed); this.a0 = rand() * Math.PI * 2; this.dir = rand() < 0.5 ? 1 : -1; this.r = 80;
    // Entre quatro tamanhos de volta, fica com a que passa mais baixo: mais perto de todo mundo.
    let best = Infinity; for (const r of [75, 88, 101, 114]) { this.r = r; const h = this.heights(city), mean = h.reduce((a, b) => a + b, 0) / h.length; if (mean < best) { best = mean; this.high = h; this.r0 = r; } } this.r = this.r0;
  }
  private r0 = 80;
  private flat(t: number, out: Vector3) {
    // Nas pontas ele vem quase reto, e só começa a girar quando chega perto.
    const ease = (k: number) => Math.max(0, 1 - k / EDGE) ** 2, left = GIANT.stay - t, r = this.r + FAR * (ease(t) + ease(left)), turn = t < EDGE ? (t * t) / (2 * EDGE) : left < EDGE ? GIANT.stay - EDGE - (left * left) / (2 * EDGE) : t - EDGE / 2, a = this.a0 + this.dir * turn * (15 / this.r);
    return out.set(this.f.x + Math.cos(a) * r, 0, this.f.z + Math.sin(a) * r);
  }
  /** Altura de cada meio segundo: acima do telhado mais alto em volta, sem subir nem descer aos trancos. */
  private heights(city: City) {
    const p = new Vector3(), need: number[] = [], W = 5;
    for (let t = 0; t <= GIANT.stay + STEP; t += STEP) { this.flat(t, p); let top = LOW; for (const b of near(city, p.x, p.z, 21)) top = Math.max(top, b.y1 + ROOM); need.push(top); }
    const at = (l: number[], i: number) => l[Math.max(0, Math.min(l.length - 1, i))], peak = need.map((_, i) => { let m = 0; for (let k = -W; k <= W; k++) m = Math.max(m, at(need, i + k)); return m; });
    return peak.map((_, i) => { let s = 0; for (let k = -W; k <= W; k++) s += at(peak, i + k); return s / (2 * W + 1); });
  }
  /** Onde ele está, `t` segundos depois de chegar. */
  at(t: number, out: Vector3) {
    const k = Math.max(0, Math.min(this.high.length - 1.001, t / STEP)), i = Math.floor(k), y = this.high[i] + (this.high[i + 1] - this.high[i]) * (k - i); this.flat(Math.max(0, Math.min(GIANT.stay, t)), out); out.y = y + Math.sin(t * 1.3) * 1.5; return out;
  }
}
