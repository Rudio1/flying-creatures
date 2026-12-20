import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Gunner } from '../server/gunner';
import { Room } from '../server/room';
import { eventCode, eventFrom, HUMAN_HP, packPose, type Pose } from '../src/net/protocol';
import { damageAt, GUN_IDS, GUNS, type GunId } from '../src/sim/combat';
import { OURO } from '../src/sim/ouro';
import { Municao, Recarga, type Marca } from '../src/sim/recarga';

const DT = 1 / 120;
/** Roda a recarga até o fim e devolve quanto levou e os barulhos. */
const ate = (m: Municao, fim: () => boolean) => { const marcas: Marca[] = []; let t = 0; while (!fim() && t < 10) { marcas.push(...m.anda(DT)); t += DT; } return { t, marcas }; };

describe('recarga', () => {
  it('no pente, os barulhos vêm em ordem, as balas entram no encaixe e o tiro só sai no fim', () => {
    for (const gun of ['fuzil', 'smg'] as const) {
      const m = new Municao(); for (let i = 0; i < GUNS[gun].pente; i++) { expect(m.pode(gun)).toBe(true); m.gasta(gun); } expect(m.pode(gun)).toBe(false); expect(m.comeca(gun)).not.toBeNull(); expect(m.comeca(gun)).toBeNull();
      const a = ate(m, () => m.pente[gun] > 0); expect(m.pente[gun]).toBe(GUNS[gun].pente); expect(m.pode(gun)).toBe(false); expect(m.interrompe()).toBe(false); const b = ate(m, () => !m.recarga); expect(a.t + b.t).toBeCloseTo(GUNS[gun].recarga, 1); expect([...a.marcas, ...b.marcas]).toEqual(['tira', 'poe', 'ferrolho']); expect(m.pode(gun)).toBe(true);
    }
  });
  it('a shotgun põe um cartucho por vez, e um clique no meio atira com o que já entrou', () => {
    const m = new Municao(); for (let i = 0; i < GUNS.shotgun.pente; i++) m.gasta('shotgun'); m.comeca('shotgun'); expect(m.interrompe()).toBe(false); ate(m, () => m.pente.shotgun === 2); expect(m.interrompe()).toBe(true); expect(m.pode('shotgun')).toBe(true); expect(m.pente.shotgun).toBe(2);
    const r = m.comeca('shotgun')!; expect(r.n).toBe(GUNS.shotgun.pente - 2); const b = ate(m, () => !m.recarga); expect(b.marcas).toEqual([...Array(r.n).fill('cartucho'), 'bomba']); expect(m.pente.shotgun).toBe(GUNS.shotgun.pente); expect(new Recarga('shotgun', GUNS.shotgun.pente).dur).toBeCloseTo(GUNS.shotgun.recarga, 6);
  });
  it('cheio não recarrega, trocar de arma larga no meio, e cada arma guarda as suas balas', () => {
    const m = new Municao(); expect(m.comeca('smg')).toBeNull(); m.gasta('smg'); m.comeca('smg'); m.anda(0.3); m.para(); expect(m.pente.smg).toBe(GUNS.smg.pente - 1); expect(m.pente.fuzil).toBe(GUNS.fuzil.pente); m.enche(); expect(m.pente.smg).toBe(GUNS.smg.pente);
  });
  it('um pente derruba uma pessoa de vida cheia, e cabe a arma dourada inteira', () => { for (const g of GUN_IDS) { expect(GUNS[g].pente * GUNS[g].pellets * damageAt(g, 0)).toBeGreaterThan(HUMAN_HP); expect(GUNS[g].pente).toBeGreaterThanOrEqual(OURO.tiros[g]); } });
  it('os outros ficam sabendo', () => { const [c, v] = eventCode({ type: 'recarga', n: 4 })!; expect(eventFrom(c, v)).toEqual({ type: 'recarga', n: 4 }); });
  it('bot também para e recarrega', () => {
    const g = new Gunner(1), alvo = { pos: new Vector3(0, 50, -30), radius: 1.2 }; g.aim(5); let tiros = 0, parado = 0; for (let t = 0; t < 60; t += DT) { g.step(new Vector3(0, 50, 0), { yaw: 0, pitch: 0 }, alvo, 1, () => 0.5, DT); parado += DT; if (g.atirou) { if (tiros > 0 && tiros % GUNS.fuzil.pente === 0) expect(parado).toBeGreaterThanOrEqual(GUNS.fuzil.recarga - 0.02); tiros++; parado = 0; } } expect(tiros).toBeGreaterThan(GUNS.fuzil.pente * 2);
  });
});

