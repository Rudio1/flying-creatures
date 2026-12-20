import { GUN_IDS, GUNS, type GunId } from '../src/sim/combat';
import { RECARGA } from '../src/sim/recarga';

/** Quanto do tempo de recarga o servidor exige, e quantas balas perdoa por causa da internet. */
const RIGOR = 0.8, SOBRA = 3;

/**
 * Confere o pente de cada pessoa, sem precisar que o jogo avise da recarga: quem ficou tempo bastante com a arma na mão, sem atirar, pode ter recarregado.
 * As balas são contadas pelos tiros que a pose conta e pelos acertos. Vale o maior.
 */
export class Pente {
  private gasto = {} as Record<GunId, { tiro: number; acerto: number }>; private arma: GunId = 'fuzil'; private quieto = 0; private postos = 0;
  constructor() { this.enche(); }
  enche() { for (const g of GUN_IDS) this.gasto[g] = { tiro: 0, acerto: 0 }; this.quieto = this.postos = 0; }
  private atirou(gun: GunId) { if (gun === this.arma) this.quieto = this.postos = 0; }
  tiros(gun: GunId, n: number) { if (n > 0) { this.gasto[gun].tiro += n; this.atirou(gun); } }
  /** Este acerto cabe no pente? Se cabe, já conta. */
  acerto(gun: GunId) {
    const g = this.gasto[gun], p = GUNS[gun].pente; if (Math.max(g.tiro, g.acerto + 1) > p + (GUNS[gun].cartucho ? 1 : SOBRA)) return false; g.acerto++; this.atirou(gun); return true;
  }
  passo(naMao: GunId, dt: number) {
    if (naMao !== this.arma) { this.arma = naMao; this.quieto = this.postos = 0; } this.quieto += dt; const g = GUNS[naMao], u = this.gasto[naMao];
    if (!g.cartucho) { if (this.quieto >= g.recarga * RECARGA.poe * RIGOR) u.tiro = u.acerto = 0; return; }
    while (this.postos < g.pente && this.quieto >= g.every + (this.postos + 1) * g.cartucho * RIGOR) { this.postos++; u.tiro = Math.max(0, u.tiro - 1); u.acerto = Math.max(0, u.acerto - 1); }
  }
}
