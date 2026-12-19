import * as THREE from 'three';
import { BIG } from './looks';

type Rest = (i: number, out: THREE.Vector3) => THREE.Vector3;
const v = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), move = new THREE.Vector3();

/** Corrente de pontos que segue a raiz com atraso e tenta voltar para a forma de repouso. */
class Chain {
  pts: THREE.Vector3[]; private old: THREE.Vector3[]; private last = new THREE.Vector3(); private ready = false;
  readonly gap: number;
  constructor(readonly count: number, gap: number) {
    this.gap = gap * BIG;
    this.pts = Array.from({ length: count }, () => new THREE.Vector3()); this.old = this.pts.map(() => new THREE.Vector3());
  }
  step(root: THREE.Vector3, rest: Rest, dt: number, carry: number, stiff: number) {
    const { pts, old } = this;
    if (!this.ready || root.distanceTo(this.last) > 15) { for (let i = 0; i < this.count; i++) { rest(i, pts[i]).multiplyScalar(BIG).add(root); old[i].copy(pts[i]); } this.ready = true; }
    // A maior parte do deslocamento vai junto com o corpo. O resto vira atraso.
    move.copy(root).sub(this.last).multiplyScalar(carry); this.last.copy(root);
    const keep = Math.exp(-7 * dt);
    for (let i = 1; i < this.count; i++) {
      v.copy(pts[i]).sub(old[i]).multiplyScalar(keep); old[i].copy(pts[i]).add(move); pts[i].add(v).add(move);
      rest(i, t).multiplyScalar(BIG).add(root); pts[i].lerp(t, 1 - Math.exp(-stiff * (1.6 - i / this.count) * dt));
    }
    pts[0].copy(root); old[0].copy(root);
    for (let i = 1; i < this.count; i++) { v.copy(pts[i]).sub(pts[i - 1]); const d = v.length() || 1; pts[i].copy(pts[i - 1]).addScaledVector(v, this.gap / d); }
  }
}

/** Rabo: tubo que afina, redesenhado a cada quadro. */
export class Rope {
  mesh: THREE.Mesh; private chain: Chain; private seg = 8; private geo = new THREE.BufferGeometry();
  constructor(count: number, gap: number, from: string, to: string, private thick = 0.052, private tip = 1) {
    this.chain = new Chain(count, gap);
    const total = count * this.seg + 1, col = new Float32Array(total * 3), idx: number[] = [], a = new THREE.Color(from), c = new THREE.Color(to), k = new THREE.Color();
    for (let i = 0; i < count; i++) { k.copy(a).lerp(c, THREE.MathUtils.smoothstep(i / count, 0.35, 0.7)); for (let j = 0; j < this.seg; j++) col.set([k.r, k.g, k.b], (i * this.seg + j) * 3); }
    col.set([c.r, c.g, c.b], (total - 1) * 3);
    for (let i = 0; i < count - 1; i++) for (let j = 0; j < this.seg; j++) {
      const p = i * this.seg + j, q = i * this.seg + ((j + 1) % this.seg); idx.push(p, q, p + this.seg, q, q + this.seg, p + this.seg);
    }
    for (let j = 0; j < this.seg; j++) idx.push((count - 1) * this.seg + j, (count - 1) * this.seg + ((j + 1) % this.seg), total - 1);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  update(root: THREE.Vector3, rest: Rest, dt: number, _loose: number) {
    this.chain.step(root, rest, dt, 0.93, 13);
    const { pts, count } = this.chain, pos = this.geo.attributes.position as THREE.BufferAttribute, nor = this.geo.attributes.normal as THREE.BufferAttribute;
    n.set(0.3, 1, 0.1);
    for (let i = 0; i < count; i++) {
      t.copy(pts[Math.min(count - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); b.crossVectors(t, n).normalize(); n.crossVectors(b, t).normalize();
      const u = i / (count - 1), r = BIG * (this.thick + Math.sin(u * Math.PI * 0.9) * 0.02 * this.tip) * (1 - u * (1 - this.tip) * 0.75);
      for (let j = 0; j < this.seg; j++) {
        const a = (j / this.seg) * Math.PI * 2; v.copy(b).multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a));
        nor.setXYZ(i * this.seg + j, v.x, v.y, v.z); pos.setXYZ(i * this.seg + j, pts[i].x + v.x * r, pts[i].y + v.y * r, pts[i].z + v.z * r);
      }
    }
    v.copy(pts[count - 1]).addScaledVector(t, 0.05 * BIG); pos.setXYZ(pos.count - 1, v.x, v.y, v.z); nor.setXYZ(pos.count - 1, t.x, t.y, t.z);
    pos.needsUpdate = nor.needsUpdate = true;
  }
}

/** Ponta do cachecol: fita que ondula com o vento. */
export class Ribbon {
  mesh: THREE.Mesh; private chain: Chain; private geo = new THREE.BufferGeometry();
  constructor(count: number, gap: number, private width: number, color: string) {
    this.chain = new Chain(count, gap);
    const idx: number[] = []; for (let i = 0; i < count - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3)); this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  update(root: THREE.Vector3, rest: Rest, dt: number, wind: number, time: number, side: THREE.Vector3) {
    this.chain.step(root, rest, dt, 0.9, 9);
    const { pts, count } = this.chain, pos = this.geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      t.copy(pts[Math.min(count - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      b.copy(side).addScaledVector(t, -side.dot(t)).normalize(); n.crossVectors(t, b);
      const u = i / (count - 1), wave = Math.sin(u * 7 - time * (6 + wind * 16)) * u * (0.03 + wind * 0.07) * BIG, w = BIG * this.width * (0.75 + u * 0.35) * 0.5;
      v.copy(pts[i]).addScaledVector(n, wave); pos.setXYZ(i * 2, v.x + b.x * w, v.y + b.y * w, v.z + b.z * w); pos.setXYZ(i * 2 + 1, v.x - b.x * w, v.y - b.y * w, v.z - b.z * w);
    }
    pos.needsUpdate = true; this.geo.computeVertexNormals();
  }
}
