import { semitons } from './briga';
import type { GunId } from './sim/combat';
import type { Marca } from './sim/recarga';
import type { Kind } from './sim/kinds';

/** Som de cada arma, baixo de propósito: volume, teto do estalo, duração em segundos e corte do agudo em Hz. */
const GUN_LEVEL: Record<GunId, { level: number; peak: number }> = {
  fuzil: { level: 0.1, peak: 0.6 }, smg: { level: 0.12, peak: 0.6 }, shotgun: { level: 0.14, peak: 0.6 },
};

/** Gravações da fase "sentir a briga", do ElevenLabs. Volume do trecho mais forte e teto do estalo. Medidos para ficar nesta ordem, do mais presente para o menos: levei tiro, raspando, passou, acerto e o resto. */
const GRAVADOS: Record<string, { level: number; peak: number }> = {
  raspando: { level: 0.117, peak: 0.6 }, passou: { level: 0.087, peak: 0.6 }, acerto: { level: 0.114, peak: 0.5 }, fim: { level: 0.107, peak: 0.5 }, coracao: { level: 0.022, peak: 0.4 }, fio: { level: 0.017, peak: 0.2 },
  // Fase 2: dash de cada bicho, arma dourada e a descida de quem nasce. Nenhum avisa perigo, então saem junto do resto do jogo.
  // Fase 3: a cidade. Bala na parede repete muito, então fica bem baixa. Chuva e gerador tocam em volta contínua, atrás de tudo.
  vidro: { level: 0.07, peak: 0.6 }, 'bala-tijolo': { level: 0.034, peak: 0.4 }, 'bala-reboco': { level: 0.034, peak: 0.4 }, 'bala-madeira': { level: 0.034, peak: 0.4 }, 'bala-metal': { level: 0.034, peak: 0.4 }, lampada: { level: 0.06, peak: 0.6 },
  chuva: { level: 0.014, peak: 0.12 }, 'trovao-1': { level: 0.13, peak: 0.8 }, 'trovao-2': { level: 0.15, peak: 0.9 }, 'trovao-3': { level: 0.14, peak: 0.8 }, chiado: { level: 0.075, peak: 0.6 }, raio: { level: 0.17, peak: 0.95 },
  gerador: { level: 0.03, peak: 0.25 }, 'gerador-estoura': { level: 0.15, peak: 0.9 }, 'energia-cai': { level: 0.11, peak: 0.8 }, 'energia-volta': { level: 0.085, peak: 0.7 },
  // Fase 4: coisas que se mexem. O trem toca sempre, então de longe quase some. Só a buzina avisa perigo.
  trem: { level: 0.036, peak: 0.3 }, 'trem-longe': { level: 0.011, peak: 0.1 }, buzina: { level: 0.1, peak: 0.6 }, guindaste: { level: 0.016, peak: 0.14 }, 'guindaste-range': { level: 0.034, peak: 0.3 }, trilho: { level: 0.034, peak: 0.28 }, 'trilho-entra': { level: 0.08, peak: 0.6 },
  // Recarga: perto do ouvido, mas abaixo do tiro e dos avisos.
  'fuzil-tira': { level: 0.05, peak: 0.5 }, 'fuzil-poe': { level: 0.07, peak: 0.6 }, 'fuzil-ferrolho': { level: 0.075, peak: 0.6 }, 'smg-tira': { level: 0.045, peak: 0.5 }, 'smg-poe': { level: 0.06, peak: 0.6 }, 'smg-ferrolho': { level: 0.065, peak: 0.6 }, 'shotgun-cartucho': { level: 0.055, peak: 0.5 }, 'shotgun-bomba': { level: 0.085, peak: 0.7 }, seco: { level: 0.05, peak: 0.5 },
  'dash-gato': { level: 0.043, peak: 0.9 }, 'dash-cachorro': { level: 0.09, peak: 0.9 }, 'dash-sapo': { level: 0.091, peak: 0.7 }, 'dash-rato': { level: 0.078, peak: 0.6 }, acende: { level: 0.133, peak: 0.9 }, apaga: { level: 0.035, peak: 0.5 }, brilho: { level: 0.048, peak: 0.6 }, descida: { level: 0.058, peak: 0.6 },
};
/** Gravações que tocam em volta contínua. */
const LACOS = ['fio', 'chuva', 'gerador', 'trem', 'trem-longe', 'guindaste', 'trilho'];
/** Força do eco, já descontado o que ele perde na conta. Quanto do som do jogo volta como eco dentro de um vão. Os avisos ecoam bem menos, para o lado deles não se perder. */
const ECO = { jogo: 7, aviso: 1.2 };
/** Corte do agudo do resto do jogo quando a pessoa está com pouca vida, em Hz. */
const ABAFADO = 2400;
interface Gravado { buffer: AudioBuffer; start: number; fix: number; /** Segundos do começo até o ponto mais forte. */ pico: number }
/** Som que ainda está tocando e muda de lado. */
export interface Andando { lado(v: number): void }

