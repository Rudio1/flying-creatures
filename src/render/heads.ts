import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadHead } from './body';
import type { Look } from './looks';

type Triple = [number, number, number];
/** Peça de uma cor só, pronta para juntar com outras. */
export function part(source: THREE.BufferGeometry, color: string, at: Triple = [0, 0, 0], rot: Triple = [0, 0, 0]) {
  const g = source.index ? source.toNonIndexed() : source;
  g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...at); g.deleteAttribute('uv');
  const col = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); return g;
}
export function solid(parts: THREE.BufferGeometry[], roughness = 0.6) {
  const m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness })); m.castShadow = true; return m;
}
const ball = (r: Triple, seg = 20) => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)).scale(...r);

export interface Head {
  group: THREE.Group; mats: THREE.MeshStandardMaterial[];
  /** Queixo que abre, só no sapo. */
  jaw?: THREE.Object3D;
  /** De onde sai a língua. */
  mouth: THREE.Vector3;
}

export async function makeHead(look: Look): Promise<Head> {
  const group = new THREE.Group(), mouth = new THREE.Vector3(0, 0.25, 0.4);
  if (look.kind === 'sapo') return frogHead(look, group);
  const [url, cut, height, turn] = ({ gato: ['siames', 0.4, 0.74, 0], cachorro: ['caramelo', 0.435, 0.67, -Math.PI / 2], rato: ['rato', 0.36, 0.74, -Math.PI / 2] } as const)[look.kind];
  const mesh = await loadHead(`/modelos/${url}.glb`, cut, height, look.fur, look.tint, turn, look.kind !== 'gato'); group.add(mesh);
  if (look.kind === 'cachorro') group.add(shades(mesh));
  return { group, mats: [mesh.material as THREE.MeshStandardMaterial], mouth };
}

/** Óculos escuros encaixados na altura dos olhos, encostados no rosto. */
function shades(head: THREE.Mesh) {
  const y = 0.36, x = 0.153, p = head.geometry.attributes.position, used = head.geometry.index!.array;
  const front = (cx: number, r: number) => { let z = 0; for (const i of used) if (Math.hypot(p.getX(i) - cx, p.getY(i) - y) < r) z = Math.max(z, p.getZ(i)); return z; };
  const z = (front(x, 0.07) + front(-x, 0.07)) / 2, bridge = front(0, 0.06);
  let wide = 0; for (const i of used) if (Math.abs(p.getY(i) - y) < 0.05) wide = Math.max(wide, Math.abs(p.getX(i)));
  const lens = (s: number) => {
    const shape = new THREE.Shape(), w = 0.125, h = 0.085, pt = (a: number) => a * s;
    shape.moveTo(pt(-w), h * 0.8); shape.quadraticCurveTo(0, h * 1.15, pt(w), h * 0.8); shape.quadraticCurveTo(pt(w * 1.08), -h * 0.7, pt(w * 0.35), -h); shape.quadraticCurveTo(pt(-w * 0.75), -h * 1.1, pt(-w), h * 0.8);
    return part(new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10 }), '#07080b', [s * x, y, z + 0.02], [0, s * 0.22, 0]);
  };
  const arm = Math.max(0.2, wide * 0.97);
  const frame = solid([lens(1), lens(-1),
    part(new THREE.BoxGeometry(0.1, 0.028, 0.03), '#0b0c10', [0, y + 0.045, Math.max(z, bridge) + 0.035]),
    ...[1, -1].map((s) => {
      const from = new THREE.Vector3(s * (x + 0.11), y + 0.04, z), to = new THREE.Vector3(s * arm, y + 0.05, 0.02), d = to.clone().sub(from);
      return part(new THREE.BoxGeometry(0.022, 0.034, d.length()), '#0b0c10', from.add(to).multiplyScalar(0.5).toArray() as Triple, [0, 0, 0].map((_, i) => (i === 1 ? Math.atan2(d.x, d.z) : 0)) as Triple);
    }),
  ], 0.12);
  (frame.material as THREE.MeshStandardMaterial).metalness = 0.3;
  return frame;
}

