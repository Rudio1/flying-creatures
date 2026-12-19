import { describe, expect, it } from 'vitest';
import { nomeNoEscuro, volumeDaRua } from '../src/briga';
import { clarao, podeClarear } from '../src/render/tempestade';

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
