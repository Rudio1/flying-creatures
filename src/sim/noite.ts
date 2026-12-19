/** Regras da noite, iguais no navegador e no servidor. A hora vem em fase do dia, de 0 a 1. */
const rampa = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Entre estas duas fases é noite: há luz para apagar, gerador ligado e raio. */
export const NOITE = { de: 0.62, ate: 0.92 };
export const ehNoite = (fase: number) => fase >= NOITE.de && fase < NOITE.ate;
/** Tempestade numa noite sim e na outra não. A primeira tem. */
export const temTempestade = (dia: number) => dia % 2 === 0;
/** Quanto o céu está fechado. Começa no fim da tarde, para servir de aviso. */
export const ceuFechado = (fase: number) => rampa(0.47, 0.6, fase) * (1 - rampa(0.91, 0.965, fase));
/** Quanto está chovendo. */
export const chuvaEm = (fase: number) => rampa(0.6, 0.66, fase) * (1 - rampa(0.885, 0.93, fase));

/** Raio em quem fica parado no telhado, e os relâmpagos no céu. */
export const RAIO = {
  /** Segundos parado até o pelo arrepiar, e do arrepio até o raio cair. Para ficar mais calmo, subir `parado` até 2. */
  parado: 1.5, arrepio: 1,
  /** Parado é não sair de um círculo deste tamanho, em metros. Andar em volta ou pular no lugar não conta como sair. */
  volta: 3.5, pulo: 7,
  /** Altura mínima do telhado. */
  alto: 10,
  /** Dano, em proporção da vida cheia, e o arremesso para cima e para o lado. */
  dano: 0.5, sobe: 24, lado: 15,
  /** Segundos entre dois relâmpagos no céu, e quanto o trovão demora. */
  ceu: [8, 15] as [number, number], trovao: [1, 2] as [number, number],
};

interface Parada { x: number; y: number; z: number; t: number; arrepiado: boolean }
export type AvisoRaio = { id: number; tipo: 'arrepia' | 'escapou' | 'caiu' };
/** Conta há quanto tempo cada um está parado no telhado. */
export class Parados {
  private lista = new Map<number, Parada>();
  /** `chao` diz se está de pé, e `preso` se está no fio ou na parede. `vale` é falso para quem acabou de nascer. */
  passo(gente: { id: number; x: number; y: number; z: number; chao: boolean; preso: boolean; vale: boolean }[], dt: number): AvisoRaio[] {
    const avisos: AvisoRaio[] = [], vistos = new Set<number>();
    for (const g of gente) {
      vistos.add(g.id); let p = this.lista.get(g.id);
      if (p && (!g.vale || g.preso || Math.hypot(g.x - p.x, g.z - p.z) > RAIO.volta || g.y < p.y - 1.5 || g.y > p.y + RAIO.pulo)) { if (p.arrepiado) avisos.push({ id: g.id, tipo: 'escapou' }); this.lista.delete(g.id); p = undefined; }
      if (!p) { if (g.vale && g.chao && g.y > RAIO.alto) this.lista.set(g.id, { x: g.x, y: g.y, z: g.z, t: 0, arrepiado: false }); continue; }
      p.t += dt; if (!p.arrepiado && p.t >= RAIO.parado) { p.arrepiado = true; avisos.push({ id: g.id, tipo: 'arrepia' }); }
      if (p.t >= RAIO.parado + RAIO.arrepio) { this.lista.delete(g.id); avisos.push({ id: g.id, tipo: 'caiu' }); }
    }
    for (const [id, p] of this.lista) if (!vistos.has(id)) { if (p.arrepiado) avisos.push({ id, tipo: 'escapou' }); this.lista.delete(id); }
    return avisos;
  }
  /** A chuva passou: ninguém mais leva raio. */
  zera(): AvisoRaio[] { const a = [...this.lista].filter(([, p]) => p.arrepiado).map(([id]): AvisoRaio => ({ id, tipo: 'escapou' })); this.lista.clear(); return a; }
}
