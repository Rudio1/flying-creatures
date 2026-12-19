import { Vector3 } from 'three';
import { HUMAN_HP } from './net/protocol';
import { raycast, type City } from './sim/city';
import { damageAt, GUNS, type GunId } from './sim/combat';
import { MOVE } from './sim/kinds';
import { T } from './sim/player';

/** Regras de "sentir a briga": quando cada aviso aparece ou toca. Só conta, sem tela nem som, para dar para testar. */
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ---- Direção -----------------------------------------------------------------
/** Ângulo na tela de quem está em (dx, dz), em radianos: 0 é na frente, positivo é à direita, e meia volta é atrás. */
export const rumo = (yaw: number, dx: number, dz: number) => Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw));
/** Ouvido de onde vem o som, de -1 (esquerda) a 1 (direita). Muito perto, em cima ou embaixo, fica no meio. */
export const ladoDe = (yaw: number, dx: number, dy: number, dz: number) => (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, Math.hypot(dx, dy, dz));
/** Setinha do arco: 1 para tiro bem de cima, -1 para bem de baixo, 0 no resto. */
export const altura = (dx: number, dy: number, dz: number) => { const e = Math.atan2(dy, Math.hypot(dx, dz)); return e > 0.6 ? 1 : e < -0.6 ? -1 : 0; };

// ---- De onde veio o tiro -------------------------------------------------------
export const ARCO = { tempo: 1.2, max: 3 };
export interface Arco { by: number; onde: Vector3; t: number; dano: number; /** O tiro era dourado. */ ouro: boolean }
/** Um arco por atirador. Outro tiro da mesma pessoa renova o dela, e o quarto atirador ocupa o lugar do mais velho. */
export class Arcos {
  readonly lista: Arco[] = [];
  leva(by: number, onde: Vector3, dano: number, ouro = false) {
    const a = this.lista.find((o) => o.by === by); if (a) { a.onde.copy(onde); a.dano = dano; a.ouro = ouro; a.t = ARCO.tempo; return; }
    if (this.lista.length >= ARCO.max) this.lista.splice(this.lista.reduce((m, o, i, l) => (o.t < l[m].t ? i : m), 0), 1);
    this.lista.push({ by, onde: onde.clone(), t: ARCO.tempo, dano, ouro });
  }
  passa(dt: number) { for (let i = this.lista.length - 1; i >= 0; i--) if ((this.lista[i].t -= dt) <= 0) this.lista.splice(i, 1); }
}

// ---- Acerto que sobe de tom ------------------------------------------------------
/** Topo da subida, em degraus: chega nele quem tirou a vida cheia de uma pessoa. */
export const TOPO = 30;
/** Escala de cinco notas, com uma nota de passagem entre elas. O fuzil pisa só nas cinco. Arma de dano menor usa as de passagem, para nunca repetir. */
const ESCALA = [0, 1, 2, 3, 4, 6, 7, 8, 9, 11];
/** Começa um pouco abaixo do tom da gravação, para o topo não ficar fino demais. */
export const semitons = (degrau: number) => Math.floor(degrau / ESCALA.length) * 12 + ESCALA[degrau % ESCALA.length] - 5;
/** Quanto tempo sem acertar zera a subida. Na arma lenta, precisa caber o intervalo entre dois tiros. */
export const folga = (gun: GunId) => Math.max(0.4, GUNS[gun].every * 1.5);
export class Subida {
  private alvo: unknown = null; private soma = 0; private ate = -1;
  /** Degrau deste acerto, de 0 a `TOPO`. Sobe pelo dano, e não pela bala. Quem sobe de dois em dois, ou quase, fica nas notas principais. */
  acertou(alvo: unknown, dano: number, agora: number, gun: GunId) {
    if (alvo !== this.alvo || agora > this.ate) this.soma = 0;
    this.alvo = alvo; this.ate = agora + folga(gun); this.soma += dano; const x = (this.soma / HUMAN_HP) * TOPO + 1e-6; if (x >= TOPO) return TOPO; return Math.min(TOPO - 1, (dano / HUMAN_HP) * TOPO > 1.9 ? 2 * Math.round(x / 2) : Math.floor(x));
  }
  zera() { this.alvo = null; this.soma = 0; }
}

