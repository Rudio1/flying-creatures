import * as THREE from 'three';
import { N, near, PITCH, type City } from '../sim/city';
import type { Mode } from '../sim/player';
import { carro } from './calcada';
import { Massa, tintaViva } from './massa';

/** Quem está na rua e pode mexer nas coisas: você, os outros e os bots. */
export interface Corpo { id: number; pos: THREE.Vector3; vel: THREE.Vector3; sliding: boolean; mode: Mode }
/** Avisa quem cuida do som e das partículas. `forca` vai de 0 a 1. */
export type Aviso = (tipo: 'buzina' | 'buzinao' | 'batida' | 'mesa' | 'arvore' | 'poste', at: THREE.Vector3, forca: number, semente: number) => void;

const TOTAL = 130, MEIO = 0.8, PESO = 25;
interface Carro {
  along: 'x' | 'z'; at: number; pos: number; dir: number; speed: number;
  /** Quanto do passo normal ele está andando, de 0 a 1. */
  ritmo: number;
  /** Fora do trilho: 0 rodando, 1 voando ou rolando, 2 voltando para a pista. */
  estado: 0 | 1 | 2; t: number; fora: THREE.Vector3; v: THREE.Vector3; giro: THREE.Vector3; w: THREE.Vector3; alvo: THREE.Vector3; calado: number; susto: number;
}
const A = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Vector3(0, -MEIO, 0), UP = new THREE.Vector3(0, 1, 0), MX = new THREE.Matrix4(), T = new THREE.Matrix4().makeTranslation(C);
const sorte = (a: number, b: number) => a + Math.random() * (b - a);

/** Os carros da cidade. Andam em linha reta, freiam e buzinam para quem está na frente, e saem voando com uma trombada. Só enfeite: ninguém bate neles de verdade. */
export class Carros {
  readonly mesh: THREE.InstancedMesh; private lista: Carro[] = []; private mudo = 0; aviso: Aviso = () => {};
  constructor(private city: City, r: () => number) {
    const lata = new Massa(); carro(lata); const g = lata.pronta(), tom = new THREE.InstancedBufferAttribute(new Float32Array(TOTAL * 3).fill(1), 3); g.setAttribute('aTom', tom); for (const [q, size] of [['aDestaque', 3], ['aSemente', 1]] as const) g.setAttribute(q, new THREE.InstancedBufferAttribute(new Float32Array(TOTAL * size), size));
    this.mesh = new THREE.InstancedMesh(g, tintaViva({ corte: 0, raio: 0, tinta: true, mexe: false }), TOTAL); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    const paint = ['#e5544b', '#f3c13a', '#f3c13a', '#4b8fd6', '#f4f1ea', '#57b08a', '#8a6bc1'], v = () => new THREE.Vector3();
    for (let i = 0; i < TOTAL; i++) {
      const dir = r() < 0.5 ? 1 : -1, line = Math.floor(r() * (N + 1)) - N / 2;
      this.lista.push({ along: r() < 0.5 ? 'x' : 'z', at: line * PITCH + dir * (r() < 0.5 ? 2.8 : 8), pos: (r() - 0.5) * city.half * 2, dir, speed: 8 + r() * 7, ritmo: 1, estado: 0, t: 0, fora: v(), v: v(), giro: v(), w: v(), alvo: v(), calado: 0, susto: 0 }); new THREE.Color(paint[Math.floor(r() * paint.length)]).toArray(tom.array, i * 3);
    }
  }
  /** Há um carro a menos de `raio` deste ponto? */
  perto(at: THREE.Vector3, raio: number) { return this.lista.some((c) => this.onde(c, A).distanceToSquared(at) < raio * raio); }
  private onde(c: Carro, out: THREE.Vector3) { return c.along === 'x' ? out.set(c.pos + c.fora.x, c.fora.y, c.at + c.fora.z) : out.set(c.at + c.fora.x, c.fora.y, c.pos + c.fora.z); }
  private buzina(c: Carro, i: number, espera: number, longa = false) {
    if (c.calado > 0 || this.mudo > 0) return; c.calado = espera; this.mudo = 0.16; this.aviso(longa ? 'buzinao' : 'buzina', this.onde(c, A), 1, i / TOTAL);
  }
  /** Joga o carro para cima, na direção de (`x`, `z`). */
  private arremessa(c: Carro, i: number, x: number, z: number, sobe: number, gira: number) {
    const novo = c.estado !== 1 || c.fora.y < 0.4; if (!novo && c.v.y > 2) return; c.estado = 1; c.t = 0; c.ritmo = 0; c.v.set(x, Math.min(17, sobe), z); c.w.set(sorte(-1, 1) * gira, sorte(-1, 1) * gira * 0.6, (Math.random() < 0.5 ? -1 : 1) * sorte(0.6, 1.1) * gira); c.fora.y = Math.max(c.fora.y, 0.05);
    this.aviso('batida', this.onde(c, A), Math.min(1, sobe / 13), i / TOTAL); this.assusta(this.onde(c, A), 34, i); c.calado = 0; c.susto = 0.35;
  }
  /** Os carros em volta reclamam, um de cada vez. */
  private assusta(at: THREE.Vector3, raio: number, menos = -1) { const p = new THREE.Vector3(); let n = 0; this.lista.forEach((c, i) => { if (i !== menos && n < 5 && c.susto <= 0 && this.onde(c, p).distanceTo(at) < raio) { c.susto = sorte(0.25, 1.6); n++; } }); }
  /** Pancada no chão: levanta tudo em volta. */
  golpe(at: THREE.Vector3, raio: number, forca: number) {
    this.lista.forEach((c, i) => { this.onde(c, P); const dx = P.x - at.x, dz = P.z - at.z, d = Math.hypot(dx, dz); if (d > raio + 1.5 || at.y > 9) return; const k = forca * (1 - d / (raio + 4)); this.arremessa(c, i, (dx / Math.max(0.5, d)) * 9 * k, (dz / Math.max(0.5, d)) * 9 * k, 4 + 11 * k, 6 * k); });
  }
  /** Barulhão no céu: todo mundo perto dá um pulinho e buzina. */
  alarme(at: THREE.Vector3, raio: number) { this.lista.forEach((c) => { this.onde(c, P); if (c.estado === 0 && Math.hypot(P.x - at.x, P.z - at.z) < raio) { c.estado = 1; c.t = 0; c.ritmo = 0; c.v.set(0, sorte(3.5, 7), 0); c.w.set(0, sorte(-0.5, 0.5), sorte(-0.7, 0.7)); c.susto = sorte(0.1, 2.4); } }); }

