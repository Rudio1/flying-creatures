import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const COSTAS = '#3d78aa', ASA = '#335f89', BARRA = '#1d3350', PONTA = '#27466a', CLARO = '#a9cde4', V = THREE.Vector3;
/** Junta da asa no corpo, atrás da coleira, e o comprimento do braço até o punho. O pombo olha para +z. */
const OMBRO = new V(0.74, 0.16, 0.28), BRACO = 1.1, RABO = new V(0, -0.12, -0.72);
/** Da ponta de uma asa até a ponta da outra, dividido por dois. A física usa para não encostar a asa no prédio. */
export const MEIA_ASA = 3.35;
/** Ossos: 0 é o corpo, 1 a 3 a asa esquerda (+x), 4 a 6 a direita, 7 o rabo. */
const OSSOS = 8;

/**
 * O modelo veio olhando para +x, com asinhas fechadas coladas no corpo e o rabo torto.
 * Aqui ele vira para a frente, perde essas peças, que são soltas na malha, e recolhe os pés para trás, como quem voa.
 */
function corpo(src: THREE.BufferGeometry) {
  const g = src.clone(), b = (g.computeBoundingBox(), g.boundingBox!), s = 2.9 / (b.max.y - b.min.y); g.translate(0, -(b.min.y + b.max.y) / 2, 0).scale(s, s, s).rotateY(-Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal, idx = g.index!.array, num = new Map<string, number>(), id: number[] = [];
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; if (!num.has(k)) num.set(k, num.size); id.push(num.get(k)!); }
  const pai = [...num.values()], acha = (i: number) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) { pai[acha(id[idx[t]])] = acha(id[idx[t + 1]]); pai[acha(id[idx[t + 1]])] = acha(id[idx[t + 2]]); }
  const caixa = new Map<number, THREE.Box3>(), v = new V(); for (let i = 0; i < p.count; i++) { const r = acha(id[i]); if (!caixa.has(r)) caixa.set(r, new THREE.Box3()); caixa.get(r)!.expandByPoint(v.fromBufferAttribute(p, i)); }
  const tipo = (i: number) => { const q = caixa.get(acha(id[i]))!; return q.min.x > 0.6 || q.max.x < -0.6 || q.max.z < -0.5 ? 'fora' : q.max.y < -0.9 ? 'pe' : 'corpo'; };
  const fica: number[] = []; for (let t = 0; t < idx.length; t += 3) if (tipo(idx[t]) !== 'fora') fica.push(idx[t], idx[t + 1], idx[t + 2]);
  const gira = new THREE.Matrix4().makeRotationX(1.25), quadril = new V(0, -0.98, 0.25);
  for (let i = 0; i < p.count; i++) if (tipo(i) === 'pe') { v.fromBufferAttribute(p, i).sub(quadril).multiplyScalar(0.9).applyMatrix4(gira).add(quadril); p.setXYZ(i, v.x, v.y + 0.1, v.z - 0.35); v.fromBufferAttribute(n, i).transformDirection(gira); n.setXYZ(i, v.x, v.y, v.z); }
  g.setIndex(fica); g.computeBoundingSphere(); return g;
}

