import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { newBot, stepBot } from '../src/sim/bot';
import { makeCity, PITCH, raycast } from '../src/sim/city';
import { newPlayer, noInput, stepPlayer, T, type Input, type MoveEvent, type Player } from '../src/sim/player';

const city = makeCity(), DT = 1 / 120, street = PITCH / 2;
/** Prédio furado conta só pelas partes maciças. */
const macico = city.boxes.flatMap((b) => city.furos.find((f) => f.box === b)?.partes ?? [b]);
const inside = (p: Vector3) => macico.some((b) => p.x > b.x0 + 0.1 && p.x < b.x1 - 0.1 && p.y > b.y0 + 0.1 && p.y < b.y1 - 0.1 && p.z > b.z0 + 0.1 && p.z < b.z1 - 0.1);
const flat = (p: Player) => Math.hypot(p.vel.x, p.vel.z);
/** No céu, longe de tudo, indo para -z. Com yaw 0, a direita é +x. */
const air = (speed = 30, y = 400) => { const p = newPlayer(street, y, 0); p.vel.set(0, 0, -speed); const i = noInput(), ev: MoveEvent[] = []; return { p, i, ev, go(t: number) { for (let k = 0; k < Math.round(t / DT); k++) stepPlayer(p, i, city, DT, ev); }, tap(keys: Partial<Input>) { Object.assign(i, keys, { jump: true }); stepPlayer(p, i, city, DT, ev); i.jump = false; }, dashes: () => ev.filter((e) => e.type === 'dash').length }; };

