import { describe, expect, it } from 'vitest';
import { cleanName, HUMAN_HP, KILL_HP, packPose, packSnapshot, PIGEON_HP, unpackPose, unpackSnapshot, type Person, type Pose, type ToClient } from '../src/net/protocol';
import { Room } from '../server/room';
import { damageAt, type GunId } from '../src/sim/combat';
import { knock, newPlayer } from '../src/sim/player';

const pose = (x: number, y: number, z: number, more: Partial<Pose> = {}): Pose => ({ pos: [x, y, z], vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [], ...more });
function person(room: Room, name: string, token = name) {
  const got: ToClient[] = []; let last: ReturnType<typeof unpackSnapshot> | null = null, closed = false;
  const id = room.join({ send: (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); else last = unpackSnapshot(d); }, close: () => { closed = true; } }, name, 'gato', token);
  const people = () => (got.filter((m) => m.t === 'gente').at(-1) as { list: Person[] } | undefined)?.list ?? [];
  return { id, got, people, me: () => people().find((p) => p.id === id)!, get last() { return last; }, get closed() { return closed; }, at: (x: number, y: number, z: number, more?: Partial<Pose>) => room.pose(id, packPose(pose(x, y, z, more))) };
}
const run = (room: Room, seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 60) { each?.(); room.step(1 / 60); } };

describe('conversa', () => {
  it('ida e volta guardam a pose', () => {
    const p = pose(-123.4, 88.8, 201.2, { vel: [45.5, -60.1, 3], yaw: -1, pitch: -1.4, mode: 'parede', sliding: true, firing: true, hp: 7, gun: 'shotgun', normal: [-1, 0], web: { point: [10, 20, -30], normal: [0, 1] }, events: [6, 90, 2, 0] });
    const back = unpackSnapshot(packSnapshot({ time: 123456, list: [{ id: 3, pose: p }, { id: 201, pose: pose(1, 2, 3) }] })), q = back.list[0].pose;
    expect(back.time).toBe(123456); expect(back.list.map((e) => e.id)).toEqual([3, 201]); expect(back.list[1].pose.pos).toEqual([1, 2, 3]);
    p.pos.forEach((v, i) => expect(q.pos[i]).toBeCloseTo(v, 1)); p.vel.forEach((v, i) => expect(q.vel[i]).toBeCloseTo(v, 1));
    expect(Math.cos(q.yaw - p.yaw)).toBeCloseTo(1, 5); expect(q.pitch).toBeCloseTo(p.pitch, 1);
    expect([q.mode, q.sliding, q.diving, q.firing, q.hp, q.normal, q.web, q.events, q.gun]).toEqual(['parede', true, false, true, 7, [-1, 0], { point: [10, 20, -30], normal: [0, 1] }, [6, 90, 2, 0], 'shotgun']);
  });
  it('pacote torto não derruba nada', () => {
    expect(unpackPose(new Uint8Array(3))).toBeNull(); const room = new Room({ bots: 0 }), a = person(room, 'Ana');
    room.pose(a.id, new Uint8Array([1, 2])); for (const m of [null, 5, {}, { t: 'acerto', id: 'x' }, { t: 'bicho', kind: 'leao' }]) room.message(a.id, m as never); run(room, 0.1); expect(a.me().kind).toBe('gato');
  });
  it('nome vem limpo e não repete', () => {
    expect(cleanName('  Zé\u200b \n da   Silva Sauro Junior ')).toBe('Zé da Silva Sa'); const room = new Room({ bots: 0 }); person(room, 'Ana', '1'); const b = person(room, 'ana', '2'), c = person(room, '', '3'); run(room, 0.1);
    expect(b.me().name).toBe('ana 2'); expect(c.me().name).toBe('Gato');
  });
});

