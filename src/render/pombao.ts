import * as THREE from 'three';
import type { City } from '../sim/city';
import type { Victim } from '../sim/combat';
import { GIANT, GiantPath, type Flight } from '../sim/pombao';
import type { Estouro } from './estouro';
import type { CorpoPombo } from './pombo';

/** Tempo inchando antes de estourar, em segundos. Bem mais que um bicho comum, para todo mundo virar a cabeça. */
const INCHA = 0.7;

/** O pombo gigante na tela. A vida e a hora vêm do servidor, e o lugar sai do mesmo caminho que ele calcula. */
export class Pombao {
  readonly group: THREE.Group; readonly vel = new THREE.Vector3(); hp = 0; max = 1;
  /** O que leva tiro. A vida de verdade fica no servidor. */
  readonly victim: Victim = { pos: new THREE.Vector3(), hp: Infinity, dead: 1, hit: 0, radius: GIANT.radius };
  private path: GiantPath | null = null; private start = 0; private bang = 0; private last = new THREE.Vector3(); private time = 0; private solta = 0;
  constructor(private city: City, private corpo: CorpoPombo, private estouro: Estouro, private onBang: (at: THREE.Vector3) => void) { this.group = corpo.group; corpo.sombra(); this.group.visible = false; }
  get here() { return !!this.path && this.bang <= 0; }
  /** Segundos desde que chegou. */
  private age(now: number) { return (now - this.start) / 1000; }
  arrive(m: { hp: number; max: number; start: number } & Flight) { this.path = new GiantPath(this.city, m); this.start = m.start; this.hp = m.hp; this.max = m.max; this.bang = 0; this.group.scale.setScalar(GIANT.size); this.last.set(0, 0, 0); this.corpo.solta(); }
  leave() { this.path = null; this.bang = 0; this.victim.dead = 1; this.group.visible = false; }
  /** Derrubado: incha, treme e estoura. */
  burst() { if (this.path) { this.bang = INCHA; this.victim.dead = 1; } }

  update(now: number, dt: number) {
    if (!this.path) return; this.time += dt; const g = this.group, { pos } = this.victim, t = this.age(now);
    if (this.bang > 0) {
      this.bang -= dt; const k = 1 - Math.max(0, this.bang) / INCHA; if (this.bang <= 0) { const at = pos.clone(), v = this.vel.clone().multiplyScalar(0.5); this.leave(); this.estouro.pombao(at, v, GIANT.size); this.onBang(at); return; }
      pos.addScaledVector(this.vel, dt * (1 - k)); g.position.copy(pos).add(this.last.randomDirection().multiplyScalar(k * 0.9)); g.scale.setScalar(GIANT.size * (1 + k * k * 0.6)); this.corpo.brilho(k * 0.9); this.corpo.espanta(); return;
    }
    this.path.at(t, pos); g.visible = t > 0 && t < GIANT.stay; this.victim.dead = g.visible ? 0 : 1; if (!g.visible) return;
    this.path.at(t + 0.1, this.last); this.vel.copy(this.last).sub(pos).multiplyScalar(10); const hurt = 1 - this.hp / this.max;
    // Bate asa pesado, plana um pouco a cada volta e balança quando está machucado.
    const plana = Math.sin(this.time * 0.55) > 0.72 && this.vel.y < 0.8; g.position.copy(pos); this.corpo.voa(this.vel, dt, { ritmo: 0.95 + hurt * 0.75, forca: plana ? 0.12 : 1 });
    g.rotation.z += Math.sin(this.time * 2.7) * 0.14 * hurt; g.rotation.x += Math.sin(this.time * 2.1) * 0.08 * hurt;
    this.victim.hit = Math.max(0, this.victim.hit - dt * 7); this.corpo.brilho(this.victim.hit * 0.13); g.scale.setScalar(GIANT.size * (1 + this.victim.hit * 0.03));
    // Vai ficando depenado: quanto menos vida, mais pena deixa pelo caminho.
    this.solta += dt * hurt * hurt * 9; while (this.solta >= 1) { this.solta--; this.estouro.penas(pos, 1, this.vel); }
  }
}