describe('dash', () => {
  it('leva uns 10 m para o lado em 0,25 s e sai com a mesma velocidade', () => {
    for (const s of [0, 12, 30, 38]) { const g = air(s), x = g.p.pos.x; g.tap({ x: 1 }); g.go(T.dashTime); expect(g.p.pos.x - x).toBeGreaterThan(9); expect(g.p.pos.x - x).toBeLessThan(11); expect(g.p.dash).toBe(0); expect(flat(g.p)).toBeCloseTo(Math.max(s, T.dashMin), 0); expect(g.p.vel.x / flat(g.p)).toBeGreaterThan(0.99); }
  });
  it('D vai reto, A espelha, W com D sai na diagonal e S joga para trás, freando', () => {
    const way = (k: Partial<Input>, yaw = 0) => { const g = air(); g.i.yaw = yaw; const at = g.p.pos.clone(); g.tap(k); g.go(T.dashTime); const d = g.p.pos.clone().sub(at).setY(0); return { x: d.x, z: d.z, len: d.length(), s: flat(g.p) }; };
    const d = way({ x: 1 }), a = way({ x: -1 }), wd = way({ x: 1, z: 1 }), s = way({ z: -1 }); expect(Math.abs(d.z)).toBeLessThan(1.2); expect(a.x).toBeCloseTo(-d.x, 3); expect(wd.x / wd.len).toBeGreaterThan(0.6); expect(-wd.z / wd.len).toBeGreaterThan(0.6); expect(s.z).toBeGreaterThan(8); expect(s.s).toBeCloseTo(15, 0);
    expect(way({ x: 1 }, Math.PI / 2).z).toBeLessThan(-8); // vale para onde a câmera olha
  });
  it('muda de rumo sem degrau: a velocidade não pula mais que um pouco por quadro, e o fim emenda', () => {
    const g = air(35); g.tap({ x: 1 }); let worst = 0, last = flat(g.p); const end: number[] = []; for (let t = 0; t < 0.4; t += DT) { g.go(DT); const s = flat(g.p); if (t > 0.1) worst = Math.max(worst, Math.abs(s - last)); if (t > 0.2) end.push(s); last = s; } expect(worst).toBeLessThan(2); expect(Math.min(...end)).toBeGreaterThan(34);
  });
  it('recarrega em 3 segundos, e grudar a teia não adianta nada', () => {
    const g = air(30, 3000); g.tap({ x: 1 }); expect(g.dashes()).toBe(1); g.go(0.5); g.tap({ x: 1 }); g.go(0.3); g.tap({ x: 1 }); expect(g.dashes()).toBe(1); g.go(T.dashRest - 1); g.tap({ x: 1 }); expect(g.dashes()).toBe(1); g.go(0.3); g.tap({ x: 1 }); expect(g.dashes()).toBe(2);
    const h = air(25, 60); h.p.pos.z = 40; h.tap({ x: 1 }); h.go(0.3); const cool = h.p.dashCool; Object.assign(h.i, { x: 0, z: 1, pitch: 0.4, web: true }); h.go(0.5); expect(h.ev.some((e) => e.type === 'teia')).toBe(true); expect(h.p.dashCool).toBeCloseTo(cool - 0.5, 2);
  });
  it('só Espaço, ou Espaço com W, continua sendo o pulo duplo. Recarregando, D também', () => {
    for (const k of [{}, { z: 1 }]) { const g = air(); g.tap(k); expect(g.dashes()).toBe(0); expect(g.ev.at(-1)!.type).toBe('puloDuplo'); expect(g.p.dashCool).toBe(0); }
    const g = air(); g.tap({ x: 1 }); g.go(0.5); g.tap({ x: 1 }); expect(g.ev.map((e) => e.type)).toEqual(['dash', 'puloDuplo']);
  });
  it('preso na teia, o Espaço solta, e o seguinte dá o dash', () => {
    const p = newPlayer(street, 60, 40), i = { ...noInput(), z: 1, pitch: 0.4, web: true }, ev: MoveEvent[] = []; p.vel.set(0, 0, -25); for (let k = 0; k < 60; k++) stepPlayer(p, i, city, DT, ev); expect(p.web).not.toBeNull();
    i.x = 1; i.z = 0; i.jump = true; stepPlayer(p, i, city, DT, ev); expect(p.web).toBeNull(); expect(ev.some((e) => e.type === 'dash')).toBe(false); i.jump = false; stepPlayer(p, i, city, DT, ev); i.jump = true; stepPlayer(p, i, city, DT, ev); expect(ev.at(-1)!.type).toBe('dash');
  });
  it('repetir o dash não cria velocidade, em nenhuma direção', () => {
    for (const k of [{ x: 1 }, { x: 1, z: 1 }, { z: -1 }, { x: -1, z: -1 }]) { const g = air(34, 20000); let top = 0; for (let n = 0; n < 25; n++) { const was = flat(g.p); g.tap(k); g.go(T.dashTime + DT); expect(flat(g.p)).toBeLessThan(Math.max(was, T.dashMin) + 1); Object.assign(g.i, { x: 0, z: 0 }); g.go(T.dashRest); top = Math.max(top, flat(g.p)); } expect(top).toBeLessThan(36); }
  });
  // Precisa de uma parede comprida e alta, e as que existem foram furadas: aqui vale a cidade de antes dos furos.
  const inteira = makeCity(7, false), wall = inteira.boxes.find((b) => b.y0 === 0 && b.y1 > 60 && b.x1 - b.x0 > 34 && b.z1 - b.z0 > 34)!, dentro = (p: Vector3) => p.x > wall.x0 + 0.1 && p.x < wall.x1 - 0.1 && p.z > wall.z0 + 0.1 && p.z < wall.z1 - 0.1 && p.y < wall.y1 - 0.1;
  it('na parede, gruda e sai correndo, sem atravessar e sem ganhar velocidade', () => {
    for (const [side, along] of [[4, 0], [8, 0], [4, 25], [8, 40]]) for (const z of [0, 1]) {
      const p = newPlayer(wall.x0 - side, 40, (wall.z0 + wall.z1) / 2 + 10), i = { ...noInput(), x: 1, z, jump: true }, ev: MoveEvent[] = []; p.vel.set(0, 0, -along); let clip = 0, top = 0;
      for (let k = 0; k < 60; k++) { stepPlayer(p, i, inteira, DT, ev); i.jump = false; if (dentro(p.pos)) clip++; if (p.mode === 'parede') top = Math.max(top, p.vel.length()); }
      expect(clip).toBe(0); expect(ev.map((e) => e.type)).toEqual(['dash', 'parede']); expect(p.mode).toBe('parede'); expect(p.vel.length()).toBeGreaterThan(8); expect(top).toBeLessThan(Math.max(along, 24) + 1);
    }
  });
  it('rente ao chão, pousa sem virar arrancada', () => { const g = air(20, 3); g.p.vel.y = -15; g.tap({ x: 1 }); g.go(0.2); expect(g.p.mode).toBe('chao'); expect(flat(g.p)).toBeLessThan(21); });
  it('a tecla de mergulho e a corrente não quebram o dash', () => { const d = city.drafts.find((o) => o.y0 === 0)!, p = newPlayer(d.x, 12, d.z), i = { ...noInput(), x: 1, jump: true }, ev: MoveEvent[] = []; for (let k = 0; k < 40; k++) { stepPlayer(p, i, city, DT, ev); i.jump = false; } expect(ev.some((e) => e.type === 'dash')).toBe(true); expect(p.vel.length()).toBeLessThan(T.top); });
  it('os bots continuam com o pulo antigo', () => {
    const b = newBot(3), p = newPlayer(street, 60, 100), ev: MoveEvent[] = [], c = new Vector3(34, 50, 0); for (let k = 0; k < 40 / DT; k++) { stepBot(b, p, c, city, DT); stepPlayer(p, b.input, city, DT, ev); } expect(ev.some((e) => e.type === 'dash')).toBe(false); expect(ev.some((e) => e.type === 'puloDuplo')).toBe(true);
  }, 30000);
});