describe('partida', () => {
  it('todos se veem, junto com os bots voando', () => {
    const room = new Room({ bots: 3 }), a = person(room, 'Ana'), b = person(room, 'Beto'); let moved = 0, prev = 0;
    run(room, 3, () => { a.at(34, 60, 100); b.at(34, 60, 60); const bot = b.last?.list.find((e) => e.id === 201); if (bot) { moved += Math.abs(bot.pose.pos[0] - prev); prev = bot.pose.pos[0]; } });
    expect(a.last!.list.map((e) => e.id).sort()).toEqual([1, 2, 201, 202, 203]); expect(moved).toBeGreaterThan(20); expect(a.people()).toHaveLength(5);
  });
  it('derruba, conta a kill, e a pessoa volta com vida cheia', () => {
    const room = new Room({ bots: 0 }), a = person(room, 'Ana'), b = person(room, 'Beto'), hold = () => { a.at(34, 60, 100); b.at(34, 60, 60); };
    run(room, 2.2, hold); let shots = 0; for (; !b.got.some((m) => m.t === 'queda') && shots < 40; shots++) { run(room, 0.1, hold); room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); }
    expect(shots).toBe(15); // 1,4 s de fuzil normal
    run(room, 0.1, () => a.at(34, 60, 100)); expect(a.me().kills).toBe(1); expect(b.me().deaths).toBe(1); expect(a.last!.list.map((e) => e.id)).toEqual([a.id]);
    run(room, 3.2, () => a.at(34, 60, 100)); expect(b.got.at(-1)!.t).toBe('volta'); expect(room.fighters.get(b.id)!.hp).toBe(HUMAN_HP);
  });
  it('derrubar alguém cura 60% da barra, sem passar do máximo', () => {
    for (const [antes, depois] of [[2, 2 + KILL_HP], [HUMAN_HP - 1, HUMAN_HP]]) {
      const room = new Room({ bots: 0 }), a = person(room, 'Ana'), b = person(room, 'Beto'), hold = () => { a.at(34, 60, 100); b.at(34, 60, 60); }; run(room, 2.2, hold);
      room.fighters.get(a.id)!.hp = antes; room.fighters.get(b.id)!.hp = damageAt('fuzil', 0); room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); expect(room.fighters.get(a.id)!.kills).toBe(1); expect(room.fighters.get(a.id)!.hp).toBe(depois);
    }
  });
  it('não aceita tiro através de prédio, em si mesmo, rápido demais ou em quem acabou de nascer', () => {
    const room = new Room({ bots: 0 }), a = person(room, 'Ana'), b = person(room, 'Beto'), hp = () => room.fighters.get(b.id)!.hp;
    const box = room.city.boxes.find((o) => o.y0 === 0 && o.y1 > 60)!, z = (box.z0 + box.z1) / 2, hide = () => { a.at(box.x0 - 8, 20, z); b.at(box.x1 + 8, 20, z); }, open = () => { a.at(34, 60, 100); b.at(34, 60, 60); };
    run(room, 0.5, open); room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); expect(hp()).toBe(HUMAN_HP);
    run(room, 2.5, hide); for (let i = 0; i < 4; i++) room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); expect(hp()).toBe(HUMAN_HP);
    run(room, 1, open); for (let i = 0; i < 50; i++) room.message(a.id, { t: 'acerto', id: b.id, gun: 'fuzil', n: 1 }); expect(hp()).toBeGreaterThanOrEqual(HUMAN_HP - 6); expect(hp()).toBeLessThan(HUMAN_HP);
    room.message(a.id, { t: 'acerto', id: a.id, gun: 'fuzil', n: 1 }); expect(room.fighters.get(a.id)!.hp).toBe(HUMAN_HP);
    const low = hp(), feed = () => room.message(b.id, { t: 'pombo' }); run(room, 30, open); expect(hp()).toBe(low); // sozinha, a vida não volta
    feed(); feed(); feed(); expect(hp()).toBe(Math.min(HUMAN_HP, low + PIGEON_HP)); for (let i = 0; i < 5; i++) { run(room, 0.6, open); feed(); } expect(hp()).toBe(HUMAN_HP);
  });
  it('quem cai volta com as kills, e a sala tem limite', () => {
    const room = new Room({ bots: 0, max: 2 }), a = person(room, 'Ana', 'x'); person(room, 'Beto', 'y'); const c = person(room, 'Caio', 'z'); expect(c.id).toBe(0); expect(c.got[0].t).toBe('cheia');
    room.fighters.get(a.id)!.kills = 4; room.leave(a.id); const back = person(room, 'Ana', 'x'); run(room, 0.1); expect(back.me().kills).toBe(4);
    const twin = person(room, 'Ana', 'x'); run(room, 0.1); expect(back.closed).toBe(true); expect(twin.me().kills).toBe(4); expect(room.humans).toHaveLength(2);
  });
  it('shotgun derruba com dois tiros de perto, machuca bem a meia distância e quase nada de longe', () => {
    const hurtAt = (d: number, gun: GunId, n: number) => { const room = new Room({ bots: 0 }), a = person(room, 'Ana'), b = person(room, 'Beto'); run(room, 2.2, () => { a.at(34, 190, 100); b.at(34, 190, 100 - d); }); room.message(a.id, { t: 'acerto', id: b.id, gun, n }); return HUMAN_HP - Math.max(0, room.fighters.get(b.id)!.hp); };
    for (const d of [5, 14]) { expect(hurtAt(d, 'shotgun', 9)).toBeLessThan(HUMAN_HP); expect(2 * hurtAt(d, 'shotgun', 8)).toBeGreaterThanOrEqual(HUMAN_HP); } expect(2 * hurtAt(22, 'shotgun', 9)).toBeLessThan(HUMAN_HP); const mid = hurtAt(35, 'shotgun', 9), far = hurtAt(95, 'shotgun', 9); expect(mid).toBeGreaterThan(2.5); expect(mid).toBeLessThan(3.2); expect(far).toBeGreaterThan(0); expect(far).toBeLessThan(2);
    expect(hurtAt(150, 'shotgun', 9)).toBe(0); expect(hurtAt(60, 'smg', 1)).toBeLessThan(hurtAt(10, 'smg', 1) * 0.6); expect(hurtAt(10, 'fuzil', 1)).toBe(hurtAt(95, 'fuzil', 1)); expect(hurtAt(200, 'fuzil', 1)).toBeGreaterThan(hurtAt(10, 'fuzil', 1) * 0.6);
    for (const [gun, n] of [['shotgun', 99], ['shotgun', 1.5], ['smg', 2], ['fuzil', -1], ['bazuca', 1], ['shotgun', NaN]] as [GunId, number][]) expect(hurtAt(10, gun, n)).toBe(0);
  });
  it('não dá para atirar de shotgun mais rápido que ela recarrega', () => {
    const room = new Room({ bots: 0 }), a = person(room, 'Ana'), b = person(room, 'Beto'); room.fighters.get(b.id)!.hp = 500; const hold = () => { a.at(34, 190, 100); b.at(34, 190, 92); }; run(room, 3, hold);
    let n = 0, prev = 500; run(room, 1.6, () => { hold(); room.message(a.id, { t: 'acerto', id: b.id, gun: 'shotgun', n: 9 }); const hp = room.fighters.get(b.id)!.hp; if (hp < prev) n++; prev = hp; }); expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(6); // menos que um pente, para medir só o ritmo
  });
  it('tiro desacelera quem está no ar, sem parar e sem mexer em quem está no chão', () => {
    const p = newPlayer(); p.vel.set(40, -10, 0); for (let i = 0; i < 5; i++) knock(p); expect(p.vel.x).toBeCloseTo(40 * 0.93 ** 5, 1); expect(p.vel.y).toBe(-10);
    for (let i = 0; i < 60; i++) knock(p); expect(p.vel.length()).toBeGreaterThan(19); p.mode = 'chao'; p.vel.set(40, 0, 0); knock(p); expect(p.vel.x).toBe(40);
  });
  it('bots atiram e acertam, mas a mira é imperfeita. Com mira 0, ninguém leva tiro', () => {
    const fight = (aim: number, limit: number, seed: number) => {
      const room = new Room({ bots: 5, aim, seed }), a = person(room, 'Ana'), hits = () => a.got.filter((m) => m.t === 'dano').length; let fired = false, t = 0;
      for (; t < limit && !(fired && hits()); t++) run(room, 1, () => { if (room.fighters.get(a.id)!.dead <= 0) a.at(34, 60, 100); if (a.last?.list.some((e) => e.id > 200 && e.pose.firing)) fired = true; });
      return { hits: hits(), fired };
    };
    const on = [1, 2, 3, 4, 5, 6].map((seed) => fight(1, 150, seed)); for (const f of on) { expect(f.fired).toBe(true); expect(f.hits).toBeGreaterThan(0); }
    // Dois bots acertando tudo dariam 20 por segundo.
    expect(on.reduce((n, f) => n + f.hits, 0) / on.length).toBeLessThan(8); expect(fight(0, 15, 1)).toEqual({ hits: 0, fired: false });
  }, 60000);
  it('sem notícia por 3 segundos, some e não leva tiro. Sem ninguém, o mundo para', () => {
    const room = new Room({ bots: 1 }), a = person(room, 'Ana'), b = person(room, 'Beto'); run(room, 3.5, () => a.at(34, 60, 100)); expect(a.last!.list.some((e) => e.id === b.id)).toBe(false);
    room.leave(a.id); room.leave(b.id); const t = room.time; run(room, 1); expect(room.time).toBe(t);
  });
});
