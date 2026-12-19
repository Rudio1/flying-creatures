import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Look } from './looks';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Esqueleto. A origem é o centro do corpo, com os pés em y = -0.95. Em repouso, braços e pernas apontam para baixo e o rosto para +z. */
const BONES = [
  ['hips', null, 0, -0.25, 0], ['spine', 'hips', 0, -0.05, 0], ['chest', 'spine', 0, 0.14, 0], ['neck', 'chest', 0, 0.34, 0],
  ['uaL', 'chest', 0.19, 0.26, 0], ['faL', 'uaL', 0.19, -0.02, 0], ['haL', 'faL', 0.19, -0.3, 0],
  ['uaR', 'chest', -0.19, 0.26, 0], ['faR', 'uaR', -0.19, -0.02, 0], ['haR', 'faR', -0.19, -0.3, 0],
  ['thL', 'hips', 0.11, -0.3, 0], ['shL', 'thL', 0.11, -0.6, 0], ['ftL', 'shL', 0.11, -0.87, 0],
  ['thR', 'hips', -0.11, -0.3, 0], ['shR', 'thR', -0.11, -0.6, 0], ['ftR', 'shR', -0.11, -0.87, 0],
] as const;
export type BoneName = (typeof BONES)[number][0];
export const ARM = 0.28;
const index = Object.fromEntries(BONES.map((b, i) => [b[0], i])) as Record<BoneName, number>;

export interface Body { root: THREE.Group; bones: Record<BoneName, THREE.Bone>; mesh: THREE.SkinnedMesh }

class Skin {
  pos: number[] = []; col: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = [];
  private vert(x: number, y: number, z: number, c: THREE.Color, a: number, b: number, w: number) {
    this.pos.push(x, y, z); this.col.push(c.r, c.g, c.b); this.si.push(a, b, 0, 0); this.sw.push(1 - w, w, 0, 0);
    return this.pos.length / 3 - 1;
  }
  /** Tubo fechado feito de anéis, cada um dividido entre dois ossos. */
  tube(x: number, rings: { y: number; r: number; z?: number; flat?: number; color: string; a: BoneName; b?: BoneName; w?: number }[], seg = 14) {
    const rows = rings.map((g) => {
      const c = new THREE.Color(g.color), row: number[] = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        row.push(this.vert(x + Math.cos(a) * g.r, g.y, (g.z ?? 0) + Math.sin(a) * g.r * (g.flat ?? 1), c, index[g.a], index[g.b ?? g.a], g.w ?? 0));
      }
      return row;
    });
    const down = rings[0].y > rings[rings.length - 1].y;
    const tri = (a: number, b: number, c: number) => (down ? this.idx.push(a, b, c) : this.idx.push(a, c, b));
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg, A = rows[k], B = rows[k + 1];
      tri(A[i], A[j], B[i]); tri(A[j], B[j], B[i]);
    }
    for (const [row, flip] of [[rows[0], true], [rows[rows.length - 1], false]] as const)
      for (let i = 1; i < seg - 1; i++) { if (flip) tri(row[0], row[i + 1], row[i]); else tri(row[0], row[i], row[i + 1]); }
  }
  blob(at: [number, number, number], r: [number, number, number], color: string, bone: BoneName, seg = 14) {
    const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), p = g.attributes.position, c = new THREE.Color(color), base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) this.vert(at[0] + p.getX(i) * r[0], at[1] + p.getY(i) * r[1], at[2] + p.getZ(i) * r[2], c, index[bone], index[bone], 0);
    for (const i of g.index!.array) this.idx.push(base + i);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}