type Peso = (x: number, y: number, z: number) => [number, number, number, number];
/** Uma folha grossa e arredondada: é pena, e também a parte carnuda da asa. `perfil` dá a frente, o fundo e a grossura em cada ponto do comprimento. */
function folha(partes: number, comp: number, perfil: (t: number) => [number, number, number], cor: (t: number, cima: boolean) => THREE.Color) {
  const L = 8, pos: number[] = [], col: number[] = [], ix: number[] = [], k = new THREE.Color();
  for (let i = 0; i <= partes; i++) {
    const t = i / partes, [frente, tras, alto] = perfil(t), meio = (frente + tras) / 2, r = (frente - tras) / 2;
    for (let j = 0; j < L; j++) { const a = (j / L) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); pos.push(t * comp, q * alto * (q > 0 ? 1 : 0.55) + 0.04 * Math.sin(t * Math.PI) * r, meio + c * r); k.copy(cor(t, q > -0.2)).toArray(col, col.length); }
    if (i) for (let j = 0; j < L; j++) { const a = (i - 1) * L + j, b = (i - 1) * L + ((j + 1) % L), c = i * L + j, d = i * L + ((j + 1) % L); ix.push(a, c, b, b, c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const tinta = (...c: string[]) => c.map((q) => new THREE.Color(q)), misto = new THREE.Color();
/** Pena: estreita na raiz, cheia no fim e de ponta redonda. `barra` é a faixa escura que todo pombo tem na asa. */
function pena(comp: number, larga: number, raiz: string, ponta: string, barra = false) {
  const [a, b, c, d] = tinta(raiz, ponta, CLARO, BARRA);
  return folha(7, comp, (t) => { const w = larga * Math.sqrt(Math.max(0.004, 1 - Math.max(0, (t - 0.72) / 0.28) ** 2)) * (0.62 + 0.38 * Math.min(1, t / 0.6)); return [w, -w, 0.035 * (1 - t * 0.5)]; },
    (t, cima) => (cima ? (barra && t > 0.5 && t < 0.75 ? d : misto.copy(a).lerp(b, t * t)) : misto.copy(c).lerp(b, t * 0.75)));
}
const pesa = (g: THREE.BufferGeometry, peso: Peso, ossos: [number, number, number, number]) => {
  const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { si.set(ossos, i * 4); sw.set(peso(p.getX(i), p.getY(i), p.getZ(i)), i * 4); }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
};
const suave = THREE.MathUtils.smoothstep;

/** Asas abertas e rabo em leque, numa malha só. Nas medidas da asa, x sai do ombro para a ponta e +z é a frente. */
function penas() {
  const tudo: THREE.BufferGeometry[] = [];
  const asa = () => {
    const l: THREE.BufferGeometry[] = [], poe = (g: THREE.BufferGeometry, x: number, y: number, z: number, abre: number, mao: number) => {
      // Rígida na raiz e mole na ponta: a ponta segue o terceiro osso.
      pesa(g, (px) => { const dobra = mao * suave(px, 0.3, 1.5) * 0.75; return [0, (1 - mao) * (1 - dobra), mao * (1 - dobra), dobra]; }, [0, 1, 2, 3]); l.push(g.rotateY(abre).translate(x, y, z));
    };
    // Braço: grosso no ombro, avança até o punho e afina na mão.
    const [cima, baixo, fim] = tinta(COSTAS, CLARO, ASA);
    l.push(pesa(folha(12, 2.15, (t) => { const r = Math.sqrt(Math.max(0.01, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2)); const meio = 0.1 + 0.2 * Math.sin(Math.min(1, t / 0.55) * Math.PI * 0.5) - 0.42 * Math.max(0, t - 0.5) ** 1.2, w = (0.43 - 0.24 * t) * r; return [meio + w * 0.75, meio - w * 1.25, (0.17 - 0.11 * t) * r]; }, (t, c) => (c ? misto.copy(cima).lerp(fim, Math.max(0, t - 0.5) * 1.4) : baixo)).translate(-0.3, 0, 0),
      (x) => { const m = suave(x, BRACO - 0.3, BRACO + 0.25); return [0, 1 - m, m, 0]; }, [0, 1, 2, 3]));
    // Penas do braço, retas para trás, e da mão, abrindo em leque até a ponta.
    for (let i = 0; i < 6; i++) { const t = i / 5, x = 0.02 + t * 1.12; poe(pena(1.12 + t * 0.12, 0.17, ASA, PONTA, true), x, -0.03 - i * 0.006, 0.1 + t * 0.1, Math.PI / 2 - 0.1 - t * 0.12, suave(x, 0.85, 1.3)); }
    for (let i = 0; i < 6; i++) { const t = i / 5; poe(pena(1.3 + Math.sin(t * 2.3) * 0.3, 0.155 - t * 0.02, ASA, BARRA), 1.22 + t * 0.42, -0.045 - i * 0.008, 0.2 - t * 0.05, 1.22 - t * 0.98, 1); }
    // Camada de cima, mais curta e clara.
    for (let i = 0; i < 7; i++) { const t = i / 6, x = 0.05 + t * 1.45; poe(pena(0.62 - t * 0.06, 0.16, COSTAS, ASA), x, 0.035 - t * 0.02, 0.06 + t * 0.14, Math.PI / 2 - 0.12 - Math.max(0, t - 0.55) * 1.5, suave(x, 0.85, 1.3)); }
    return mergeGeometries(l)!;
  };
  const esq = asa(), dir = esq.clone(), dp = dir.attributes.position, dn = dir.attributes.normal, ix = dir.index!.array as Uint16Array, si = dir.attributes.skinIndex;
  for (let i = 0; i < dp.count; i++) { dp.setX(i, -dp.getX(i)); dn.setX(i, -dn.getX(i)); for (let k = 1; k < 4; k++) si.setComponent(i, k, si.getComponent(i, k) + 3); }
  for (let t = 0; t < ix.length; t += 3) [ix[t + 1], ix[t + 2]] = [ix[t + 2], ix[t + 1]];
  tudo.push(esq.translate(OMBRO.x, OMBRO.y, OMBRO.z), dir.translate(-OMBRO.x, OMBRO.y, OMBRO.z));
  for (let i = -3; i <= 3; i++) tudo.push(pesa(pena(1.55 - Math.abs(i) * 0.06, 0.19, COSTAS, ASA, true), () => [0, 1, 0, 0], [0, 7, 0, 0]).rotateY(Math.PI / 2 - i * 0.15).translate(i * 0.06, -0.012 * Math.abs(i), 0).translate(RABO.x, RABO.y, RABO.z));
  return mergeGeometries(tudo)!;
}

/** Faz quantos pombos precisar com as mesmas malhas. */
export function moldePombo(body: { geo: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }) {
  const geo = corpo(body.geo), asas = penas(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  return () => new CorpoPombo(geo, body.material, asas, mat);
}

/** Como ele bate asa. `ritmo` em batidas por segundo: o grande bate mais devagar. */
export interface Batida { ritmo: number; /** De 0, planando, a 1, com toda força. */ forca: number }
export class CorpoPombo {
  readonly group = new THREE.Group(); private mats: THREE.MeshStandardMaterial[]; private ossos: THREE.Bone[]; private fase = Math.random() * 6.28; private forca = 1; private sobe = 0; private tomba = 0; private corpo = new THREE.Group(); private tempo = Math.random() * 50; private gira = 0; private rumo: number | null = null;
  constructor(geo: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, asas: THREE.BufferGeometry, asaMat: THREE.MeshStandardMaterial) {
    this.mats = [material, asaMat].map((m) => { const c = m.clone(); c.emissive = new THREE.Color('#ffffff'); c.emissiveIntensity = 0; c.emissiveMap = null; return c; });
    this.ossos = Array.from({ length: OSSOS }, () => new THREE.Bone()); const o = this.ossos, pelve = o[0];
    for (const [i, s] of [[1, 1], [4, -1]]) { o[i].position.set(OMBRO.x * s, OMBRO.y, OMBRO.z); o[i + 1].position.set(BRACO * s, 0, 0.2); o[i + 2].position.set(0.75 * s, 0, -0.15); pelve.add(o[i]); o[i].add(o[i + 1]); o[i + 1].add(o[i + 2]); }
    o[7].position.copy(RABO); pelve.add(o[7]);
    const pele = new THREE.SkinnedMesh(asas, this.mats[1]); pele.add(pelve); pele.updateMatrixWorld(true); pele.bind(new THREE.Skeleton(o)); pele.boundingSphere = new THREE.Sphere(new V(), MEIA_ASA + 0.5);
    this.corpo.add(new THREE.Mesh(geo, this.mats[0]), pele); this.group.add(this.corpo);
  }
  brilho(v: number) { for (const m of this.mats) m.emissiveIntensity = v; }
  sombra() { this.group.traverse((o) => { o.castShadow = true; }); }
  /** Aparece já virado para onde voa, sem rodopiar. */
  solta() { this.rumo = null; this.gira = this.tomba = 0; }

  /** Vira para onde está indo, inclina na curva, levanta o peito ao subir e bate as asas. */
  voa(vel: THREE.Vector3, dt: number, { ritmo, forca }: Batida) {
    if (dt <= 0) return; this.tempo += dt; const plano = Math.hypot(vel.x, vel.z), novo = Math.atan2(vel.x, vel.z), antes = this.rumo ?? novo, dif = Math.atan2(Math.sin(novo - antes), Math.cos(novo - antes));
    this.rumo = novo; this.gira += (dif / dt - this.gira) * (1 - Math.exp(-5 * dt)); this.tomba += (THREE.MathUtils.clamp(-this.gira * 0.55, -0.85, 0.85) - this.tomba) * (1 - Math.exp(-5 * dt));
    this.sobe += (Math.atan2(vel.y, Math.max(1, plano)) - this.sobe) * (1 - Math.exp(-5 * dt)); this.forca += (forca - this.forca) * (1 - Math.exp(-4 * dt));
    const k = this.forca; this.fase += dt * ritmo * Math.PI * 2 * (0.55 + 0.45 * k);
    // A descida da asa é rápida e aberta. Na subida o punho dobra, para não empurrar o ar de volta.
    const f = this.fase + Math.sin(this.fase) * 0.25, alto = Math.sin(f), vai = Math.cos(f), dobra = Math.max(0, vai) * k, ar = Math.sin(this.tempo * 1.7) * 0.04, o = this.ossos;
    for (const [i, s] of [[1, 1], [4, -1]]) {
      o[i].rotation.set(-vai * 0.3 * k + 0.04, s * (0.1 - 0.16 * k * -alto), s * ((0.2 + ar) * (1 - k) + k * (0.2 + alto * 0.82) + this.tomba * 0.12 * s), 'ZYX');
      o[i + 1].rotation.set(0, s * (0.12 + 0.5 * dobra + 0.16 * (1 - k)), s * (-0.1 - 0.8 * dobra + 0.12 * Math.max(0, -vai) * k), 'ZYX'); o[i + 2].rotation.set(0, 0, s * (-0.28 * vai * k + 0.1 * (1 - k)));
    }
    o[7].rotation.set(0.1 + this.sobe * 0.35 - Math.max(0, -vai) * 0.08 * k, this.gira * 0.06, this.tomba * 0.35);
    this.corpo.position.y = -alto * 0.13 * k; this.corpo.rotation.x = 0.1 + vai * 0.035 * k;
    this.group.rotation.set(-this.sobe * 0.75, novo, this.tomba, 'YXZ');
  }
  /** Asas escancaradas, de susto: o instante antes de estourar. */
  espanta() { for (const [i, s] of [[1, 1], [4, -1]]) { this.ossos[i].rotation.set(0, 0, s * 0.85); this.ossos[i + 1].rotation.set(0, 0, s * 0.15); this.ossos[i + 2].rotation.set(0, 0, s * 0.2); } }
}
