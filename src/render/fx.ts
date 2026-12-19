import * as THREE from 'three';
import type { Kind } from '../sim/kinds';
import type { Look } from './looks';

const { clamp } = THREE.MathUtils;
const X = new THREE.Vector3(), Y = new THREE.Vector3(), N1 = new THREE.Vector3(), N2 = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1), C = new THREE.Color();

interface Style { flight: number; curl: number; /** Volta para o corpo, em vez de recolher até a parede. */ back: boolean; radius(u: number, camDist: number, len: number): number }
const STYLES: Record<Kind, Style> = {
  gato: { flight: 0.075, curl: 1.5, back: false, radius: (_u, d) => clamp(d * 0.0022, 0.022, 0.08) },
  cachorro: { flight: 0.09, curl: 0.12, back: true, radius: (_u, d) => clamp(d * 0.0024, 0.018, 0.08) },
  // Língua: grossa na boca, afina quando estica e engorda na ponta.
  sapo: { flight: 0.08, curl: 0.35, back: true, radius: (u, d, len) => Math.max(d * 0.0024, (0.085 - u * 0.03 + Math.pow(u, 14) * 0.08) * clamp(Math.sqrt(22 / len), 0.7, 1.25)) },
  // Rabo: continua a grossura da base e afina até a ponta.
  rato: { flight: 0.085, curl: 0.7, back: true, radius: (u, d) => Math.max(d * 0.0018, 0.058 - u * 0.026) },
};
type Triple = [number, number, number];
/** O que fica preso na parede. Aqui +z aponta para fora dela. */
function makeGrip(look: Look) {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, color: string, at: Triple = [0, 0, 0], rot: Triple = [0, 0, 0]) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color })); m.position.set(...at); m.rotation.set(...rot); g.add(m); };
  if (look.kind === 'gato') { add(new THREE.SphereGeometry(0.28, 12, 8), look.cord); for (const r of [0, 1, 2]) add(new THREE.TorusGeometry(0.27, 0.04, 5, 16), '#ffffff', [0, 0, 0], [r, r * 1.3, 0]); }
  else if (look.kind === 'cachorro') {
    add(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 10), '#3a404c', [0, 0, 0.3], [Math.PI / 2, 0, 0]); add(new THREE.TorusGeometry(0.08, 0.025, 6, 14), look.trim, [0, 0, 0.5]);
    for (let i = 0; i < 4; i++) {
      const h = new THREE.Group(), m = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.038, 6, 12, Math.PI * 0.75), new THREE.MeshLambertMaterial({ color: '#c9d0da' }));
      m.position.set(0.2, 0, 0.14); m.rotation.x = Math.PI / 2; h.rotation.z = (i * Math.PI) / 2; h.add(m); g.add(h);
    }
  } else if (look.kind === 'sapo') {
    add(new THREE.SphereGeometry(0.42, 18, 10).scale(1, 1, 0.28), look.cord); add(new THREE.SphereGeometry(0.22, 14, 8).scale(1, 1, 0.8), look.cord, [0, 0, 0.08]);
    for (let i = 0; i < 5; i++) { const a = i * 1.257; add(new THREE.SphereGeometry(0.13, 10, 6).scale(1, 1, 0.4), look.cord, [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0]); }
  } else for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.13 + i * 0.1, 0.042 - i * 0.004, 7, 22), look.cord, [0, 0, 0.12 - i * 0.04]); // ponta enrolada
  return g;
}