  update(dt: number, corpos: Corpo[]) {
    const lim = this.city.half - 12, baixos = corpos.filter((b) => b.pos.y < 4.5); this.mudo -= dt;
    this.lista.forEach((c, i) => {
      const x = c.along === 'x', fx = x ? c.dir : 0, fz = x ? 0 : c.dir; let segue = 1; c.calado -= dt; if (c.susto > 0 && (c.susto -= dt) <= 0) this.buzina(c, i, 1.2, c.estado !== 0);
      for (const b of baixos) {
        this.onde(c, P); const dx = b.pos.x - P.x, dz = b.pos.z - P.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
        const frente = dx * fx + dz * fz, lado = Math.abs(dx * fz) + Math.abs(dz * fx), hs = Math.hypot(b.vel.x, b.vel.z), dy = b.pos.y - P.y;
        if (Math.abs(frente) < 2.9 && lado < 1.65 && dy < 3 && (hs > 7 || b.vel.y < -12)) {
          const k = b.sliding ? 1.35 : 1; this.arremessa(c, i, b.vel.x * 0.34 * k, b.vel.z * 0.34 * k, (6.5 + hs * 0.2) * k, Math.min(9, 2.5 + hs * 0.14 * k));
        } else if (c.estado === 0 && frente > 0 && frente < 11 && lado < 2 && (b.vel.x * fx + b.vel.z * fz) < c.speed) { if (frente < 8) segue = 0; this.buzina(c, i, 1.3); }
        else if (c.estado === 0 && hs > 10 && Math.hypot(dx, dz) < 6.5) this.buzina(c, i, 3.5);
      }
      c.ritmo = segue ? Math.min(1, c.ritmo + dt * 0.6) : Math.max(0, c.ritmo - dt * 3.5); if (c.estado === 1) c.ritmo = 0;
      c.pos += c.dir * c.speed * c.ritmo * dt; if (Math.abs(c.pos) > lim) c.pos = -Math.sign(c.pos) * lim;
      if (c.estado) this.solto(c, i, dt);
      Q.setFromAxisAngle(UP, x ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.dir > 0 ? 0 : Math.PI); if (c.estado) Q.multiply(R.setFromEuler(E.set(c.giro.x, c.giro.y, c.giro.z, 'YXZ')));
      this.onde(c, P); P.y += MEIO; this.mesh.setMatrixAt(i, MX.compose(P, Q, S).multiply(T));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  private solto(c: Carro, i: number, dt: number) {
    c.t += dt; c.v.y -= PESO * dt; c.fora.addScaledVector(c.v, dt);
    if (c.estado === 1) {
      c.giro.addScaledVector(c.w, dt); this.onde(c, P);
      for (const b of near(this.city, P.x, P.z, 1.6)) {
        if (P.y > b.y1 || b.y0 > 0) continue; const l = P.x - b.x0 + 1.6, r = b.x1 + 1.6 - P.x, n = P.z - b.z0 + 1.6, f = b.z1 + 1.6 - P.z, m = Math.min(l, r, n, f); if (m <= 0) continue;
        if (m === l || m === r) { c.fora.x += m === l ? -m : m; c.v.x *= -0.45; } else { c.fora.z += m === n ? -m : m; c.v.z *= -0.45; }
      }
      if (c.fora.y > 0) return; c.fora.y = 0;
      if (c.v.y < -5) { this.aviso('batida', P, Math.min(0.8, -c.v.y / 20), i / TOTAL); c.v.y *= -0.36; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.55); return; }
      c.v.y = 0; const k = Math.exp(-5 * dt); c.v.x *= k; c.v.z *= k; c.w.multiplyScalar(Math.exp(-7 * dt));
      if (c.w.length() > 0.5 || Math.hypot(c.v.x, c.v.z) > 1.2) return;
      // Parou. Desvira com um pulinho e volta para a pista pelo caminho mais curto.
      const volta = (a: number) => Math.round(a / (Math.PI * 2)) * Math.PI * 2; c.alvo.set(volta(c.giro.x), volta(c.giro.y), volta(c.giro.z)); const torto = Math.abs(c.giro.x - c.alvo.x) + Math.abs(c.giro.z - c.alvo.z); c.estado = 2; c.t = 0; c.v.set(0, torto > 0.4 ? 5 + Math.min(4, torto) : 0, 0); return;
    }
    if (c.fora.y < 0) { c.fora.y = 0; c.v.y = 0; } const k = 1 - Math.exp(-6 * dt), j = Math.exp(-1.5 * dt); c.giro.lerp(c.alvo, k); c.fora.x *= j; c.fora.z *= j;
    if (c.t > 1 && c.fora.y === 0 && Math.hypot(c.fora.x, c.fora.z) < 0.04) { c.estado = 0; c.fora.set(0, 0, 0); c.giro.set(0, 0, 0); c.v.set(0, 0, 0); }
  }
}