/** Corpo atlético e articulado, para o bicho poder fazer acrobacia. */
export function makeBody(c: Look): Body {
  const s = new Skin(), kind = c.kind, sleeve = c.sleeve ?? c.fur, arm = c.arm ?? c.sock, hand = c.hand ?? c.sock, pants = c.pants ?? c.fur, leg = c.leg ?? c.sock, foot = c.foot ?? c.sock, belt = c.belt ?? c.trim;
  // Barriga mais larga no sapo, corpo fino no rato.
  const W = kind === 'sapo' ? 1.14 : kind === 'rato' ? 0.9 : 1, L = kind === 'rato' ? 0.82 : kind === 'sapo' ? 0.92 : 1, TH = kind === 'sapo' ? 1.22 : L;
  s.tube(0, [
    { y: 0.4, r: 0.085 * W, color: c.suit, a: 'chest', b: 'neck', w: 0.4 }, { y: 0.35, r: 0.14 * W, color: c.suit, a: 'chest' },
    { y: 0.26, r: 0.195 * W, flat: 0.8, color: c.suit, a: 'chest' }, { y: 0.15, r: 0.2 * W, flat: 0.85, color: c.suit, a: 'chest', b: 'spine', w: 0.3 },
    { y: 0.04, r: 0.18 * W, flat: 0.88, color: c.suit, a: 'spine', b: 'chest', w: 0.4 }, { y: -0.06, r: 0.172 * W, flat: 0.9, color: c.suit, a: 'spine' },
    { y: -0.13, r: 0.178 * W, flat: 0.92, color: belt, a: 'spine', b: 'hips', w: 0.5 }, { y: -0.18, r: 0.18 * W, flat: 0.92, color: belt, a: 'hips', b: 'spine', w: 0.2 },
    { y: -0.2, r: 0.182 * W, flat: 0.95, color: pants, a: 'hips' }, { y: -0.3, r: 0.185 * W, flat: 0.95, color: pants, a: 'hips' },
    { y: -0.38, r: 0.13 * W, flat: 0.95, color: pants, a: 'hips' }, { y: -0.42, r: 0.05 * W, color: pants, a: 'hips' },
  ], 20);
  for (const [x, S] of [[0.19, 'L'], [-0.19, 'R']] as const) {
    const u = `ua${S}` as BoneName, f = `fa${S}` as BoneName, h = `ha${S}` as BoneName;
    s.tube(x, [
      { y: 0.33, r: 0.04 * L, color: c.suit, a: u }, { y: 0.3, r: 0.075 * L, color: c.suit, a: u }, { y: 0.24, r: 0.087 * L, color: c.suit, a: u },
      { y: 0.14, r: 0.076 * L, color: c.suit, a: u }, { y: 0.1, r: (kind === 'gato' ? 0.08 : 0.07) * L, color: kind === 'gato' ? c.trim : sleeve, a: u }, { y: 0.075, r: 0.066 * L, color: sleeve, a: u },
      { y: 0.035, r: 0.064 * L, color: sleeve, a: u, b: f, w: 0.2 }, { y: -0.02, r: 0.062 * L, color: sleeve, a: u, b: f, w: 0.5 }, { y: -0.075, r: 0.062 * L, color: sleeve, a: f, b: u, w: 0.2 },
      { y: -0.14, r: 0.064 * L, color: arm, a: f }, { y: -0.24, r: 0.058 * L, color: arm, a: f }, { y: -0.3, r: 0.045 * L, color: arm, a: f },
    ]);
    s.blob([x, -0.33, 0.01], [0.077, 0.088, 0.083], hand, h);
    s.blob([x - Math.sign(x) * 0.06, -0.31, 0.045], [0.032, 0.048, 0.034], hand, h, 8);
      if (kind === 'cachorro') s.tube(x, [{ y: -0.245, r: 0.066, color: '#f6f4ee', a: f }, { y: -0.285, r: 0.066, color: '#f6f4ee', a: f }]);
    if (kind === 'sapo') {
      s.tube(x, [{ y: -0.07, r: 0.074, color: c.suit, a: f }, { y: -0.12, r: 0.082, color: c.suit, a: f }]);
      for (const n of [-1, 0, 1]) s.blob([x + n * 0.052, -0.425 + Math.abs(n) * 0.018, 0.02], [0.033, 0.036, 0.033], hand, h, 8);
    }
  }
  for (const [x, S] of [[0.11, 'L'], [-0.11, 'R']] as const) {
    const t = `th${S}` as BoneName, k = `sh${S}` as BoneName, f = `ft${S}` as BoneName;
    s.tube(x, [
      { y: -0.2, r: 0.05 * TH, color: pants, a: 'hips', b: t, w: 0.4 }, { y: -0.25, r: 0.1 * TH, color: pants, a: 'hips', b: t, w: 0.6 }, { y: -0.33, r: 0.115 * TH, color: pants, a: t },
      { y: -0.44, r: 0.1 * TH, color: pants, a: t }, { y: -0.54, r: 0.083 * TH, color: pants, a: t, b: k, w: 0.2 }, { y: -0.6, r: 0.078 * TH, color: pants, a: t, b: k, w: 0.5 },
      { y: -0.66, r: 0.076 * TH, color: pants, a: k, b: t, w: 0.2 }, { y: -0.71, r: 0.074 * TH, color: leg, a: k }, { y: -0.8, r: 0.064 * TH, color: leg, a: k }, { y: -0.88, r: 0.055 * TH, color: leg, a: k },
    ]);
    if (kind === 'sapo') { s.blob([x, -0.9, 0.06], [0.1, 0.05, 0.16], foot, f); for (const n of [-1, 0, 1]) s.blob([x + n * 0.085, -0.915, 0.22 - Math.abs(n) * 0.035], [0.042, 0.034, 0.06], foot, f, 8); }
    else if (kind === 'rato') s.blob([x, -0.9, 0.06], [0.075, 0.05, 0.17], foot, f);
    else s.blob([x, -0.885, 0.045], [0.088, 0.066, 0.14], foot, f);
  }
  if (kind === 'gato') s.blob([0, 0.1, 0.085], [0.12, 0.17, 0.1], c.belly, 'chest');
  else if (kind === 'sapo') s.blob([0, 0.02, 0.11], [0.125, 0.2, 0.105], c.belly, 'chest');
  else if (kind === 'rato') { s.blob([0, -0.02, 0.12], [0.1, 0.06, 0.06], c.trim, 'chest'); for (const x of [0.04, -0.04]) s.blob([x, 0.2, 0.155], [0.009, 0.075, 0.012], '#ffffff', 'chest', 8); }
  else {
    // Camisa, lapelas, gravata borboleta, botão e lenço no bolso.
    s.blob([0, 0.17, 0.1], [0.075, 0.17, 0.078], c.belly, 'chest');
    for (const x of [1, -1]) { s.blob([x * 0.085, 0.16, 0.125], [0.04, 0.16, 0.045], '#151821', 'chest', 10); s.blob([x * 0.045, 0.325, 0.15], [0.045, 0.034, 0.025], c.trim, 'chest', 10); }
    s.blob([0, 0.325, 0.16], [0.018, 0.02, 0.022], c.trim, 'chest', 8); s.blob([0, 0.0, 0.165], [0.014, 0.014, 0.012], c.trim, 'chest', 8); s.blob([0.125, 0.2, 0.135], [0.024, 0.02, 0.016], '#ffffff', 'chest', 8);
  }

  const root = new THREE.Group(), bones = {} as Body['bones'], at: Record<string, readonly [number, number, number]> = {};
  const list: THREE.Bone[] = [];
  for (const [name, parent, x, y, z] of BONES) {
    const b = new THREE.Bone(), p = parent ? at[parent] : [0, 0, 0];
    b.position.set(x - p[0], y - p[1], z - p[2]); at[name] = [x, y, z];
    (parent ? bones[parent] : root).add(b); bones[name] = b; list.push(b);
  }
  const mesh = new THREE.SkinnedMesh(s.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  root.updateMatrixWorld(true); root.add(mesh); mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4());
  return { root, bones, mesh };
}

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const loaded = new Map<string, ReturnType<typeof readMesh>>();
/** Cada arquivo é lido uma vez. Quem recebe pode mexer na sua cópia. */
export async function loadMesh(url: string) {
  if (!loaded.has(url)) loaded.set(url, readMesh(url));
  const { geo, material } = await loaded.get(url)!;
  return { geo: geo.clone(), material: material.clone() };
}
async function readMesh(url: string) {
  const scene = (await loader.loadAsync(url)).scene; scene.updateMatrixWorld(true);
  let out: THREE.Mesh | null = null;
  scene.traverse((o) => { if (!out && (o as THREE.Mesh).isMesh) out = o as THREE.Mesh; });
  const m = out! as THREE.Mesh, src = m.geometry, geo = new THREE.BufferGeometry(), v = new THREE.Vector3();
  const n = src.attributes.position.count, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(m.matrixWorld); pos.set([v.x, v.y, v.z], i * 3);
    if (src.attributes.uv) uv.set([src.attributes.uv.getX(i), src.attributes.uv.getY(i)], i * 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.normal, i).transformDirection(m.matrixWorld); nor.set([v.x, v.y, v.z], i * 3); }
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(src.index ? Array.from(src.index.array) : null);
  return { geo, material: m.material as THREE.MeshStandardMaterial };
}