describe('dano por distância', () => {
  const tempo = (gun: GunId, d: number) => (Math.ceil(HUMAN_HP / damageAt(gun, d) - 1e-6) - 1) * GUNS[gun].every;
  it('nunca sobe com a distância', () => { for (const g of GUN_IDS) for (let d = 0; d < GUNS[g].range; d++) expect(damageAt(g, d + 1)).toBeLessThanOrEqual(damageAt(g, d)); });
  it('a SMG é de perto: a 70 m um pente não derruba, e o fuzil ganha dela de longe', () => {
    expect(tempo('smg', 25)).toBeCloseTo(1.4, 1); expect(GUNS.smg.pente * damageAt('smg', 45)).toBeLessThan(HUMAN_HP); expect(GUNS.smg.pente * damageAt('smg', 70)).toBeLessThan(HUMAN_HP * 0.6); expect(tempo('fuzil', 45)).toBeLessThan(tempo('smg', 45)); expect(tempo('fuzil', 95)).toBeCloseTo(1.4, 5);
  });
});

describe('no servidor', () => {
  const sala = () => {
    const room = new Room({ bots: 0, giant: 0 }), entra = (n: string) => room.join({ send: () => {}, close: () => {} }, n, 'gato', n), a = entra('Ana'), b = entra('Beto'); let tiros = 0;
    const pose = (id: number, z: number, gun: GunId) => room.pose(id, packPose({ pos: [34, 190, z], vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun, normal: [0, 0], web: null, events: [], tiros: id === a ? tiros % 64 : 0 } satisfies Pose));
    const anda = (s: number, gun: GunId, each = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { each(); pose(a, 100, gun); pose(b, 92, gun); room.step(1 / 60); } }, vida = () => room.fighters.get(b)!.hp;
    return { room, a, b, anda, vida, enche: () => { room.fighters.get(b)!.hp = 9999; }, atira: (gun: GunId) => { tiros++; const h = vida(); room.message(a, { t: 'acerto', id: b, gun, n: 1 }); return vida() < h; } };
  };
  it('quem joga certo não perde tiro, inclusive pente após pente', () => {
    for (const gun of GUN_IDS) {
      const s = sala(), m = new Municao(); s.anda(2.2, gun); s.enche(); let frio = 0, saiu = 0, valeu = 0;
      s.anda(30, gun, () => { frio = Math.max(-1 / 60, frio - 1 / 60); if (m.pente[gun] <= 0 && !m.recarga && frio <= 0) m.comeca(gun); m.anda(1 / 60); if (m.pode(gun) && frio <= 0) { frio += GUNS[gun].every; m.gasta(gun); saiu++; if (s.atira(gun)) valeu++; } }); expect(saiu).toBeGreaterThan(GUNS[gun].pente * 3); expect(valeu).toBe(saiu);
    }
  });
  it('quem atira sem recarregar para de acertar, e volta depois do tempo da recarga', () => {
    const s = sala(); s.anda(2.2, 'smg'); s.enche(); let n = 0, k = 0; s.anda(6, 'smg', () => { if (k++ % 4 === 0 && s.atira('smg')) n++; }); expect(n).toBeGreaterThanOrEqual(GUNS.smg.pente); expect(n).toBeLessThanOrEqual(GUNS.smg.pente + 3); s.anda(GUNS.smg.recarga, 'smg'); expect(s.atira('smg')).toBe(true);
  });
  it('tempo com outra arma na mão não recarrega', () => { const s = sala(); s.anda(2.2, 'smg'); s.enche(); s.anda(6, 'smg', () => { s.atira('smg'); }); s.anda(5, 'fuzil'); expect(s.atira('smg')).toBe(false); });
});
