import type { GunId } from './sim/combat';
import type { Kind } from './sim/kinds';

/** Som de cada arma, baixo de propósito: volume, teto do estalo, duração em segundos e corte do agudo em Hz. */
const GUN_LEVEL: Record<GunId, { level: number; peak: number }> = {
  fuzil: { level: 0.1, peak: 0.6 }, smg: { level: 0.12, peak: 0.6 }, shotgun: { level: 0.14, peak: 0.6 },
};

/** Sons provisórios, gerados na hora. O vento acompanha a velocidade. */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private gunOut!: GainNode; private noise!: AudioBuffer; private wind: { gain: GainNode; filter: BiquadFilterNode } | null = null; private windFix = 1; private windLevel = 0.5; private level = 0.7;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.level;
    const limit = c.createDynamicsCompressor(); this.out.connect(limit).connect(c.destination);
    // As armas têm saída própria. O compressor de cima achataria o estalo do tiro, então aqui ele só segura o excesso.
    const guard = c.createDynamicsCompressor(); guard.threshold.value = -8; guard.knee.value = 4; guard.attack.value = 0.002; guard.release.value = 0.08; this.gunOut = c.createGain(); this.gunOut.gain.value = this.level; const rumble = c.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 40; // grave que não se ouve, mas se acumula na rajada
    this.gunOut.connect(rumble).connect(guard).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    void this.loadWind(c); for (const g of Object.keys(GUN_LEVEL) as GunId[]) void this.loadGun(c, g);
  }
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
  volume(v: number) { this.level = v; if (this.ctx) this.out.gain.value = this.gunOut.gain.value = v; }
  windVolume(v: number) { this.windLevel = v; }
  speed(s: number, quiet: boolean) {
    if (!this.ctx || !this.wind) return; const t = this.ctx.currentTime, k = quiet ? 0 : Math.min(1, Math.max(0, (s - 18) / 50));
    this.wind.gain.gain.setTargetAtTime(Math.pow(k, 1.5) * this.windFix * this.windLevel, t, 0.25);
    this.wind.filter.frequency.setTargetAtTime(500 + k * 2200, t, 0.4);
  }
  private hiss(len: number, f0: number, f1: number, vol: number, q = 1, type: BiquadFilterType = 'bandpass') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len);
  }
  private tone(len: number, f0: number, f1: number, vol: number, type: OscillatorType = 'sine', delay = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len);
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
  shot(gun: GunId, v = 1, who = 'eu') {
    const g = this.guns.get(gun); if (!this.ctx || !g) return; const c = this.ctx, s = c.createBufferSource(), k = c.createGain();
    s.buffer = g.buffer; s.playbackRate.value = 0.97 + Math.random() * 0.06; k.gain.value = g.fix * v; s.connect(k).connect(this.gunOut); s.start(0, g.start);
    this.tails.get(who)?.gain.setTargetAtTime(0, c.currentTime, 0.03); this.tails.set(who, k); s.onended = () => { if (this.tails.get(who) === k) this.tails.delete(who); };
  }
  swap() { this.hiss(0.05, 2400, 1200, 0.12, 2); this.tone(0.04, 420, 300, 0.07, 'triangle', 0.05); }
  hurt() { this.tone(0.09, 240, 90, 0.4, 'square'); this.hiss(0.08, 900, 300, 0.3); }
  hit() { this.tone(0.06, 1250, 1600, 0.2, 'triangle'); }
  pop() { this.tone(0.12, 500, 1500, 0.28, 'triangle'); this.tone(0.2, 1000, 2100, 0.16, 'triangle', 0.08); this.hiss(0.2, 1800, 500, 0.4); }
  fail() { this.tone(0.1, 230, 170, 0.13, 'triangle'); }
}
