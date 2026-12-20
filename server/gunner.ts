import { Vector3 } from 'three';
import { GUNS } from '../src/sim/combat';

/** Até onde um bot briga, em metros. */
export const SIGHT = 95;
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from)), d = new Vector3();

/** Mão do bot: vira a mira aos poucos, treme e atira em rajadas. Acerta só quando a linha do tiro passa mesmo no alvo. */
export class Gunner {
  target = 0; seek = 0; yaw = 0; pitch = 0; firing = false; /** Saiu uma bala neste passo, acertando ou não. */ atirou = false; /** Acabou o pente e começou a recarregar neste passo. */ recarregou = false;
  private pente = GUNS.fuzil.pente; private recarga = 0; private wait = 0.5; private burst = 0; private cool = 0; private t: number;
  constructor(seed: number) { this.t = seed * 7.3; this.seek = (seed % 5) * 0.05; }

  aim(id: number) { if (id !== this.target) { this.target = id; this.burst = 0; this.wait = 0.6; } }
  /** Nasceu de novo: pente cheio. */
  enche() { this.pente = GUNS.fuzil.pente; this.recarga = 0; }
  /** Devolve true no instante em que um tiro passa pelo alvo. Sem alvo, a mira volta para onde o bot está indo. */
  step(from: Vector3, look: { yaw: number; pitch: number }, prey: { pos: Vector3; radius: number } | null, skill: number, random: () => number, dt: number): boolean {
    this.t += dt; this.firing = this.atirou = this.recarregou = false; this.recarga = Math.max(0, this.recarga - dt); let { yaw, pitch } = look, dist = 0;
    if (prey) {
      dist = d.copy(prey.pos).sub(from).length(); const shake = 0.08 / Math.max(0.1, skill);
      yaw = Math.atan2(-d.x, -d.z) + shake * (Math.sin(this.t * 2.3) + 0.6 * Math.sin(this.t * 5.1 + 1)); pitch = Math.asin(d.y / Math.max(0.01, dist)) + shake * 0.6 * (Math.sin(this.t * 1.9 + 2) + 0.6 * Math.sin(this.t * 4.3));
    }
    const k = 1 - Math.exp(-dt * 9), off = turn(this.yaw, yaw); this.yaw += off * k; this.pitch += (pitch - this.pitch) * k;
    if (!prey) { this.wait = Math.max(this.wait, 0.4); this.burst = 0; return false; }
    if (this.burst > 0) { this.burst -= dt; if (this.burst <= 0) this.wait = 0.7 + random() * 1.1; } else { this.wait -= dt; if (this.wait <= 0 && Math.abs(off) < 0.2) this.burst = 0.5 + random() * 0.8; }
    this.firing = this.burst > 0 && this.recarga <= 0; this.cool = Math.max(0, this.cool - dt); if (!this.firing || this.cool > 0) return false;
    this.cool = GUNS.fuzil.every; this.atirou = true; if (--this.pente <= 0) { this.pente = GUNS.fuzil.pente; this.recarga = GUNS.fuzil.recarga; this.recarregou = true; } const c = Math.cos(this.pitch), along = -d.x * Math.sin(this.yaw) * c + d.y * Math.sin(this.pitch) - d.z * Math.cos(this.yaw) * c;
    return along > 0 && dist * dist - along * along < prey.radius ** 2;
  }
}