/** O que liga o bicho ao prédio: fio de lã, cabo com gancho, língua ou rabo. */
export class Cord {
  group = new THREE.Group();
  /** Pisca quando está para soltar sozinho. */
  urgent = false;
  private segs = 28; private sides: number; private geo = new THREE.BufferGeometry(); private age = 0; private gone = 9; private grip: THREE.Group; private style: Style;
  private mat: THREE.MeshBasicMaterial | THREE.MeshLambertMaterial; private base: THREE.Color;
  private anchor = new THREE.Vector3(); private hand = new THREE.Vector3(); private normal = new THREE.Vector3(0, 0, 1);
  constructor(private look: Look) {
    this.style = STYLES[look.kind]; this.sides = look.kind === 'gato' || look.kind === 'cachorro' ? 5 : 9;
    const n = (this.segs + 1) * this.sides, idx: number[] = [];
    for (let i = 0; i < this.segs; i++) for (let j = 0; j < this.sides; j++) { const a = i * this.sides + j, b = i * this.sides + ((j + 1) % this.sides); idx.push(a, b, a + this.sides, b, b + this.sides, a + this.sides); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.geo.setIndex(idx);
    this.mat = look.kind === 'gato' ? new THREE.MeshBasicMaterial({ color: look.cord, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ color: look.cord, emissive: look.cord, emissiveIntensity: 0.28, side: THREE.DoubleSide });
    this.base = this.mat.color.clone(); const line = new THREE.Mesh(this.geo, this.mat); line.frustumCulled = false; this.grip = makeGrip(look);
    this.group.add(line, this.grip); this.group.visible = false;
  }
  shoot(point: THREE.Vector3, normal: THREE.Vector3) { this.anchor.copy(point); this.normal.copy(normal); this.age = 0; this.gone = -1; this.group.visible = true; }
  /** O ponto preso está numa coisa que anda. */
  segue(point: THREE.Vector3) { if (this.gone < 0) this.anchor.copy(point); }
  release() { if (this.gone < 0) this.gone = 0; }
  update(hand: THREE.Vector3, cam: THREE.Vector3, dt: number) {
    if (!this.group.visible) return;
    const st = this.style, kind = this.look.kind, away = st.back ? 0.2 : 0.3;
    this.age += dt;
    if (this.gone >= 0) { this.gone += dt; if (this.gone > away) { this.group.visible = false; return; } }
    if (this.gone < 0 || st.back) this.hand.copy(hand);
    this.mat.color.copy(this.base); if (this.urgent && this.gone < 0 && Math.sin(this.age * 24) > 0) this.mat.color.set('#ffffff');
    const left = this.gone >= 0 ? this.gone / away : 0, reach = clamp(this.age / st.flight, 0, 1) * (st.back ? 1 - left * left : 1), from = st.back ? 0 : Math.pow(left, 1.5);
    D.copy(this.anchor).sub(this.hand); const len = Math.max(0.01, D.length()); D.divideScalar(len);
    N1.crossVectors(D, Math.abs(D.y) > 0.9 ? X.set(1, 0, 0) : X.set(0, 1, 0)).normalize(); N2.crossVectors(D, N1);
    const pos = this.geo.attributes.position as THREE.BufferAttribute, nor = this.geo.attributes.normal as THREE.BufferAttribute;
    const curl = Math.exp(-this.age * 9) * st.curl + (this.gone >= 0 ? this.gone * (st.back ? st.curl * 5 : 4) : 0);
    for (let i = 0; i <= this.segs; i++) {
      const f = i / this.segs, u = from + f * (reach - from), w = Math.sin(clamp(u, 0, 1) * Math.PI) * curl, a = u * 16 - this.age * 26;
      P.copy(this.hand).addScaledVector(D, u * len).addScaledVector(N1, Math.cos(a) * w).addScaledVector(N2, Math.sin(a) * w);
      const r = st.radius(f, P.distanceTo(cam), len);
      for (let j = 0; j < this.sides; j++) {
        const b = (j / this.sides) * Math.PI * 2, c = Math.cos(b), s = Math.sin(b), nx = N1.x * c + N2.x * s, ny = N1.y * c + N2.y * s, nz = N1.z * c + N2.z * s, k = i * this.sides + j;
        nor.setXYZ(k, nx, ny, nz); pos.setXYZ(k, P.x + nx * r, P.y + ny * r, P.z + nz * r);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    const stuck = reach >= 1 && this.gone < 0, bounce = kind === 'sapo' ? 0.8 : kind === 'gato' ? 0.9 : 0.35;
    const pop = stuck ? 1 + Math.exp(-(this.age - st.flight) * 14) * bounce : st.back ? 0.75 : this.gone >= 0 ? 1 - left : 0;
    this.grip.position.copy(this.hand).addScaledVector(D, (st.back ? reach : 1) * len); this.grip.scale.setScalar(pop + 0.001);
    this.grip.quaternion.setFromUnitVectors(FWD, stuck || !st.back ? this.normal : P.copy(D).negate());
    if (kind === 'cachorro' && !stuck) this.grip.rotateZ(this.age * 30);
  }
}

interface Bit { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number; grav: number; color: THREE.Color }
/** Poeira, fiapos e confete. */
export class Bits {
  mesh: THREE.InstancedMesh; private list: Bit[] = [];
  /** `jeito`: pó e lascas, faísca que brilha no escuro, ou caco de vidro que gira. */
  constructor(private max = 420, private jeito: 'solto' | 'faisca' | 'caco' = 'solto') { this.mesh = new THREE.InstancedMesh(jeito === 'caco' ? new THREE.CylinderGeometry(1, 1, 0.12, 3) : new THREE.IcosahedronGeometry(1, 0), jeito === 'faisca' ? new THREE.MeshBasicMaterial({ toneMapped: false }) : new THREE.MeshLambertMaterial(jeito === 'caco' ? { emissive: '#54707e' } : {}), max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, C.set('#fff')); }
  burst(at: THREE.Vector3, n: number, colors: string[], o: { speed?: number; size?: number; life?: number; grav?: number; up?: number; drift?: THREE.Vector3; /** Para onde a parede olha: nada voa para dentro dela. */ fora?: { x: number; y: number; z: number } } = {}) {
    for (let i = 0; i < n && this.list.length < this.max; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar((o.speed ?? 6) * (0.4 + Math.random() * 0.8)); if (o.fora) { const k = v.x * o.fora.x + v.y * o.fora.y + v.z * o.fora.z; if (k < 0) { v.x -= 2 * k * o.fora.x; v.y -= 2 * k * o.fora.y; v.z -= 2 * k * o.fora.z; } } v.y += o.up ?? 0; if (o.drift) v.add(o.drift);
      const max = (o.life ?? 0.6) * (0.6 + Math.random() * 0.7);
      this.list.push({ p: at.clone(), v, life: max, max, size: (o.size ?? 0.14) * (0.6 + Math.random() * 0.8), grav: o.grav ?? 14, color: new THREE.Color(colors[Math.floor(Math.random() * colors.length)]) });
    }
  }
  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; b.life -= dt; if (b.life <= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; }
      b.v.y -= b.grav * dt; b.v.multiplyScalar(Math.exp(-2.2 * dt)); b.p.addScaledVector(b.v, dt);
    }
    this.list.forEach((b, i) => { const s = b.size * Math.min(1, (b.life / b.max) * 1.8); if (this.jeito === 'caco') { const a = b.life * 9 + b.max * 70; M.makeRotationAxis(X.set(Math.sin(b.max * 91), Math.cos(b.max * 57), Math.sin(b.max * 33)).normalize(), a).scale(S.set(s, s, s * 1.7)).setPosition(b.p); } else if (this.jeito === 'faisca') { const l = Math.max(1, Math.min(7, b.v.length() * 0.35)); M.compose(b.p, Q.setFromUnitVectors(FWD, X.copy(b.v).normalize()), S.set(s, s, s * l)); } else M.makeScale(s, s, s).setPosition(b.p); this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, b.color); });
    this.mesh.count = this.list.length; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}

interface Gota { p: THREE.Vector3; v: THREE.Vector3; t: number; size: number; chao: number; caiu: boolean }
/** Rastro de quem está com pouca vida: gotas redondas de desenho animado, que descem devagar e somem em uns 4 segundos. */
export class Gotas {
  mesh: THREE.InstancedMesh; private list: Gota[] = []; private static VIDA = 4;
  constructor(private max = 700) { this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshLambertMaterial({ color: '#e3202f', emissive: '#7a0a14' }), max); this.mesh.frustumCulled = false; this.mesh.count = 0; }
  /** `chao` é a altura do que houver embaixo: telhado, rua, ou bem longe. */
  pinga(at: THREE.Vector3, vel: THREE.Vector3, chao: number) {
    if (this.list.length >= this.max) this.list.shift();
    const v = new THREE.Vector3().randomDirection().multiplyScalar(0.8).addScaledVector(vel, 0.1); this.list.push({ p: at.clone().addScaledVector(v, 0.05), v, t: 0, size: 0.09 + Math.random() * 0.07, chao, caiu: false });
  }
  update(dt: number, cam: THREE.Vector3) {
    let n = 0; this.list = this.list.filter((g) => (g.t += dt) < Gotas.VIDA);
    for (const g of this.list) {
      if (!g.caiu) { g.v.y -= 5 * dt; g.v.multiplyScalar(Math.exp(-2.4 * dt)); g.p.addScaledVector(g.v, dt); if (g.p.y <= g.chao + 0.05) { g.caiu = true; g.p.y = g.chao + 0.04; } }
      // De longe cresce um pouco, para dar para seguir. Colada na câmera some, para não tapar a vista.
      const d = g.p.distanceTo(cam), s = g.size * clamp(d / 14, 1, 5) * clamp((d - 2.5) / 3, 0, 1) * clamp(g.t / 0.08, 0.3, 1) * clamp((Gotas.VIDA - g.t) / 0.9, 0, 1); if (s <= 0.001) continue;
      this.mesh.setMatrixAt(n++, g.caiu ? M.makeScale(s * 1.7, s * 0.25, s * 1.7).setPosition(g.p) : M.makeScale(s, s * 1.15, s).setPosition(g.p));
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Rastro do tiro: um risco de lã que corre da arma até onde acertou. */
export class Tracers {
  mesh: THREE.InstancedMesh; private max = 160; private list: { from: THREE.Vector3; to: THREE.Vector3; t: number; ouro: boolean }[] = [];
  private cor = new THREE.Color(); private ouro = new THREE.Color('#ffb400');
  set color(c: string) { this.cor.set(c); }
  constructor(color: string) { this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial(), this.max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.color = color; this.mesh.setColorAt(0, this.cor); }
  /** O tiro da arma dourada é dourado e mais grosso. */
  add(from: THREE.Vector3, to: THREE.Vector3, ouro = false) { if (this.list.length < this.max) this.list.push({ from: from.clone(), to: to.clone(), t: 0, ouro }); }
  update(dt: number) {
    let n = 0; const LIFE = 0.07;
    this.list = this.list.filter((s) => s.t < LIFE);
    for (const s of this.list) {
      D.copy(s.to).sub(s.from); const len = D.length(), a = (s.t / LIFE) * len, b = Math.min(len, a + len * 0.45 + 2); D.divideScalar(Math.max(0.01, len));
      P.copy(s.from).addScaledVector(D, (a + b) / 2); const r = s.ouro ? 0.085 : 0.05; this.mesh.setColorAt(n, s.ouro ? this.ouro : this.cor); this.mesh.setMatrixAt(n++, M.compose(P, Q.setFromUnitVectors(FWD, D), S.set(r, r, Math.max(0.1, (b - a) / 2)))); s.t += dt;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Rastro curto do dash, na cor do bicho: três fitas que afinam e somem logo. */
export class Rastros {
  mesh: THREE.Mesh; private geo = new THREE.BufferGeometry(); private list = new Map<number, { cor: THREE.Color; pts: { p: THREE.Vector3; t: number }[] }>();
  private static VIDA = 0.3; private static FITAS = [[0.55, 0.1], [0.02, 0.2], [-0.5, 0.08]];
  constructor(private max = 900) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 6), 3)); this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 8), 4)); this.geo.setIndex(new THREE.BufferAttribute(new Uint32Array(max * 6), 1));
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.mesh.frustumCulled = false;
  }
  /** Mais um ponto do caminho. */
  marca(id: number, at: THREE.Vector3, cor: string) { let r = this.list.get(id); if (!r) this.list.set(id, (r = { cor: new THREE.Color(), pts: [] })); r.cor.set(cor); const fim = r.pts[r.pts.length - 1]; if (fim && fim.p.distanceTo(at) > 8) r.pts.length = 0; r.pts.push({ p: at.clone(), t: 0 }); }
  update(dt: number, cam: THREE.Vector3) {
    const pos = this.geo.attributes.position as THREE.BufferAttribute, col = this.geo.attributes.color as THREE.BufferAttribute, idx = this.geo.index!; let n = 0, k = 0;
    for (const [id, r] of this.list) {
      for (const q of r.pts) q.t += dt; while (r.pts.length && r.pts[0].t > Rastros.VIDA) r.pts.shift(); if (!r.pts.length) { this.list.delete(id); continue; } if (r.pts.length < 2) continue;
      for (const [alto, largo] of Rastros.FITAS) for (let i = 0; i < r.pts.length && n < this.max; i++) {
        const a = r.pts[Math.max(0, i - 1)].p, b = r.pts[Math.min(r.pts.length - 1, i + 1)].p, q = r.pts[i], u = 1 - q.t / Rastros.VIDA; P.copy(q.p).y += alto; X.copy(b).sub(a); Y.copy(cam).sub(P); D.crossVectors(X, Y).normalize().multiplyScalar(largo * u);
        pos.setXYZ(n * 2, P.x + D.x, P.y + D.y, P.z + D.z); pos.setXYZ(n * 2 + 1, P.x - D.x, P.y - D.y, P.z - D.z); for (const o of [0, 1]) col.setXYZW(n * 2 + o, r.cor.r, r.cor.g, r.cor.b, 0.75 * u);
        if (i > 0) for (const o of [-2, -1, 0, -1, 1, 0]) idx.setX(k++, n * 2 + o); n++;
      }
    }
    this.geo.setDrawRange(0, k); pos.needsUpdate = col.needsUpdate = idx.needsUpdate = true; this.mesh.visible = k > 0;
  }
}