/** Sapo modelado na mão, porque a boca precisa abrir para a língua sair. */
function frogHead(look: Look, group: THREE.Group): Head {
  const R: Triple = [0.45, 0.3, 0.38], cy = 0.3, cut = 0.58 * Math.PI, dark = '#7a1f3a';
  const lipY = Math.cos(cut) * R[1], lipR = Math.sin(cut);
  const cap = (top: boolean) => (top ? new THREE.SphereGeometry(1, 30, 16, 0, Math.PI * 2, 0, cut) : new THREE.SphereGeometry(1, 30, 10, 0, Math.PI * 2, cut, Math.PI - cut)).scale(...R);
  const floor = (under: boolean) => new THREE.CircleGeometry(lipR * 0.985, 30).rotateX(under ? Math.PI / 2 : -Math.PI / 2).scale(R[0], 1, R[2]);
  const eye = (s: number) => [
    part(ball([0.155, 0.16, 0.15]), look.fur, [s * 0.23, cy + 0.27, 0.1]),
    part(ball([0.122, 0.126, 0.06]).rotateX(-0.1).rotateY(s * 0.18), '#fffdf2', [s * 0.245, cy + 0.285, 0.205]),
    part(ball([0.072, 0.052, 0.03]).rotateX(-0.1).rotateY(s * 0.18), '#14171c', [s * 0.252, cy + 0.285, 0.26]),
    part(ball([0.018, 0.018, 0.012], 8), '#ffffff', [s * 0.252 + 0.03, cy + 0.312, 0.285]),
    part(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, 0.36 * Math.PI).scale(0.164, 0.168, 0.162), look.sock, [s * 0.23, cy + 0.275, 0.105], [0.35, 0, -s * 0.12]),
    part(ball([0.05, 0.032, 0.02], 10).rotateY(s * 0.75), '#ff9a8a', [s * 0.33, cy + 0.02, 0.265]),
    part(ball([0.013, 0.01, 0.01], 8), look.sock, [s * 0.045, cy + 0.1, 0.362]),
    part(ball([0.06, 0.022, 0.06], 10), look.sock, [s * 0.15, cy + 0.27, -0.16]),
  ];
  const top = solid([part(cap(true), look.fur, [0, cy, 0]), part(floor(true), dark, [0, cy + lipY, 0]), ...eye(1), ...eye(-1)]);
  const jaw = new THREE.Group(); jaw.position.set(0, cy + lipY, -0.24);
  const low = solid([
    part(cap(false), look.belly, [0, -lipY, 0.24]), part(floor(false), dark, [0, 0, 0.24]), part(ball([0.15, 0.035, 0.2], 14), look.cord, [0, 0.012, 0.27]),
    // Lábio: um fio escuro que desenha o sorriso quando a boca está fechada.
    part(new THREE.TorusGeometry(lipR, 0.02, 6, 40, Math.PI).rotateX(Math.PI / 2).scale(R[0], 1, R[2]), look.sock, [0, 0, 0.24]),
  ]);
  jaw.add(low); group.add(top, jaw);
  return { group, mats: [top.material, low.material] as THREE.MeshStandardMaterial[], jaw, mouth: new THREE.Vector3(0, cy + lipY, 0.2) };
}

const H = Math.PI / 2;
/** Arma de cada bicho. O cano aponta para +z e o punho fica na origem. */
export function makeGun(look: Look) {
  const cyl = (a: number, b: number, h: number, color: string, z: number, y = 0.07) => part(new THREE.CylinderGeometry(a, b, h, 14), color, [0, y, z], [H, 0, 0]);
  if (look.kind === 'cachorro') return solid([ // pistola com silenciador
    part(new THREE.BoxGeometry(0.07, 0.09, 0.34), '#23262e', [0, 0.08, 0.1]), part(new THREE.BoxGeometry(0.074, 0.03, 0.2), '#4a505c', [0, 0.115, 0.06]),
    cyl(0.04, 0.04, 0.34, '#0e1014', 0.43, 0.085), cyl(0.044, 0.044, 0.025, look.trim, 0.29, 0.085), part(new THREE.BoxGeometry(0.06, 0.17, 0.08), '#0e1014', [0, -0.03, -0.02], [0.2, 0, 0]),
  ], 0.35);
  const base = [
    cyl(0.065, 0.075, 0.34, '#f4f1ea', 0.14), cyl(0.045, 0.045, 0.22, '#39424e', 0.4), cyl(0.075, 0.055, 0.1, look.trim, 0.54),
    part(new THREE.BoxGeometry(0.05, 0.15, 0.07), '#39424e', [0, -0.03, -0.01], [0.2, 0, 0]), part(new THREE.BoxGeometry(0.06, 0.1, 0.18), look.suit, [0, 0.06, -0.1]),
  ];
  // Munição à mostra: novelo, tanque de água ou queijo.
  if (look.kind === 'gato') base.push(part(new THREE.SphereGeometry(0.1, 14, 10), look.trim, [0, 0.175, 0.08]), part(new THREE.TorusGeometry(0.1, 0.012, 5, 16), '#ffffff', [0, 0.175, 0.08], [0.5, 0.4, 0]), part(new THREE.TorusGeometry(0.1, 0.012, 5, 16), '#ffffff', [0, 0.175, 0.08], [-0.6, 1.4, 0]));
  else if (look.kind === 'sapo') base.push(cyl(0.085, 0.085, 0.2, '#7fd6f2', 0.08, 0.185), cyl(0.09, 0.09, 0.03, '#ffffff', 0.18, 0.185), cyl(0.09, 0.09, 0.03, '#ffffff', -0.02, 0.185));
  else base.push(part(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10, 1, false, -0.4, 0.8), '#ffcf3f', [0, 0.19, 0]), part(new THREE.SphereGeometry(0.024, 8, 6), '#e0a520', [0.03, 0.24, 0.14]), part(new THREE.SphereGeometry(0.02, 8, 6), '#e0a520', [-0.02, 0.24, 0.08]));
  return solid(base, 0.5);
}