// ---- Bala raspando ------------------------------------------------------------------
export const RASPA = { perto: 3, /** Segundos entre dois avisos do mesmo atirador. */ pausa: 0.35 };
/** Por onde a bala passou perto do corpo: devolve o desvio dela, ou null se passou longe, parou antes ou ainda nem chegou. */
export function raspou(de: Vector3, ate: Vector3, corpo: Vector3, out = new Vector3()): Vector3 | null {
  const dx = ate.x - de.x, dy = ate.y - de.y, dz = ate.z - de.z, l2 = dx * dx + dy * dy + dz * dz; if (l2 < 1e-6) return null;
  const k = ((corpo.x - de.x) * dx + (corpo.y - de.y) * dy + (corpo.z - de.z) * dz) / l2; if (k <= 0 || k >= 1) return null;
  out.set(de.x + dx * k - corpo.x, de.y + dy * k - corpo.y, de.z + dz * k - corpo.z); return out.length() < RASPA.perto ? out : null;
}
export type Borda = 'esq' | 'dir' | 'cima' | 'baixo';
/** Borda da tela do lado em que a bala passou. */
export const borda = (x: number, y: number): Borda => (Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'esq' : 'dir') : y > 0 ? 'cima' : 'baixo');

// ---- Passou voando --------------------------------------------------------------------
export const PASSA = {
  /** Distância do ponto mais perto, em metros, e diferença de velocidade, em m/s. */
  perto: 12, rapido: 15,
  /** Segundos antes do ponto mais perto em que o som começa, para o mais forte cair bem na passagem. */
  antes: 0.35,
  /** Só toca de novo depois de a pessoa se afastar isto, e nunca antes desta pausa. */
  longe: 17, pausa: 0.8,
};
export interface Cruzou { /** Distância no ponto mais perto. */ perto: number; rapidez: number; /** Segundos até lá. */ em: number }
/** Vigia uma pessoa e avisa uma vez por passagem. Posição e velocidade são dela em relação a mim. */
export class Passagem {
  private solto = true; private espera = 0;
  passo(pos: Vector3, vel: Vector3, dt: number): Cruzou | null {
    this.espera = Math.max(0, this.espera - dt); const d = pos.length();
    if (!this.solto) { if (d > PASSA.longe && this.espera <= 0) this.solto = true; return null; }
    const v = vel.length(); if (v < PASSA.rapido || d > PASSA.perto + v * PASSA.antes) return null;
    const em = -pos.dot(vel) / (v * v); if (em < 0 || em > PASSA.antes) return null;
    const perto = Math.hypot(pos.x + vel.x * em, pos.y + vel.y * em, pos.z + vel.z * em); if (perto > PASSA.perto) return null;
    this.solto = false; this.espera = PASSA.pausa; return { perto, rapidez: v, em };
  }
}
/** Volume da passagem, de 0 a 1: mais perto e mais rápido, mais alto. */
export const forcaDaPassagem = (c: Cruzou) => lerp(1, 0.45, c.perto / PASSA.perto) * lerp(0.6, 1, clamp((c.rapidez - PASSA.rapido) / 40, 0, 1));

// ---- Vida ------------------------------------------------------------------------------
/** Vida como aparece na tela, de 0 a 100. Arredonda para cima: quem está vivo nunca vê zero. */
export const vidaNaTela = (hp: number, max = HUMAN_HP) => (hp <= 0 ? 0 : clamp(Math.ceil((hp / max) * 100 - 1e-6), 1, 100));
/** Pouca vida: 30 ou menos. Aqui começam o rastro, o coração e o som abafado. Recebe a vida em proporção, de 0 a 1. */
export const fraco = (vida: number) => vida > 0 && vida <= 0.3 + 1e-6;
/** Segundos entre uma batida do coração e a outra: menos vida, mais depressa. */
export const pulso = (vida: number) => lerp(0.85, 1.35, clamp(vida / 0.3, 0, 1));

