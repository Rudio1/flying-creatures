import type { GunId } from '../sim/combat';
import type { Kind } from '../sim/kinds';
import { packPose, PATH, unpackSnapshot, type Pose, type Snapshot, type ToClient, type ToServer } from './protocol';

export type LinkState = 'fora' | 'entrando' | 'dentro' | 'caiu' | 'cheia';

/** Conexão com a partida. Se cair, tenta de novo sozinha e mantém as kills. */
export class Link {
  state: LinkState = 'fora'; id = 0;
  private ws: WebSocket | null = null; private wanted: { name: string; kind: Kind } | null = null; private tries = 0; private timer = 0; private shift = NaN; private recent: number[] = [];
  constructor(private on: { state(s: LinkState): void; message(m: ToClient): void; snapshot(s: Snapshot): void }) {}

  /** Só desta aba: duas abas são duas pessoas. */
  private get token() {
    try { let t = sessionStorage.getItem('bichos-sala'); if (!t) sessionStorage.setItem('bichos-sala', (t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))); return t; } catch { return ''; }
  }
  private set(s: LinkState) { if (s !== this.state) { this.state = s; this.on.state(s); } }
  enter(name: string, kind: Kind) {
    this.wanted = { name, kind };
    if (this.state === 'dentro') this.send({ t: 'entrar', name, kind, token: this.token }); else if (this.state !== 'entrando') { this.tries = 0; this.open(); }
  }
  private open() {
    clearTimeout(this.timer); this.set(this.tries ? 'caiu' : 'entrando'); this.shift = NaN; this.recent = [];
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${PATH}`); ws.binaryType = 'arraybuffer'; let full = false;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'entrar', ...this.wanted!, token: this.token } satisfies ToServer));
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') { const s = unpackSnapshot(new Uint8Array(e.data as ArrayBuffer)); this.tune(s.time - performance.now()); this.on.snapshot(s); return; }
      const m = JSON.parse(e.data) as ToClient;
      if (m.t === 'oi') { this.id = m.id; this.tries = 0; this.set('dentro'); } else if (m.t === 'cheia') { full = true; this.set('cheia'); }
      this.on.message(m);
    };
    ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.id = 0; if (full) return; this.tries++; this.set('caiu'); this.timer = window.setTimeout(() => this.open(), Math.min(5000, 500 * this.tries)); };
  }
  private send(m: ToServer) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  kind(kind: Kind) { if (this.wanted) this.wanted.kind = kind; if (this.state === 'dentro') this.send({ t: 'bicho', kind }); }
  hit(id: number, gun: GunId, n: number, ouro = false) { this.send({ t: 'acerto', id, gun, n, ...(ouro && { ouro }) }); }
  /** Só o servidor de desenvolvimento obedece. */
  bots(parados: boolean) { this.send({ t: 'bots', parados }); }
  /** Pula para a próxima noite. Também só no desenvolvimento. */
  hora() { this.send({ t: 'hora' }); }
  luz(id: number) { this.send({ t: 'luz', id }); }
  pigeon() { this.send({ t: 'pombo' }); }
  pose(p: Pose) { if (this.ws?.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 8000) this.ws.send(packPose(p)); }
  /** Acerta o relógio pelas notícias mais rápidas dos últimos 2 segundos, aos poucos para ninguém dar tranco. */
  private tune(offset: number) {
    this.recent.push(offset); if (this.recent.length > 60) this.recent.shift();
    const want = Math.max(...this.recent), gap = want - this.shift; this.shift = Math.abs(gap) < 250 ? this.shift + gap * 0.04 : want;
  }
  /** Hora do servidor no quadro atual, com um atraso pequeno para sempre haver duas posições entre as quais deslizar. */
  now(frame: number, delay = 100) { return frame + this.shift - delay; }
}
