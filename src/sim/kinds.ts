/** Os bichos. A diferença entre eles é só de aparência, som e animação: todos se movem com os mesmos números. */
export type Kind = 'gato' | 'cachorro' | 'sapo' | 'rato';
export const KINDS: Kind[] = ['gato', 'cachorro', 'sapo', 'rato'];

/** Movimento de todo bicho. Eram os números do rato, que andava bem melhor que os outros. */
export const MOVE = {
  /** Alcance olhando para o prédio, em metros. */
  reach: 60,
  /** Segundos até soltar sozinho. */
  hold: 9,
  walk: 11.5, sprint: 18.5, jump: 12, airJump: 12, wallUp: 19, wallSide: 23,
  /** Balanço: até quanto a corda encurta, e a força do embalo para a frente e nas curvas. */
  coil: 0.5, boost: 22, steer: 30,
  /** Tamanho do alvo para quem atira nele. Igual para todos, para ninguém ser mais fácil de acertar. */
  radius: 2.1,
};
