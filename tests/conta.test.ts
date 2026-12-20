import { createSign, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Contas } from '../server/contas';
import { Google } from '../server/google';
import { Portaria } from '../server/portaria';
import { Room } from '../server/room';
import { porMorte, tempoJogado } from '../src/conta';
import { packPose, type Pose } from '../src/net/protocol';

const par = () => generateKeyPairSync('rsa', { modulusLength: 2048 }), certo = par(), outro = par(), AGORA = Date.now();
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const bilhete = (mais: object = {}, topo: object = {}, chave = certo.privateKey) => { const s = `${b64({ alg: 'RS256', kid: 'k1', ...topo })}.${b64({ iss: 'https://accounts.google.com', aud: 'jogo', sub: '123', iat: AGORA / 1000, exp: AGORA / 1000 + 3600, ...mais })}`; return `${s}.${createSign('RSA-SHA256').update(s).sign(chave, 'base64url')}`; };
const google = () => { let buscas = 0; const g = new Google('jogo', async () => { buscas++; return [{ ...certo.publicKey.export({ format: 'jwk' }), kid: 'k1' }]; }, () => AGORA); return { g, get buscas() { return buscas; } }; };

describe('bilhete do Google', () => {
  it('aceita o verdadeiro e busca as chaves uma vez só', async () => {
    const t = google(); expect(await t.g.confere(bilhete())).toBe('123'); expect(await t.g.confere(bilhete({ sub: '9' }))).toBe('9'); expect(t.buscas).toBe(1);
  });
  it('recusa falso, vencido, de outro site e torto', async () => {
    const { g } = google(), bom = bilhete().split('.');
    for (const b of [bilhete({}, {}, outro.privateKey), bilhete({ exp: AGORA / 1000 - 60 }), bilhete({ exp: undefined }), bilhete({ aud: 'outro' }), bilhete({ iss: 'https://mau.com' }), bilhete({ sub: '' }), bilhete({}, { kid: 'k2' }), bilhete({}, { alg: 'none' }), `${bom[0]}.${b64({ sub: '1' })}.${bom[2]}`, '', 'a.b.c', 'a.b']) expect(await g.confere(b)).toBeNull();
  });
});

describe('banco', () => {
  it('guarda depois de fechar e abrir, e deixa uma cópia que abre', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'bichos-')), arquivo = join(pasta, 'dados', 'contas.db');
    try {
      const a = new Contas(arquivo), { conta, chave } = a.entra('g1'); a.kill(conta, false); a.kill(conta, true); a.morte(conta); a.tempo(conta, 61.5); a.copia(); a.kill(conta, false); a.fecha();
      const b = new Contas(arquivo); expect(b.quem(chave)).toBe(conta); expect(b.entra('g1').conta).toBe(conta); expect(b.estatisticas(conta)).toEqual({ kills: 2, bots: 1, mortes: 1, segundos: 61 }); b.fecha();
      const c = new Contas(`${arquivo}.copia`); expect(c.estatisticas(conta).kills).toBe(2); c.fecha();
    } finally { rmSync(pasta, { recursive: true, force: true }); }
  });
  it('dois servidores no mesmo arquivo somam, sem um apagar o outro', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'bichos-')), arquivo = join(pasta, 'contas.db');
    try { const a = new Contas(arquivo), { conta } = a.entra('g1'), b = new Contas(arquivo); a.kill(conta, false); b.kill(conta, false); b.grava(); a.grava(); expect(a.estatisticas(conta).kills).toBe(2); a.fecha(); b.fecha(); } finally { rmSync(pasta, { recursive: true, force: true }); }
  });
});

const pose = (x: number, y: number, z: number): Pose => ({ pos: [x, y, z], vel: [0, 0, 0], yaw: 0, pitch: 0, mode: 'ar', sliding: false, diving: false, firing: false, hp: 0, gun: 'fuzil', normal: [0, 0], web: null, events: [] });
/** A derruba B uma vez, em linha reta. */
function briga(contaA: number, contaB: number, c: Contas, meio?: (room: Room) => void) {
  const room = new Room({ bots: 0, seed: 1 }, c), peer = { send() {}, close() {} }, a = room.join(peer, 'Ana', 'gato', 'abaA', contaA), b = room.join(peer, 'Beto', 'sapo', 'abaB', contaB); meio?.(room);
  const anda = (s: number) => { for (let t = 0; t < s; t += 1 / 60) { room.pose(a, packPose(pose(34, 60, 100))); room.pose(b, packPose(pose(34, 60, 60))); room.step(1 / 60); } };
  anda(2.2); for (let i = 0; i < 40 && !room.fighters.get(b)!.deaths; i++) { anda(0.1); room.message(a, { t: 'acerto', id: b, gun: 'fuzil', n: 1 }); }
  expect(room.fighters.get(a)!.kills).toBe(1); return room;
}

