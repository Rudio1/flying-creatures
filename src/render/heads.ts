import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
