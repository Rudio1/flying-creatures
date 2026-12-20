import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { altura, ARCO, Arcos, borda, BRIGA, canto, corteDoTiro, derrubaCheio, emVao, escolheBriga, folga, forcaDaPassagem, fraco, ladoDe, PASSA, Passagem, pegaCheio, pulso, raspou, rumo, semitons, Subida, TOPO, VAO, vidaNaTela, volumeDoTiro } from '../src/briga';
import { BOT_HP, HUMAN_HP, KILL_HP } from '../src/net/protocol';
import { makeCity, raycast } from '../src/sim/city';
import { damageAt, fire, GUN_IDS, GUNS, type GunId } from '../src/sim/combat';
import { MOVE } from '../src/sim/kinds';

const city = makeCity(), DT = 1 / 60, v = (x: number, y: number, z: number) => new Vector3(x, y, z);

describe('vida', () => {
  it('derrubar alguém cura exatamente 60 de 100', () => { expect(KILL_HP).toBe(7.2); expect(vidaNaTela(1.2 + KILL_HP) - vidaNaTela(1.2)).toBe(60); });
  it('vai de 0 a 100 e nunca mostra 0 em quem está vivo', () => {
    expect([HUMAN_HP, 6, 3.6, 0.01, 0, -3].map((h) => vidaNaTela(h))).toEqual([100, 50, 30, 1, 0, 0]); expect(vidaNaTela(HUMAN_HP + 1)).toBe(100);
  });
  it('rastro e coração começam no 30 da tela, e o coração acelera com menos vida', () => {
    expect([0, 0.01, 0.3, 0.31, 1].map(fraco)).toEqual([false, true, true, false, false]); for (let h = 0.05; h <= HUMAN_HP; h += 0.05) expect(fraco(h / HUMAN_HP)).toBe(vidaNaTela(h) <= 30);
    expect(pulso(0.05)).toBeLessThan(pulso(0.3)); expect(pulso(0)).toBeGreaterThan(0.8); // sempre sobra pausa depois da batida
  });
});

describe('de onde veio o tiro', () => {
  it('o arco aponta certo da frente, dos lados e de trás, e gira junto com a câmera', () => {
    // Com yaw 0 a câmera olha para -z, e a direita é +x.
    expect(rumo(0, 0, -10)).toBeCloseTo(0); expect(rumo(0, 10, 0)).toBeCloseTo(Math.PI / 2); expect(rumo(0, -10, 0)).toBeCloseTo(-Math.PI / 2); expect(Math.abs(rumo(0, 0, 10))).toBeCloseTo(Math.PI);
    // Virando um quarto para a esquerda, quem estava na frente passa para a direita.
    expect(rumo(Math.PI / 2, 0, -10)).toBeCloseTo(Math.PI / 2); expect(rumo(Math.PI / 2, -10, 0)).toBeCloseTo(0);
  });
  it('o som vem do mesmo lado do arco', () => { for (let a = 0; a < 6.3; a += 0.3) for (const [x, z] of [[30, 5], [-12, 40], [3, -25]]) expect(Math.sign(ladoDe(a, x, 0, z))).toBe(Math.sign(Math.sin(rumo(a, x, z)))); expect(ladoDe(0, 100, 0, 0)).toBeCloseTo(1); expect(ladoDe(0, 0, 50, 0)).toBeCloseTo(0); });
  it('a setinha só aparece para tiro bem de cima ou bem de baixo', () => { expect([altura(10, 2, 0), altura(10, 30, 0), altura(10, -30, 0)]).toEqual([0, 1, -1]); });
  it('um arco por atirador, no máximo três, e some em pouco mais de um segundo', () => {
    const a = new Arcos(); a.leva(1, v(1, 0, 0), 1); a.passa(0.5); a.leva(1, v(2, 0, 0), 5); expect(a.lista).toHaveLength(1); expect(a.lista[0]).toMatchObject({ dano: 5, t: ARCO.tempo }); expect(a.lista[0].onde.x).toBe(2);
    a.passa(0.1); a.leva(2, v(0, 0, 0), 1); a.leva(3, v(0, 0, 0), 1); a.leva(4, v(0, 0, 0), 1); expect(a.lista.map((o) => o.by)).toEqual([2, 3, 4]); a.passa(1); expect(a.lista).toHaveLength(3); a.passa(0.3); expect(a.lista).toHaveLength(0);
  });
});

