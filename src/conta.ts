import { CONTA, type Estatisticas, type RespostaConta } from './net/conta';

/** Login com Google no menu, opcional. Sem o servidor configurado, nada disto aparece. */
interface GoogleId { initialize(o: { client_id: string; callback(r: { credential: string }): void }): void; renderButton(onde: HTMLElement, o: object): void; disableAutoSelect(): void }
const google = () => (window as unknown as { google?: { accounts: { id: GoogleId } } }).google?.accounts.id;

export const tempoJogado = (s: number) => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
/** Derrubadas de gente para cada morte. Sem morrer, vale o próprio número de derrubadas. */
export const porMorte = (e: Estatisticas) => (e.kills / Math.max(1, e.mortes)).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

const novo = <K extends keyof HTMLElementTagNameMap>(tag: K, texto = '') => { const e = document.createElement(tag); e.textContent = texto; return e; };

export class Conta {
  private script: Promise<void> | null = null; private eu: Estatisticas | null = null; private vez = 0; private temBotao = false;
  constructor(private caixa: HTMLElement, /** Qual aba é esta, para a partida já aberta começar a contar na conta. */ private aba: () => string) {}

  async atualiza() { await this.pede(''); }
  private async pede(o: string, corpo?: object) {
    const vez = ++this.vez;
    try {
      const r = await fetch(CONTA + o, corpo && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...corpo, sala: this.aba() }) });
      if (!r.ok && r.status !== 401) throw new Error(`${r.status}`); const m = await r.json() as RespostaConta; if (vez !== this.vez) return;
      this.caixa.hidden = !m.google; if (!m.google) return; this.eu = m.eu; if (m.eu) this.mostra(m.eu); else await this.convida(m.google, r.status === 401);
    } catch { if (corpo && vez === this.vez) this.avisa('Não deu certo. Tente de novo.'); }
  }
  private avisa(texto: string) { let p = this.caixa.querySelector<HTMLElement>('[role=alert]'); if (!p) { p = novo('p'); p.setAttribute('role', 'alert'); this.caixa.append(p); } p.textContent = texto; }

  private async convida(cliente: string, recusado: boolean) {
    if (!this.temBotao) {
      const onde = novo('div'); this.caixa.replaceChildren(novo('p', 'Entre para guardar suas estatísticas. Se não quiser, é só jogar.'), onde); this.temBotao = true;
      try {
        await (this.script ??= new Promise<void>((ok, erro) => { const s = novo('script'); s.src = 'https://accounts.google.com/gsi/client?hl=pt-BR'; s.async = true; s.onload = () => ok(); s.onerror = () => { s.remove(); erro(new Error('script')); }; document.head.append(s); })
          .then(() => google()!.initialize({ client_id: cliente, callback: (r) => { void this.pede('/entrar', { bilhete: r.credential }); } })));
        google()!.renderButton(onde, { theme: 'filled_black', shape: 'pill', size: 'large', text: 'signin_with', locale: 'pt-BR' });
      } catch { this.script = null; this.temBotao = false; if (!this.eu) this.avisa('O login do Google não abriu. Dá para jogar sem ele.'); }
    }
    if (recusado) this.avisa('O Google não confirmou a entrada. Tente de novo.');
  }
  private mostra(e: Estatisticas) {
    this.temBotao = false; const lista = novo('ul');
    for (const [valor, nome] of [[`${e.kills}`, 'kills em gente'], [`${e.bots}`, 'kills em bots'], [`${e.mortes}`, 'mortes'], [porMorte(e), 'kills por morte'], [tempoJogado(e.segundos), 'jogando']]) { const li = novo('li'); li.append(novo('b', valor), novo('span', nome)); lista.append(li); }
    const botoes = novo('div'), sair = novo('button', 'Sair da conta'), apagar = novo('button', 'Apagar conta'); sair.type = apagar.type = 'button'; botoes.append(sair, apagar);
    sair.onclick = () => { google()?.disableAutoSelect(); void this.pede('/sair', {}); };
    apagar.onclick = () => { if (!apagar.dataset.certeza) { apagar.dataset.certeza = '1'; apagar.textContent = 'Apagar tudo mesmo?'; return; } void this.pede('/apagar', {}); };
    this.caixa.replaceChildren(novo('h2', 'Minhas estatísticas'), lista, botoes);
  }
}