/** Riscos de vento que aparecem com a velocidade. */
export class Wind {
  mesh: THREE.InstancedMesh; private at: THREE.Vector3[]; private mat = new THREE.MeshBasicMaterial({ color: '#fff6ea', transparent: true, opacity: 0, depthWrite: false, fog: false });
  constructor() { this.at = Array.from({ length: 70 }, () => new THREE.Vector3((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60)); this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.025, 1), this.mat, 70); this.mesh.frustumCulled = false; }
  update(cam: THREE.Vector3, vel: THREE.Vector3) {
    const s = vel.length(); this.mat.opacity = clamp((s - 26) / 60, 0, 0.4); this.mesh.visible = this.mat.opacity > 0.01; if (!this.mesh.visible) return;
    Q.setFromUnitVectors(FWD, D.copy(vel).divideScalar(s)); const wrap = (v: number, c: number) => ((((v - c + 30) % 60) + 60) % 60) - 30 + c;
    this.at.forEach((p, i) => {
      P.set(wrap(p.x, cam.x), wrap(p.y, cam.y), wrap(p.z, cam.z)); X.copy(P).sub(cam); Y.copy(X).addScaledVector(D, -X.dot(D));
      const k = Y.length() < 5 ? 0 : 1; this.mesh.setMatrixAt(i, M.compose(P, Q, S.set(k, k, s * 0.075 * k + 0.001))); // nada na frente do rosto
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
