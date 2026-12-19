import { describe, expect, it } from 'vitest';
import { Room } from '../server/room';
import { FIRST_BOT, type ToClient } from '../src/net/protocol';

const enter = (room: Room) => { const got: ToClient[] = []; const id = room.join({ send: (d) => { if (typeof d === 'string') got.push(JSON.parse(d)); }, close: () => {} }, 'Ana', 'gato', 'a'); return { id, got }; };
const where = (room: Room) => [...room.fighters.values()].filter((f) => f.bot).map((f) => [...f.pose.pos]);
const run = (room: Room, id: number, s: number, each?: () => void) => { for (let t = 0; t < s; t += 1 / 60) { room.fighters.get(id)!.seen = room.time; each?.(); room.step(1 / 60); } };

describe('bots parados (só no modo de desenvolvimento)', () => {
  it('ficam de pé nos telhados, sem andar nem atirar, e voltam a brigar quando soltos', () => {
    const room = new Room({ seed: 4, dev: true, giant: 0 }), { id, got } = enter(room); run(room, id, 2); room.message(id, { t: 'bots', parados: true }); const before = where(room);
    for (const [x, y, z] of before) expect(Math.max(...room.city.boxes.filter((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1).map((b) => b.y1))).toBeCloseTo(y - 0.95, 3);
    let shots = 0; run(room, id, 30, () => { for (const f of room.fighters.values()) if (f.bot && f.pose.firing) shots++; }); expect(where(room)).toEqual(before); expect(shots).toBe(0); expect(room.fighters.get(id)!.hp).toBe(12);
    expect(got.filter((m) => m.t === 'bots').at(-1)).toEqual({ t: 'bots', parados: true }); room.message(id, { t: 'bots', parados: false }); run(room, id, 3); expect(where(room)).not.toEqual(before);
  });
  it('derrubado, o bot volta parado em outro telhado', () => {
    const room = new Room({ seed: 4, dev: true, giant: 0 }), { id } = enter(room); run(room, id, 1); room.message(id, { t: 'bots', parados: true }); const b = room.fighters.get(FIRST_BOT)!; b.hp = 0; b.dead = 2.5; run(room, id, 3); const at = [...b.pose.pos]; expect(b.hp).toBe(b.max); run(room, id, 3); expect(b.pose.pos).toEqual(at);
  });
  it('no jogo publicado o pedido é ignorado', () => {
    const room = new Room({ seed: 4, giant: 0 }), { id, got } = enter(room); run(room, id, 1); room.message(id, { t: 'bots', parados: true }); const before = where(room); run(room, id, 2); expect(where(room)).not.toEqual(before); expect(got.some((m) => m.t === 'bots')).toBe(false);
  });
});
