import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { packPose, unpackSnapshot, type Pose, type ToClient } from '../src/net/protocol';
import { Room } from '../server/room';
import { calcada, parque } from '../src/render/calcada';
import { Massa } from '../src/render/massa';
import { makeCity, raycast } from '../src/sim/city';
import { damageAt, GUNS } from '../src/sim/combat';
import { FIM_DO_APAGAO, GERADOR, geradores, ondaDoApagao } from '../src/sim/gerador';
import { cantosLivres, LUZ, lugarDaLuz, luzNoTiro, makeLuzes, posteEm, quadraEm } from '../src/sim/luzes';
import { ceuFechado, chuvaEm, ehNoite, NOITE, Parados, RAIO, temTempestade } from '../src/sim/noite';

const city = makeCity(), luzes = makeLuzes(city), PASSO = 1 / 60;
const pose = (p: [number, number, number], more: Partial<Pose> = {}): Pose => ({ pos: p, vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'chao', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [], ...more });
/** Sala sem bots, com o dia começando em `fase`. */
function sala(fase: number, opts: ConstructorParameters<typeof Room>[0] = {}) {
  const room = new Room({ bots: 0, giant: 0, day: 10, seed: 5, dev: true, ...opts }); (room as unknown as { pulo: number }).pulo = fase * 600;
  const entra = (nome: string) => { const got: ToClient[] = [], id = room.join({ send: (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); else unpackSnapshot(d); }, close() {} }, nome, 'gato', nome); return { id, got, f: () => room.fighters.get(id)!, em: (p: [number, number, number], more?: Partial<Pose>) => room.pose(id, packPose(pose(p, more))), de: <T extends ToClient['t']>(t: T) => got.filter((m): m is Extract<ToClient, { t: T }> => m.t === t) }; };
  return { room, entra, anda(s: number, cada?: () => void) { for (let t = 0; t < s; t += PASSO) { cada?.(); room.step(PASSO); } } };
}
/** Um telhado alto, para ficar parado. */
const telhado = geradores(city)[0], alto = (dx = 0): [number, number, number] => [telhado.x + dx, telhado.y + 0.95, telhado.z];

