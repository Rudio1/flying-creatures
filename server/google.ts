import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';

/** Confere o bilhete que o Google entrega ao navegador. Nada do que o navegador diz vale sem a assinatura do Google. */
const CHAVES = 'https://www.googleapis.com/oauth2/v3/certs';
type Chave = JsonWebKey & { kid?: string };
const busca = async () => { const r = await fetch(CHAVES, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error(`Google respondeu ${r.status}`); return (await r.json() as { keys: Chave[] }).keys; };

export class Google {
  private chaves = new Map<string, KeyObject>(); private buscadas = -Infinity; private buscando: Promise<void> | null = null;
  constructor(readonly cliente: string, private pega: () => Promise<Chave[]> = busca, private agora = () => Date.now()) {}

  /** O Google troca as chaves de tempos em tempos. Chave desconhecida busca de novo, no máximo uma vez por minuto. */
  private async chave(kid: string) {
    const velhas = this.agora() - this.buscadas;
    if (velhas > 6 * 3600e3 || (!this.chaves.has(kid) && velhas > 60e3)) {
      this.buscando ??= this.pega().then((l) => { this.chaves = new Map(l.map((k) => [k.kid ?? '', createPublicKey({ key: k, format: 'jwk' })])); this.buscadas = this.agora(); }).finally(() => { this.buscando = null; });
      await this.buscando;
    }
    return this.chaves.get(kid);
  }
  /** Devolve o número da conta Google, que nunca muda, ou null se o bilhete não vale. Erro de rede estoura, para não parecer bilhete falso. */
  async confere(bilhete: string): Promise<string | null> {
    const partes = bilhete.split('.'); if (partes.length !== 3) return null;
    let topo, dados; try { [topo, dados] = partes.slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url').toString())); } catch { return null; }
    if (topo?.alg !== 'RS256' || typeof topo.kid !== 'string' || !dados) return null;
    const chave = await this.chave(topo.kid); if (!chave || !verify('RSA-SHA256', Buffer.from(`${partes[0]}.${partes[1]}`), chave, Buffer.from(partes[2], 'base64url'))) return null;
    const s = this.agora() / 1000; if (dados.aud !== this.cliente || !['accounts.google.com', 'https://accounts.google.com'].includes(dados.iss)) return null;
    if (!(dados.exp > s - 30) || !(dados.iat < s + 300) || typeof dados.sub !== 'string' || !dados.sub) return null;
    return dados.sub;
  }
}
