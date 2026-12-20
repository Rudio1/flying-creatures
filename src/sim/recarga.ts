import { GUN_IDS, GUNS, type GunId } from './combat';

/**
 * Pente e recarga. O jogo conta as balas na hora, e o servidor confere por fora, em `server/pente.ts`.
 * Fuzil e SMG trocam o pente inteiro. A shotgun põe um cartucho por vez, e dá para atirar no meio.
 */
export const RECARGA = {
  /** Momento de cada barulho no pente, de 0 a 1 do tempo da recarga. As balas contam no encaixe, e o tiro só sai no fim. */
  tira: 0.16, poe: 0.6, ferrolho: 0.83,
  /** Momento, dentro do tempo de um cartucho, em que ele entra. E segundos depois do último até puxar o ferrolho (a marca `bomba`), e até o fim. */
  entra: 0.9, bomba: 0.08, fecha: 0.35,
};
/** O que aconteceu na recarga: é um barulho, e em `poe` e `cartucho` também entram as balas. */
export type Marca = 'tira' | 'poe' | 'ferrolho' | 'cartucho' | 'bomba';

/** Uma recarga em andamento. Serve para contar as balas, para o som e para a animação, de quem joga e dos outros. */
export class Recarga {
  t = 0; readonly dur: number; private marcas: { t: number; m: Marca }[];
  /** `n` é quantos cartuchos faltam. No pente, não importa. */
  constructor(readonly gun: GunId, readonly n = 1) {
    const g = GUNS[gun], c = g.cartucho;
    if (c) { this.dur = n * c + RECARGA.fecha; this.marcas = [...Array.from({ length: n }, (_, i) => ({ t: (i + RECARGA.entra) * c, m: 'cartucho' as const })), { t: n * c + RECARGA.bomba, m: 'bomba' }]; }
    else { this.dur = g.recarga; this.marcas = (['tira', 'poe', 'ferrolho'] as const).map((m) => ({ t: RECARGA[m] * g.recarga, m })); }
  }
  get fim() { return this.t >= this.dur - 1e-6; }
  /** Anda no tempo e devolve o que aconteceu. */
  passo(dt: number): Marca[] { this.t += dt; const out: Marca[] = []; while (this.marcas.length && this.marcas[0].t <= this.t) out.push(this.marcas.shift()!.m); return out; }
}

/** Balas de cada arma. Trocar de arma larga a recarga no meio, e cada arma guarda as suas. */
export class Municao {
  readonly pente = {} as Record<GunId, number>; recarga: Recarga | null = null; private encaixou = false;
  constructor() { this.enche(); }
  /** Nasceu: tudo cheio. */
  enche() { for (const g of GUN_IDS) this.pente[g] = GUNS[g].pente; this.para(); }
  /** Dá para atirar agora? */
  pode(gun: GunId) { return !this.recarga && this.pente[gun] > 0; }
  gasta(gun: GunId) { this.pente[gun] = Math.max(0, this.pente[gun] - 1); }
  comeca(gun: GunId) { const falta = GUNS[gun].pente - this.pente[gun]; if (this.recarga || falta <= 0) return null; this.encaixou = false; return (this.recarga = new Recarga(gun, falta)); }
  para() { this.recarga = null; }
  /** Clicou no meio da recarga: com bala sobrando, larga tudo e atira. Depois do pente encaixado, espera o ferrolho. */
  interrompe() { if (!this.recarga || this.encaixou || this.pente[this.recarga.gun] <= 0) return false; this.para(); return true; }
  anda(dt: number): Marca[] {
    const r = this.recarga; if (!r) return []; const out = r.passo(dt), cheio = GUNS[r.gun].pente;
    for (const m of out) { if (m === 'poe') { this.pente[r.gun] = cheio; this.encaixou = true; } else if (m === 'cartucho') this.pente[r.gun] = Math.min(cheio, this.pente[r.gun] + 1); }
    if (r.fim) this.para(); return out;
  }
}
