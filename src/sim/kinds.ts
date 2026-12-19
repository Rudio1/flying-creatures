/** Os bichos e o que muda no movimento de cada um. */
export type Kind = 'gato' | 'cachorro' | 'sapo' | 'rato';
export const KINDS: Kind[] = ['gato', 'cachorro', 'sapo', 'rato'];

export interface Kit {
  /** balanco: corda que gira. gancho: puxa reto. elastico: mola que arremessa. */
  pull: 'balanco' | 'gancho' | 'elastico';
  /** Alcance olhando para o prédio, em metros. */
  reach: number;
  /** Gruda exatamente onde a mira está, em vez de subir o ponto. */
  exact: boolean;
  /** Segundos até soltar sozinho. */
  hold: number;
  walk: number; sprint: number; jump: number; airJump: number; wallJump: number; wallUp: number; wallSide: number;
  /** Balanço: até quanto a corda encurta, o empurrão, e se pode dar a volta completa. */
  coil: number; boost: number; steer: number; loop: boolean;
  /** Tamanho do alvo para quem atira nele. */
  radius: number;
}
const CAT: Kit = { pull: 'balanco', reach: 85, exact: false, hold: 9, walk: 10.5, sprint: 15.5, jump: 12.6, airJump: 12, wallJump: 1, wallUp: 13, wallSide: 16, coil: 0.78, boost: 15, steer: 24, loop: false, radius: 1.5 };
export const KITS: Record<Kind, Kit> = {
  gato: CAT,
  cachorro: { ...CAT, pull: 'gancho', reach: 110, exact: true, sprint: 16.5, wallUp: 10, wallSide: 14 },
  sapo: { ...CAT, pull: 'elastico', reach: 70, walk: 9, sprint: 13.5, jump: 19, airJump: 15, wallJump: 1.45, wallUp: 11, wallSide: 13, boost: 12, steer: 26 },
  rato: { ...CAT, reach: 60, walk: 11.5, sprint: 18.5, jump: 12, wallUp: 19, wallSide: 23, coil: 0.5, boost: 22, steer: 30, loop: true, radius: 1.25 },
};
/** Gancho: velocidade do puxão, aceleração e tempo de voo do gancho. */
export const HOOK = { speed: 48, accel: 130, flight: 0.09, steer: 14 };
/** Língua: força da mola, quanto ela encolhe e quanto o balanço morre. */
export const TONGUE = { spring: 3.2, rest: 0.28, loss: 0.16 };
