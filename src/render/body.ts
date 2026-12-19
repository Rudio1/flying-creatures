import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Kind } from '../sim/kinds';
import { paint } from './paint';
import type { Look } from './looks';

/** Esqueleto do jogo, igual para todos os bichos. A origem é o centro do corpo, com os pés em y = -0.95. Em repouso, braços e pernas apontam para baixo e o rosto para +z. */
const PARENT = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', uaL: 'chest', faL: 'uaL', haL: 'faL', uaR: 'chest', faR: 'uaR', haR: 'faR',
  thL: 'hips', shL: 'thL', ftL: 'shL', thR: 'hips', shR: 'thR', ftR: 'shR',
} as const;
export type BoneName = keyof typeof PARENT;
const BONES = Object.keys(PARENT) as BoneName[];

export interface Body {
  root: THREE.Group; bones: Record<BoneName, THREE.Bone>; mesh: THREE.SkinnedMesh; rig: Rig;
}
/** Medidas do bicho depois de posto no tamanho do jogo. */
export interface Rig {
  kind: Kind; at: Record<BoneName, THREE.Vector3>; upper: number; lower: number;
  /** Altura do tornozelo, comprimento do pé, altura da cabeça acima do pescoço e distância do quadril até as costas. */
  ankle: number; foot: number; head: number; back: number; chestBack: number;
  /** Onde nasce o rabo, medido a partir do quadril. */
  tail: THREE.Vector3;
  /** Boca, medida a partir do pescoço. */
  mouth: THREE.Vector3;
  geo: THREE.BufferGeometry; material: THREE.MeshStandardMaterial;
  /** Cada osso do modelo segue um osso do jogo, com o próprio encaixe. */
  slots: { bone: BoneName; inverse: THREE.Matrix4 }[];
}

const V = THREE.Vector3, Q = THREE.Quaternion, DOWN = new V(0, -1, 0), TURN = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
/** Altura do modelo e a boca, em fração da altura e da profundidade. */
const BUILD: Record<Kind, { height: number; mouth: [number, number] }> = {
  gato: { height: 2.02, mouth: [0.8, 0.12] }, cachorro: { height: 2.1, mouth: [0.8, 0.12] }, sapo: { height: 1.8, mouth: [0.8, 0.11] }, rato: { height: 1.98, mouth: [0.8, 0.12] },
};

/** Ossos do Tripo para ossos do jogo. */
function boneFor(name: string): BoneName {
  const S = name.startsWith('Left') ? 'L' : name.startsWith('Right') ? 'R' : '', n = name.replace(/^(Left|Right)/, '');
  if (S) return (n === 'Shoulder' ? 'chest' : n === 'Arm' ? `ua${S}` : n === 'ForeArm' ? `fa${S}` : n.startsWith('Hand') ? `ha${S}` : n === 'UpLeg' ? `th${S}` : n === 'Leg' ? `sh${S}` : `ft${S}`) as BoneName;
  return n === 'Hips' ? 'hips' : n === 'Spine' || n === 'Spine1' ? 'spine' : n === 'Spine2' ? 'chest' : 'neck';
}
const JOINT: Record<BoneName, string> = {
  hips: 'Hips', spine: 'Spine', chest: 'Spine2', neck: 'Neck', uaL: 'LeftArm', faL: 'LeftForeArm', haL: 'LeftHand', uaR: 'RightArm', faR: 'RightForeArm', haR: 'RightHand',
  thL: 'LeftUpLeg', shL: 'LeftLeg', ftL: 'LeftFoot', thR: 'RightUpLeg', shR: 'RightLeg', ftR: 'RightFoot',
};

type Raw = { geo: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; names: string[]; joints: Map<string, THREE.Vector3> };

/** Lê malha, pesos e juntas na pose de braços abertos, com o rosto para +z. */
async function readRig(url: string): Promise<Raw> {
  const scene = (await loader.loadAsync(url)).scene; scene.updateMatrixWorld(true);
  let found: THREE.SkinnedMesh | null = null; scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh; });
  const m = found! as THREE.SkinnedMesh, src = m.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), v = new V(), joints = new Map<string, THREE.Vector3>();
  for (let i = 0; i < n; i++) {
    m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(TURN).toArray(pos, i * 3);
    v.fromBufferAttribute(src.attributes.normal, i).applyMatrix4(TURN).normalize().toArray(nor, i * 3);
    uv.set([src.attributes.uv.getX(i), src.attributes.uv.getY(i)], i * 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', src.attributes.skinIndex); geo.setAttribute('skinWeight', src.attributes.skinWeight); geo.setIndex(src.index);
  const names = m.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, '')); m.skeleton.bones.forEach((b, i) => joints.set(names[i], b.getWorldPosition(new V()).applyMatrix4(TURN)));
  return { geo, material: m.material as THREE.MeshStandardMaterial, names, joints };
}

