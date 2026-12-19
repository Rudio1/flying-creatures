import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { acha, DURA, FILME, Gravador, momento, type Cena } from '../src/render/replay';
import { TELAO } from '../src/render/telao';
import type { Look } from '../src/render/looks';

const cena = (h: number, x: number): Cena => ({ h, pos: new Vector3(x, 50, 0), vel: new Vector3(20, 0, 0), aim: new Vector3(0, 0, -1), normal: new Vector3(), web: null, mode: 'ar', sliding: false, diving: false, trilho: null, firing: false, gun: 'fuzil', ouro: false });
const quem = (id: number) => ({ id, look: {} as Look, kind: 'gato' as const });
/** Duas pessoas voando a 20 m/s, gravadas de `de` até `ate`. */
const grava = (g: Gravador, de: number, ate: number, ids = [1, 2]) => { for (let h = de; h <= ate; h += 1 / 30) for (const id of ids) g.filma(id, cena(h, h * 20 + id)); };

describe('replay do telão', () => {
  it('separa os últimos segundos e continua gravando só quem derrubou', () => {
    const g = new Gravador(); grava(g, 0, 10); g.tiro({ h: 1, id: 1, fim: new Vector3(), ouro: false }); g.tiro({ h: 9.5, id: 1, fim: new Vector3(), ouro: true }); g.tiro({ h: 9.5, id: 7, fim: new Vector3(), ouro: false });
    const f = g.corta(10, quem(1), quem(2))!; expect(f).not.toBeNull(); expect(f.by.cenas[0].h).toBeGreaterThan(10 - FILME.antes - 0.2); expect(f.by.cenas[0].h).toBeLessThan(10 - FILME.antes + 0.1); expect(f.tiros).toHaveLength(1);
    const caiu = f.who.cenas.length; grava(g, 10.03, 14); expect(f.who.cenas).toHaveLength(caiu); const fim = f.by.cenas[f.by.cenas.length - 1].h; expect(fim).toBeGreaterThan(10 + FILME.depois - 0.1); expect(fim).toBeLessThan(10 + FILME.depois + 0.2);
  });
  it('não passa replay do que esta tela não viu', () => {
    const g = new Gravador(); grava(g, 0, 10, [1]); expect(g.corta(10, quem(1), quem(2))).toBeNull();
    const h = new Gravador(); grava(h, 0, 5); grava(h, 5, 10, [1]); expect(h.corta(10, quem(1), quem(2))).toBeNull();
  });
  it('guarda só alguns segundos de cada um', () => { const g = new Gravador(); grava(g, 0, 60); const f = g.corta(60, quem(1), quem(2))!; expect(f.by.cenas.length).toBeLessThan((FILME.antes + 1) * 30); });
  it('o tempo do telão só anda para a frente, fica lento na derrubada e cabe no quadro', () => {
    let antes = momento(0); expect(antes).toBeCloseTo(-FILME.antes); for (let t = 0.02; t <= DURA; t += 0.02) { const m = momento(t); expect(m).toBeGreaterThanOrEqual(antes); expect(m - antes).toBeLessThan(0.021); antes = m; }
    expect(momento(DURA)).toBeCloseTo(FILME.depois); expect(DURA).toBeLessThanOrEqual(TELAO.quadro + 0.1); expect(FILME.depois).toBeLessThan(TELAO.atraso); // nunca mostra o que ainda não acabou de acontecer
  });
  it('desliza entre dois instantes, e não atravessa a cidade quando alguém renasce', () => {
    const p = new Vector3(), v = new Vector3(), a = new Vector3(), l = [cena(0, 0), cena(1, 4), cena(2, 300)]; acha(l, 0.5, p, v, a); expect(p.x).toBeCloseTo(2); acha(l, 1.9, p, v, a); expect(p.x).toBe(4); expect(acha(l, -5, p, v, a)).toBeNull();
  });
});