describe('luzes da rua', () => {
  it('os postes das regras são os mesmos que aparecem desenhados', () => {
    const vistos: string[] = [], nome = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`, r = () => 0.5;
    for (const b of city.blocks) { const poe = (p: string, x: number, z: number) => { if (p === 'poste') vistos.push(nome(b.x + x, b.z + z)); }, m = new Massa(); if (city.parks.some((p) => p.x === b.x && p.z === b.z)) parque(m, m, 1, r, poe); else calcada(m, m, cantosLivres(city, b), 0, r, poe); }
    expect(vistos.sort()).toEqual(luzes.postes.map((p) => nome(p.x, p.z)).sort()); expect(new Set(vistos).size).toBe(vistos.length);
  }, 30000);
  it('o número da esquina sai de conta, como na placa de vídeo', () => {
    luzes.postes.slice(0, city.blocks.length * 4).forEach((p, id) => { const q = quadraEm(p.x, p.z), b = city.blocks[q]; expect(q * 4 + (p.x > b.x ? 1 : 0) + (p.z > b.z ? 2 : 0)).toBe(id); }); expect(luzes.total).toBeLessThan(64 * 32);
  });
  it('tiro na coluna, na lâmpada e no letreiro pega. Tiro ao lado, por cima ou atrás da parede, não', () => {
    const p = luzes.postes[0], d = new Vector3(0, 0, -1), de = (y: number, dx = 0) => ({ x: p.x + dx, y, z: p.z + 20 }); expect(luzNoTiro(luzes, de(2), d, 100)).toEqual({ id: 0, t: expect.closeTo(20, 0) }); expect(luzNoTiro(luzes, de(5, 0.7), d, 100)?.id).toBe(0);
    expect(luzNoTiro(luzes, de(2, 0.7), d, 60)?.id).not.toBe(0); expect(luzNoTiro(luzes, de(9), d, 60)).toBeNull(); expect(luzNoTiro(luzes, de(2), d, 15)).toBeNull();
    const a = city.awnings[7], o = new Vector3(a.x + a.nx * 8 + a.nz, 4.3, a.z + a.nz * 8 + a.nx), dir = new Vector3(-a.nx, 0, -a.nz), w = raycast(city, o.x, o.y, o.z, dir.x, 0, dir.z, 50)!; expect(luzNoTiro(luzes, o, dir, w.t)?.id).toBe(luzes.postes.length + 7); o.y = 2; expect(luzNoTiro(luzes, o, dir, w.t)).toBeNull();
    expect(posteEm(luzes, p.x + 0.8, 1, p.z)).toBe(0); expect(posteEm(luzes, p.x + 3, 1, p.z)).toBe(-1); expect(posteEm(luzes, p.x, 9, p.z)).toBe(-1);
  });
  it('só apaga de noite, vale para todo mundo e volta sozinha', () => {
    const { room, entra, anda } = sala(0.2), a = entra('Ana'), b = entra('Beto'), [x, , z] = lugarDaLuz(luzes, 0)!, perto = () => { a.em([x + 5, 1, z]); b.em([x + 9, 1, z]); }; anda(0.2, perto); room.message(a.id, { t: 'luz', id: 0 }); expect(b.de('luz')).toHaveLength(0);
    room.message(a.id, { t: 'hora' }); anda(0.2, perto); room.message(a.id, { t: 'luz', id: 0 }); room.message(a.id, { t: 'luz', id: 0 }); expect(b.de('luz')).toEqual([{ t: 'luz', id: 0, resta: LUZ.tempo }]);
    anda(10, perto); const c = entra('Caio'); expect(c.de('luzes')[0].list).toEqual([[0, expect.closeTo(LUZ.tempo - 10, 0)]]); anda(LUZ.tempo - 9.5, perto); const d = entra('Dani'); expect(d.de('luzes')).toHaveLength(0); room.message(a.id, { t: 'luz', id: 0 }); expect(b.de('luz')).toHaveLength(2);
  });
  it('número errado, luz longe e gente caída não apagam nada', () => {
    const { room, entra, anda } = sala(0.7), a = entra('Ana'), longe = luzes.postes.findIndex((p) => Math.hypot(p.x - 300, p.z - 300) < 60); anda(0.2, () => a.em([-300, 1, -300])); for (const id of [-1, 1.5, 99999, NaN, '0', null, longe]) room.message(a.id, { t: 'luz', id } as never); expect(a.de('luz')).toHaveLength(0);
    a.f().dead = 2; room.message(a.id, { t: 'luz', id: 0 }); expect(a.de('luz')).toHaveLength(0);
  });
});

describe('apagão', () => {
  it('há quatro telhados para o gerador, todos à vista e fora do meio do prédio', () => {
    const l = geradores(city); expect(l).toHaveLength(4); for (const g of l) { const b = city.boxes.find((o) => g.x > o.x0 && g.x < o.x1 && g.z > o.z0 && g.z < o.z1 && o.y1 === g.y)!; expect(b).toBeTruthy(); expect(Math.hypot(g.x - (b.x0 + b.x1) / 2, g.z - (b.z0 + b.z1) / 2)).toBeGreaterThan(2.5); expect(raycast(city, g.x, g.y + 0.5, g.z, 0, 1, 0, 200)).toBeNull(); }
  });
  it('estoura com 15 tiros de fuzil, uma vez por noite, e na outra noite muda de telhado', () => {
    const { room, entra, anda } = sala(0.5), a = entra('Ana'); let g = room.noite.lugares[0]; const perto = () => a.em([g.x, g.y + 1, g.z + 8]), tiro = () => { anda(0.1, perto); room.message(a.id, { t: 'acerto', id: GERADOR.id, gun: 'fuzil', n: 1 }); };
    for (let i = 0; i < 20; i++) tiro(); expect(a.de('apagao')).toHaveLength(0); // de dia, nada
    room.message(a.id, { t: 'hora' }); anda(0.1, perto); const primeiro = room.noite.gerador!.i; g = room.noite.lugares[primeiro]; anda(1, perto); let n = 0; while (!a.de('apagao').length && n < 40) { tiro(); n++; } expect(n).toBe(15); expect(a.de('apagao')[0]).toMatchObject({ i: primeiro, by: a.id });
    const novo = entra('Beto'); expect(novo.de('apagao')).toHaveLength(1); anda(FIM_DO_APAGAO + 1, perto); for (let i = 0; i < 20; i++) tiro(); expect(a.de('apagao')).toHaveLength(1); expect(entra('Caio').de('apagao')).toHaveLength(0);
    room.message(a.id, { t: 'hora' }); anda(0.1, perto); expect(room.noite.gerador!.i).not.toBe(primeiro); expect(room.noite.gerador!.hp).toBeCloseTo(GERADOR.hp); expect(a.f().kills).toBe(0);
  });
  it('não leva tiro por trás de prédio nem de longe demais', () => {
    const { room, entra, anda } = sala(0.7), a = entra('Ana'); anda(0.1, () => a.em([0, 1, 34])); const g = room.noite.lugares[room.noite.gerador!.i]; const b = city.boxes.find((o) => o.y1 === g.y && g.x > o.x0 && g.x < o.x1 && g.z > o.z0 && g.z < o.z1)!, rua: [number, number, number] = [g.x > (b.x0 + b.x1) / 2 ? b.x0 - 3 : b.x1 + 3, 1, g.z], d = new Vector3(g.x - rua[0], g.y + GERADOR.meio - 1.6, 0); expect(raycast(city, rua[0], 1.6, rua[2], d.x / d.length(), d.y / d.length(), 0, d.length())).not.toBeNull(); anda(1, () => a.em(rua)); room.message(a.id, { t: 'acerto', id: GERADOR.id, gun: 'fuzil', n: 1 });
    anda(1, () => a.em([g.x, g.y + 3, g.z + GUNS.shotgun.range + 40])); room.message(a.id, { t: 'acerto', id: GERADOR.id, gun: 'shotgun', n: 9 }); expect(room.noite.gerador!.hp).toBeCloseTo(GERADOR.hp); expect(damageAt('fuzil', 10) * 15).toBeCloseTo(GERADOR.hp);
  });
  it('a onda cobre a cidade em um segundo, dura 15 e volta igual', () => {
    const escuro = (d: number, t: number) => { const o = ondaDoApagao(t); return d <= o.apaga && d >= o.volta; }, canto = city.half * 1.3; expect(escuro(10, -0.1)).toBe(false); expect(escuro(300, 0.3)).toBe(false); expect(escuro(canto, 1)).toBe(true); expect(escuro(0, 14.9)).toBe(true); expect(escuro(10, 15.2)).toBe(false); expect(escuro(canto, 15.2)).toBe(true); expect(escuro(canto, 16.1)).toBe(false); expect(escuro(2000, FIM_DO_APAGAO)).toBe(false);
  });
});

describe('tempestade', () => {
  it('vem numa noite sim e na outra não, e o céu fecha antes da chuva', () => {
    expect([0, 1, 2, 3].map(temTempestade)).toEqual([true, false, true, false]); for (const f of [0, 0.2, 0.4, 0.97]) { expect(chuvaEm(f)).toBe(0); expect(ceuFechado(f)).toBeLessThan(0.001); } expect(ceuFechado(0.57)).toBeGreaterThan(0.6); expect(chuvaEm(0.57)).toBe(0); expect(chuvaEm(0.7)).toBe(1); expect(chuvaEm(0.88)).toBe(1); expect(ehNoite(NOITE.de)).toBe(true); expect(ehNoite(0.5)).toBe(false);
  });
  it('relâmpago só na noite de tempestade, a cada 8 a 15 segundos', () => {
    const { room, entra, anda } = sala(0.6), a = entra('Ana'), rua = () => a.em([0, 1, 34]); room.message(a.id, { t: 'hora' }); const quando: number[] = []; let n = 0; anda(100, () => { rua(); const k = a.de('relampago').length; if (k > n) { n = k; quando.push(room.time); } });
    expect(quando.length).toBeGreaterThanOrEqual(6); for (let i = 1; i < quando.length; i++) { expect(quando[i] - quando[i - 1]).toBeGreaterThanOrEqual(RAIO.ceu[0] - 0.05); expect(quando[i] - quando[i - 1]).toBeLessThanOrEqual(RAIO.ceu[1] + 0.05); }
    room.message(a.id, { t: 'hora' }); expect(a.de('dia').at(-1)!.tempestade).toBe(false); anda(60, rua); expect(a.de('relampago')).toHaveLength(n);
  });
});

describe('raio no telhado', () => {
  const parado = (fase = 0.72) => { const s = sala(fase), a = s.entra('Ana'); return { ...s, a }; };
  it('arrepia em 1,5 segundo, cai 1 depois, tira metade da vida e arremessa', () => {
    const { anda, a } = parado(); anda(3, () => a.em([0, 1, 34])); anda(RAIO.parado - 0.1, () => a.em(alto())); expect(a.de('arrepio')).toHaveLength(0); anda(0.3, () => a.em(alto())); expect(a.de('arrepio')).toEqual([{ t: 'arrepio', who: a.id, on: true }]); expect(a.de('raio')).toHaveLength(0);
    anda(RAIO.arrepio, () => a.em(alto())); const r = a.de('raio'); expect(r).toHaveLength(1); expect(r[0].vel[1]).toBe(RAIO.sobe); expect(a.f().hp).toBeCloseTo(a.f().max / 2); expect(a.de('queda')).toHaveLength(0);
  });
  it('quem sai do lugar no arrepio escapa, e andar no mesmo canto não salva', () => {
    const { anda, a } = parado(); anda(3, () => a.em([0, 1, 34])); anda(1.8, () => a.em(alto())); anda(0.2, () => a.em(alto(-6))); expect(a.de('arrepio').map((m) => m.on)).toEqual([true, false]); anda(0.5, () => a.em([0, 1, 34])); expect(a.de('raio')).toHaveLength(0);
    let t = 0; anda(3, () => { t += PASSO; a.em(alto(Math.sin(t * 4) * 1.5)); }); expect(a.de('raio')).toHaveLength(1);
  });
  it('não vale na rua, na parede, de dia, sem tempestade nem para quem acabou de nascer', () => {
    for (const [fase, mais, onde] of [[0.72, {}, [0, 1, 34]], [0.72, { mode: 'parede' }, alto()], [0.3, {}, alto()], [1.72, {}, alto()]] as [number, Partial<Pose>, [number, number, number]][]) { const { anda, a } = parado(fase); anda(8, () => a.em(onde, mais)); expect(a.de('raio')).toHaveLength(0); expect(a.de('arrepio')).toHaveLength(0); }
    const { anda, a } = parado(); anda(3.3, () => a.em(alto())); expect(a.de('arrepio')).toHaveLength(0); anda(0.4, () => a.em(alto())); expect(a.de('arrepio')).toHaveLength(1);
  });
  it('se derrubar, conta a queda e ninguém ganha kill', () => {
    const { room, anda, a, entra } = parado(), b = entra('Beto'); anda(3, () => { a.em([0, 1, 34]); b.em([0, 1, 30]); }); a.f().hp = 4; anda(2.7, () => { if (a.f().dead <= 0) a.em(alto()); b.em([0, 1, 30]); }); expect(a.de('queda')).toEqual([{ t: 'queda', by: 0, who: a.id }]); expect(a.f().deaths).toBe(1); expect([...room.fighters.values()].map((f) => f.kills)).toEqual([0, 0]);
    anda(3.2, () => b.em([0, 1, 30])); expect(a.de('volta')).toHaveLength(1);
  });
  it('pular no lugar não zera a contagem, e sumir do jogo não deixa arrepio preso', () => {
    const p = new Parados(), g = (y: number, chao: boolean) => [{ id: 1, x: 0, y, z: 0, chao, preso: false, vale: true }], tipos: string[] = []; for (let t = 0; t < 2.6; t += PASSO) { const alt = Math.abs(Math.sin(t * 3)) * 4; for (const v of p.passo(g(40 + alt, alt < 0.3), PASSO)) tipos.push(v.tipo); } expect(tipos).toEqual(['arrepia', 'caiu']);
    for (let t = 0; t < 1.6; t += PASSO) p.passo(g(40, true), PASSO); expect(p.passo([], PASSO)).toEqual([{ id: 1, tipo: 'escapou' }]);
  });
  it('bots soltos quase nunca levam raio, e parados no modo de desenvolvimento nunca', () => {
    const { room, anda, entra } = sala(0.68, { bots: 5 }), a = entra('Ana'); room.message(a.id, { t: 'bots', parados: true }); anda(15, () => a.em([0, 1, 34])); expect(a.de('raio')).toHaveLength(0);
    room.message(a.id, { t: 'bots', parados: false }); anda(40, () => a.em([0, 1, 34])); expect(a.de('raio').length).toBeLessThan(6);
  }, 60000);
});