/** O rato veio sem esqueleto. As juntas foram medidas no modelo e os pesos saem da posição de cada ponto. */
async function rigRat(url: string): Promise<Raw> {
  const { geo, material } = await loadMesh(url); geo.applyMatrix4(TURN);
  const joints = new Map<string, THREE.Vector3>(), put = (n: string, x: number, y: number, z: number) => joints.set(n, new V(x, y, z));
  put('Hips', 0, 0.37, -0.03); put('Spine', 0, 0.44, -0.03); put('Spine2', 0, 0.56, -0.035); put('Neck', 0, 0.71, -0.045);
  for (const [S, s] of [['Left', 1], ['Right', -1]] as const) {
    put(`${S}Arm`, s * 0.115, 0.665, -0.05); put(`${S}ForeArm`, s * 0.24, 0.705, -0.05); put(`${S}Hand`, s * 0.345, 0.745, -0.05); put(`${S}HandMiddle1`, s * 0.425, 0.765, -0.05); put(`${S}HandMiddle2`, s * 0.462, 0.77, -0.05);
    put(`${S}HandIndex1`, s * 0.425, 0.79, -0.05); put(`${S}HandPinky1`, s * 0.425, 0.735, -0.05);
    put(`${S}UpLeg`, s * 0.065, 0.345, -0.03); put(`${S}Leg`, s * 0.125, 0.21, -0.025); put(`${S}Foot`, s * 0.15, 0.07, -0.06); put(`${S}ToeBase`, s * 0.24, 0.03, 0.02);
  }
  const names = [...joints.keys()], id = (n: string) => names.indexOf(n), p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4), ramp = THREE.MathUtils.smoothstep;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), ax = Math.abs(x), S = x > 0 ? 'Left' : 'Right', w = new Map<string, number>();
    const chain = (steps: [string, number][]) => { steps.forEach(([n, k], q) => { const v = k * (1 - (steps[q + 1]?.[1] ?? 0)); if (v > 0.001) w.set(n, (w.get(n) ?? 0) + v); }); };
    if (ax > 0.09 && y > 0.52 && !(ax < 0.2 && y > 0.765)) chain([['Spine2', 1], [`${S}Arm`, ramp(ax, 0.095, 0.15)], [`${S}ForeArm`, ramp(ax, 0.205, 0.275)], [`${S}Hand`, ramp(ax, 0.33, 0.36)], [`${S}HandMiddle1`, ramp(ax, 0.412, 0.436)], [`${S}HandMiddle2`, ramp(ax, 0.452, 0.47)]]);
    else if (y > 0.375) chain([['Hips', 1], ['Spine', ramp(y, 0.39, 0.47)], ['Spine2', ramp(y, 0.49, 0.59)], ['Neck', ramp(y, 0.69, 0.75)]]);
    else chain([['Hips', 1], [`${S}UpLeg`, (1 - ramp(y, 0.29, 0.375)) * ramp(ax, 0.005, 0.045)], [`${S}Leg`, 1 - ramp(y, 0.17, 0.25)], [`${S}Foot`, 1 - ramp(y, 0.055, 0.095)]]);
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, t) => a + t[1], 0); top.forEach(([n, v], k) => { si[i * 4 + k] = id(n); sw[i * 4 + k] = v / sum; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return { geo, material, names, joints };
}

/** Leva o modelo da pose de braços abertos para o repouso do jogo, osso por osso. */
function fit(kind: Kind, raw: Raw): Rig {
  // O gato do Tripo veio com um rabo duro. Sai o dele e fica o nosso, que balança.
  if (kind === 'gato') { const q = raw.geo.attributes.position, idx = raw.geo.index!.array, keep: number[] = [], cut = (i: number) => q.getZ(i) < -0.047 && q.getY(i) < 0.43; for (let i = 0; i < idx.length; i += 3) if (!cut(idx[i]) && !cut(idx[i + 1]) && !cut(idx[i + 2])) keep.push(idx[i], idx[i + 1], idx[i + 2]); raw.geo.setIndex(keep); }
  const { geo, joints } = raw, J = (n: string) => joints.get(n)!, j = (b: BoneName) => J(JOINT[b]); geo.computeBoundingBox(); geo.computeBoundingSphere();
  const box = geo.boundingBox!, tall = box.max.y - box.min.y, k = BUILD[kind].height / tall, align = Object.fromEntries(BONES.map((b) => [b, new Q()])) as Record<BoneName, THREE.Quaternion>, to = (a: BoneName, b: BoneName) => new Q().setFromUnitVectors(j(b).clone().sub(j(a)).normalize(), DOWN);
  const curl = new Map<string, THREE.Matrix4>();
  for (const [S, side, s] of [['L', 'Left', 1], ['R', 'Right', -1]] as const) {
    const ua = `ua${S}` as BoneName, fa = `fa${S}` as BoneName, ha = `ha${S}` as BoneName, th = `th${S}` as BoneName, sh = `sh${S}` as BoneName, ft = `ft${S}` as BoneName;
    align[ua] = to(ua, fa); align[fa] = to(fa, ha); align[th] = to(th, sh); align[sh] = to(sh, ft);
    const toe = J(`${side}ToeBase`).clone().sub(j(ft)).setY(0).normalize(); align[ft] = new Q().setFromUnitVectors(toe, new V(0, 0, 1));
    // Palma virada para o corpo, seja como for que o modelo veio. O antebraço gira metade.
    const along = J(`${side}HandMiddle1`).clone().sub(j(ha)).normalize(), palm = new V().crossVectors(along, J(`${side}HandIndex1`).clone().sub(J(`${side}HandPinky1`))).multiplyScalar(s).normalize(), now = palm.clone().applyQuaternion(align[fa]).setY(0).normalize(), twist = Math.atan2(now.z * -s, now.x * -s);
    align[ha] = new Q().setFromAxisAngle(new V(0, 1, 0), twist).multiply(align[fa]); align[fa] = new Q().setFromAxisAngle(new V(0, 1, 0), twist / 2).multiply(align[fa]);
    // Dedos fechados: a direita segura a arma, a esquerda fica mais solta.
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) {
      const m = new THREE.Matrix4();
      for (let n = 1; n <= 4; n++) {
        const name = `${side}Hand${f}${n}`, at = joints.get(name); if (!at) continue; const next = joints.get(`${side}Hand${f}${n + 1}`), dir = next ? next.clone().sub(at).normalize() : along, axis = new V().crossVectors(dir, palm).normalize();
        const angle = (f === 'Thumb' ? [0.25, 0.35, 0.3, 0] : [0.95, 1.15, 0.8, 0])[n - 1] * (S === 'R' ? 1 : 0.7);
        m.multiply(new THREE.Matrix4().makeTranslation(at)).multiply(new THREE.Matrix4().makeRotationAxis(axis, angle)).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate())); curl.set(name, m.clone());
      }
    }
  }
  const at = {} as Rig['at'], leg = (j('thL').distanceTo(j('shL')) + j('shL').distanceTo(j('ftL'))) * k, ankle = (j('ftL').y - box.min.y) * k;
  for (const b of BONES) { const p = PARENT[b] as BoneName | null; at[b] = p ? j(b).clone().sub(j(p)).multiplyScalar(k).applyQuaternion(align[p]).add(at[p]) : new V(0, -0.95 + ankle + leg + (j('hips').y - j('thL').y) * k, 0); }
  const into = (b: BoneName) => new THREE.Matrix4().compose(new V(), align[b], new V(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(j(b).clone().negate()));
  const slots = raw.names.map((n) => { const bone = boneFor(n), inverse = into(bone), c = curl.get(n); if (c) inverse.multiply(c); return { bone, inverse }; });
  // Costas na altura do quadril e do peito, para prender rabo e arma.
  const p = geo.attributes.position, behind = (b: BoneName) => { let z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - j(b).y) < tall * 0.03 && Math.abs(p.getX(i)) < tall * 0.06) z = Math.min(z, p.getZ(i) - j(b).z); return z * k; };
  const [my, mz] = BUILD[kind].mouth;
  return {
    kind, at, upper: at.uaL.distanceTo(at.faL), lower: at.faL.distanceTo(at.haL), ankle, foot: J('LeftToeBase').distanceTo(j('ftL')) * k * 1.5, head: (box.max.y - j('neck').y) * k, back: behind('hips'), chestBack: behind('chest'),
    tail: kind === 'gato' ? new V(0.005, 0.37, -0.036).sub(j('hips')).multiplyScalar(k) : new V(0, -0.02, behind('hips') + 0.03),
    mouth: new V(0, box.min.y + my * tall, mz * tall).sub(new V(0, j('neck').y, j('neck').z)).multiplyScalar(k), geo, material: raw.material, slots,
  };
}