/** O rabo do modelo do cachorro sobe colado na nuca. Recorta o rabo e devolve uma calota, na cor do pelo ao lado, para fechar. */
function cutNape(geo: THREE.BufferGeometry, keep: number[]) {
  const p = geo.attributes.position, uv = geo.attributes.uv, over = (i: number) => (p.getZ(i) < -0.19 && Math.abs(p.getX(i)) < 0.2 && Math.abs(p.getY(i) - 0.69) < 0.22) || p.getZ(i) < -0.275 * Math.sqrt(Math.max(0, 1 - (p.getX(i) / 0.43) ** 2 - ((p.getY(i) - 0.69) / 0.34) ** 2)) - 0.004;
  const left: number[] = []; for (let t = 0; t < keep.length; t += 3) if (!(over(keep[t]) || over(keep[t + 1]) || over(keep[t + 2]))) left.push(keep[t], keep[t + 1], keep[t + 2]);
  keep.length = 0; for (const i of left) keep.push(i);
  // Cor: o ponto do pelo que sobrou mais perto do alto da nuca.
  let near = keep[0], best = 9; for (const i of keep) { const d = Math.hypot(p.getX(i) - 0.2, p.getY(i) - 0.78, p.getZ(i) + 0.22); if (d < best) { best = d; near = i; } }
  const plug = new THREE.SphereGeometry(1, 28, 20).scale(0.405, 0.315, 0.264).translate(0, 0.69, 0), q = plug.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < q.count; i++) q.setXY(i, uv.getX(near), uv.getY(near));
  return plug;
}

