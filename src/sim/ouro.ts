import { Vector3 } from 'three';
import { awningAt, raycast, type City } from './city';
import type { GunId } from './combat';
import { T, type Mode, type MoveEvent } from './player';

/**
 * Arma dourada: manobra acende, e os próximos tiros ficam mais fortes.
 * O jogo e o servidor usam as mesmas regras. O jogo decide na hora, e o servidor confere pela posição que a pessoa conta.
 */
export const OURO = {
  /** Tiros dourados de cada arma: uns 2 segundos de fogo. */
  tiros: { fuzil: 20, smg: 33, shotgun: 2 } as Record<GunId, number>,
  /** Apaga em quem fica este tempo sem sair de um círculo deste raio, em metros. */
  parado: 1, lugar: 2.5,
  /** Rasante: pés a esta altura do chão ou do telhado, nesta velocidade e por esta distância. Para valer outro, precisa subir antes. */
  baixo: 6, rapido: 34, longe: 15, sobe: 14,
};
export type Manobra = 'volta' | 'parede' | 'toldo' | 'rasante';

/** Quanto ainda resta de tiro dourado, de 0 a 1. Trocar de arma leva junto o que sobrou. */
export class Ouro {
  resta = 0; private t = 0; private lugar = new Vector3();
  get on() { return this.resta > 1e-6; }
  /** Enche de novo, sem acumular. */
  acende(onde: Vector3) { const novo = !this.on; this.resta = 1; this.t = 0; this.lugar.copy(onde); return novo; }
  gasta(gun: GunId, n = 1) { this.resta = Math.max(0, this.resta - n / OURO.tiros[gun]); if (!this.on) this.resta = 0; }
  apaga() { this.resta = 0; }
  /** Devolve true no instante em que apaga por ficar parado. */
  anda(onde: Vector3, dt: number, folga = 1) {
    if (!this.on) return false; if (onde.distanceTo(this.lugar) > OURO.lugar) { this.lugar.copy(onde); this.t = 0; return false; }
    if ((this.t += dt) < OURO.parado * folga) return false; this.apaga(); return true;
  }
}

export interface Visto { mode: Mode; pos: Vector3; vel: Vector3; web: { point: Vector3 } | null; /** Está no meio de um dash, que é fácil demais e não conta. */ dash?: number }
const r = new Vector3(), eixo = new Vector3();
/** Reconhece as manobras. `rigor` menor que 1 perdoa o que se perde entre uma notícia e outra: é o do servidor. */
export class Manobras {
  private antes = new Vector3(); private giro = new Vector3(); private ponto = new Vector3(0, -999, 0); private soma = 0; private porCima = false; private preso = false;
  private ultimo = new Vector3(); private corrido = 0; private livre = true;
  constructor(private city: City, private rigor = 1) {}
  zera() { this.soma = this.corrido = 0; this.preso = this.porCima = false; this.livre = true; this.ultimo.set(0, 1e6, 0); }
  passo(p: Visto, events: readonly MoveEvent[]): Manobra | null {
    let feita: Manobra | null = null;
    for (const e of events) {
      if (e.type === 'puloParede' && (this.rigor >= 1 || this.temParede(p.pos))) feita = 'parede';
      else if (e.type === 'toldo' && (this.rigor >= 1 || (p.pos.y < 12 && awningAt(this.city, p.pos.x, p.pos.z, 3)))) feita = 'toldo';
    }
    if (this.volta(p)) feita = 'volta'; if (this.rasante(p)) feita = 'rasante'; return feita;
  }
  private temParede({ x, y, z }: Vector3) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => [y, y - 2].some((h) => raycast(this.city, x, h, z, dx, 0, dz, 3.5)?.box)); }
  /** Soma o ângulo em volta do ponto preso. Quem só vai e volta muda de sentido, e a conta recomeça. Precisa ter passado por cima do ponto. */
  private volta(p: Visto) {
    if (p.mode !== 'teia' || !p.web) { this.preso = false; return false; } r.copy(p.pos).sub(p.web.point); const len = r.length(); if (len < 1) return false; r.divideScalar(len);
    if (!this.preso || this.ponto.distanceTo(p.web.point) > 1.5) { this.preso = true; this.ponto.copy(p.web.point); this.antes.copy(r); this.giro.set(0, 0, 0); this.soma = 0; this.porCima = false; return false; }
    this.ponto.copy(p.web.point); // preso no trem ou no guindaste, o ponto anda
    eixo.crossVectors(this.antes, r); const s = eixo.length(); if (s < 0.002) return false; const a = Math.atan2(s, this.antes.dot(r)); this.antes.copy(r);
    if (eixo.dot(this.giro) < 0) { this.soma = 0; this.porCima = false; } this.giro.copy(eixo); this.soma += a; if (r.y > 0.4) this.porCima = true;
    if (!this.porCima || this.soma < Math.PI * 2 * (this.rigor < 1 ? this.rigor : 1)) return false; this.soma = 0; this.porCima = false; return true;
  }
  /** Passar rente ao chão ou a um telhado em alta velocidade, sem encostar. */
  private rasante(p: Visto) {
    const d = p.pos.distanceTo(this.ultimo); this.ultimo.copy(p.pos); if (p.mode === 'chao' || p.mode === 'parede') { this.corrido = 0; return false; }
    const rapido = Math.hypot(p.vel.x, p.vel.z) >= OURO.rapido * this.rigor; if (!rapido && this.livre) { this.corrido = 0; return false; }
    const h = raycast(this.city, p.pos.x, p.pos.y, p.pos.z, 0, -1, 0, OURO.sobe + 1), pes = (h ? h.t : 99) - T.half; if (pes > OURO.sobe * this.rigor) this.livre = true;
    if (!rapido || pes > OURO.baixo / this.rigor || !this.livre || d > 12) { this.corrido = 0; return false; } if (!p.dash) this.corrido += d;
    if (this.corrido < OURO.longe * this.rigor) return false; this.corrido = 0; this.livre = false; return true;
  }
}