/** Os sons novos são gravados. Os mais antigos ainda são gerados na hora. O vento acompanha a velocidade. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private gunOut!: GainNode;
  /** Saída do que avisa perigo. Não abafa com pouca vida, quase não ecoa e faz o resto baixar por um instante. */
  private aviso!: GainNode; private abafa: BiquadFilterNode[] = []; private fundo: GainNode[] = []; private ecoJogo!: GainNode; private ecoAviso!: GainNode; private abafado = false; private ecoando = false;
  private noise!: AudioBuffer; private wind: { gain: GainNode; filter: BiquadFilterNode } | null = null; private windFix = 1; private windLevel = 0.5; private level = 0.7;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.level;
    const limit = c.createDynamicsCompressor(), geral = this.camada(c); this.out.connect(geral.entra); geral.sai.connect(limit).connect(c.destination);
    // As armas têm saída própria. O compressor de cima achataria o estalo do tiro, então aqui ele só segura o excesso.
    const guard = c.createDynamicsCompressor(); guard.threshold.value = -8; guard.knee.value = 4; guard.attack.value = 0.002; guard.release.value = 0.08; this.gunOut = c.createGain(); this.gunOut.gain.value = this.level; const rumble = c.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 40; // grave que não se ouve, mas se acumula na rajada
    const armas = this.camada(c); this.gunOut.connect(rumble).connect(armas.entra); armas.sai.connect(guard).connect(c.destination);
    // O que avisa perigo passa por fora de tudo isso, só com um freio para não estourar.
    const teto = c.createDynamicsCompressor(); teto.threshold.value = -6; teto.knee.value = 4; teto.attack.value = 0.002; teto.release.value = 0.1; this.aviso = c.createGain(); this.aviso.gain.value = this.level; this.aviso.connect(teto).connect(c.destination);
    this.liga(c, geral.entra);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    void this.loadWind(c); for (const g of Object.keys(GUN_LEVEL) as GunId[]) void this.loadGun(c, g); for (const n of Object.keys(GRAVADOS)) void this.carrega(c, n);
  }
  /** Caminho de saída que sabe baixar e abafar. Aberto, deixa o som passar igual. */
  private camada(c: AudioContext) {
    const entra = c.createGain(), sai = c.createBiquadFilter(); sai.type = 'lowpass'; sai.Q.value = 0; sai.frequency.value = this.abafado ? ABAFADO : c.sampleRate / 2; entra.connect(sai); this.fundo.push(entra); this.abafa.push(sai); return { entra, sai };
  }
  /** Eco dos vãos: batidas curtas nas duas paredes e uma cauda que some em menos de um segundo. */
  private liga(c: AudioContext, volta: AudioNode) {
    const n = Math.round(c.sampleRate * 0.9), b = c.createBuffer(2, n, c.sampleRate), eco = c.createConvolver(), corta = c.createBiquadFilter(); corta.type = 'highpass'; corta.frequency.value = 220;
    for (const ch of [0, 1]) {
      const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.16 * Math.exp((-6 * i) / n) * Math.min(1, i / (c.sampleRate * 0.02));
      for (const [ms, v] of ch ? [[31, 0.7], [58, 0.45], [97, 0.3], [149, 0.18]] : [[22, 0.8], [47, 0.5], [83, 0.32], [131, 0.2]]) d[Math.round((c.sampleRate * ms) / 1000)] += v;
    }
    eco.buffer = b; this.ecoJogo = c.createGain(); this.ecoAviso = c.createGain(); this.ecoJogo.gain.value = this.ecoando ? ECO.jogo : 0; this.ecoAviso.gain.value = this.ecoando ? ECO.aviso : 0;
    this.out.connect(this.ecoJogo); this.gunOut.connect(this.ecoJogo); this.aviso.connect(this.ecoAviso); this.ecoJogo.connect(corta); this.ecoAviso.connect(corta); corta.connect(eco).connect(volta);
  }
  /** Entrou ou saiu de um vão. A passagem leva uns 0,2 segundo, para não estalar em quem cruza rápido. */
  vao(dentro: boolean) {
    if (!this.ctx || dentro === this.ecoando) return; this.ecoando = dentro; const t = this.ctx.currentTime; this.ecoJogo.gain.setTargetAtTime(dentro ? ECO.jogo : 0, t, 0.07); this.ecoAviso.gain.setTargetAtTime(dentro ? ECO.aviso : 0, t, 0.07);
  }
  /** Pouca vida: abafa o jogo, menos o que avisa perigo. */
  fraqueza(on: boolean) { if (!this.ctx || on === this.abafado) return; this.abafado = on; for (const f of this.abafa) f.frequency.setTargetAtTime(on ? ABAFADO : this.ctx.sampleRate / 2, this.ctx.currentTime, on ? 0.15 : 0.3); }
  /** Baixa o resto por um instante, para o aviso aparecer mesmo no meio do tiroteio. */
  private abre(quanto: number, tempo: number) { if (!this.ctx) return; const t = this.ctx.currentTime; for (const g of this.fundo) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(quanto, t, 0.025); g.gain.setTargetAtTime(1, t + tempo, 0.12); } }
  private gravados = new Map<string, Gravado>();
  /** Gravação nova: corta o silêncio do começo, iguala o volume pelo trecho mais forte e guarda onde ele fica. */
  private async carrega(c: AudioContext, nome: string) {
    let buffer = this.mono(c, await c.decodeAudioData(await (await fetch(`/sons/${nome}.mp3`)).arrayBuffer())); if (LACOS.includes(nome)) buffer = this.emenda(c, this.nivela(buffer));
    const d = buffer.getChannelData(0), { level, peak } = GRAVADOS[nome]; let top = 0; for (const v of d) top = Math.max(top, Math.abs(v));
    let on = 0; while (on < d.length && Math.abs(d[on]) < top * 0.05) on++; on = Math.max(0, on - Math.round(c.sampleRate * 0.002));
    // O grave fundo engana a medida, porque quase não se ouve. A conta é feita sem ele.
    const n = Math.round(c.sampleRate * 0.04), a = Math.exp((-2 * Math.PI * 120) / c.sampleRate); let low = 0, sum = 0, best = 0, where = on; const e = new Float32Array(d.length);
    for (let i = on; i < d.length; i++) { low = a * low + (1 - a) * d[i]; e[i] = (d[i] - low) ** 2; sum += e[i] - (i - n >= on ? e[i - n] : 0); if (sum > best) { best = sum; where = i; } }
    this.gravados.set(nome, { buffer, start: LACOS.includes(nome) ? 0 : on / c.sampleRate, fix: Math.min(level / Math.max(0.0008, Math.sqrt(best / n)), peak / Math.max(0.002, top)), pico: Math.max(0, (where - n / 2 - on) / c.sampleRate) });
  }
  /** Um canal só: o lado de cada som é o jogo que decide. */
  private mono(c: AudioContext, b: AudioBuffer) {
    if (b.numberOfChannels < 2) return b; const out = c.createBuffer(1, b.length, b.sampleRate), d = out.getChannelData(0), l = b.getChannelData(0), r = b.getChannelData(1); for (let i = 0; i < d.length; i++) d[i] = (l[i] + r[i]) / 2; return out;
  }
  /** Deixa o volume parejo do começo ao fim. A gravação do fio cresce e some, e em volta contínua isso viraria uma onda. */
  private nivela(b: AudioBuffer) {
    const d = b.getChannelData(0), n = Math.round(b.sampleRate * 0.2), rms: number[] = []; for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let k = 0; k < n; k++) s += d[i + k] ** 2; rms.push(Math.sqrt(s / n)); }
    const meio = rms.reduce((a, v) => a + v, 0) / rms.length, ganho = rms.map((v) => Math.min(3, Math.max(0.4, meio / Math.max(1e-5, v))));
    for (let i = 0; i < d.length; i++) { const x = Math.min(ganho.length - 1, Math.max(0, i / n - 0.5)), j = Math.floor(x), k = x - j; d[i] *= ganho[j] * (1 - k) + (ganho[j + 1] ?? ganho[j]) * k; } return b;
  }
  /** Emenda o fim no começo, para a volta contínua não estalar. */
  private emenda(c: AudioContext, b: AudioBuffer) {
    const m = Math.round(c.sampleRate * 0.35), n = b.length - m, out = c.createBuffer(b.numberOfChannels, n, c.sampleRate);
    for (let ch = 0; ch < b.numberOfChannels; ch++) { const s = b.getChannelData(ch), d = out.getChannelData(ch); for (let i = 0; i < n; i++) { const k = i < m ? i / m : 1; d[i] = s[i] * Math.sqrt(k) + (i < m ? s[n + i] * Math.sqrt(1 - k) : 0); } } return out;
  }
  /** Toca uma gravação na saída dos avisos. `pula` começa mais adiante, com uma entrada macia. */
  private toca(nome: string, v: number, { lado = 0, tom = 1, pula = 0, espera = 0, saida = this.aviso as AudioNode } = {}): StereoPannerNode | null {
    const g = this.gravados.get(nome); if (!this.ctx || !g) return null; const c = this.ctx, t = c.currentTime + espera, s = c.createBufferSource(), k = c.createGain(), p = c.createStereoPanner();
    s.buffer = g.buffer; s.playbackRate.value = tom; p.pan.value = Math.max(-1, Math.min(1, lado)); k.gain.setValueAtTime(pula > 0 ? 0 : g.fix * v, t); if (pula > 0) k.gain.linearRampToValueAtTime(g.fix * v, t + 0.04);
    s.connect(k).connect(p).connect(saida); s.start(t, g.start + pula); return p;
  }
  /** Acerto: a mesma nota, subindo pela escala a cada acerto seguido. */
  nota(degrau: number) { const tom = 2 ** (semitons(degrau) / 12); this.toca('acerto', tom ** 0.4, { tom }); } // mais aguda, dura menos: ganha um pouco de força para não sumir
  /** Derrubou: o acorde que fecha a subida. */
  fim() { this.abre(0.6, 0.2); this.toca('fim', 1); }
  /** Bala que passou perto e errou. */
  raspando(lado: number, v = 1) { this.abre(0.7, 0.08); this.toca('raspando', v, { lado, tom: 0.9 + Math.random() * 0.2 }); }
  /** Alguém passou voando. O ponto mais forte da gravação cai `em` segundos à frente, que é quando ele está mais perto. */
  passou(v: number, em: number, lado: number): Andando | null {
    const g = this.gravados.get('passou'); if (!this.ctx || !g) return null; const c = this.ctx, tom = 0.9 + Math.random() * 0.2, sobra = g.pico - em * tom; // a gravação é uma só: a altura varia um pouco para não cansar
    const p = this.toca('passou', v, { lado, tom, pula: Math.max(0, sobra), espera: Math.max(0, -sobra) / tom }); if (!p) return null; this.abre(1 - 0.45 * v, em + 0.12);
    return { lado: (k) => p.pan.setTargetAtTime(Math.max(-1, Math.min(1, k)), c.currentTime, 0.02) };
  }
  /** Dash, com o som de cada bicho. */
  dash(kind: Kind, v = 1, lado = 0) { this.toca(`dash-${kind}`, v, { lado, tom: 0.96 + Math.random() * 0.08, saida: this.out }); }
  /** Arma dourada: acendeu, encheu de novo ou apagou. */
  acende(v = 1) { this.toca('acende', v, { saida: this.out }); }
  apaga() { this.toca('apaga', 1, { saida: this.out }); }
  /** Brilho por cima do tiro dourado. Bem baixo, porque repete. */
  brilho(v = 1, lado = 0) { this.toca('brilho', v, { lado, tom: 0.94 + Math.random() * 0.12, saida: this.out }); }
  /** Nasceu caindo do céu. */
  descida() { this.toca('descida', 1, { saida: this.out }); }
  /** Uma batida do coração. */
  bate(v: number) { this.toca('coracao', v, { tom: 1.2 }); }
  private corda: { s: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } | null = null;
  /** Fio esticado: volume de 0 a 1, altura da nota e tensão. Com volume zero, some e para de tocar. */
  fio(volume: number, tom = 1, tensao = 0) {
    const som = this.gravados.get('fio'); if (!this.ctx || !som) return; const c = this.ctx, t = c.currentTime;
    if (volume <= 0) { if (this.corda) { const { s, g } = this.corda; this.corda = null; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05); s.stop(t + 0.35); } return; }
    if (!this.corda) { const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = som.buffer; s.loop = true; s.playbackRate.value = tom; g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 900; s.connect(f).connect(g).connect(this.out); s.start(); this.corda = { s, g, f }; }
    // No fim, abre o agudo e treme cada vez mais depressa: vai soltar.
    const treme = tensao > 0 ? 1 - 0.35 * tensao * (0.5 + 0.5 * Math.sin(t * (30 + 25 * tensao))) : 1;
    this.corda.g.gain.setTargetAtTime(som.fix * volume * (1 + tensao) * treme, t, 0.03); this.corda.s.playbackRate.setTargetAtTime(tom, t, 0.12); this.corda.f.frequency.setTargetAtTime(900 + 2600 * tensao, t, 0.1);
  }
  private lacos = new Map<string, { s: AudioBufferSourceNode; g: GainNode; p: StereoPannerNode }>();
  /** Som em volta contínua, com volume de 0 a 1. Com zero, some e para de tocar. */
  private laco(nome: string, volume: number, lado = 0, tom = 1) {
    const som = this.gravados.get(nome); if (!this.ctx || !som) return; const c = this.ctx, t = c.currentTime; let l = this.lacos.get(nome);
    if (volume <= 0.002) { if (l) { this.lacos.delete(nome); l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, 0.15); l.s.stop(t + 0.9); } return; }
    if (!l) { l = { s: c.createBufferSource(), g: c.createGain(), p: c.createStereoPanner() }; l.s.buffer = som.buffer; l.s.loop = true; l.s.playbackRate.value = tom; l.g.gain.value = 0; l.p.pan.value = lado; l.s.connect(l.g).connect(l.p).connect(this.out); l.s.start(t, Math.random() * som.buffer.duration); this.lacos.set(nome, l); }
    l.g.gain.setTargetAtTime(som.fix * volume, t, 0.2); l.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, lado)), t, 0.08); l.s.playbackRate.setTargetAtTime(tom, t, 0.15);
  }
  /** Chuva na cidade inteira, bem baixa. */
  chuva(v: number) { this.laco('chuva', v); }
  /** Zumbido do gerador. Fica mais agudo conforme ele apanha. */
  gerador(v: number, lado = 0, ferido = 0) { this.laco('gerador', v, lado, 1 + ferido * 0.35); }
  /** Trem rodando: de perto e de longe são duas gravações, e uma entra enquanto a outra sai. */
  trem(perto: number, longe: number, lado: number) { this.laco('trem', perto, lado); this.laco('trem-longe', longe, lado); }
  /** Buzina. Para quem está no caminho do trem, é aviso de perigo. */
  buzina(v: number, lado: number, eu: boolean) { if (v < 0.04) return; if (eu) this.abre(0.55, 0.5); this.toca('buzina', v, { lado, saida: eu ? this.aviso : this.out }); }
  /** Motor do guindaste, só de perto, e o rangido de vez em quando. */
  guindaste(v: number, lado: number) { this.laco('guindaste', v, lado); }
  range(v: number, lado: number) { if (v > 0.04) this.toca('guindaste-range', v, { lado, tom: 0.85 + Math.random() * 0.25, saida: this.out }); }
  /** Raspando no trilho: mais agudo com a velocidade. */
  trilho(v: number, lado = 0, tom = 1) { this.laco('trilho', v, lado, tom); }
  entraNoTrilho(v = 1, lado = 0) { if (v > 0.04) this.toca('trilho-entra', v, { lado, tom: 0.95 + Math.random() * 0.1, saida: this.out }); }
  private batidas = 0;
  /** Bala batendo na cidade. De tudo que bate junto, só alguns soam, para não virar chiado. */
  bala(tipo: 'tijolo' | 'reboco' | 'madeira' | 'metal' | 'pedra', v: number, lado: number) {
    if (!this.ctx || v < 0.05 || this.ctx.currentTime < this.batidas) return; this.batidas = this.ctx.currentTime + 0.07; this.toca(`bala-${tipo === 'pedra' ? 'tijolo' : tipo}`, v, { lado, tom: 0.86 + Math.random() * 0.3, saida: this.out });
  }
  vidro(v: number, lado: number) { if (v > 0.04) this.toca('vidro', v, { lado, tom: 0.88 + Math.random() * 0.26, saida: this.out }); }
  /** Poste ou letreiro estourando, e o zumbido dele morrendo. */
  lampada(v: number, lado: number) { if (v > 0.04) this.toca('lampada', v, { lado, tom: 0.92 + Math.random() * 0.16, saida: this.out }); }
  estouroGerador(v: number, lado: number) { this.toca('gerador-estoura', v, { lado, saida: this.out }); }
  energia(volta: boolean) { this.toca(volta ? 'energia-volta' : 'energia-cai', 1, { saida: this.out }); }
  private ultimo = 0;
  /** Trovão: um dos três, sem repetir o anterior. Cobre o som dos tiros por um instante, mas não os avisos de perigo. */
  trovao(v = 1) {
    if (!this.ctx) return; this.ultimo = ((this.ultimo + 1 + Math.floor(Math.random() * 2)) % 3); this.toca(`trovao-${this.ultimo + 1}`, v, { tom: 0.92 + Math.random() * 0.16, lado: Math.random() * 0.8 - 0.4, saida: this.out }); const t = this.ctx.currentTime, g = this.fundo[1].gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - 0.5 * v, t, 0.08); g.setTargetAtTime(1, t + 1.3, 0.5);
  }
  /** O pelo arrepiou e o raio vem aí. Em mim, é aviso de perigo. Cresce até o raio cair, e devolve como calar, para quem saiu do lugar a tempo. */
  chiado(v: number, lado = 0, eu = false) { if (!this.ctx || v < 0.04) return () => {}; const c = this.ctx, corta = c.createGain(); corta.gain.setValueAtTime(0.3, c.currentTime); corta.gain.linearRampToValueAtTime(1, c.currentTime + 0.9); corta.connect(eu ? this.aviso : this.out); if (eu) this.abre(0.55, 0.9); this.toca('chiado', v, { lado, saida: corta }); return () => { const t = c.currentTime; corta.gain.cancelScheduledValues(t); corta.gain.setTargetAtTime(0, t, 0.04); }; }
  raio(v: number, lado = 0, eu = false) { if (v < 0.04) return; if (eu) this.abre(0.4, 0.5); this.toca('raio', v, { lado, tom: 0.95 + Math.random() * 0.1, saida: eu ? this.aviso : this.out }); }
  private tails = new Map<string, GainNode>();
  private guns = new Map<GunId, { buffer: AudioBuffer; start: number; fix: number }>();
  /** Tiro gravado. Corta o silêncio do começo, para sair junto do clique, e iguala o volume das armas. */
  private async loadGun(c: AudioContext, gun: GunId) {
    const buffer = await c.decodeAudioData(await (await fetch(`/sons/${gun}.mp3`)).arrayBuffer()), d = buffer.getChannelData(0); let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v));
    let on = 0; while (on < d.length && Math.abs(d[on]) < peak * 0.08) on++; on = Math.max(0, on - Math.round(c.sampleRate * 0.002));
    const n = Math.min(d.length - on, Math.round(c.sampleRate * 0.12)); let sum = 0; for (let i = 0; i < n; i++) sum += d[on + i] ** 2;
    this.guns.set(gun, { buffer, start: on / c.sampleRate, fix: Math.min(GUN_LEVEL[gun].level / Math.max(0.0008, Math.sqrt(sum / Math.max(1, n))), GUN_LEVEL[gun].peak / Math.max(0.002, peak)) });
  }
  /** Vento gravado, em volta contínua. O volume é medido e igualado, para nunca estourar. */
  private async loadWind(c: AudioContext) {
    const buffer = await c.decodeAudioData(await (await fetch('/sons/vento.mp3')).arrayBuffer()), d = buffer.getChannelData(0);
    let sum = 0; for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    this.windFix = 0.055 / Math.max(0.001, Math.sqrt(sum / d.length));
    // Dois tocadores em ritmos um pouco diferentes: a repetição não fica reconhecível.
    const low = c.createBiquadFilter(), filter = c.createBiquadFilter(), gain = c.createGain(); low.type = 'highpass'; low.frequency.value = 130; low.Q.value = 0.5; filter.type = 'lowpass'; filter.Q.value = 0.3; filter.frequency.value = 500; gain.gain.value = 0;
    for (const [rate, at] of [[1, 0], [0.94, buffer.duration / 2]]) { const source = c.createBufferSource(); source.buffer = buffer; source.loop = true; source.playbackRate.value = rate; source.connect(low); source.start(0, at); }
    low.connect(filter).connect(gain).connect(this.out); this.wind = { gain, filter };
  }
  volume(v: number) { this.level = v; if (this.ctx) this.out.gain.value = this.gunOut.gain.value = this.aviso.gain.value = v; }
  windVolume(v: number) { this.windLevel = v; }
  speed(s: number, quiet: boolean) {
    if (!this.ctx || !this.wind) return; const t = this.ctx.currentTime, k = quiet ? 0 : Math.min(1, Math.max(0, (s - 18) / 50));
    this.wind.gain.gain.setTargetAtTime(Math.pow(k, 1.5) * this.windFix * this.windLevel, t, 0.25);
    this.wind.filter.frequency.setTargetAtTime(500 + k * 2200, t, 0.4);
  }
  private hiss(len: number, f0: number, f1: number, vol: number, q = 1, type: BiquadFilterType = 'bandpass', para: AudioNode = this.out) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(para); s.start(t, Math.random()); s.stop(t + len);
  }
  private tone(len: number, f0: number, f1: number, vol: number, type: OscillatorType = 'sine', delay = 0, para: AudioNode = this.out) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(para); o.start(t); o.stop(t + len);
  }
  web(v = 1) { this.hiss(0.16, 900, 5200, 0.5 * v, 2.5); this.tone(0.09, 520, 1500, 0.12 * v, 'triangle'); if (v === 1) this.tone(0.07, 190, 90, 0.35, 'sine', 0.07); }
  /** Cada bicho gruda com um som: novelo, gancho de metal, língua molhada ou estalo de rabo. */
  grab(kind: Kind, v = 1) {
    if (kind === 'gato') this.web(v);
    else if (kind === 'cachorro') { this.hiss(0.09, 5200, 1800, 0.32 * v, 1.2); this.tone(0.05, 150, 70, 0.32 * v, 'square'); for (const [f, d] of [[2350, 0.09], [3480, 0.09], [1270, 0.1]]) this.tone(0.2, f, f * 0.985, 0.07 * v, 'triangle', d); }
    else if (kind === 'sapo') { this.tone(0.1, 210, 760, 0.26 * v, 'sine'); this.hiss(0.08, 700, 2600, 0.25 * v, 3); this.tone(0.07, 520, 130, 0.36 * v, 'sine', 0.08); }
    else { this.hiss(0.1, 1500, 7000, 0.34 * v, 2); this.tone(0.035, 1900, 500, 0.2 * v, 'square', 0.08); }
  }
  private voices = new Map<string, AudioBuffer>();
  /** Voz ao escolher. O sapo ainda não tem gravação e coaxa no sintetizador. */
  async voice(kind: Kind) {
    if (!this.ctx) return; const c = this.ctx;
    if (kind === 'sapo') { for (const d of [0, 0.2]) for (let i = 0; i < 6; i++) this.tone(0.035, 190 + i * 14, 120 + i * 10, 0.2, 'sawtooth', d + i * 0.024); return; }
    const url = `/sons/${{ gato: 'miado', cachorro: 'latido', rato: 'rato' }[kind]}.mp3`; let b = this.voices.get(url);
    if (!b) { b = await c.decodeAudioData(await (await fetch(url)).arrayBuffer()); this.voices.set(url, b); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = 0.6; s.connect(g).connect(this.out); s.start();
  }
  release(perfect: boolean) { this.hiss(0.22, 2600, 700, 0.3, 1); if (perfect) { this.tone(0.16, 880, 900, 0.1, 'triangle'); this.tone(0.24, 1320, 1330, 0.1, 'triangle', 0.07); } }
  /** Entrou na corrente de ar: um sopro macio e curto, que abre, sobe e acaba. Nada fica tocando. */
  gust() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.Q.value = 0.4;
    f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.2); f.frequency.exponentialRampToValueAtTime(420, t + 0.55);
    g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(0.26, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.55); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + 0.56);
    this.tone(0.3, 170, 390, 0.07);
  }
  jump() { this.hiss(0.12, 500, 1500, 0.22); this.tone(0.1, 260, 480, 0.12); }
  land(k: number) { this.tone(0.15, 130, 48, 0.25 + k * 0.5); this.hiss(0.13, 900, 250, 0.16 + k * 0.4, 0.7, 'lowpass'); }
  wall() { this.hiss(0.1, 1400, 500, 0.3, 0.9); this.tone(0.08, 210, 110, 0.2); }
  step() { this.hiss(0.045, 1500, 600, 0.07, 1); }
  /** Cada tiro encurta a cauda do anterior de quem atirou. O último da rajada soa inteiro. */
  shot(gun: GunId, v = 1, who = 'eu', { lado = 0, corte = 0, limpo = false }: { /** De -1, à esquerda, a 1, à direita. */ lado?: number; /** Tiro de longe: corta o agudo acima disto, em Hz. */ corte?: number; /** Tiro de quem acertou você: sai junto dos avisos. */ limpo?: boolean } = {}) {
    const g = this.guns.get(gun); if (!this.ctx || !g) return; const c = this.ctx, s = c.createBufferSource(), k = c.createGain();
    s.buffer = g.buffer; s.playbackRate.value = 0.97 + Math.random() * 0.06; k.gain.value = g.fix * v; s.connect(k); let fim: AudioNode = k;
    if (corte) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0; f.frequency.value = corte; fim = fim.connect(f); } if (who !== 'eu') { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, lado)); fim = fim.connect(p); }
    fim.connect(limpo ? this.aviso : this.gunOut); s.start(0, g.start);
    this.tails.get(who)?.gain.setTargetAtTime(0, c.currentTime, 0.03); this.tails.set(who, k); s.onended = () => { if (this.tails.get(who) === k) this.tails.delete(who); };
  }
  /** Barulho de cada parte da recarga. Quem está perto também ouve a dos outros. No pente e no cartucho, pula o começo comprido da gravação, para a batida cair junto da mão. Ferrolho e bomba são duas batidas e tocam inteiros. */
  recarga(gun: GunId, m: Marca, v = 1, lado = 0) { const nome = `${gun}-${m}`, pula = m === 'ferrolho' || m === 'bomba' ? 0 : Math.max(0, (this.gravados.get(nome)?.pico ?? 0) - 0.08); if (v > 0.04) this.toca(nome, v, { lado, pula, tom: 0.97 + Math.random() * 0.06, saida: this.out }); }
  /** Clicou sem bala. */
  seco() { this.toca('seco', 1, { saida: this.out }); }
  swap() { this.hiss(0.05, 2400, 1200, 0.12, 2); this.tone(0.04, 420, 300, 0.07, 'triangle', 0.05); }
  /** Levou tiro. Sai do lado de quem acertou, junto dos avisos. */
  hurt(lado = 0) { if (!this.ctx) return; this.abre(0.6, 0.06); const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, lado)); p.connect(this.aviso); this.tone(0.09, 240, 90, 0.6, 'square', 0, p); this.hiss(0.08, 900, 300, 0.45, 1, 'bandpass', p); }
  pop() { this.tone(0.12, 500, 1500, 0.28, 'triangle'); this.tone(0.2, 1000, 2100, 0.16, 'triangle', 0.08); this.hiss(0.2, 1800, 500, 0.4); }
  /** Quicou no toldo: mola de lona. Provisório. */
  boing(v = 1) { this.tone(0.1, 150, 70, 0.5 * v); this.tone(0.42, 190, 620, 0.26 * v, 'triangle', 0.02); this.tone(0.3, 285, 900, 0.1 * v, 'sine', 0.05); this.hiss(0.1, 900, 300, 0.25 * v, 0.8, 'lowpass'); }
  /** Arrulho grave do pombo gigante. Provisório. */
  coo(v = 1) { for (const [d, f, l] of [[0, 150, 0.3], [0.36, 190, 0.5], [0.92, 140, 0.45]]) { this.tone(l, f, f * 0.82, 0.3 * v, 'triangle', d); this.tone(l, f * 2.02, f * 1.6, 0.08 * v, 'sine', d); } }
  /** O pombo gigante estourou: um baque bem mais fundo e comprido. */
  boom(v = 1) { this.tone(0.75, 120, 30, 0.75 * v); this.hiss(0.9, 1800, 130, 0.6 * v, 0.5, 'lowpass'); this.puff(v * 0.8); }
  /** Buzina de carrinho: dois toques curtos, ou um comprido quando o carro apanha. */
  horn(v: number, pitch: number, long = false) { for (const d of long ? [0] : [0, 0.15]) for (const k of [1, 1.26]) this.tone(long ? 0.55 : 0.1, 370 * pitch * k, 366 * pitch * k, 0.085 * v, 'square', d); }
  /** Coisa da rua arremessada. */
  crash(v: number) { this.hiss(0.12, 2600, 700, 0.4 * v, 0.8); this.tone(0.09, 320, 120, 0.3 * v, 'triangle'); for (const [f, d] of [[1150, 0.03], [1720, 0.08], [860, 0.14]]) this.tone(0.12, f, f * 0.97, 0.06 * v, 'triangle', d); }
  /** Lataria amassando. */
  clunk(v: number) { this.tone(0.2, 130, 50, 0.6 * v); this.hiss(0.16, 1500, 300, 0.45 * v, 0.7); for (const [f, d] of [[540, 0.01], [790, 0.05]]) this.tone(0.22, f, f * 0.94, 0.09 * v, 'square', d); }
  /** Folhas sacudidas. */
  rustle(v: number) { this.hiss(0.3, 3600, 1800, 0.16 * v, 0.7); }
  /** Estouro de pelos: um baque fofo. Provisório, feito na hora como os outros. */
  puff(v = 1) { this.tone(0.2, 190, 48, 0.5 * v); this.hiss(0.3, 2400, 320, 0.45 * v, 0.6, 'lowpass'); this.hiss(0.07, 3200, 1400, 0.25 * v, 1.2); }
  fail() { this.tone(0.1, 230, 170, 0.13, 'triangle'); }
}
