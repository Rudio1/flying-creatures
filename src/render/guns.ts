import * as THREE from 'three';
import { loadMesh } from './body';

/** Modelos do Tripo, ajustados para o cano apontar para +z e o punho ficar na origem. `turn` gira o modelo e `grip` diz onde fica o punho, em fração do comprimento e da altura. `muzzle` é a ponta do cano: altura e frente. */
export const GUN_SHAPE = {
  smg: { length: 0.64, turn: Math.PI, grip: [0.24, 0.3], muzzle: [0.18, 0.5] },
  shotgun: { length: 1.02, turn: -Math.PI / 2, grip: [0.33, 0.25], muzzle: [0.18, 0.7] },
} as const;

export async function loadGun(gun: 'smg' | 'shotgun') {
  const { geo, material } = await loadMesh(`/modelos/${gun}.glb`), s = GUN_SHAPE[gun]; geo.rotateY(s.turn); geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!, k = s.length / (max.z - min.z); geo.translate(-(min.x + max.x) / 2, -(min.y + (max.y - min.y) * s.grip[1]), -(min.z + (max.z - min.z) * s.grip[0])).scale(k, k, k);
  material.metalness = 0; material.roughness = 0.6; const mesh = new THREE.Mesh(geo, material); mesh.castShadow = true; return mesh;
}
