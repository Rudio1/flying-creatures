import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { CONTA, type RespostaConta } from '../src/net/conta';
import { PATH, type ToServer } from '../src/net/protocol';
import { KINDS } from '../src/sim/kinds';
import { Contas } from './contas';
import { Google } from './google';
import { Portaria } from './portaria';
import { DEFAULTS, Room, type Options } from './room';

const number = (key: string, fallback: number, lo: number, hi: number) => { const v = Number(process.env[key] || NaN); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback; };
/** Ajustes do servidor, por variável de ambiente. */
export const fromEnv = (): Options => ({ bots: number('BOTS', DEFAULTS.bots, 0, 9), pace: number('RITMO_BOTS', DEFAULTS.pace, 70, 200), day: number('MINUTOS_DIA', DEFAULTS.day, 1, 120), max: number('MAX_JOGADORES', DEFAULTS.max, 1, 50), aim: number('MIRA_BOTS', DEFAULTS.aim, 0, 3), giant: number('POMBAO', DEFAULTS.giant, 0, 10) });

/** Login e banco só existem com `GOOGLE_CLIENTE`. Se o banco não abrir, o jogo segue sem eles. */
function abreContas() {
  if (!process.env.GOOGLE_CLIENTE) return null;
  try { return new Contas(process.env.BANCO || 'dados/contas.db'); } catch (e) { console.error('Sem login: o banco das estatísticas não abriu.', e instanceof Error ? e.message : e); return null; }
}

/** Liga a partida num servidor HTTP que já existe. */
export function attach(http: Pick<Server, 'on' | 'off'>, opts: Options = fromEnv(), alone = false) {
  const contas = abreContas(), room = new Room(opts, contas ?? undefined), portaria = contas && new Portaria(contas, new Google(process.env.GOOGLE_CLIENTE!), (aba, conta) => room.liga(aba, conta), (conta) => room.desliga(conta)), wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  const upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (req.url?.split('?')[0] === PATH) wss.handleUpgrade(req, socket, head, (ws) => accept(ws, req)); else if (alone) socket.destroy();
  };
  http.on('upgrade', upgrade);

  function accept(ws: WebSocket, req: IncomingMessage) {
    if (wss.clients.size > room.max * 2 + 10) { ws.close(); return; }
    let id = 0, alive = true, budget = 120; const hello = setTimeout(() => { if (!id) ws.close(); }, 10e3);
    // Posição velha não interessa: se a conexão engasgar, pula em vez de acumular.
    const peer = { send: (d: string | Uint8Array) => { if (ws.readyState === ws.OPEN && (typeof d === 'string' || ws.bufferedAmount < 64e3)) ws.send(d); }, close: () => { id = 0; ws.close(); } };
    const refill = setInterval(() => { budget = 120; }, 1000), beat = setInterval(() => { if (!alive) ws.terminate(); alive = false; if (ws.readyState === ws.OPEN) ws.ping(); }, 15e3);
    ws.on('pong', () => { alive = true; }); ws.on('error', () => ws.terminate());
    ws.on('close', () => { clearTimeout(hello); clearInterval(refill); clearInterval(beat); if (id) room.leave(id); });
    ws.on('message', (data, binary) => {
      if (--budget < 0) return; const bytes = data as Buffer;
      if (binary) { if (id) room.pose(id, bytes); return; }
      let m: ToServer; try { m = JSON.parse(bytes.toString()); } catch { return; }
      if (id) room.message(id, m);
      else if (m?.t === 'entrar' && KINDS.includes(m.kind)) { id = room.join(peer, String(m.name ?? ''), m.kind, String(m.token ?? '').slice(0, 64), portaria?.quem(req)); if (!id) ws.close(); }
    });
  }

  const STEP = 1 / 60; let last = performance.now(), acc = 0;
  const timer = setInterval(() => { const now = performance.now(); acc = Math.min(0.1, acc + (now - last) / 1000); last = now; while (acc >= STEP) { acc -= STEP; room.step(STEP); } }, 8);
  return {
    room,
    /** Resumo público, para o menu e para a hospedagem saber que está no ar. */
    status: () => JSON.stringify({ jogando: room.humans.length, vagas: room.max }),
    /** Pedidos do menu sobre a conta. Devolve false se o pedido não é disso. */
    conta(req: IncomingMessage, res: ServerResponse) {
      if (portaria) return portaria.atende(req, res); if ((req.url ?? '').split('?')[0] !== CONTA) return false;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ google: null, eu: null } satisfies RespostaConta)); return true;
    },
    close() { clearInterval(timer); http.off('upgrade', upgrade); for (const c of wss.clients) c.terminate(); wss.close(); contas?.fecha(); },
  };
}