describe('dash no vão entre prédios', () => {
  /** Cada vão visto da rua: meio da entrada, para onde ele vai e a largura. */
  const vaos: { x: number; z: number; ax: number; az: number; w: number; top: number }[] = [];
  for (const a of city.boxes) for (const b of city.boxes) {
    if (a.y0 || b.y0) continue; const top = Math.min(a.y1, b.y1);
    const add = (x: number, z: number, ax: number, az: number, w: number) => { const out = raycast(city, x - ax * 1, 10, z - az * 1, -ax, 0, -az, 40); if (!raycast(city, x, 10, z, ax, 0, az, 14) && (!out || out.t > 18)) vaos.push({ x, z, ax, az, w, top }); };
    if (b.z0 > a.z1 && b.z0 - a.z1 < 9 && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 12) { const z = (a.z1 + b.z0) / 2, w = b.z0 - a.z1; add(Math.min(a.x0, b.x0), z, 1, 0, w); add(Math.max(a.x1, b.x1), z, -1, 0, w); }
    if (b.x0 > a.x1 && b.x0 - a.x1 < 9 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 12) { const x = (a.x1 + b.x0) / 2, w = b.x0 - a.x1; add(x, Math.min(a.z0, b.z0), 0, 1, w); add(x, Math.max(a.z1, b.z1), 0, -1, w); }
  }
  /** Voa pela rua a `speed`, a `far` da entrada, e aperta D (ou A) com `miss` metros e `tilt` radianos de erro. */
  const enter = (v: (typeof vaos)[number], speed: number, far: number, miss: number, tilt: number) => {
    const sx = -v.az, sz = v.ax, p = newPlayer(v.x - v.ax * far + sx * miss, Math.min(35, v.top * 0.6), v.z - v.az * far + sz * miss), i = noInput(), ev: MoveEvent[] = []; p.vel.set(sx * speed, 2, sz * speed);
    // Olhando ao longo da rua, o vão fica à direita ou à esquerda.
    const yaw = Math.atan2(-sx, -sz), right = Math.cos(yaw) * v.ax - Math.sin(yaw) * v.az; i.yaw = yaw + tilt; i.x = Math.sign(right); i.jump = true; let hit = 0, clip = 0;
    for (let k = 0; k < 1.1 / DT; k++) { stepPlayer(p, i, city, DT, ev); i.jump = false; if (inside(p.pos)) clip++; const deep = (p.pos.x - v.x) * v.ax + (p.pos.z - v.z) * v.az; if (p.mode === 'parede') { hit = deep; break; } if (deep > 8) return { ok: true, clip, deep, s: flat(p) }; }
    return { ok: false, clip, deep: hit, s: flat(p) };
  };
  it('quem mira no vão entra nele, mesmo no mais estreito e com a mira um pouco torta', () => {
    expect(vaos.length).toBeGreaterThan(60); const thin = Math.min(...vaos.map((v) => v.w)); expect(thin).toBeLessThan(5.6); let n = 0, ok = 0; const bad: string[] = [];
    for (const v of vaos) for (const speed of [20, 32, 45]) for (const far of [5, 9, 13]) for (const miss of [-2, 0, 2]) for (const tilt of [-0.15, 0, 0.15]) { const r = enter(v, speed, far, miss, tilt); expect(r.clip).toBe(0); n++; if (r.ok && r.s > speed * 0.9) ok++; else if (bad.length < 12) bad.push(JSON.stringify({ w: +v.w.toFixed(1), speed, far, miss, tilt, deep: +r.deep.toFixed(1), s: +r.s.toFixed(0) })); }
    if (process.env.VER) console.log(vaos.length, thin, ok, n, bad.join('\n')); expect(ok / n).toBeGreaterThan(0.97);
  }, 60000);
  it('longe do vão, o dash vai para onde a pessoa mandou', () => {
    const g = air(30, 400); g.tap({ x: 1, z: 1 }); g.go(0.2); expect(g.p.gap).toBeNull(); let odd = 0;
    for (const v of vaos.slice(0, 30)) { const r = enter(v, 25, 9, 8.5, 0); if (r.ok) odd++; } expect(odd).toBeLessThan(3);
  });
});
