import type { Kind } from '../sim/kinds';

export interface Look {
  kind: Kind; fur: string; sock: string; belly: string; suit: string; trim: string;
  /** Cor por cima da cabeça do modelo. */
  tint?: string;
  /** Cor do fio, cabo, língua ou rabo. */
  cord: string;
  /** Partes do corpo. O que faltar usa pelo, meia ou roupa. */
  sleeve?: string; arm?: string; hand?: string; pants?: string; leg?: string; foot?: string; belt?: string;
}
/** Aumento geral dos bichos na tela, para ser mais fácil ver e acertar. A colisão com prédio não muda. */
export const BIG = 1.4;
export const SIZE: Record<Kind, number> = { gato: 1 * BIG, cachorro: 1.05 * BIG, sapo: 0.94 * BIG, rato: 0.86 * BIG };

export const catLook = (fur: string, sock: string, belly: string, suit: string, trim: string, tint?: string): Look => ({ kind: 'gato', fur, sock, belly, suit, trim, tint, cord: trim });
/** Agente secreto: terno preto, camisa branca, gravata borboleta e óculos escuros. */
export const dogLook = (fur: string, tie: string, tint?: string): Look => ({ kind: 'cachorro', fur, sock: '#222634', belly: '#f6f4ee', suit: '#2b3040', trim: tie, tint, cord: '#e6ebf2', sleeve: '#2b3040', arm: '#2b3040', hand: fur, pants: '#222634', leg: '#222634', foot: '#08090c', belt: '#08090c' });
/** Sapo de capa de chuva. */
export const frogLook = (skin: string, dark: string, belly: string, coat: string): Look => ({ kind: 'sapo', fur: skin, sock: dark, belly, suit: coat, trim: coat, cord: '#ff6f8e', sleeve: coat, arm: skin, hand: skin, leg: skin, foot: skin, belt: coat });
/** Rato de moletom com capuz. */
export const ratLook = (fur: string, hoodie: string, trim: string, pants: string, tint?: string): Look => ({ kind: 'rato', fur, sock: '#efa2ab', belly: hoodie, suit: hoodie, trim, tint, cord: '#f09aa6', sleeve: hoodie, arm: fur, pants, leg: fur });

export interface Hero { name: string; tool: string; about: string; look: Look; water: string; shot: string }
export const HEROES: Record<Kind, Hero> = {
  gato: { name: 'Gato', tool: 'Teia de lã', about: 'Balança em arco e aproveita o embalo. É o mais equilibrado.', look: catLook('#f1e2c8', '#5a4036', '#ff8a5c', '#2c7da0', '#ff5d73'), water: 'Gato odeia água!', shot: '#ffd0d6' },
  cachorro: { name: 'Cachorro', tool: 'Gancho de agente', about: 'Puxa reto até onde você mira e alcança mais longe. Perto da beirada, salta por cima do telhado.', look: dogLook('#e2974c', '#e0b13c'), water: 'Molhou o terno!', shot: '#fff0b8' },
  sapo: { name: 'Sapo', tool: 'Língua', about: 'Estica como elástico e arremessa: quanto mais longe gruda, mais forte. Pula muito alto.', look: frogLook('#6fc24c', '#4c9a3a', '#f3f0b4', '#ffc928'), water: 'Nada de mergulho agora!', shot: '#d8ffb0' },
  rato: { name: 'Rato', tool: 'Rabo', about: 'Fica pendurado de cabeça para baixo, faz curva fechada e dá a volta completa. Corre pela parede.', look: ratLook('#7d8593', '#6b3fa0', '#b6f04a', '#2b3042'), water: 'Rato molhado!', shot: '#e6ffb8' },
};

/** Elenco dos bots: todos os bichos misturados. */
export const CAST: [string, Look][] = [
  ['Paçoca', dogLook('#e8a86a', '#e5483f', '#ffd9b0')],
  ['Jiló', frogLook('#9ccc3d', '#6b9427', '#f7f3c0', '#3f7fe0')],
  ['Mingau', ratLook('#b9bfca', '#d8443f', '#ffd23f', '#27405e', '#e6ebf5')],
  ['Pipoca', catLook('#f3f0ea', '#8b8f98', '#ffffff', '#f2a93b', '#3f6fd8', '#ffffff')],
  ['Farofa', dogLook('#f6dcae', '#4aa3ff', '#fff4dc')],
  ['Cuscuz', frogLook('#3fae8c', '#2a7c64', '#e6f7d8', '#ff7a3d')],
  ['Torresmo', ratLook('#7a5b4a', '#1f8f7d', '#ff8a3d', '#3a2a22', '#c79a80')],
  ['Tapioca', catLook('#ffe9ee', '#c77f95', '#ffffff', '#e86fa4', '#5b3a8c', '#ffdbe6')],
  ['Quindim', dogLook('#b98a5e', '#b46bff', '#d9ac84')],
];