describe('partida anota', () => {
  it('kill, morte e tempo de quem entrou', () => {
    const c = new Contas(':memory:'), a = c.entra('a').conta, b = c.entra('b').conta; briga(a, b, c);
    const ea = c.estatisticas(a), eb = c.estatisticas(b); expect([ea.kills, ea.bots, ea.mortes]).toEqual([1, 0, 0]); expect([eb.kills, eb.mortes]).toEqual([0, 1]); expect(ea.segundos).toBeGreaterThanOrEqual(2);
  });
  it('visitante não anota nada, e derrubar a si mesmo em outra aba não vale kill', () => {
    const c = new Contas(':memory:'), a = c.entra('a').conta; briga(0, 0, c); expect(c.estatisticas(a)).toEqual({ kills: 0, bots: 0, mortes: 0, segundos: 0 }); briga(a, a, c); expect(c.estatisticas(a).kills).toBe(0);
  });
  it('quem entra na conta no meio da partida passa a contar, só na aba dele', () => {
    const c = new Contas(':memory:'), a = c.entra('a').conta, room = briga(0, 0, c, (r) => { r.liga('', a); r.liga('abaA', a); }); expect(c.estatisticas(a).kills).toBe(1); expect([...room.fighters.values()].map((f) => f.conta)).toEqual([a, 0]);
  });
});

it('pedidos do menu: entra, vê, sai e apaga', async () => {
  const c = new Contas(':memory:'), ligou: unknown[] = [], p = new Portaria(c, google().g, (aba, conta) => ligou.push([aba, conta]), (conta) => ligou.push(['apagou', conta]));
  const http = createServer((q, r) => { if (!p.atende(q, r)) r.writeHead(404).end(); }); await new Promise<void>((ok) => http.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`, manda = (o: string, corpo: object, cookie = '', mais: Record<string, string> = {}) => fetch(`${url}/conta/${o}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...mais }, body: JSON.stringify(corpo) }), ve = async (cookie: string) => (await (await fetch(`${url}/conta`, { headers: { cookie } })).json() as { eu: unknown }).eu;
  try {
    expect((await manda('entrar', { bilhete: bilhete({}, {}, outro.privateKey) })).status).toBe(401); expect((await manda('entrar', {}, '', { 'content-type': 'text/plain' })).status).toBe(405); expect((await manda('entrar', { bilhete: 'x'.repeat(9000) })).status).toBe(400); expect((await fetch(`${url}/contagem`)).status).toBe(404);
    const r = await manda('entrar', { bilhete: bilhete(), sala: 'aba1' }, '', { 'x-forwarded-proto': 'https' }), set = r.headers.get('set-cookie')!, cookie = set.split(';')[0]; expect(r.status).toBe(200); for (const s of ['HttpOnly', 'SameSite=Lax', 'Secure']) expect(set).toContain(s);
    expect(ligou).toEqual([['aba1', 1]]); expect(await ve(cookie)).toMatchObject({ kills: 0 }); expect(await ve('bichos-conta=' + 'a'.repeat(64))).toBeNull();
    await manda('sair', { sala: 'aba1' }, cookie); expect(await ve(cookie)).toBeNull();
    const de = (await manda('entrar', { bilhete: bilhete() })).headers.get('set-cookie')!.split(';')[0]; c.kill(1, false); c.grava(); await manda('apagar', {}, de); expect(await ve(de)).toBeNull(); expect(ligou.at(-1)).toEqual(['apagou', 1]); expect(c.estatisticas(c.entra('123').conta).kills).toBe(0);
  } finally { http.close(); c.fecha(); }
});

it('textos das estatísticas', () => { expect(tempoJogado(59)).toBe('0 min'); expect(tempoJogado(3720)).toBe('1 h 2 min'); expect(porMorte({ kills: 5, bots: 9, mortes: 2, segundos: 0 })).toBe('2,5'); expect(porMorte({ kills: 3, bots: 0, mortes: 0, segundos: 0 })).toBe('3'); });