describe('acerto que sobe', () => {
  const rajada = (gun: GunId, ouro = false, dano = damageAt(gun, 0, ouro)) => { const s = new Subida(), out: number[] = []; for (let t = 0, soma = 0; soma < HUMAN_HP - 1e-6; t += GUNS[gun].every, soma += dano) out.push(s.acertou('a', dano, t, gun)); return out; };
  it('cada acerto é mais agudo que o anterior, e o topo chega junto com a derrubada, em toda arma', () => {
    for (const gun of ['fuzil', 'smg'] as const) for (const ouro of [false, true]) { const n = rajada(gun, ouro); n.slice(1).forEach((g, i) => expect(semitons(g)).toBeGreaterThan(semitons(n[i]))); expect(n.at(-1)).toBe(TOPO); expect(n.at(-2)!).toBeLessThan(TOPO); }
    expect(rajada('shotgun', false, 6)).toEqual([16, TOPO]); expect(rajada('fuzil').every((g) => g % 2 === 0)).toBe(true); // o fuzil normal só pisa nas notas principais
  });
  it('0,4 segundo sem acertar ou trocar de alvo volta para a primeira nota, e uma bala fora não', () => {
    const s = new Subida(), hit = (who: string, t: number) => s.acertou(who, damageAt('fuzil', 0), t, 'fuzil'), um = hit('a', 0); expect(hit('a', 0.1)).toBeGreaterThan(um); expect(hit('a', 0.35)).toBe(um * 3 + 0); // falhou uma bala no meio
    expect(hit('a', 0.8)).toBe(um); hit('a', 0.9); expect(hit('b', 1)).toBe(um); s.zera(); expect(hit('b', 1.1)).toBe(um);
  });
  it('a folga cabe entre dois tiros de qualquer arma', () => { for (const g of GUN_IDS) expect(folga(g)).toBeGreaterThan(GUNS[g].every); expect(folga('fuzil')).toBe(0.4); expect(folga('smg')).toBe(0.4); });
});

describe('bala raspando', () => {
  it('só vale a menos de 3 m, e depois de a bala chegar até a pessoa', () => {
    const eu = v(0, 50, 0); expect(raspou(v(2, 50, 40), v(2, 50, -40), eu)!.x).toBeCloseTo(2); expect(raspou(v(4, 50, 40), v(4, 50, -40), eu)).toBeNull();
    expect(raspou(v(2, 50, 40), v(2, 50, 10), eu)).toBeNull(); expect(raspou(v(2, 50, -5), v(2, 50, -40), eu)).toBeNull(); // parou antes, e atirou para longe
  });
  it('o risco sai do lado em que a bala passou', () => { expect([borda(-2, 0.5), borda(2, -0.5), borda(0.3, 2), borda(0.3, -2)]).toEqual(['esq', 'dir', 'cima', 'baixo']); });
});

describe('passou voando', () => {
  /** Voa em linha reta e devolve em que distância cada som tocou, e quando. */
  const voa = (de: Vector3, vel: Vector3, s: number, p = new Passagem()) => { const out: { t: number; em: number; perto: number }[] = [], pos = de.clone(); for (let t = 0; t < s; t += DT) { const c = p.passo(pos, vel, DT); if (c) out.push({ t, em: c.em, perto: c.perto }); pos.addScaledVector(vel, DT); } return out; };
  it('toca uma vez por passagem, com o mais forte no ponto mais perto', () => {
    const n = voa(v(6, 0, -60), v(0, 0, 40), 4); expect(n).toHaveLength(1); expect(n[0].perto).toBeCloseTo(6, 1); expect(n[0].t + n[0].em).toBeCloseTo(60 / 40, 1);
  });
  it('não toca longe, devagar, ou em quem voa junto', () => { expect(voa(v(PASSA.perto + 1, 0, -60), v(0, 0, 40), 4)).toHaveLength(0); expect(voa(v(5, 0, -30), v(0, 0, PASSA.rapido - 1), 5)).toHaveLength(0); expect(voa(v(5, 0, 2), v(0, 0, 3), 5)).toHaveLength(0); });
  it('quem fica rodando em volta não vira som constante, mas quem foi e voltou toca de novo', () => {
    const p = new Passagem(); let n = 0; for (let t = 0; t < 20; t += DT) { const a = t * 4; if (p.passo(v(Math.cos(a) * 7, Math.sin(a * 2) * 3, Math.sin(a) * 9), v(-Math.sin(a) * 28, Math.cos(a * 2) * 24, Math.cos(a) * 36), DT)) n++; } expect(n).toBeLessThanOrEqual(1);
    const q = new Passagem(); expect(voa(v(4, 0, -60), v(0, 0, 40), 3, q)).toHaveLength(1); expect(voa(v(-4, 0, 60), v(0, 0, -40), 3, q)).toHaveLength(1);
  });
  it('mais perto e mais rápido, mais alto', () => { const f = (perto: number, rapidez: number) => forcaDaPassagem({ perto, rapidez, em: 0 }); expect(f(2, 40)).toBeGreaterThan(f(10, 40)); expect(f(5, 60)).toBeGreaterThan(f(5, 16)); expect(f(0, 99)).toBeLessThanOrEqual(1); expect(f(12, 15)).toBeGreaterThan(0.2); });
});

