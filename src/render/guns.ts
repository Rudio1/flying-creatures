import * as THREE from 'three';
import { loadMesh } from './body';
import { part, solid } from './heads';

/** Modelos do Tripo, ajustados para o cano apontar para +z e o punho ficar na origem. `turn` gira o modelo e `grip` diz onde fica o punho, em fração do comprimento e da altura. `muzzle` é a ponta do cano: altura e frente. */
export const GUN_SHAPE = {
  smg: { length: 0.64, turn: Math.PI, grip: [0.24, 0.3], muzzle: [0.18, 0.5] },
  shotgun: { length: 1.02, turn: -Math.PI / 2, grip: [0.33, 0.25], muzzle: [0.18, 0.7] },
} as const;

/** Onde a mão esquerda mexe em cada arma, a partir do punho (x é para a esquerda, y para cima e z para a frente): guarda-mão, pente ou entrada do cartucho, e ferrolho ou bomba. */
export const MAO = {
  fuzil: { guarda: [0, 0.03, 0.3], pente: [0, -0.12, 0.2], ferro: [-0.05, 0.12, 0.15] },
  smg: { guarda: [0, 0, 0.2], pente: [0, -0.03, 0.31], ferro: [0.04, 0.19, 0.2] },
  shotgun: { guarda: [0, 0.02, 0.32], pente: [0.02, 0, 0.1], ferro: [0, 0.04, 0.34] },
} as const;
/** Cartucho da shotgun, que só aparece na mão. O pente do fuzil e o da SMG são peças delas mesmas. */
export function makeCartucho() {
  const H = Math.PI / 2, g = solid([part(new THREE.CylinderGeometry(0.024, 0.024, 0.075, 12), '#d8392f', [0, 0, 0.02], [H, 0, 0]), part(new THREE.CylinderGeometry(0.0265, 0.0265, 0.028, 12), '#e0b04a', [0, 0, -0.03], [H, 0, 0])], 0.45);
  g.visible = false; return g;
}
/** Solta do modelo da SMG os triângulos do pente, que fica na frente e embaixo, para ele sair na recarga. */
function soltaPente(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, corpo: number[] = [], pente: number[] = [];
  for (let i = 0; i < p.count; i += 3) { const dentro = [i, i + 1, i + 2].every((k) => p.getY(k) < 0.085 && p.getZ(k) > 0.23 && p.getZ(k) < 0.39); (dentro ? pente : corpo).push(i, i + 1, i + 2); }
  return [corpo, pente].map((l) => { const o = g.clone(); o.setIndex(l); return o; });
}

export async function loadGun(gun: 'smg' | 'shotgun') {
  const { geo, material } = await loadMesh(`/modelos/${gun}.glb`), s = GUN_SHAPE[gun]; geo.rotateY(s.turn); geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!, k = s.length / (max.z - min.z); geo.translate(-(min.x + max.x) / 2, -(min.y + (max.y - min.y) * s.grip[1]), -(min.z + (max.z - min.z) * s.grip[0])).scale(k, k, k);
  material.metalness = 0; material.roughness = 0.6; const [corpo, pente] = gun === 'smg' ? soltaPente(geo) : [geo], mesh = new THREE.Mesh(corpo, material); mesh.castShadow = true;
  if (pente) { const m = new THREE.Mesh(pente, material); m.castShadow = true; mesh.add(m); } return mesh;
}
