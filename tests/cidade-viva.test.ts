import { describe, expect, it } from 'vitest';
import { nomeNoEscuro, volumeDaRua } from '../src/briga';
import { Destaques, TELAO, type Queda } from '../src/render/telao';
import { clarao, podeClarear } from '../src/render/tempestade';

const q = (dist: number, kmh: number, ouro = false): Queda => ({ by: { name: 'A', kind: 'gato' }, who: { name: 'B', kind: 'rato' }, dist, kmh, ouro });
const anda = (d: Destaques, s: number) => { for (let t = 0; t < s; t += 0.1) d.passa(0.1); };

describe('relâmpago', () => {
  it('é um clarão só: sobe uma vez e desce, sem piscar', () => {
    let viradas = 0, antes = 0, subindo = true; for (let t = 0; t < 4; t += 1 / 120) { const v = clarao(t); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (subindo && v < antes) { viradas++; subindo = false; } else if (!subindo && v > antes) { viradas++; subindo = true; } antes = v; }
    expect(viradas).toBe(1); expect(clarao(3)).toBeLessThan(0.01);
  });
  it('dois raios quase juntos dividem o mesmo clarão', () => { expect(podeClarear(0.3)).toBe(false); expect(podeClarear(1.5)).toBe(true); });
});

describe('no escuro', () => {
  it('o nome dos outros some de longe e continua de perto', () => { expect(nomeNoEscuro(1, 10)).toBe(1); expect(nomeNoEscuro(1, 40)).toBe(0); expect(nomeNoEscuro(0, 300)).toBe(1); });
  it('o barulho da rua some com a distância', () => { expect(volumeDaRua(0, 60)).toBe(1); expect(volumeDaRua(30, 60)).toBeLessThan(0.5); expect(volumeDaRua(80, 60)).toBe(0); });
});

describe('telão', () => {
  it('só mostra a derrubada depois de alguns segundos, para não contar onde alguém está', () => {
    const d = new Destaques(); d.queda(q(50, 90)); anda(d, TELAO.atraso - 0.5); expect(d.agora.tipo).toBe('espera'); anda(d, 1); expect(d.agora.tipo).toBe('queda');
  });
  it('sem derrubada nova, repete as melhores', () => {
    const d = new Destaques(), longe = q(200, 40), rapida = q(20, 180), ouro = q(60, 60, true); for (const x of [longe, rapida, ouro]) d.queda(x); anda(d, TELAO.atraso + TELAO.novidade + TELAO.quadro + 1);
    const vistos = new Map<string, Queda | undefined>(); for (let i = 0; i < 400; i++) { d.passa(0.1); vistos.set(d.agora.tipo, (d.agora as { q?: Queda }).q); }
    expect(vistos.get('longe')).toBe(longe); expect(vistos.get('rapida')).toBe(rapida); expect(vistos.get('ouro')).toBe(ouro); expect(vistos.has('queda')).toBe(false);
  });
});
