import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GIANT_HEAL, packPose, unpackSnapshot, type Pose, type ToClient } from '../src/net/protocol';
import { Room } from '../server/room';
import { makeCity } from '../src/sim/city';
import { GIANT, GiantPath } from '../src/sim/pombao';
import { MEIA_ASA } from '../src/render/pombo';

const city = makeCity(), pose = (pos: Vector3): Pose => ({ pos: pos.toArray(), vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [] });
function person(room: Room, name: string) {
  const got: ToClient[] = []; let hp = 0; const id: number = room.join({ send: (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); else hp = unpackSnapshot(d).list.find((e) => e.id === id)?.pose.hp ?? 0; }, close: () => {} }, name, 'gato', name);
  return { id, got, get hp() { return hp; }, at: (p: Vector3) => room.pose(id, packPose(pose(p))), last: <K extends ToClient['t']>(t: K) => got.filter((m) => m.t === t).at(-1) as Extract<ToClient, { t: K }> | undefined };
}
const run = (room: Room, s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 60) { each?.(); room.step(1 / 60); } };
/** Um ponto no ar, acima do pombo, sem prédio no meio. */
const above = (room: Room, d = 30) => room.giant!.path.at(room.time - room.giant!.start, new Vector3()).add(new Vector3(0, d, 0));

describe('caminho', () => {
  it('passa por cima de todos os telhados, sem trancos, e começa e acaba longe', () => {
    for (let seed = 1; seed < 30; seed++) {
      const x = (seed * 37) % 300 - 150, z = (seed * 91) % 300 - 150, path = new GiantPath(city, { seed, x, z }), p = new Vector3(), q = new Vector3(); let close = 0, perto = Infinity, salto = 0; // guarda o pior caso e confere uma vez por voo: um expect por prédio deixava o teste lento
      for (let t = 0; t <= GIANT.stay; t += 0.1) {
        path.at(t, p); for (const b of city.boxes) if (b.y1 > p.y - 11) perto = Math.min(perto, Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1)));
        if (t > 0) salto = Math.max(salto, p.distanceTo(q)); q.copy(p); if (Math.hypot(p.x - x, p.z - z) < 130) close += 0.1;
      }
      expect(perto).toBeGreaterThan(MEIA_ASA * GIANT.size); expect(salto).toBeLessThan(5);
      expect(Math.hypot(path.at(0, p).x - x, p.z - z)).toBeGreaterThan(400); expect(close).toBeGreaterThan(55);
    }
  }, 30000);
  it('navegador e servidor calculam o mesmo', () => { const f = { seed: 77, x: 10, z: -40 }; expect(new GiantPath(makeCity(), f).at(33.3, new Vector3())).toEqual(new GiantPath(city, f).at(33.3, new Vector3())); });
});

describe('na partida', () => {
  it('chega sozinho, foge se ninguém derruba e depois volta', () => {
    const room = new Room({ bots: 0, seed: 3, giant: 1 }), a = person(room, 'Ana'), stay = new Vector3(34, 60, 100); run(room, GIANT.first + 1, () => a.at(stay)); expect(a.last('pombao')!.hp).toBe(GIANT.hp);
    run(room, GIANT.stay + 1, () => a.at(stay)); expect(a.last('pombaoFim')!.by).toBe(0); expect(room.giant).toBeNull(); run(room, GIANT.every[1] + 2, () => a.at(stay)); expect(a.got.filter((m) => m.t === 'pombao')).toHaveLength(2);
  });
  it('aguenta muito tiro, e quem derruba se cura bastante sem ganhar kill', () => {
    const room = new Room({ bots: 0, seed: 3 }), a = person(room, 'Ana'); a.at(new Vector3(34, 60, 100)); run(room, 0.1); room.callGiant(); run(room, 20, () => a.at(above(room))); room.fighters.get(a.id)!.hp = 1; let t = 0;
    while (room.giant && t < 60) { a.at(above(room)); room.message(a.id, { t: 'acerto', id: GIANT.id, gun: 'fuzil', n: 1 }); room.step(1 / 60); t += 1 / 60; }
    run(room, 0.1, () => a.at(new Vector3(34, 60, 100))); expect(t).toBeGreaterThan(25); expect(t).toBeLessThan(45); expect(a.last('pombaoFim')!.by).toBe(a.id); expect(a.hp).toBeCloseTo(1 + GIANT_HEAL, 1); expect(room.fighters.get(a.id)!.kills).toBe(0);
  });
  it('mais gente, mais vida, e quem chega depois fica sabendo', () => {
    const room = new Room({ bots: 0, seed: 3 }), a = person(room, 'Ana'), b = person(room, 'Beto'); run(room, 0.1); room.callGiant(); expect(a.last('pombao')!.max).toBe(GIANT.hp + GIANT.more); expect(b.last('pombao')).toEqual(a.last('pombao')); expect(person(room, 'Caio').last('pombao')).toEqual(a.last('pombao'));
  });
  it('não vale atirar de longe demais, através de prédio nem com bala inventada', () => {
    const room = new Room({ bots: 0, seed: 3 }), a = person(room, 'Ana'); run(room, 0.1); room.callGiant(); run(room, 20, () => a.at(above(room))); const hp = room.giant!.hp;
    for (const n of [0, 2, 1.5, 99]) room.message(a.id, { t: 'acerto', id: GIANT.id, gun: 'fuzil', n }); a.at(above(room, 480)); room.message(a.id, { t: 'acerto', id: GIANT.id, gun: 'fuzil', n: 1 });
    const b = city.boxes.find((o) => o.y0 === 0)!; a.at(new Vector3((b.x0 + b.x1) / 2, 3, (b.z0 + b.z1) / 2)); run(room, 1, () => a.at(new Vector3((b.x0 + b.x1) / 2, 3, (b.z0 + b.z1) / 2))); room.message(a.id, { t: 'acerto', id: GIANT.id, gun: 'fuzil', n: 1 }); expect(room.giant!.hp).toBe(hp);
  });
  it('os bots ajudam, mas não derrubam sozinhos, e dá para desligar', () => {
    const room = new Room({ bots: 7, seed: 5 }), a = person(room, 'Ana'), stay = new Vector3(34, 60, 100); a.at(stay); run(room, 0.1); room.callGiant(); run(room, GIANT.stay - 2, () => a.at(stay)); if (process.env.VER) console.log('vida que sobrou com bots', room.giant?.hp);
    expect(room.giant!.hp).toBeLessThan(GIANT.hp); expect(room.giant!.hp).toBeGreaterThan(GIANT.hp * 0.4);
    const off = new Room({ bots: 0 }), b = person(off, 'Bia'); run(off, 400, () => b.at(stay)); expect(b.last('pombao')).toBeUndefined();
  }, 30000);
});