// ---- Mira que avisa -----------------------------------------------------------------------
/** Um tiro desta arma, com todas as balas no alvo, derruba quem tem esta vida? A conta é a mesma do dano. */
export const derrubaCheio = (gun: GunId, dist: number, vida: number, ouro = false) => dist <= GUNS[gun].range && GUNS[gun].pellets * damageAt(gun, dist, ouro) >= vida - 1e-6;
/** Todas as balas cabem no alvo? `fora` é quanto a mira está longe do meio dele, em metros. */
export const pegaCheio = (gun: GunId, dist: number, fora: number, raio = MOVE.radius) => fora + dist * GUNS[gun].spread * 0.92 <= raio;

// ---- Barulho da briga ----------------------------------------------------------------------
export const BRIGA = { perto: 90, longe: 300, max: 3 };
/** Volume do tiro dos outros. De perto é o de sempre, e de longe vai sumindo devagar em vez de acabar. */
export const volumeDoTiro = (d: number) => (d >= BRIGA.longe ? 0 : d >= BRIGA.perto ? lerp(0.17, 0.045, (d - BRIGA.perto) / (BRIGA.longe - BRIGA.perto)) : Math.max(0.17, 0.5 * (1 - d / BRIGA.perto)));
/** Corte do agudo do tiro de longe, em Hz. Zero não corta. */
export const corteDoTiro = (d: number) => (d < BRIGA.perto ? 0 : 7000 * Math.pow(0.1, clamp((d - BRIGA.perto) / (BRIGA.longe - BRIGA.perto), 0, 1)));
/** Quem se ouve de longe: os mais perto, e briga com gente passa na frente de briga só de bots. */
export const escolheBriga = (todos: { id: number; d: number; gente: boolean }[]) =>
  todos.filter((o) => o.d >= BRIGA.perto && o.d < BRIGA.longe).sort((a, b) => Number(b.gente) - Number(a.gente) || a.d - b.d).slice(0, BRIGA.max).map((o) => o.id);

// ---- Eco nos vãos ----------------------------------------------------------------------------
/** Largura máxima de um vão, em metros. A rua tem 22 e fica de fora. */
export const VAO = 9;
/** Está num vão: parede perto dos dois lados. Acima do topo dos prédios não há parede para achar. */
export function emVao(city: City, { x, y, z }: Vector3) {
  for (const [dx, dz] of [[1, 0], [0, 1]]) { const a = raycast(city, x, y, z, dx, 0, dz, VAO); if (!a) continue; const b = raycast(city, x, y, z, -dx, 0, -dz, VAO); if (b && a.t + b.t <= VAO) return true; }
  return false;
}

// ---- Fio que canta ------------------------------------------------------------------------------
export const CANTO = { /** Segundos segurando o fio até começar. */ espera: 2, entra: 1.5, /** Últimos segundos, com o som mais tenso. */ fim: 1.5 };
/** Som do fio esticado: volume, altura da nota e tensão, de 0 a 1. `t` é há quanto tempo o fio está preso. */
export function canto(t: number, rapidez: number) {
  const tensao = clamp((t - (MOVE.hold - CANTO.fim)) / CANTO.fim, 0, 1);
  return { volume: clamp((t - CANTO.espera) / CANTO.entra, 0, 1), tom: 0.8 + 0.5 * clamp(rapidez / T.top, 0, 1) + 0.35 * tensao, tensao };
}

// ---- No escuro -----------------------------------------------------------------------
/** Nome e vida dos outros em rua apagada: continuam até `perto` metros e somem de vez em `longe`. */
export const ESCURO = { perto: 18, longe: 30 };
/** Quanto do nome aparece, de 0 a 1. Com `breu` zero, sempre inteiro. */
export const nomeNoEscuro = (breu: number, dist: number) => 1 - clamp((breu - 0.3) / 0.4, 0, 1) * clamp((dist - ESCURO.perto) / (ESCURO.longe - ESCURO.perto), 0, 1);
/** Volume de uma coisa da rua quebrando a `dist` metros. */
export const volumeDaRua = (dist: number, alcance: number) => { const k = 1 - dist / alcance; return k > 0 ? k * k : 0; };
