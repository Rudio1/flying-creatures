import * as THREE from 'three';
import { shared } from './daylight';
import type { MoveEvent, Player } from '../sim/player';
import type { Kind } from '../sim/kinds';
import { makeBody, type Body, type BoneName } from './body';
import { CLIP_BONES, CLIPS } from './clips';
import { CANO, makeFuzil, PONTA } from './fuzil';
import { part, solid } from './heads';
import { GUN_SHAPE, loadGun, makeCartucho, MAO } from './guns';
import { RECARGA, type Recarga } from '../sim/recarga';
import { GUNS, type GunId } from '../sim/combat';
import { BIG, SIZE, type Look } from './looks';
import { Ribbon, Rope } from './cloth';

const V = THREE.Vector3, Q = THREE.Quaternion;
const UP = new V(0, 1, 0);
const JOINTS = ['hips', 'spine', 'chest', 'neck', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'] as const;
type Joint = (typeof JOINTS)[number];
type Pose = Partial<Record<Joint, [number, number, number]>>;
type StateName = 'idle' | 'run' | 'slide' | 'up' | 'fall' | 'swing' | 'dive' | 'climb' | 'tuck' | 'lift' | 'dash' | 'trilho';
const STATES: StateName[] = ['idle', 'run', 'slide', 'up', 'fall', 'swing', 'dive', 'climb', 'tuck', 'lift', 'dash', 'trilho'];
const { clamp, lerp, damp } = THREE.MathUtils;
const TRACKS = Object.fromEntries(Object.entries(CLIPS).map(([k, c]) => { const raw = Uint8Array.from(atob(c.data), (x) => x.charCodeAt(0)); return [k, new Int16Array(raw.buffer)]; })) as Record<keyof typeof CLIPS, Int16Array>;
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
/** Rotação de um osso num movimento capturado. `at` vai de 0 a 1 e dá a volta. */
function sample(name: keyof typeof CLIPS, bone: number, at: number, out: THREE.Quaternion) {
  const n = CLIPS[name].frames, d = TRACKS[name], t = (((at % 1) + 1) % 1) * n, i = Math.floor(t) % n, a = (i * CLIP_BONES.length + bone) * 4, b = (((i + 1) % n) * CLIP_BONES.length + bone) * 4;
  return out.set(d[a], d[a + 1], d[a + 2], d[a + 3]).normalize().slerp(qb.set(d[b], d[b + 1], d[b + 2], d[b + 3]).normalize(), t - Math.floor(t));
}

/*
 * Poses. Perna para a frente: x negativo na coxa. Joelho dobra com x positivo. Cotovelo dobra com x negativo.
 * Braço esquerdo abre com z positivo, o direito com z negativo.
 */
const POSES: Record<Exclude<StateName, 'swing' | 'dash' | 'trilho'>, Pose> = {
  idle: { spine: [0.04, 0, 0], uaL: [0.05, 0, 0.2], uaR: [0.05, 0, -0.2], faL: [-0.35, 0, 0], faR: [-0.35, 0, 0], thL: [-0.1, 0, 0.07], thR: [-0.1, 0, -0.07], shL: [0.2, 0, 0], shR: [0.2, 0, 0], ftL: [-0.1, 0, 0], ftR: [-0.1, 0, 0] },
  run: { hips: [0.1, 0, 0], spine: [0.18, 0, 0], chest: [0.08, 0, 0], uaL: [0.1, 0, 0.2], uaR: [0.1, 0, -0.2], faL: [-1.35, 0, 0], faR: [-1.35, 0, 0], thL: [-0.3, 0, 0], thR: [-0.3, 0, 0], shL: [0.55, 0, 0], shR: [0.55, 0, 0] },
  slide: { hips: [-0.55, 0, 0], spine: [0.35, 0, 0], chest: [0.25, 0.2, 0], uaL: [0.75, 0, 0.7], faL: [-0.5, 0, 0], uaR: [-0.5, 0, -0.5], faR: [-0.9, 0, 0], thL: [-1.0, 0, 0.1], shL: [0.15, 0, 0], ftL: [-0.2, 0, 0], thR: [-1.25, 0, -0.15], shR: [1.75, 0, 0] },
  up: { spine: [-0.1, 0, 0], chest: [-0.12, 0, 0], uaL: [-1.9, 0, 0.5], faL: [-0.45, 0, 0], uaR: [0.5, 0, -0.65], faR: [-0.6, 0, 0], thL: [-1.35, 0, 0], shL: [1.6, 0, 0], ftL: [0.4, 0, 0], thR: [0.3, 0, 0], shR: [0.35, 0, 0], ftR: [0.7, 0, 0] },
  fall: { hips: [0.2, 0, 0], spine: [-0.18, 0, 0], chest: [-0.15, 0, 0], uaL: [-0.35, 0, 1.75], faL: [-0.55, 0, 0.2], uaR: [-0.35, 0, -1.75], faR: [-0.55, 0, -0.2], thL: [-0.65, 0, 0.35], shL: [1.1, 0, 0], ftL: [0.4, 0, 0], thR: [-0.25, 0, -0.35], shR: [0.8, 0, 0], ftR: [0.5, 0, 0] },
  // Levado pelo vento: peito aberto, braços para o alto e pernas soltas.
  lift: { hips: [-0.05, 0, 0], spine: [-0.2, 0, 0], chest: [-0.22, 0, 0], neck: [-0.12, 0, 0], uaL: [-0.2, 0, 2.2], faL: [-0.3, 0, 0.2], uaR: [-0.2, 0, -2.2], faR: [-0.3, 0, -0.2], thL: [-0.45, 0, 0.32], shL: [0.85, 0, 0], ftL: [0.7, 0, 0], thR: [0.12, 0, -0.3], shR: [0.4, 0, 0], ftR: [0.8, 0, 0] },
  dive: { spine: [-0.08, 0, 0], chest: [-0.1, 0, 0], neck: [-0.5, 0, 0], uaL: [0.35, 0, 0.32], faL: [-0.12, 0, 0], uaR: [0.35, 0, -0.32], faR: [-0.12, 0, 0], thL: [0.1, 0, 0.04], shL: [0.12, 0, 0], ftL: [1.0, 0, 0], thR: [0.16, 0, -0.04], shR: [0.25, 0, 0], ftR: [1.0, 0, 0] },
  climb: { spine: [-0.05, 0, 0], neck: [-0.35, 0, 0], uaL: [-2.2, 0, 0.85], faL: [-0.3, 0, 0], uaR: [-2.2, 0, -0.85], faR: [-0.3, 0, 0], thL: [-1.35, 0, 0.6], shL: [1.75, 0, 0], ftL: [0.3, 0, 0], thR: [-1.35, 0, -0.6], shR: [1.75, 0, 0], ftR: [0.3, 0, 0] },
  tuck: { hips: [0.2, 0, 0], spine: [0.6, 0, 0], chest: [0.45, 0, 0], neck: [0.35, 0, 0], uaL: [-1.2, 0, 0.1], faL: [-1.5, 0, 0], uaR: [-1.2, 0, -0.1], faR: [-1.5, 0, 0], thL: [-2.0, 0, 0.12], shL: [2.2, 0, 0], thR: [-2.0, 0, -0.12], shR: [2.2, 0, 0] },
};
// Balanço: descendo as pernas arrastam atrás, no fundo encolhem, subindo chutam para a frente.
const SWING: [Pose, Pose, Pose] = [
  { hips: [0.15, 0, 0], spine: [-0.25, 0, 0], chest: [-0.2, 0, 0], uaR: [0.55, 0, -0.75], faR: [-0.4, 0, 0], thL: [0.5, 0, 0.1], shL: [0.75, 0, 0], ftL: [0.7, 0, 0], thR: [0.15, 0, -0.1], shR: [1.25, 0, 0], ftR: [0.7, 0, 0] },
  { spine: [0.1, 0, 0], chest: [0.05, 0, 0], uaR: [0.1, 0, -0.6], faR: [-0.8, 0, 0], thL: [-1.05, 0, 0.1], shL: [1.65, 0, 0], ftL: [0.3, 0, 0], thR: [-0.65, 0, -0.1], shR: [1.45, 0, 0], ftR: [0.4, 0, 0] },
  { hips: [-0.15, 0, 0], spine: [0.22, 0, 0], chest: [0.15, 0, 0], uaR: [-0.5, 0, -0.95], faR: [-0.5, 0, 0], thL: [-1.45, 0, 0.12], shL: [0.25, 0, 0], ftL: [0.5, 0, 0], thR: [-0.95, 0, -0.12], shR: [0.75, 0, 0], ftR: [0.5, 0, 0] },
];

/** O que cada bicho faz diferente das poses comuns. */
const OWN: Partial<Record<Kind, Partial<typeof POSES>>> = {
  sapo: {
    idle: { hips: [0.25, 0, 0], spine: [0.15, 0, 0], uaL: [-0.35, 0, 0.3], uaR: [-0.35, 0, -0.3], faL: [-0.4, 0, 0], faR: [-0.4, 0, 0], thL: [-1.4, 0, 0.6], thR: [-1.4, 0, -0.6], shL: [1.95, 0, 0], shR: [1.95, 0, 0], ftL: [-0.75, 0, 0], ftR: [-0.75, 0, 0] },
    run: { hips: [0.3, 0, 0], spine: [0.15, 0, 0], uaL: [-0.3, 0, 0.35], uaR: [-0.3, 0, -0.35], faL: [-0.7, 0, 0], faR: [-0.7, 0, 0], thL: [-0.95, 0, 0.3], thR: [-0.95, 0, -0.3], shL: [1.25, 0, 0], shR: [1.25, 0, 0] },
    up: { hips: [0.1, 0, 0], spine: [-0.15, 0, 0], uaL: [0.7, 0, 0.5], uaR: [0.7, 0, -0.5], faL: [-0.2, 0, 0], faR: [-0.2, 0, 0], thL: [0.35, 0, 0.18], thR: [0.35, 0, -0.18], shL: [0.15, 0, 0], shR: [0.15, 0, 0], ftL: [1.1, 0, 0], ftR: [1.1, 0, 0] },
    fall: { hips: [0.25, 0, 0], spine: [-0.1, 0, 0], uaL: [-0.6, 0, 1.5], uaR: [-0.6, 0, -1.5], faL: [-0.5, 0, 0], faR: [-0.5, 0, 0], thL: [-1.1, 0, 0.95], thR: [-1.1, 0, -0.95], shL: [1.6, 0, 0], shR: [1.6, 0, 0], ftL: [0.2, 0, 0], ftR: [0.2, 0, 0] },
  },
  cachorro: {
    // Postura de agente: ombros retos e as mãos juntas na frente.
    idle: { spine: [-0.03, 0, 0], chest: [-0.04, 0, 0], uaL: [-0.5, -0.55, 0.12], uaR: [-0.5, 0.55, -0.12], faL: [-0.75, 0, 0], faR: [-0.75, 0, 0], thL: [0, 0, 0.12], thR: [0, 0, -0.12] },
  },
};
const FLY: Pose = { hips: [0.05, 0, 0], spine: [-0.12, 0, 0], chest: [-0.1, 0, 0], uaR: [0.55, 0, -0.35], faR: [-0.25, 0, 0], thL: [0.2, 0, 0.05], shL: [0.3, 0, 0], ftL: [0.9, 0, 0], thR: [-0.85, 0, -0.05], shR: [1.6, 0, 0], ftR: [0.6, 0, 0] };
/** No alto da volta completa, de cabeça para baixo. Cada um gira do seu jeito. */
const LOOP: Record<Kind, Pose> = {
  // Gato: encolhe como quem cai da cama, com uma perna solta.
  gato: { hips: [0.1, 0, 0], spine: [0.4, 0, 0], chest: [0.25, 0, 0], uaR: [-0.7, 0, -1.1], faR: [-0.9, 0, 0], thL: [-1.75, 0, 0.2], shL: [2.0, 0, 0], ftL: [0.5, 0, 0], thR: [-0.8, 0, -0.25], shR: [1.1, 0, 0], ftR: [0.6, 0, 0] },
  // Cachorro: reto como uma tábua, braço livre colado no corpo.
  cachorro: { spine: [-0.15, 0, 0], chest: [-0.12, 0, 0], uaR: [0.3, 0, -0.2], faR: [-0.15, 0, 0], thL: [0.12, 0, 0.03], shL: [0.1, 0, 0], ftL: [1, 0, 0], thR: [0.05, 0, -0.03], shR: [0.2, 0, 0], ftR: [1, 0, 0] },
  // Sapo: estrela, com tudo aberto.
  sapo: { spine: [-0.1, 0, 0], uaL: [-0.4, 0, 1.7], uaR: [-0.4, 0, -1.7], faL: [-0.25, 0, 0], faR: [-0.25, 0, 0], thL: [-0.6, 0, 1.1], thR: [-0.6, 0, -1.1], shL: [0.7, 0, 0], shR: [0.7, 0, 0], ftL: [0.8, 0, 0], ftR: [0.8, 0, 0] },
  // Rato: vira bolinha.
  rato: { spine: [0.5, 0, 0], chest: [0.35, 0, 0], uaL: [-1.5, 0, 0.35], uaR: [-1.5, 0, -0.35], faL: [-1.1, 0, 0], faR: [-1.1, 0, 0], thL: [-1.7, 0, 0.3], thR: [-1.7, 0, -0.3], shL: [1.9, 0, 0], shR: [1.9, 0, 0], ftL: [0.4, 0, 0], ftR: [0.4, 0, 0] },
};
/** Deslizando no trilho do trem. `lado` é quanto o corpo vira de lado para o rumo, e `cai` quanto deita para dentro da curva. */
const NO_TRILHO: Record<Kind, { pose: Pose; lado: number; cai: number }> = {
  // Gato: de lado, como num skate, joelhos moles e braços abertos.
  gato: { lado: 1.25, cai: 0.012, pose: { hips: [0.12, 0, 0], spine: [0.22, -0.15, 0], chest: [0.1, -0.25, 0], uaL: [-0.35, 0, 1.45], faL: [-0.5, 0, 0.1], uaR: [0.15, 0, -1.35], faR: [-0.55, 0, 0], thL: [-0.95, 0, 0.5], shL: [1.15, 0, 0], ftL: [-0.2, 0, -0.2], thR: [-0.7, 0, -0.62], shR: [1.3, 0, 0], ftR: [-0.35, 0, 0.25] } },
  // Cachorro: de joelho, tronco reto e a mão nos óculos. Agente secreto não perde a pose.
  cachorro: { lado: 0.25, cai: 0.007, pose: { hips: [-0.12, 0, 0], spine: [0.02, 0, 0], chest: [-0.05, 0.1, 0], uaL: [-0.9, 0, 0.55], faL: [-1.85, 0, 0], uaR: [0.5, 0, -0.6], faR: [-0.35, 0, 0], thL: [-1.55, 0, 0.12], shL: [1.5, 0, 0], ftL: [0.05, 0, 0], thR: [-0.1, 0, -0.1], shR: [1.75, 0, 0], ftR: [0.9, 0, 0] } },
  // Sapo: agachado até o chão, patas da frente no trilho e o bumbum para cima.
  sapo: { lado: 0, cai: 0.009, pose: { hips: [0.5, 0, 0], spine: [0.1, 0, 0], neck: [-0.5, 0, 0], uaL: [-0.75, 0, 0.25], uaR: [-0.75, 0, -0.25], faL: [-0.2, 0, 0], faR: [-0.2, 0, 0], thL: [-1.95, 0, 0.85], thR: [-1.95, 0, -0.85], shL: [2.3, 0, 0], shR: [2.3, 0, 0], ftL: [-0.65, 0, 0], ftR: [-0.65, 0, 0] } },
  // Rato: num pé só, com o outro esticado na frente e os braços rodando para não cair.
  rato: { lado: -0.5, cai: 0.014, pose: { hips: [-0.15, 0, 0], spine: [0.25, 0, 0.12], chest: [0.12, 0, 0.1], uaL: [-0.5, 0, 1.9], faL: [-0.3, 0, 0], uaR: [-0.5, 0, -1.9], faR: [-0.3, 0, 0], thL: [-0.75, 0, 0.1], shL: [1.1, 0, 0], ftL: [-0.3, 0, 0], thR: [-1.5, 0, -0.12], shR: [0.2, 0, 0], ftR: [-0.35, 0, 0] } },
};
/** Dash: como começa e como termina. `giros` é quantas voltas dá, e `deitado` diz se vai esticado na direção do dash ou rola para a frente. */
const DASH: Record<Kind, { de: Pose; ate: Pose; giros: number; deitado: boolean }> = {
  // Gato: parafuso, esticado de lado, com as patas juntas ao corpo e o cachecol enrolando.
  gato: {
    giros: 2, deitado: true,
    de: { spine: [0.25, 0, 0], chest: [0.15, 0, 0], uaL: [-0.9, 0, 0.1], faL: [-1.6, 0, 0], uaR: [-0.5, 0, -0.2], faR: [-1.2, 0, 0], thL: [-0.9, 0, 0], shL: [1.4, 0, 0], thR: [-0.5, 0, 0], shR: [1.2, 0, 0] },
    ate: { spine: [-0.1, 0, 0], neck: [-0.3, 0, 0], uaL: [0.2, 0, 0.18], faL: [-0.5, 0, 0], uaR: [0.2, 0, -0.18], faR: [-0.5, 0, 0], thL: [0.12, 0, -0.05], shL: [0.2, 0, 0], ftL: [1, 0, 0], thR: [-0.1, 0, 0.05], shR: [0.5, 0, 0], ftR: [1, 0, 0] },
  },
  // Cachorro: rolamento de agente, com um joelho no peito. A mão esquerda segura os óculos.
  cachorro: {
    giros: 1, deitado: false,
    de: { hips: [0.15, 0, 0], spine: [0.55, 0, 0], chest: [0.35, 0, 0], neck: [0.25, 0, 0], uaR: [-0.6, 0, -0.35], faR: [-1.1, 0, 0], thL: [-1.9, 0, 0.1], shL: [2.0, 0, 0], thR: [-1.5, 0, -0.1], shR: [1.7, 0, 0] },
    ate: { hips: [0.05, 0, 0], spine: [0.3, 0, 0], chest: [0.15, 0, 0], uaR: [-0.3, 0, -0.5], faR: [-0.9, 0, 0], thL: [-1.5, 0, 0.12], shL: [1.5, 0, 0], thR: [-0.3, 0, -0.1], shR: [0.9, 0, 0], ftR: [0.6, 0, 0] },
  },
  // Sapo: encolhe e dispara, com as pernas esticadas para trás.
  sapo: {
    giros: 0, deitado: true,
    de: { hips: [0.2, 0, 0], spine: [0.35, 0, 0], uaL: [-0.5, 0, 0.5], uaR: [-0.5, 0, -0.5], faL: [-1.3, 0, 0], faR: [-1.3, 0, 0], thL: [-2.0, 0, 0.9], thR: [-2.0, 0, -0.9], shL: [2.3, 0, 0], shR: [2.3, 0, 0], ftL: [-0.5, 0, 0], ftR: [-0.5, 0, 0] },
    ate: { spine: [-0.15, 0, 0], chest: [-0.1, 0, 0], neck: [-0.45, 0, 0], uaL: [0.25, 0, 0.3], uaR: [0.25, 0, -0.3], faL: [-0.15, 0, 0], faR: [-0.15, 0, 0], thL: [0.25, 0, 0.1], thR: [0.25, 0, -0.1], shL: [0.02, 0, 0], shR: [0.02, 0, 0], ftL: [1.2, 0, 0], ftR: [1.2, 0, 0] },
  },
  // Rato: vira bolinha e gira.
  rato: {
    giros: 3, deitado: false,
    de: { hips: [0.2, 0, 0], spine: [0.7, 0, 0], chest: [0.5, 0, 0], neck: [0.45, 0, 0], uaL: [-1.3, 0, 0.1], faL: [-1.6, 0, 0], uaR: [-1.3, 0, -0.1], faR: [-1.6, 0, 0], thL: [-2.1, 0, 0.12], shL: [2.3, 0, 0], thR: [-2.1, 0, -0.12], shR: [2.3, 0, 0] },
    ate: { hips: [0.2, 0, 0], spine: [0.6, 0, 0], chest: [0.45, 0, 0], neck: [0.4, 0, 0], uaL: [-1.2, 0, 0.1], faL: [-1.5, 0, 0], uaR: [-1.2, 0, -0.1], faR: [-1.5, 0, 0], thL: [-2.0, 0, 0.12], shL: [2.2, 0, 0], thR: [-2.0, 0, -0.12], shR: [2.2, 0, 0] },
  },
};
/** A animação dura um pouco mais que o impulso, para o corpo chegar macio. */
const DASH_T = 0.44;
/** Preso ao prédio, na descida, no fundo e na subida. O gato usa SWING. */
const OWN_SWING: Partial<Record<Kind, typeof SWING>> = {
  // Esticado no cabo. Embaixo sobe um joelho, e na subida cruza as pernas para a frente.
  cachorro: [
    { ...FLY, thL: [0.4, 0, 0.04], shL: [0.35, 0, 0], thR: [0.25, 0, -0.04], shR: [0.6, 0, 0] },
    FLY,
    { hips: [-0.1, 0, 0], spine: [0.12, 0, 0], uaR: [0.35, 0, -0.5], faR: [-0.35, 0, 0], thL: [-1.15, 0, -0.04], shL: [0.3, 0, 0], ftL: [0.8, 0, 0], thR: [-0.95, 0, 0.04], shR: [0.25, 0, 0], ftR: [0.8, 0, 0] },
  ],
  sapo: [
    { spine: [-0.1, 0, 0], uaL: [0.8, 0, 0.6], uaR: [0.8, 0, -0.6], faL: [-0.3, 0, 0], faR: [-0.3, 0, 0], thL: [0.3, 0, 0.3], thR: [0.3, 0, -0.3], shL: [0.5, 0, 0], shR: [0.5, 0, 0], ftL: [1, 0, 0], ftR: [1, 0, 0] },
    { uaL: [0.5, 0, 0.8], uaR: [0.5, 0, -0.8], faL: [-0.3, 0, 0], faR: [-0.3, 0, 0], thL: [0.15, 0, 0.3], thR: [0.15, 0, -0.3], shL: [0.35, 0, 0], shR: [0.35, 0, 0], ftL: [1, 0, 0], ftR: [1, 0, 0] },
    { spine: [0.2, 0, 0], uaL: [0.2, 0, 1], uaR: [0.2, 0, -1], faL: [-0.5, 0, 0], faR: [-0.5, 0, 0], thL: [-1.5, 0, 0.75], thR: [-1.5, 0, -0.75], shL: [2, 0, 0], shR: [2, 0, 0], ftL: [0.2, 0, 0], ftR: [0.2, 0, 0] },
  ],
  // De cabeça para baixo: os braços ficam soltos na direção do chão e as pernas abrem.
  rato: [
    { spine: [-0.3, 0, 0], chest: [-0.2, 0, 0], uaL: [-2.5, 0, 0.45], uaR: [-2.5, 0, -0.45], faL: [-0.3, 0, 0], faR: [-0.3, 0, 0], thL: [-0.2, 0, 0.45], thR: [-0.7, 0, -0.45], shL: [0.9, 0, 0], shR: [1.3, 0, 0], ftL: [0.5, 0, 0], ftR: [0.5, 0, 0] },
    { spine: [-0.15, 0, 0], uaL: [-2.9, 0, 0.35], uaR: [-2.9, 0, -0.35], faL: [-0.2, 0, 0], faR: [-0.2, 0, 0], thL: [-0.5, 0, 0.55], thR: [-0.5, 0, -0.55], shL: [1.2, 0, 0], shR: [1.2, 0, 0], ftL: [0.5, 0, 0], ftR: [0.5, 0, 0] },
    { spine: [0.35, 0, 0], chest: [0.2, 0, 0], uaL: [-2.1, 0, 0.6], uaR: [-2.1, 0, -0.6], faL: [-0.5, 0, 0], faR: [-0.5, 0, 0], thL: [-1.1, 0, 0.35], thR: [-0.8, 0, -0.35], shL: [1.6, 0, 0], shR: [1.1, 0, 0], ftL: [0.5, 0, 0], ftR: [0.5, 0, 0] },
  ],
};

const a = new V(), b = new V(), c = new V(), d = new V(), x = new V(), y = new V(), z = new V(), m = new THREE.Matrix4(), q = new Q(), q2 = new Q();
/** Rotação que leva o corpo a ficar com a cabeça para `up` e o rosto o mais perto possível de `fwd`. */
function basis(out: THREE.Quaternion, up: THREE.Vector3, fwd: THREE.Vector3) {
  y.copy(up).normalize(); x.crossVectors(y, fwd);
  if (x.lengthSq() < 1e-5) x.set(1, 0, 0);
  x.normalize(); z.crossVectors(x, y);
  return out.setFromRotationMatrix(m.makeBasis(x, y, z));
}

const enr = new V(), OURO_COR = new THREE.Color('#ffd24a');
let textura: THREE.Texture | null = null;
/** Mancha redonda e macia, uma só para todas as armas. */
function clarao() {
  if (textura) return textura; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (textura = new THREE.CanvasTexture(c));
}

export interface Frame {
  player: Player; pos: THREE.Vector3; vel: THREE.Vector3;
  /** Para onde a câmera olha e o ponto que a mira marca. */
  aim: THREE.Vector3; aimPoint: THREE.Vector3; firing: boolean;
}

/** Lugar dos olhos do sapo, a partir da boca. */
const OLHO_SAPO = { x: 0.2, y: 0.3, z: -0.1 };
export class Character {
  readonly group = new THREE.Group();
  readonly body: Body;
  readonly muzzle = new V(); readonly webHand = new V();
  private weights = Object.fromEntries(STATES.map((s) => [s, s === 'fall' ? 1 : 0])) as Record<StateName, number>;
  private value = new Float32Array(JOINTS.length * 3); private speed = new Float32Array(JOINTS.length * 3); private goal = new Float32Array(JOINTS.length * 3);
  private face = new V(0, 0, -1); private rot = new Q(); private phase = 0; private time = 0;
  private spin = 0; private spinT = 1; private spinLen = 1; private spinAxis = new V(1, 0, 0);
  private tuck = 0; private squash = 0; private squashV = 0; private webW = 0; private lean = new V(); private lastVel = new V(); private bob = 0; private off = new V();
  /** 0 = arma nas costas, 1 = arma na mão. */
  draw = 0; private idleGun = 9; private kick = 0; private head = new Q();
  /** Recarga em andamento. Quem conta o tempo é `main.ts`, ou `remote.ts` para os outros. */
  recarga: Recarga | null = null; private recW = 0; private carga: Partial<Record<GunId, THREE.Object3D>> = {};
  private gun = new THREE.Group(); private tail: Rope | null = null; private scarf: Ribbon[] = [];
  private readonly kind: Kind; private readonly upper: number; private readonly lower: number; private poses: typeof POSES; private swings: typeof SWING;
  /** Quanto está de cabeça para baixo na volta completa, corrida de quatro do rato, boca do sapo e tempo desde que soltou do prédio. */
  private over = 0; private quad = 0; private sinceWeb = 9; private low = 0; private lift = 0;
  /** Tempo desde que entrou numa corrente de ar, e quanto o vento ainda levanta roupa e rabo. */
  private rideT = 9; private gust = 0;
  /** Tempo desde o dash, para onde foi e quanto dele ainda aparece no cachecol e na mão dos óculos. */
  private ladoT = 1;
  private dashT = 9; private dashDir = new V(0, 0, 1); private enrola = 0;
  /** Arma dourada: se está acesa, quanto já dourou e o clarão em volta dela. */
  private ouro = false; private dourado = 0; private halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: clarao(), color: '#ffc531', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));

  constructor(look: Look) {
    this.body = makeBody(look);
    this.group.add(this.body.root);
    const kind = this.kind = look.kind; this.upper = this.body.rig.upper * SIZE[kind]; this.lower = this.body.rig.lower * SIZE[kind]; this.poses = { ...POSES, ...OWN[kind] }; this.swings = OWN_SWING[kind] ?? SWING;
    if (kind === 'gato') this.tail = new Rope(11, 0.1, look.fur, look.sock);
    else if (kind === 'cachorro') this.tail = new Rope(6, 0.075, look.fur, look.fur, 0.055);
    else if (kind === 'rato') this.tail = new Rope(16, 0.1, look.cord, look.cord, 0.05, 0.2);
    // O gato usa cachecol. O cachorro tem as abas do paletó, que voam atrás.
    if (kind === 'gato') this.scarf = [new Ribbon(10, 0.115, 0.15, look.trim), new Ribbon(8, 0.105, 0.12, look.trim)];
    else if (kind === 'cachorro') this.scarf = [new Ribbon(6, 0.085, 0.17, '#17171b'), new Ribbon(6, 0.085, 0.17, '#17171b')];
    if (this.tail) this.group.add(this.tail.mesh);
    this.group.add(...this.scarf.map((s) => s.mesh), this.gun); this.dress(look); this.arms.fuzil = makeFuzil(look); this.carga = { fuzil: this.arms.fuzil.children[0], shotgun: makeCartucho() }; this.gun.add(this.arms.fuzil, this.carga.shotgun!); this.gun.scale.setScalar(BIG); this.halo.visible = false; this.halo.position.set(0, 0.08, 0.22); this.gun.add(this.halo);
  }
  /** Peças de roupa presas aos ossos. */
  private dress(look: Look) {
    const { bones } = this.body;
    if (look.kind === 'cachorro') {
      // Lançador do gancho no pulso esquerdo.
      bones.faL.add(solid([part(new THREE.BoxGeometry(0.075, 0.2, 0.06), '#3a404c', [0, -0.17, 0.075]), part(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 10), '#c9d0da', [0, -0.23, 0.115]), part(new THREE.SphereGeometry(0.016, 8, 6), look.trim, [0, -0.1, 0.112])], 0.35));
    }
  }
  async load() {
    const extra = await Promise.all([loadGun('smg'), loadGun('shotgun')]);
    [this.arms.smg, this.arms.shotgun] = extra; this.carga.smg = extra[0].children[0]; this.gun.add(...extra); this.showGun();
    this.mats = [this.body.mesh.material as THREE.MeshStandardMaterial];
    for (const m of this.mats) {
      m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = null; m.emissiveIntensity = 0;
      // À noite o bicho brilha de leve na própria cor, para não sumir no escuro.
      // No arrepio, cada ponto do pelo sai um pouco para fora, e em rua apagada o bicho inteiro escurece.
      m.onBeforeCompile = (s) => {
        s.uniforms.uNight = shared.uNight; s.uniforms.uBreu = this.uBreu; s.uniforms.uArrepio = this.uArrepio; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight, uBreu;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uNight * .4;')
          .replace('#include <opaque_fragment>', 'outgoingLight *= 1. - .8 * uBreu;\n#include <opaque_fragment>');
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uArrepio;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (uArrepio.x > 0.) { vec3 fp = floor(position * 90.); float fh = fract(sin(dot(fp, vec3(12.99, 78.23, 37.72))) * 43758.5); transformed += normalize(objectNormal) * uArrepio.x * (.002 + .032 * fh * fh * fh) * (.8 + .2 * sin(uArrepio.y * 47. + fh * 40.)); }');
      };
      m.needsUpdate = true;
    }
  }

  private flip(axis: [number, number, number], turns: number, seconds: number, tuck = 1) {
    this.spinAxis.set(...axis); this.spin = turns * Math.PI * 2; this.spinT = 0; this.spinLen = seconds; this.tuck = tuck;
  }
  event(e: MoveEvent) {
    if (e.type === 'puloDuplo') this.flip([1, 0, 0], 1, 0.46);
    else if (e.type === 'puloParede') this.flip([1, 0, 0], -1, 0.5);
    else if (e.type === 'soltou') {
      if (e.perfect) { const k = Math.random(); if (k < 0.4) this.flip([1, 0, 0], -1, 0.62); else if (k < 0.7) this.flip([0, 1, 0], 2, 0.7, 0); else this.flip([1, 0, 0], 2, 0.8); }
    } else if (e.type === 'pousou') {
      if (e.roll) this.flip([1, 0, 0], 1, 0.42); else this.spinT = 1;
      this.squashV -= clamp(e.speed * 0.16, 0.8, 5);
    } else if (e.type === 'dash') { const d = DASH[this.kind]; this.dashT = 0; this.dashDir.set(e.x, 0, e.z); if (d.giros) this.flip(d.deitado ? [0, 1, 0] : [1, 0, 0], d.giros, DASH_T, 0); else this.spinT = 1; this.squashV += d.deitado ? 1.6 : -1.2; }
    else if (e.type === 'pulo') this.squashV += 2.4;
    else if (e.type === 'teia') this.spinT = 1;
    else if (e.type === 'corrente') { this.rideT = 0; this.squashV += 2.4; }
    else if (e.type === 'toldo') { this.squashV += 6; this.flip([1, 0, 0], Math.random() < 0.5 ? 1 : -1, 0.75); }
    else if (e.type === 'beirada') this.flip([1, 0, 0], 1, 0.45);
  }
  /** Acende ou apaga a arma dourada. */
  doura(on: boolean) { if (on && !this.ouro) this.dourado = 1.6; this.ouro = on; }
  private tinge() {
    const k = Math.min(1, this.dourado); this.halo.visible = k > 0.01; this.halo.material.opacity = Math.min(1, 0.5 * this.dourado); this.halo.scale.setScalar((1.15 + 0.07 * Math.sin(this.time * 11)) * (0.4 + 0.6 * this.dourado));
    for (const a of Object.values(this.arms)) { const m = (a as THREE.Mesh).material as THREE.MeshStandardMaterial; m.color.set('#ffffff').lerp(OURO_COR, k * 0.7); m.emissive.set('#ffa808'); m.emissiveIntensity = k * 0.42; }
  }
  private uBreu = { value: 0 }; private uArrepio = { value: new THREE.Vector2() }; private soltos: { m: THREE.MeshStandardMaterial; cor: THREE.Color }[] | null = null;
  /** Rua apagada: escurece o bicho, de 0 a 1. */
  escurece(k: number) {
    if (this.uBreu.value === k || (k > 0 && k < 1 && Math.abs(k - this.uBreu.value) < 0.004)) return; this.uBreu.value = k;
    this.soltos ??= [this.tail?.mesh, ...this.scarf.map((s) => s.mesh)].flatMap((o) => (o ? [o.material].flat() : [])).map((m) => ({ m: m as THREE.MeshStandardMaterial, cor: (m as THREE.MeshStandardMaterial).color.clone() }));
    for (const { m, cor } of this.soltos) m.color.copy(cor).multiplyScalar(1 - 0.8 * k);
  }
  /** O raio vem aí: o pelo arrepia, de 0 a 1. O sapo não tem pelo: arregala os olhos, e as faíscas saem de `main.ts`. */
  arrepia(k: number) { if (this.kind === 'sapo') this.arregala(k); else this.uArrepio.value.set(k, this.time); if (k > 0) this.squashV += 0.9 * k * Math.sin(this.time * 60); }
  private olhos: THREE.Group | null = null;
  private arregala(k: number) {
    if (k <= 0 && !this.olhos) return;
    if (!this.olhos) {
      const { rig, bones } = this.body, g = (this.olhos = new THREE.Group()), branco = new THREE.MeshBasicMaterial({ color: '#ffffff' }), preto = new THREE.MeshBasicMaterial({ color: '#1c1420' });
      for (const s of [-1, 1]) { const o = new THREE.Group(), p = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), preto); p.position.z = 0.135; o.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), branco), p); o.position.set(s * OLHO_SAPO.x, rig.mouth.y + OLHO_SAPO.y, rig.mouth.z + OLHO_SAPO.z); g.add(o); } bones.neck.add(g);
    }
    this.olhos.visible = k > 0; for (const o of this.olhos.children) o.scale.setScalar(0.2 + k * (0.95 + 0.06 * Math.sin(this.time * 50)));
  }
  /** Clareia quando leva tiro. */
  flash(k: number) { for (const m of this.mats) m.emissiveIntensity = k * 0.7; }
  /** Incha em volta de `pos`, de 0 a 1, logo antes de estourar. Com 0, volta ao normal. */
  swell(k: number, pos: THREE.Vector3) { const s = 1 + 0.5 * k * k; this.group.scale.setScalar(s); this.group.position.copy(pos).multiplyScalar(1 - s); this.flash(k * 0.45); }
  private mats: THREE.MeshStandardMaterial[] = [];
  fired(kick = 1) { this.kick = kick; this.idleGun = 0; }
  /** Põe outra arma na mão. Ela sai das costas de novo, e é esse o tempo da troca. */
  hold(gun: GunId) { if (gun === this.held) return; this.held = gun; this.draw = 0; this.recarga = null; this.showGun(); }
  private held: GunId = 'fuzil'; private arms: Partial<Record<GunId, THREE.Object3D>> = {}; private tip: readonly [number, number] = [CANO, PONTA];
  private showGun() { const on = this.arms[this.held] ?? this.arms.fuzil!; for (const a of Object.values(this.arms)) a.visible = a === on; this.tip = this.held === 'fuzil' || !this.arms[this.held] ? [CANO, PONTA] : GUN_SHAPE[this.held].muzzle; }

  update(f: Frame, dt: number) {
    const { player: p, vel } = f, { bones } = this.body, hs = Math.hypot(vel.x, vel.z), speed = vel.length();
    this.time += dt; this.idleGun += dt;
    if (f.firing) this.idleGun = 0; if (this.recarga) this.idleGun = Math.min(this.idleGun, 1); this.recW = damp(this.recW, this.recarga ? 1 : 0, this.recarga ? 16 : 11, dt);
    const armed = this.idleGun < 2.2;
    this.draw = clamp(this.draw + (armed ? dt / 0.2 : -dt / 0.35), 0, 1);

    // ---- Estado e mistura -------------------------------------------------
    const wallRun = p.mode === 'parede' && Math.hypot(vel.x, vel.z) > Math.abs(vel.y) + 1.5;
    this.spinT = Math.min(1, this.spinT + dt / this.spinLen);
    const spinning = this.spinT < 1 && this.tuck > 0;
    this.dashT += dt; if (p.mode !== 'ar' && this.dashT < 8) { this.dashT = 9; this.spinT = 1; } const dashing = this.dashT < DASH_T; this.enrola = damp(this.enrola, dashing ? 1 : 0, dashing ? 22 : 6, dt);
    if (this.ouro || this.dourado > 0) { this.dourado = this.ouro ? damp(this.dourado, 1, 6, dt) : Math.max(0, this.dourado - dt * 3.5); this.tinge(); }
    // Vale até a subida acabar. No começo, quem vinha caindo ainda está freando.
    this.rideT += dt; if (p.mode !== 'ar' || p.diving || (vel.y < 5 && this.rideT > 0.8)) this.rideT = 9;
    const riding = this.rideT < 8; this.gust = damp(this.gust, riding ? 1 : 0, riding ? 9 : 4, dt);
    let state: StateName = 'fall';
    const trilho = !!p.trilho; if (dashing) state = 'dash'; else if (trilho) state = 'trilho';
    else if (spinning && this.spinT < 0.72) state = 'tuck';
    else if (p.mode === 'teia') state = 'swing';
    else if (p.mode === 'parede') state = p.sliding ? 'slide' : wallRun ? 'run' : 'climb';
    else if (p.mode === 'chao') state = p.sliding ? 'slide' : hs > 0.6 ? 'run' : 'idle';
    else if (p.diving) state = 'dive';
    else if (riding) state = 'lift';
    else if (vel.y > 3) state = 'up';
    // Subindo mais alto que o ponto preso: está dando a volta completa.
    const tall = p.mode === 'teia' && p.web ? c.copy(p.web.point).sub(f.pos).normalize().y : 1; this.over = damp(this.over, speed > 8 ? THREE.MathUtils.smoothstep(0.35 - tall, 0, 0.5) : 0, 16, dt);
    const quick = dashing ? 34 : state === 'tuck' || state === 'run' ? 18 : 11;
    let total = 0;
    for (const s of STATES) { this.weights[s] = damp(this.weights[s], s === state ? 1 : 0, quick, dt); total += this.weights[s]; }

    this.goal.fill(0);
    const add = (pose: Pose, w: number) => { for (let i = 0; i < JOINTS.length; i++) { const v = pose[JOINTS[i]]; if (v) for (let k = 0; k < 3; k++) this.goal[i * 3 + k] += v[k] * w; } };
    for (const s of STATES) {
      const w = this.weights[s] / total; if (w < 0.002) continue;
      if (s === 'dash') { const d = DASH[this.kind], atraso = this.kind === 'sapo' ? 0.06 : 0, g = THREE.MathUtils.smoothstep(this.dashT, 0.05 + atraso, 0.16 + atraso); add(d.de, w * (1 - g)); add(d.ate, w * g); continue; }
      if (s === 'trilho') { add(NO_TRILHO[this.kind].pose, w); continue; }
      if (s !== 'swing') { add(this.poses[s], w); continue; }
      // Fase do balanço: subida ou descida da velocidade diz em que parte do arco estamos.
      const k = clamp(speed > 1 ? (vel.y / speed) * 1.5 : 0, -1, 1), u = w * (1 - this.over); add(LOOP[this.kind], w * this.over);
      if (k < 0) { add(this.swings[0], u * -k); add(this.swings[1], u * (1 + k)); } else { add(this.swings[1], u * (1 - k)); add(this.swings[2], u * k); }
    }
    // Mola em cada junta: o corpo passa um pouco do ponto e volta, em vez de travar na pose.
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let n = 0; n < steps; n++) for (let i = 0; i < this.goal.length; i++) {
      this.speed[i] += ((this.goal[i] - this.value[i]) * 300 - this.speed[i] * 25) * h; this.value[i] += this.speed[i] * h;
    }

    // ---- Ciclos por cima das poses ---------------------------------------
    const j = (name: Joint, ix: 0 | 1 | 2, v: number) => { this.cycle[JOINTS.indexOf(name) * 3 + ix] += v; };
    this.cycle.fill(0);
    const run = this.weights.run / total, climb = this.weights.climb / total, fall = (this.weights.fall + this.weights.lift + this.weights.dive * 0.4) / total, idle = this.weights.idle / total;
    const moving = p.mode === 'parede' ? Math.hypot(hs, vel.y) : hs, stride = BIG * (state === 'climb' ? 1.5 : lerp(2.2, 4.6, clamp(moving / 24, 0, 1)));
    this.phase += (moving / stride) * Math.PI * dt;
    const sn = Math.sin(this.phase), cs = Math.cos(this.phase), k = lerp(0.45, 1, clamp(moving / 12, 0, 1)) * run;
    const frog = this.kind === 'sapo';
    this.quad = damp(this.quad, this.kind === 'rato' && state === 'run' && moving > 8 && !armed ? 1 : 0, 10, dt);
    if (frog) {
      // O sapo não corre: vai aos saltinhos, com as duas pernas juntas.
      const push = Math.max(0, sn);
      for (const S of ['L', 'R'] as const) { j(`th${S}`, 0, (push * 1.25 - 0.35) * k); j(`sh${S}`, 0, (0.45 - push * 1.2) * k); j(`ft${S}`, 0, push * 0.7 * k); j(`ua${S}`, 0, sn * 0.7 * k); }
      j('hips', 0, push * 0.2 * k);
    } else {
      j('thL', 0, -sn * 0.95 * k); j('thR', 0, sn * 0.95 * k);
      j('shL', 0, Math.max(0, cs) * 1.35 * k - 0.3 * k); j('shR', 0, Math.max(0, -cs) * 1.35 * k - 0.3 * k);
      j('ftL', 0, sn * 0.35 * k); j('ftR', 0, -sn * 0.35 * k);
      j('uaL', 0, sn * 0.95 * k); j('uaR', 0, -sn * 0.95 * k);
      j('chest', 1, -sn * 0.22 * k); j('hips', 1, sn * 0.14 * k); j('hips', 2, cs * 0.05 * k);
    }
    if (this.quad > 0.01) {
      const u = this.quad; j('spine', 0, Math.sin(this.phase * 2) * 0.16 * u);
      for (const S of ['L', 'R'] as const) { j(`th${S}`, 0, -1.15 * u); j(`ua${S}`, 0, -1.5 * u); j(`fa${S}`, 0, 0.95 * u); }
    }
    this.bob = frog ? Math.max(0, Math.sin(this.phase - 0.5)) * 0.3 * k : Math.abs(cs) * 0.075 * k;
    const go = climb * clamp(moving / 5, 0, 1);
    j('uaL', 0, sn * 0.5 * go); j('uaR', 0, -sn * 0.5 * go); j('faL', 0, -sn * 0.45 * go); j('faR', 0, sn * 0.45 * go);
    j('thL', 0, -sn * 0.42 * go); j('thR', 0, sn * 0.42 * go); j('shL', 0, sn * 0.4 * go); j('shR', 0, -sn * 0.4 * go); j('spine', 2, sn * 0.14 * go);
    const t = this.time, flap = fall * clamp(speed / 30, 0.2, 1);
    j('uaL', 2, Math.sin(t * 13) * 0.11 * flap); j('uaR', 2, Math.sin(t * 13 + 1.7) * 0.11 * flap); j('shL', 0, Math.sin(t * 9) * 0.16 * flap); j('shR', 0, Math.sin(t * 9 + 2) * 0.16 * flap);
    j('spine', 0, Math.sin(t * 2.1) * 0.025 * idle); j('uaL', 2, Math.sin(t * 2.1) * 0.03 * idle); j('uaR', 2, -Math.sin(t * 2.1) * 0.03 * idle); j('neck', 2, Math.sin(t * 0.9) * 0.04 * idle);
    if (trilho) {
      // Tremor do trilho no corpo todo, e os braços se equilibrando.
      const tr = Math.sin(t * 46) * 0.02, b1 = Math.sin(t * (this.kind === 'rato' ? 15 : 6.5)), amp = this.kind === 'rato' ? 0.5 : this.kind === 'gato' ? 0.16 : 0.05; j('spine', 0, tr); j('shL', 0, tr * 1.6); j('shR', 0, -tr * 1.6); j('uaL', 2, b1 * amp); j('uaR', 2, b1 * amp); if (this.kind === 'rato') { j('uaL', 0, Math.cos(t * 15) * 0.4); j('uaR', 0, Math.cos(t * 15 + 2) * 0.4); j('spine', 2, b1 * 0.1); }
    }
    for (let i = 0; i < JOINTS.length; i++) bones[JOINTS[i]].rotation.set(this.value[i * 3] + this.cycle[i * 3], this.value[i * 3 + 1] + this.cycle[i * 3 + 1], this.value[i * 3 + 2] + this.cycle[i * 3 + 2]);

    // Movimento capturado por cima: parado, andando e correndo. Sapo salta e agacha do jeito dele.
    if (!frog) {
      const go = run * (1 - this.quad), all = go + idle, fast = clamp((moving - 5) / 6, 0, 1);
      if (all > 0.002) for (let i = 0; i < CLIP_BONES.length; i++) {
        const turn = this.phase / (Math.PI * 2 * 2); sample('walk', i, turn, qa); if (fast > 0) qa.slerp(sample('run', i, turn, q2), fast);
        if (idle > 0.002) qa.slerp(sample('idle', i, this.time / CLIPS.idle.seconds, q2), idle / all);
        bones[CLIP_BONES[i]].quaternion.slerp(qa, Math.min(1, all));
      }
    }

    // ---- Orientação do corpo inteiro -------------------------------------
    const flatAim = a.set(f.aim.x, 0, f.aim.z).normalize();
    if (hs > 2) b.set(vel.x / hs, 0, vel.z / hs); else b.copy(armed ? flatAim : this.face);
    if (armed && p.mode !== 'parede' && !p.sliding) b.lerp(flatAim, p.mode === 'chao' ? 0.75 : 0.5);
    if (b.lengthSq() < 0.05) b.copy(flatAim);
    b.normalize();
    // Vira o rosto pelo lado mais curto, sem passar por dentro do corpo.
    const yaw = Math.atan2(this.face.x, this.face.z), want = Math.atan2(b.x, b.z), turn = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
    // No alto da volta a velocidade aponta para trás, mas o bicho não se vira: quem gira é o corpo inteiro.
    const ny = yaw + turn * (1 - Math.exp(-(p.mode === 'chao' ? 16 : 10) * (1 - this.over) ** 2 * dt));
    this.face.set(Math.sin(ny), 0, Math.cos(ny));
    // Aceleração inclina o corpo para dentro da curva.
    if (dt > 0) { c.copy(vel).sub(this.lastVel).divideScalar(Math.max(dt, 1e-3)).setY(0).clampLength(0, 90); this.lean.lerp(c, 1 - Math.exp(-7 * dt)); } this.lastVel.copy(vel);
    const up = d.copy(UP).addScaledVector(this.lean, p.mode === 'chao' ? 0.0055 : 0.009), fwd = b.copy(this.face);
    let follow = 12;
    this.offGoal.set(0, 0, 0);
    if (p.mode === 'teia' && p.web) {
      c.copy(p.web.point).sub(f.pos).normalize();
      // A cabeça aponta para o ponto preso, e o cachorro vai mais esticado. O rato fica de ponta-cabeça, preso pelo rabo.
      const down = this.kind === 'rato', stretch = lerp(this.kind === 'cachorro' ? 0.92 : 0.8, 1, this.over);
      if (down) up.copy(c).negate(); else up.lerp(c, stretch).normalize();
      x.crossVectors(UP, this.face); if (down) x.negate();
      fwd.crossVectors(x, up); if (fwd.lengthSq() < 0.01) fwd.copy(this.face); else fwd.normalize();
      // Na volta completa o peito segue o giro, como um avião num looping.
      if (this.over > 0.01 && speed > 1) { y.copy(vel).addScaledVector(up, -vel.dot(up)).divideScalar(speed); if (y.lengthSq() > 0.05) fwd.lerp(y.normalize(), this.over); }
      follow = lerp(this.kind === 'gato' ? 10 : down ? 13 : 12, 20, this.over);
    } else if (p.mode === 'parede') {
      if (p.sliding && speed > 2) { up.copy(p.normal).addScaledVector(UP, 0.25); fwd.copy(vel); this.offGoal.copy(p.normal).multiplyScalar(0.12); }
      else if (wallRun) { up.copy(UP).multiplyScalar(0.55).addScaledVector(p.normal, 0.8); fwd.set(vel.x, vel.y * 0.5, vel.z); this.offGoal.copy(p.normal).multiplyScalar(0.28); }
      else { up.set(0, 1, 0); if (Math.hypot(hs, vel.y) > 3) up.addScaledVector(vel, 0.04).setY(Math.abs(up.y)); fwd.copy(p.normal).negate(); this.offGoal.copy(p.normal).multiplyScalar(-0.02); }
      follow = 15;
    } else if (p.diving && speed > 4) {
      // De cabeça: o lado do corpo fica fixo e ele gira para baixo.
      c.copy(vel).divideScalar(speed); x.crossVectors(UP, this.face); fwd.crossVectors(x, c); up.copy(c); follow = 8;
    } else if (p.mode === 'ar') {
      const tip = clamp(-vel.y / 60, -0.25, 0.55) + clamp(hs / 90, 0, 0.45); up.addScaledVector(this.face, tip); follow = 7;
    }
    if (dashing) {
      // Esticado na direção do dash, de barriga para baixo, ou de pé e rolando para a frente.
      if (DASH[this.kind].deitado) { up.copy(this.dashDir).addScaledVector(UP, 0.3); fwd.set(0, -1, 0); } else { up.copy(UP); fwd.copy(this.dashDir); } follow = 32;
    }
    if (trilho) {
      // De lado para o rumo, com o peito para onde a mira está, e deitado para dentro da curva.
      const g = NO_TRILHO[this.kind], vira = this.face.z * f.aim.x - this.face.x * f.aim.z; if (Math.abs(vira) > 0.25) this.ladoT = damp(this.ladoT, Math.sign(vira), 9, dt); up.copy(UP).addScaledVector(this.lean, g.cai); fwd.copy(this.face).applyAxisAngle(UP, g.lado * this.ladoT); follow = 16;
    }
    if (this.quad > 0.01) {
      // Tronco deitado, correndo de quatro.
      x.copy(up).normalize(); y.copy(fwd).normalize(); fwd.copy(y).addScaledVector(x, -this.quad); up.copy(x).multiplyScalar(1 - this.quad * 0.72).addScaledVector(y, this.quad * 0.9);
    }
    basis(q, up, fwd); this.rot.slerp(q, 1 - Math.exp(-follow * dt));
    const e = this.spinT < 1 ? 1 - Math.pow(1 - this.spinT, 2.2) : 1;
    q2.setFromAxisAngle(this.spinAxis, this.spinT < 1 ? this.spin * e : 0);

    const root = this.body.root;
    root.quaternion.copy(this.rot).multiply(q2);
    // Amassa no pouso, estica no pulo.
    for (let n = 0; n < steps; n++) { this.squashV += (-this.squash * 320 - this.squashV * 22) * h; this.squash += this.squashV * h; }
    const sq = clamp(this.squash, -0.28, 0.22), air = p.mode === 'chao' ? 0 : clamp((speed - 35) / 300, 0, 0.1);
    root.scale.set(1 - sq * 0.5 - air * 0.4, 1 + sq + air, 1 - sq * 0.5 - air * 0.4).multiplyScalar(SIZE[this.kind]);
    if (p.mode === 'parede') this.offGoal.addScaledVector(p.normal, (BIG - 1) * 0.45); // corpo maior fica mais longe da parede
    this.off.lerp(this.offGoal, 1 - Math.exp(-14 * dt));
    root.position.copy(f.pos).add(this.off);
    root.updateMatrixWorld(true);
    // No chão, o ponto mais baixo do corpo encosta nele, seja qual for o tamanho e a postura.
    this.low = damp(this.low, p.mode === 'chao' ? 1 : 0, 14, dt);
    if (this.low > 0.002) {
      const g = this.body.rig; let y = Infinity; const touch = (bone: BoneName, oy: number, oz: number) => { y = Math.min(y, bones[bone].localToWorld(x.set(0, oy, oz)).y); };
      for (const S of ['ftL', 'ftR'] as const) { touch(S, -g.ankle, g.foot); touch(S, -g.ankle, -g.foot * 0.3); } touch('hips', -0.12, g.back * 0.8); touch('chest', 0, g.chestBack); if (spinning) touch('neck', g.head * 0.9, 0); if (this.quad > 0.3) { touch('haL', -0.12, 0); touch('haR', -0.12, 0); }
      const need = f.pos.y - 0.95 + this.off.y - y; this.lift = p.mode === 'chao' ? damp(this.lift, need, 30, dt) : need; root.position.y += (this.lift + BIG * this.bob) * this.low; root.updateMatrixWorld(true);
    }

    // ---- Peito e cabeça procuram a mira ----------------------------------
    const aimW = this.draw * this.draw * (3 - 2 * this.draw);
    root.getWorldQuaternion(q); c.copy(f.aim).applyQuaternion(q.invert());
    const twist = clamp(Math.atan2(c.x, c.z), -1.25, 1.25);
    if (aimW > 0 && !spinning && !dashing) { bones.chest.rotation.y += twist * 0.5 * aimW; bones.spine.rotation.y += twist * 0.3 * aimW; bones.chest.updateMatrixWorld(true); bones.spine.updateWorldMatrix(false, true); }
    if (state !== 'tuck' && !dashing) {
      bones.chest.getWorldQuaternion(q); c.copy(f.aim).applyQuaternion(q.invert());
      const hy = clamp(Math.atan2(c.x, c.z), -1.2, 1.2), hx = clamp(-Math.atan2(c.y, Math.hypot(c.x, c.z)), -1.1, 0.7), back = Math.atan2(c.x, c.z);
      const w = Math.abs(back) > 2.2 && !armed ? 0 : 0.85;
      q2.setFromEuler(new THREE.Euler(hx * w, hy * w, 0, 'YXZ'));
      this.head.slerp(q2, 1 - Math.exp(-14 * dt));
      bones.neck.quaternion.slerp(this.head, 0.85);
    } else this.head.copy(bones.neck.quaternion);
    bones.neck.updateMatrixWorld(true);

    // ---- Braços ----------------------------------------------------------
    this.webW = damp(this.webW, p.web && (this.kind === 'gato' || this.kind === 'cachorro') ? 1 : 0, p.web ? 26 : 9, dt);
    if (p.web) this.webTarget.copy(p.web.point);
    if (this.webW > 0.01) {
      bones.uaL.getWorldPosition(a); b.copy(this.webTarget).sub(a).normalize();
      c.copy(a).addScaledVector(b, (this.upper + this.lower) * 0.95); d.set(1, 0, -0.6).applyQuaternion(root.quaternion);
      this.reach('uaL', 'faL', c, d, this.webW);
    }
    if (aimW > 0.01) {
      bones.uaR.getWorldPosition(a);
      b.copy(f.aimPoint).sub(a).normalize();
      this.kick = damp(this.kick, 0, 16, dt);
      c.copy(a).addScaledVector(b, (this.upper + this.lower) * (0.84 - Math.min(1.5, this.kick) * 0.22 - 0.2 * this.recW)); c.y += this.kick * 0.03 - 0.05 * BIG * this.recW;
      // Saque: a mão passa pelas costas antes de ir para a frente.
      const grab = 1 - clamp((this.draw - 0.4) / 0.6, 0, 1);
      bones.chest.localToWorld(d.set(-0.2, 0.28, -0.2)); c.lerp(d, grab * grab * (3 - 2 * grab));
      d.set(-1, -0.6, -0.2).applyQuaternion(root.quaternion);
      this.reach('uaR', 'faR', c, d, clamp(this.draw * 3, 0, 1));
      const livre = this.webW < 0.1 && this.draw > 0.6 && !spinning && !dashing;
      if (this.recarga && livre) { this.maoDaRecarga(c, b); d.set(1, -0.7, -0.1).applyQuaternion(root.quaternion); this.reach('uaL', 'faL', c, d, Math.min(1, this.recW * 1.3)); }
      // Com as duas mãos livres, a esquerda segura o cano.
      else if (p.mode !== 'teia' && p.mode !== 'parede' && livre) {
        const longo = this.held === 'fuzil'; bones.haR.getWorldPosition(c).addScaledVector(b, (longo ? 0.3 : 0.2) * BIG); if (longo) c.y += 0.03 * BIG; // no guarda-mão, à frente do pente
        d.set(1, -0.8, 0).applyQuaternion(root.quaternion);
        this.reach('uaL', 'faL', c, d, (this.draw - 0.6) * 2.2);
      }
    }
    // Rolando, o agente não larga os óculos.
    if (this.kind === 'cachorro' && this.enrola > 0.02 && !p.web) { const r = this.body.rig; bones.neck.updateWorldMatrix(true, false); bones.neck.localToWorld(c.set(0.1, r.mouth.y + r.head * 0.2, r.mouth.z * 0.8)); d.set(1, -0.5, 0.4).applyQuaternion(root.quaternion); this.reach('uaL', 'faL', c, d, this.enrola); }
    root.updateMatrixWorld(true);
    this.sinceWeb = p.web ? 0 : this.sinceWeb + dt;
    const out = this.sinceWeb < 0.2, rig = this.body.rig;
    if (frog) bones.neck.localToWorld(this.webHand.copy(rig.mouth));
    else if (this.kind === 'rato') bones.hips.localToWorld(this.webHand.set(0, -0.04, rig.back));
    else bones.haL.localToWorld(this.webHand.set(0, -0.06, this.kind === 'cachorro' ? 0.06 : 0));
    if (this.kind === 'rato') this.tail!.mesh.visible = !out; // enquanto gruda, o rabo é o próprio fio

    // ---- Arma ------------------------------------------------------------
    bones.chest.localToWorld(a.set(0.02, 0.06, rig.chestBack - 0.06)); bones.chest.getWorldQuaternion(q); q2.setFromEuler(new THREE.Euler(0.95, Math.PI / 2, 0, 'ZYX')); q.multiply(q2);
    const held = clamp((this.draw - 0.35) / 0.2, 0, 1);
    bones.haR.localToWorld(b.set(0, -0.05, 0));
    c.copy(f.aimPoint).sub(b).normalize(); basis(q2, d.copy(UP).addScaledVector(c, -c.y).lengthSq() > 0.01 ? d : UP, c);
    this.gun.position.lerpVectors(a, b, held); this.gun.quaternion.copy(q).slerp(q2, held * clamp((this.draw - 0.4) / 0.5, 0, 1));
    this.gun.rotateX(-this.kick * 0.16); this.deita(); this.gun.updateMatrixWorld(true); this.levaCarga();
    this.gun.localToWorld(this.muzzle.set(0, ...this.tip));

    // ---- Rabo e cachecol -------------------------------------------------
    bones.hips.localToWorld(a.copy(rig.tail)); bones.hips.getWorldQuaternion(q);
    const wag = Math.sin(t * (p.mode === 'chao' ? 3.2 : 7)) * 0.35;
    // Na corrente de ar, o vento vem de baixo e joga tudo para cima.
    const blow = (o: THREE.Vector3, u: number) => { o.y += this.gust * u; return o; };
    if (this.kind === 'gato') this.tail!.update(a, (i, o) => { const u = i / 10; return blow(o.set(Math.sin(u * 2.4 + t * 2) * 0.14 * u + wag * u * 0.35, u * u * 0.75 - u * 0.1, -0.1 - u * 0.72).applyQuaternion(q), u * 1.3); }, dt, 0.1);
    else if (this.kind === 'cachorro') { const w = Math.sin(t * (p.mode === 'chao' ? 11 : 15)) * 0.5; this.tail!.update(a, (i, o) => { const u = i / 5; return blow(o.set(w * u * 0.3, u * 0.3, -0.05 - u * 0.2).applyQuaternion(q), u * 0.5); }, dt, 0.1); }
    else if (this.kind === 'rato') this.tail!.update(a, (i, o) => { const u = i / 15; return blow(o.set(Math.sin(u * 5 - t * 3.4) * 0.2 * u, u * u * 0.7 - u * 0.35, -0.08 - u * 1.25).applyQuaternion(q), u * 1.6); }, dt, 0.1);
    const coat = this.kind === 'cachorro', bone = coat ? bones.hips : bones.neck; bone.getWorldQuaternion(q);
    for (const [n, s] of this.scarf.entries()) {
      if (coat) a.set(n ? -0.085 : 0.085, 0.02, rig.back + 0.01); else a.set(n ? -0.07 : 0.05, -0.02, -0.17);
      bone.localToWorld(a); const wind = clamp(speed / 25, 0, 1);
      s.update(a, (i, o) => { const u = i * (coat ? 0.085 : 0.115); if (!coat && this.enrola > 0.02) { const v = u * 8 + n * Math.PI; enr.set(Math.cos(v) * 0.24, -0.04 - u * 0.5, Math.sin(v) * 0.24).applyQuaternion(q); } return blow((coat ? o.set((n ? -0.12 : 0.12) * u, -u, -0.02 - u * (0.12 + wind * 0.5)) : o.set((n ? -0.12 : 0.1) * u, -u * (0.85 - wind * 0.8), -0.12 - u * (0.35 + wind * 0.6))).applyQuaternion(q), u * 2.2).lerp(enr, coat ? 0 : this.enrola); }, dt, coat ? wind * 0.5 : wind, t + n * 2.3, x.set(1, 0, 0).applyQuaternion(q));
    }
  }
  /** Na recarga a arma vira de lado e levanta o cano, para a mão esquerda alcançar o pente. A bomba e o ferrolho dão um tranco. */
  private deita() {
    if (this.recW < 0.005) return; const r = this.recarga, w = this.recW; let t = 0; if (r) { const m = GUNS[r.gun].cartucho ? r.dur - RECARGA.fecha + RECARGA.bomba : r.dur * RECARGA.ferrolho, q = r.t - m; if (q > 0 && q < 0.2) t = Math.sin((q / 0.2) * Math.PI); const e = r.t - r.dur * RECARGA.poe; if (!GUNS[r.gun].cartucho && e > 0 && e < 0.16) t -= 0.7 * Math.sin((e / 0.16) * Math.PI); }
    this.gun.rotateZ((this.held === 'shotgun' ? 0.75 : 0.5) * w); this.gun.rotateX(-0.28 * w + 0.12 * t);
  }
  /** Lugar da mão esquerda na recarga. `mao` entra com a mão direita e sai com o alvo, e `frente` é o rumo do cano. */
  private maoDaRecarga(mao: THREE.Vector3, frente: THREE.Vector3) {
    const r = this.recarga!, lugar = MAO[r.gun], { bones } = this.body, dir = bones.haR.getWorldPosition(new V()); basis(qa, new V(0, 1, 0).addScaledVector(frente, -frente.y), frente); qa.multiply(qb.setFromEuler(new THREE.Euler(-0.28, 0, r.gun === 'shotgun' ? 0.75 : 0.5, 'ZYX')));
    const na = (p: readonly [number, number, number], z = 0) => new V(p[0], p[1], p[2] + z).multiplyScalar(BIG).applyQuaternion(qa).add(dir), bolso = bones.hips.localToWorld(new V(0.2, 0.04, 0.12));
    const passos: [number, THREE.Vector3][] = []; let t: number; const c = GUNS[r.gun].cartucho, bomba = r.n * (c ?? 0);
    if (c && r.t < bomba) { t = (r.t % c) / c; passos.push([0, bolso], [0.12, bolso], [0.7, na(lugar.pente, -0.05)], [RECARGA.entra, na(lugar.pente, 0.04)], [1, r.t > bomba - c ? na(lugar.ferro) : bolso]); }
    else if (c) { t = r.t - bomba; passos.push([0, na(lugar.ferro)], [RECARGA.bomba, na(lugar.ferro)], [0.17, na(lugar.ferro, -0.1)], [0.27, na(lugar.ferro)], [RECARGA.fecha, na(lugar.guarda)]); }
    else { t = r.t / r.dur; passos.push([0, na(lugar.guarda)], [0.13, na(lugar.pente)], [RECARGA.tira, na(lugar.pente)], [0.35, bolso], [0.41, bolso], [0.55, na(lugar.pente)], [0.68, na(lugar.pente)], [0.79, na(lugar.ferro)], [0.87, na(lugar.ferro, -0.08)], [0.92, na(lugar.ferro)], [1, na(lugar.guarda)]); }
    for (let i = 1; i < passos.length; i++) if (t <= passos[i][0] || i === passos.length - 1) { const [a, p] = passos[i - 1], [z, q] = passos[i]; mao.lerpVectors(p, q, THREE.MathUtils.smoothstep(t, a, z)); return; }
  }
  /** Pente ou cartucho na mão esquerda. Some no bolso e volta cheio. Com a mão ocupada no fio, o pente cai e o novo sobe sozinho. */
  private levaCarga() {
    const r = this.recarga; for (const g of ['fuzil', 'smg'] as const) { const p = this.carga[g]; if (p) { p.position.set(0, 0, 0); p.visible = true; } } this.carga.shotgun!.visible = false; if (!r || r.gun !== this.held) return;
    const c = GUNS[r.gun].cartucho, o = this.carga[r.gun]!, onde = MAO[r.gun].pente; let k = 1, some = false;
    if (c) { const u = (r.t % c) / c; if (r.t >= r.n * c || u > RECARGA.entra || u < 0.14) return; }
    else { const u = r.t / r.dur; k = THREE.MathUtils.smoothstep(u, RECARGA.tira - 0.02, RECARGA.tira + 0.06) * (1 - THREE.MathUtils.smoothstep(u, RECARGA.poe - 0.07, RECARGA.poe)); some = u > 0.35 && u < 0.41; }
    const alvo = this.webW < 0.1 ? this.gun.worldToLocal(this.body.bones.haL.localToWorld(new V(0, -0.07, 0))) : new V(onde[0], onde[1] - 0.5, onde[2] - 0.05); o.visible = !some;
    if (!c) o.position.set(alvo.x - onde[0], alvo.y - onde[1], alvo.z - onde[2]).multiplyScalar(k); else o.position.set(onde[0], onde[1], onde[2]).lerp(alvo, k);
  }
  private cycle = new Float32Array(JOINTS.length * 3); private offGoal = new V(); private webTarget = new V();

  /** Cinemática inversa de dois ossos: a mão chega em `target`, com o cotovelo apontando para `pole`. */
  private reach(upper: BoneName, lower: BoneName, target: THREE.Vector3, pole: THREE.Vector3, w: number) {
    const { bones } = this.body, U = bones[upper], L = bones[lower], s = U.getWorldPosition(new V()), dir = target.clone().sub(s), len = clamp(dir.length(), Math.abs(this.upper - this.lower) + 0.05, (this.upper + this.lower) * 0.99);
    dir.normalize();
    const cos = clamp((this.upper ** 2 + len ** 2 - this.lower ** 2) / (2 * this.upper * len), -1, 1), sin = Math.sqrt(1 - cos * cos), side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = s.clone().addScaledVector(dir, cos * this.upper).addScaledVector(side, sin * this.upper), end = s.clone().addScaledVector(dir, len);
    const set = (bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3) => {
      const pq = bone.parent!.getWorldQuaternion(new Q()).invert(), cur = new V(0, -1, 0).applyQuaternion(bone.getWorldQuaternion(new Q()));
      // Gira o osso só o necessário, para não torcer o braço.
      const world = new Q().setFromUnitVectors(cur, to.clone().sub(from).normalize()).multiply(bone.getWorldQuaternion(new Q()));
      bone.quaternion.slerp(pq.multiply(world), clamp(w, 0, 1)); bone.updateMatrixWorld(true);
    };
    set(U, s, elbow); set(L, elbow, end);
  }
}