/** Corta só a cabeça do modelo do Tripo e encaixa no pescoço. */
export async function loadHead(url: string, cutY: number, height: number, capColor: string, tint?: string, turn = 0, round = false) {
  const { geo, material } = await loadMesh(url), p = geo.attributes.position, keep: number[] = [], idx = geo.index!.array;
  for (let i = 0; i < idx.length; i += 3) if (p.getY(idx[i]) > cutY && p.getY(idx[i + 1]) > cutY && p.getY(idx[i + 2]) > cutY) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  geo.rotateY(turn);
  const plug = url.includes('caramelo') ? cutNape(geo, keep) : null;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const i of keep) box.expandByPoint(v.fromBufferAttribute(p, i));
  geo.setIndex(keep);
  const k = height / (box.max.y - box.min.y);
  for (const g of plug ? [geo, plug] : [geo]) g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2).scale(k, k, k); geo.computeBoundingSphere();
  if (round) {
    // O corte deixa a base reta, como um sino. Fecha para dentro, em curva.
    const edge = height * 0.2; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / edge; if (t < 1) { const f = 0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, t)) ** 2)); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); } }
    geo.computeVertexNormals();
  }
  material.side = THREE.DoubleSide; material.roughness = 0.8; material.metalness = 0; if (tint) material.color.set(tint);
  const mesh = new THREE.Mesh(geo, material); mesh.castShadow = true; if (plug) mesh.add(new THREE.Mesh(plug, material));
  // Tampa o buraco do corte, que aparece quando ele mergulha de cabeça.
  const rim = new THREE.Box3(); for (const i of keep) if (p.getY(i) < 0.05) rim.expandByPoint(v.fromBufferAttribute(p, i));
  const size = rim.getSize(new THREE.Vector3()), cap = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12).scale(size.x * 0.5, 0.06, size.z * 0.5).scale(round ? 0.72 : 1, 1, round ? 0.72 : 1), new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.85 }));
  rim.getCenter(cap.position); cap.position.y = 0.035; mesh.add(cap);
  return mesh;
}
