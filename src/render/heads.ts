import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