describe('mira que avisa', () => {
  const ate = (vida: number, ouro = false) => { let d = 0; while (derrubaCheio('shotgun', d + 0.1, vida, ouro)) d += 0.1; return d; };
  it('a distância sai do dano: de vida cheia, só a dourada derruba com um tiro. Com meia vida, a normal também', () => { expect(ate(HUMAN_HP)).toBe(0); expect(ate(HUMAN_HP, true)).toBeGreaterThan(13.5); expect(ate(HUMAN_HP, true)).toBeLessThan(17); expect(ate(HUMAN_HP / 2)).toBeGreaterThan(14); expect(ate(BOT_HP, true)).toBeGreaterThan(ate(HUMAN_HP, true) + 5); });
  it('nunca promete o que não cumpre: avisou, o tiro derruba, em qualquer giro das balas', () => {
    const de = v(0, 400, 0), dir = v(0, 0, -1); let avisos = 0;
    for (const ouro of [false, true]) for (const vida of [HUMAN_HP, BOT_HP, HUMAN_HP / 2]) for (let d = 2; d < 60; d += 1.7) for (const fora of [0, 0.4, 0.9, 1.5, 2]) {
      const longe = Math.hypot(d, fora); if (!pegaCheio('shotgun', d, fora) || !derrubaCheio('shotgun', longe, vida, ouro)) continue; avisos++;
      for (let g = 0; g < 8; g++) { const alvo = { pos: v(fora, 400, -d), hp: vida, dead: 0, hit: 0, radius: MOVE.radius }; fire(de, dir, [alvo], [], city, [], 'shotgun', () => g / 8, ouro); expect(alvo.hp).toBeLessThanOrEqual(1e-6); }
    }
    expect(avisos).toBeGreaterThan(20);
  });
});

describe('barulho da briga', () => {
  it('perto continua como era, e de longe vai sumindo e abafando até 300 m', () => {
    expect(volumeDoTiro(0)).toBe(0.5); expect(volumeDoTiro(30)).toBeCloseTo(0.5 * (1 - 30 / 90)); expect(corteDoTiro(60)).toBe(0);
    for (let d = 1; d < 320; d++) { expect(volumeDoTiro(d)).toBeLessThanOrEqual(volumeDoTiro(d - 1) + 1e-9); if (d > BRIGA.perto + 1) expect(corteDoTiro(d)).toBeLessThanOrEqual(corteDoTiro(d - 1)); } expect(volumeDoTiro(299)).toBeGreaterThan(0); expect(volumeDoTiro(300)).toBe(0);
  });
  it('no máximo três, os mais perto, com gente na frente de bots', () => {
    const o = (id: number, d: number, gente = false) => ({ id, d, gente }); expect(escolheBriga([o(1, 100), o(2, 150), o(3, 120), o(4, 130), o(5, 280, true), o(6, 50, true), o(7, 310, true)])).toEqual([5, 1, 3]);
  });
});

describe('eco nos vãos', () => {
  it('vale no vão entre prédios, e não na rua, no telhado ou encostado numa parede só', () => {
    const vaos: Vector3[] = []; for (const a of city.boxes) for (const b of city.boxes) if (a.y0 === 0 && b.y0 === 0 && b.x0 > a.x1 && b.x0 - a.x1 < VAO && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 8) vaos.push(v((a.x1 + b.x0) / 2, Math.min(a.y1, b.y1) * 0.4, (Math.max(a.z0, b.z0) + Math.min(a.z1, b.z1)) / 2));
    // Entre dois prédios furados não há parede.
    expect(vaos.length).toBeGreaterThan(20); for (const p of vaos) { if (city.furos.some((f) => p.y > f.y0 && p.y < f.y1 && Math.abs(p.x - (f.box.x0 + f.box.x1) / 2) < 14 && Math.abs(p.z - (f.box.z0 + f.box.z1) / 2) < 14)) continue; expect(emVao(city, p)).toBe(true); expect(emVao(city, p.clone().setY(180))).toBe(false); }
    expect(emVao(city, v(34, 20, 0))).toBe(false); // meio da rua
    const wall = raycast(city, 34, 20, 8, 1, 0, 0, 30)!; expect(emVao(city, v(34 + wall.t - 0.6, 20, 8))).toBe(false);
  });
});

describe('fio que canta', () => {
  it('só depois de 2 segundos, entra aos poucos, sobe com a velocidade e avisa no fim', () => {
    expect([0, 1, 2].map((t) => canto(t, 60).volume)).toEqual([0, 0, 0]); expect(canto(2.3, 60).volume).toBeLessThan(0.3); expect(canto(4, 30).volume).toBe(1); expect(canto(4, 50).tom).toBeGreaterThan(canto(4, 20).tom);
    expect(canto(MOVE.hold - 1.6, 30).tensao).toBe(0); expect(canto(MOVE.hold - 0.5, 30).tensao).toBeGreaterThan(0.5); expect(canto(MOVE.hold - 0.5, 30).tom).toBeGreaterThan(canto(5, 30).tom);
  });
});
