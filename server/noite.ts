import type { ToClient } from '../src/net/protocol';
import type { City } from '../src/sim/city';
import { FIM_DO_APAGAO, GERADOR, geradores } from '../src/sim/gerador';
import { LUZ, lugarDaLuz, makeLuzes } from '../src/sim/luzes';
import { chuvaEm, ehNoite, Parados, RAIO, temTempestade, type AvisoRaio } from '../src/sim/noite';

/** Quem pode levar raio. */
export interface NoTelhado { id: number; x: number; y: number; z: number; chao: boolean; preso: boolean; vale: boolean }
/** O que a noite guarda no servidor: luzes apagadas, gerador, apagão, tempestade e raio. */
export class Noite {
  readonly luzes; readonly lugares; fase = 0; dia = 0; private agora = 0;
  /** Luzes apagadas e quando cada uma volta, no relógio da sala. */
  private apagadas = new Map<number, number>();
  /** O gerador desta noite. Com vida zero, já estourou. */
  gerador: { i: number; hp: number } | null = null; apagao: { i: number; start: number } | null = null; private noiteDe = -1; private giro: number;
  private parados = new Parados(); private ceu = 0;
  constructor(private city: City, private random: () => number, private tellAll: (m: ToClient) => void) { this.luzes = makeLuzes(city); this.lugares = geradores(city); this.giro = Math.floor(random() * this.lugares.length); }
  get noite() { return ehNoite(this.fase); }
  get tempestade() { return temTempestade(this.dia); }
  get chove() { return this.tempestade && chuvaEm(this.fase) > 0.5; }

  /** O que quem acabou de entrar precisa saber. */
  estado(): ToClient[] {
    const l: ToClient[] = []; if (this.apagadas.size) l.push({ t: 'luzes', list: [...this.apagadas].map(([id, ate]) => [id, +(ate - this.agora).toFixed(2)]) });
    if (this.gerador) l.push({ t: 'gerador', ...this.gerador }); if (this.apagao) l.push({ t: 'apagao', i: this.apagao.i, start: Math.round(this.apagao.start * 1000), by: 0 }); return l;
  }
  /** Apaga uma luz. De dia, ou se ela já estiver apagada, nada muda. */
  apaga(id: number) {
    if (!this.noite || this.apagadas.has(id) || !lugarDaLuz(this.luzes, id)) return false; this.apagadas.set(id, this.agora + LUZ.tempo); this.tellAll({ t: 'luz', id, resta: LUZ.tempo }); return true;
  }
  /** Tiro no gerador. Devolve true quando ele estoura. */
  fere(dano: number, by: number) {
    const g = this.gerador; if (!g || g.hp <= 0 || !this.noite) return false; g.hp = Math.max(0, g.hp - dano); if (g.hp > 1e-6) { this.tellAll({ t: 'gerador', i: g.i, hp: g.hp }); return false; }
    g.hp = 0; this.apagao = { i: g.i, start: this.agora }; this.tellAll({ t: 'apagao', i: g.i, start: Math.round(this.agora * 1000), by }); return true;
  }
  /** Anda no tempo. Devolve quem arrepiou, quem escapou e em quem o raio caiu. */
  passo(agora: number, fase: number, dia: number, gente: NoTelhado[], dt: number): AvisoRaio[] {
    this.agora = agora; this.fase = fase; if (dia !== this.dia) { this.dia = dia; this.tellAll({ t: 'dia', phase: fase, pulo: this.city.pulo, tempestade: this.tempestade }); }
    for (const [id, ate] of this.apagadas) if (ate <= agora) this.apagadas.delete(id);
    if (this.apagao && agora - this.apagao.start > FIM_DO_APAGAO) this.apagao = null;
    // Um gerador por noite, cada noite num telhado. De manhã ele desliga.
    if (this.noite && this.noiteDe !== dia) { this.noiteDe = dia; this.gerador = { i: (dia + this.giro) % this.lugares.length, hp: GERADOR.hp }; this.tellAll({ t: 'gerador', ...this.gerador }); }
    else if (!this.noite && this.gerador) { this.gerador = null; this.tellAll({ t: 'gerador', i: -1, hp: 0 }); }
    if (!this.chove) { this.ceu = 4; return this.parados.zera(); }
    if ((this.ceu -= dt) <= 0) { const [a, b] = RAIO.ceu, [c, d] = RAIO.trovao; this.ceu = a + (b - a) * this.random(); this.tellAll({ t: 'relampago', a: +(this.random() * Math.PI * 2).toFixed(2), atraso: +(c + (d - c) * this.random()).toFixed(2) }); }
    const avisos = this.parados.passo(gente, dt); if (avisos.some((v) => v.tipo === 'caiu')) this.ceu = Math.max(this.ceu, 4); return avisos; // dois clarões nunca vêm colados
  }
}