const rigs = new Map<Kind, Rig>();
/** Lê os quatro bichos. Precisa terminar antes de criar qualquer personagem. */
export async function loadAnimals() {
  await Promise.all((['gato', 'cachorro', 'sapo', 'rato'] as Kind[]).map(async (k) => { const url = `/modelos/${k}-corpo.glb`; rigs.set(k, fit(k, await (k === 'rato' ? rigRat(url) : readRig(url)))); }));
}
export function makeBody(look: Look): Body {
  const rig = rigs.get(look.kind)!, root = new THREE.Group(), bones = {} as Body['bones'];
  for (const b of BONES) { const bone = new THREE.Bone(), p = PARENT[b] as BoneName | null; bone.name = b; bone.position.copy(rig.at[b]); if (p) bone.position.sub(rig.at[p]); (p ? bones[p] : root).add(bone); bones[b] = bone; }
  const material = new THREE.MeshStandardMaterial({ map: paint(rig.material.map!, look), roughness: 0.8, metalness: 0 }), mesh = new THREE.SkinnedMesh(rig.geo, material);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.updateMatrixWorld(true); root.add(mesh);
  mesh.bind(new THREE.Skeleton(rig.slots.map((s) => bones[s.bone]), rig.slots.map((s) => s.inverse)), new THREE.Matrix4());
  return { root, bones, mesh, rig };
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
