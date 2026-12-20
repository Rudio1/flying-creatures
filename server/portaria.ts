import type { IncomingMessage, ServerResponse } from 'node:http';
import { CONTA, type RespostaConta } from '../src/net/conta';
import { Contas, DIAS } from './contas';
import { Google } from './google';

const BISCOITO = 'bichos-conta';
const chaveDe = (req: IncomingMessage) => /(?:^|;\s*)bichos-conta=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1] ?? '';
const corpo = async (req: IncomingMessage) => { let s = ''; for await (const p of req) { s += p; if (s.length > 8192) throw new Error('grande demais'); } return JSON.parse(s) as { bilhete?: unknown; sala?: unknown }; };

/** Login: quem é a pessoa desta conexão, e os pedidos do menu em `/conta`. */
export class Portaria {
  constructor(private contas: Contas, private google: Google, /** Avisa a sala que a pessoa desta aba entrou na conta, ou saiu (zero). */ private liga: (aba: string, conta: number) => void, private desliga: (conta: number) => void) {}
  quem(req: IncomingMessage) { return this.contas.quem(chaveDe(req)); }

  /** Cuida do pedido, se for daqui. */
  atende(req: IncomingMessage, res: ServerResponse): boolean {
    const url = (req.url ?? '/').split('?')[0]; if (url !== CONTA && !url.startsWith(`${CONTA}/`)) return false;
    this.responde(url.slice(CONTA.length), req, res).catch((e) => { console.error('Conta:', e instanceof Error ? e.message : e); if (!res.headersSent) res.writeHead(500); res.end(); }); return true;
  }
  private async responde(o: string, req: IncomingMessage, res: ServerResponse) {
    const manda = (conta: number, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ google: this.google.cliente, eu: conta ? this.contas.estatisticas(conta) : null } satisfies RespostaConta)); };
    const biscoito = (chave: string) => res.setHeader('set-cookie', `${BISCOITO}=${chave}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${chave ? DIAS * 86400 : 0}${String(req.headers['x-forwarded-proto'] ?? '').startsWith('https') ? '; Secure' : ''}`);
    if (o === '' && req.method === 'GET') { manda(this.quem(req)); return; }
    // Outro site não consegue mandar JSON para cá sem o navegador pedir licença, e nós nunca damos.
    if (req.method !== 'POST' || !String(req.headers['content-type'] ?? '').startsWith('application/json')) { res.writeHead(405).end(); return; }
    let m; try { m = await corpo(req); } catch { res.writeHead(400).end(); return; } const aba = typeof m?.sala === 'string' ? m.sala.slice(0, 64) : '', chave = chaveDe(req);
    if (o === '/entrar') {
      const google = typeof m?.bilhete === 'string' ? await this.google.confere(m.bilhete) : null; if (!google) { manda(0, 401); return; }
      if (chave) this.contas.sai(chave); const e = this.contas.entra(google); biscoito(e.chave); this.liga(aba, e.conta); manda(e.conta);
    } else if (o === '/sair') { this.contas.sai(chave); biscoito(''); this.liga(aba, 0); manda(0); }
    else if (o === '/apagar') { const conta = this.contas.quem(chave); if (conta) { this.desliga(conta); this.contas.apaga(conta); } biscoito(''); manda(0); }
    else res.writeHead(404).end();
  }
}
