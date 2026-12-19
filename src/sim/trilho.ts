/** O caminho do trem: um quadrado de cantos redondos em volta do centro, pelo meio das ruas. Tudo sai de conta, e nada viaja pela rede. */
export const TRILHO = {
  /** Distância da torre até o meio do trilho, raio das curvas, altura de cima do tabuleiro, altura da viga e metade da largura. */
  longe: 102, raio: 28, y: 60, viga: 1.8, meio: 3.5,
  /** Distância do meio até cada um dos dois trilhos, e a altura deles. */
  bitola: 1.25, trilho: 0.22,
};
const RETA = (TRILHO.longe - TRILHO.raio) * 2, ARCO = (Math.PI / 2) * TRILHO.raio;
/** Um quarto da volta: uma reta e a curva depois dela. E a volta inteira. */
export const QUARTO = RETA + ARCO, VOLTA = QUARTO * 4;
/** Um ponto do caminho: lugar, para onde ele vai (`dx`, `dz`) e quanto curva (0 na reta). O lado de fora é (`dz`, `-dx`). */
export interface Ponto { x: number; z: number; dx: number; dz: number; curva: number }
export function caminho(s: number, out: Ponto): Ponto {
  s = ((s % VOLTA) + VOLTA) % VOLTA; const k = Math.min(3, Math.floor(s / QUARTO)), u = s - k * QUARTO, { longe, raio } = TRILHO, c = longe - raio; let x: number, z: number, dx = 1, dz = 0, curva = 0;
  if (u <= RETA) { x = u - c; z = -longe; } else { const t = (u - RETA) / raio; x = c + Math.sin(t) * raio; z = -c - Math.cos(t) * raio; dx = Math.cos(t); dz = Math.sin(t); curva = 1 / raio; }
  for (let i = 0; i < k; i++) { const a = x, b = dx; x = -z; z = a; dx = -dz; dz = b; }
  out.x = x; out.z = z; out.dx = dx; out.dz = dz; out.curva = curva; return out;
}
/** Ponto do caminho mais perto de (`x`, `z`): `s` é onde, e `d` quantos metros para fora (negativo é para dentro). */
export function noCaminho(x: number, z: number): { s: number; d: number } {
  const { longe, raio } = TRILHO, c = longe - raio;
  for (let k = 0; k < 4; k++) {
    if (x > c && z < -c) { const rx = x - c, rz = -c - z; return { s: k * QUARTO + RETA + Math.atan2(rx, rz) * raio, d: Math.hypot(rx, rz) - raio }; }
    if (x >= -c && x <= c && -z >= Math.abs(x)) return { s: k * QUARTO + x + c, d: -z - longe };
    const a = x; x = z; z = -a;
  }
  return { s: 0, d: -longe };
}

export const TREM = {
  /** Velocidade média em m/s e quanto ela varia: acelera na reta e segura na curva. */
  v: 25, varia: 5.5,
  vagoes: 4, /** Comprimento de um vagão e o espaço entre dois. */ comp: 13, vao: 1.2, /** Do meio do vagão até cada par de rodas. */ rodas: 4.4,
};
const K = (2 * Math.PI) / QUARTO, RITMO = Math.sqrt(TREM.v ** 2 - TREM.varia ** 2);
/** Segundos de uma volta inteira. */
export const TEMPO_DA_VOLTA = VOLTA / RITMO;
/** Onde está a frente do trem e a que velocidade, pelo relógio da sala. É a conta exata de `v + varia * cos`, rápido no meio da reta e devagar na curva. */
export function trem(t: number): { s: number; v: number } {
  const n = t / (QUARTO / RITMO), q = Math.round(n), f = (n - q) * Math.PI, a = 2 * Math.atan2(Math.sqrt(TREM.v + TREM.varia) * Math.sin(f), Math.sqrt(TREM.v - TREM.varia) * Math.cos(f));
  return { s: q * QUARTO + RETA / 2 + a / K, v: TREM.v + TREM.varia * Math.cos(a) };
}
/** Distância entre o meio de um vagão e o do seguinte. */
export const PASSO = TREM.comp + TREM.vao;

/** Deslizar no trilho com Shift. Números em m/s. */
export const DESLIZA = { min: 25, max: 45, /** Andando em cima do trilho, só entra quem já corre a isto. */ entra: 9, pulo: 13.5, /** Impulso para o lado ao pular fora com A ou D. */ lado: 9, /** Alcançou o trem por trás: a quantos metros salta, com que força, com Shift apertado, e quanto mais rápido que o trem. */ perto: 1.9, salto: 19.5, saltoShift: 27, passa: 6 };
