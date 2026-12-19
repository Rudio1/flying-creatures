import * as THREE from 'three';
import { N, PITCH, type City } from '../sim/city';
import { ondaDoApagao } from '../sim/gerador';
import { makeLuzes, quadraEm, type Luzes } from '../sim/luzes';

// O que está apagado ou quebrado na cidade. Os materiais leem tudo daqui, direto na placa de vídeo.

/** Vidros quebrados por vez e segundos até o conserto. */
export const VIDRO = { max: 40, tempo: 20 };
const LARGO = 64, ALTO = 32, TODAS = new Uint8Array(LARGO * ALTO).fill(255), tabela = new THREE.DataTexture(TODAS, LARGO, ALTO, THREE.RedFormat); tabela.needsUpdate = true;
const v4 = (n: number) => Array.from({ length: n }, () => new THREE.Vector4(0, -999, 0, 0));
export const luz = {
  /** Brilho de cada poste e letreiro, pelo número dele. */
  uLuzes: { value: tabela },
  /** Apagão: de onde saiu, até onde já apagou e até onde já voltou. */
  uApagao: { value: new THREE.Vector4(0, 0, -1, -1) },
  /** Brilho dos seis postes de `uPoste`. */
  uPosteAceso: { value: [1, 1, 1, 1, 1, 1] },
  /** Janelas quebradas: base de cada uma, e o buraco, com meio, desenho e tamanho. */
  uQuebra: { value: v4(VIDRO.max) }, uFuro: { value: v4(VIDRO.max) }, uQuebrados: { value: 0 },
};
/** Luz de cada ponto da cidade. O apagão anda quadra por quadra. */
export const GLSL_LUZ = `uniform sampler2D uLuzes; uniform vec4 uApagao;
      float energia(vec2 p) { float d = distance(floor(p / ${PITCH.toFixed(1)} + .5) * ${PITCH.toFixed(1)}, uApagao.xy); return 1. - smoothstep(0., 8., uApagao.z - d) * (1. - smoothstep(0., 8., uApagao.w - d)); }
      float luzDe(int id) { return texelFetch(uLuzes, ivec2(id % ${LARGO}, id / ${LARGO}), 0).r; }
      float luzDaEsquina(vec2 p) { vec2 q = floor(p / ${PITCH.toFixed(1)} + .5); ivec2 i = ivec2(q) + ${(N - 1) / 2}; if (i.x < 0 || i.y < 0 || i.x >= ${N} || i.y >= ${N}) return 1.; return luzDe((i.x * ${N} + i.y) * 4 + (p.x > q.x * ${PITCH.toFixed(1)} ? 1 : 0) + (p.y > q.y * ${PITCH.toFixed(1)} ? 2 : 0)); }`;
/** Procura se a janela com base em `c` está quebrada. Vai na conta dos vértices, que são poucos. */
export const GLSL_QUEBRA = `uniform vec4 uQuebra[${VIDRO.max}], uFuro[${VIDRO.max}]; uniform int uQuebrados;
      vec4 quebrada(vec3 c) { for (int i = 0; i < ${VIDRO.max}; i++) { if (i >= uQuebrados) break; vec3 d = uQuebra[i].xyz - c; if (dot(d, d) < .09) return uFuro[i]; } return vec4(0.); }`;
/** Buraco de pontas no vidro: devolve 1 onde não há mais vidro. `risco` são as trincas e a borda dos cacos. */
export const GLSL_FURO = `float caco(float n) { return fract(sin(n * 127.1) * 43758.5); }
      float furo(vec2 p, vec4 f, out float risco) {
        p -= f.xy; float l = length(p), a = atan(p.y, p.x) * 2.0690 + 6.5, i = floor(a), k = fract(a), j = mod(i + 1., 13.); i = mod(i, 13.);
        float r0 = mod(i, 2.) < .5 ? .85 + .5 * caco(i + f.z * 91.) : .5 + .3 * caco(i + f.z * 53.), r1 = mod(j, 2.) < .5 ? .85 + .5 * caco(j + f.z * 91.) : .5 + .3 * caco(j + f.z * 53.), r = mix(r0, r1, k) * f.w;
        float w = fwidth(l) + .004, fora = smoothstep(r - w, r + w, l); risco = max(smoothstep(.03 + w, .0, abs(l - r)), fora * smoothstep(.01 + w, .0, min(k, 1. - k) * l * .48) * smoothstep(2.2, .5, l) * .7) * step(.01, f.w); return (1. - fora) * step(.01, f.w);
      }`;

interface Apagada { resta: number; /** Segundos desde que apagou, ou desde que voltou. */ t: number; /** Pisca antes de apagar. */ pisca: boolean }
interface Vidro { c: THREE.Vector3; furo: THREE.Vector4; tam: number; resta: number }
/** Guarda o que o servidor contou das luzes e os vidros que esta tela viu quebrar. */
export class LuzesDaRua {
  readonly planta: Luzes; private apagadas = new Map<number, Apagada>(); private voltando = new Map<number, number>(); private vidros: Vidro[] = []; private centro = new THREE.Vector2(); private inicio: number | null = null;
  constructor(city: City) { this.planta = makeLuzes(city); }
  get quebrados() { return this.vidros.length; }
  get semEnergia() { return this.inicio !== null; }
  apagada(id: number) { return this.apagadas.has(id); }
  /** `pisca` para quem está vendo na hora. Quem acabou de entrar já encontra apagado. */
  apaga(id: number, resta: number, pisca = true) { if (id < 0 || id >= this.planta.total) return; this.voltando.delete(id); this.apagadas.set(id, { resta, t: pisca ? 0 : 9, pisca }); }
  /** Começou um apagão no relógio da sala, em milissegundos. */
  apagao(x: number, z: number, start: number) { this.centro.set(x, z); this.inicio = start; }
  zera() { this.apagadas.clear(); this.voltando.clear(); this.inicio = null; TODAS.fill(255); tabela.needsUpdate = true; luz.uApagao.value.set(0, 0, -1, -1); }

  /** A janela com base em `c` quebrou em (x, y), medido dentro dela. Devolve false se já estava quebrada. */
  quebra(c: THREE.Vector3, x: number, y: number, tam: number) {
    const v = this.vidros.find((o) => o.c.distanceToSquared(c) < 0.05); if (v) return false;
    if (this.vidros.length >= VIDRO.max) this.vidros.splice(this.vidros.reduce((m, o, i, l) => (o.resta < l[m].resta ? i : m), 0), 1);
    this.vidros.push({ c: c.clone(), furo: new THREE.Vector4(x, y, Math.random(), 0), tam, resta: VIDRO.tempo }); return true;
  }
  private brilho(id: number, k: number) { const v = Math.round(k * 255); if (TODAS[id] !== v) { TODAS[id] = v; tabela.needsUpdate = true; } }
  /** @param now relógio da sala, em milissegundos. */
  update(dt: number, now: number) {
    for (const [id, a] of this.apagadas) { a.t += dt; a.resta -= dt; if (a.resta <= 0) { this.apagadas.delete(id); this.voltando.set(id, 0); continue; } this.brilho(id, !a.pisca || a.t > 0.42 ? 0 : a.t < 0.08 ? 0.15 : a.t < 0.2 ? 0.8 : a.t < 0.28 ? 0.1 : 0.5); }
    for (const [id, t] of this.voltando) { const k = t + dt; if (k > 0.5) { this.voltando.delete(id); this.brilho(id, 1); } else { this.voltando.set(id, k); this.brilho(id, k < 0.1 ? 0.5 : k < 0.2 ? 0.1 : 0.3 + k * 1.4); } }
    if (this.inicio !== null) { const t = (now - this.inicio) / 1000, o = ondaDoApagao(t); luz.uApagao.value.set(this.centro.x, this.centro.y, o.apaga, o.volta); if (o.volta > 2500) { this.inicio = null; luz.uApagao.value.set(0, 0, -1, -1); } }
    for (let i = this.vidros.length - 1; i >= 0; i--) if ((this.vidros[i].resta -= dt) <= 0) this.vidros.splice(i, 1);
    // Na hora do conserto, o buraco fecha depressa em vez de sumir de uma vez.
    this.vidros.forEach((v, i) => { luz.uQuebra.value[i].set(v.c.x, v.c.y, v.c.z, 0); luz.uFuro.value[i].copy(v.furo).setW(v.tam * Math.min(1, v.resta / 0.35)); }); luz.uQuebrados.value = this.vidros.length;
  }
  /** Quanto há de energia num ponto, de 0 a 1. A mesma conta de `energia`, na placa de vídeo. */
  energia(x: number, z: number) {
    const a = luz.uApagao.value, d = Math.hypot(Math.floor(x / PITCH + 0.5) * PITCH - a.x, Math.floor(z / PITCH + 0.5) * PITCH - a.y), s = (v: number) => THREE.MathUtils.smoothstep(v, 0, 8); return 1 - s(a.z - d) * (1 - s(a.w - d));
  }
  /** Quanto um ponto está no escuro, de 0 a 1: no apagão, ou perto de um poste apagado e longe de qualquer aceso. */
  breu(p: { x: number; y: number; z: number }) {
    const falta = 1 - this.energia(p.x, p.z); if (!this.apagadas.size || p.y > BREU.alto + 4) return falta; let apagado = 0, aceso = 0; const i = quadraEm(p.x, p.z); if (i < 0) return falta;
    // Só interessam os postes da quadra e os das vizinhas do outro lado da rua.
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) { const q = quadraEm(p.x + dx * PITCH, p.z + dz * PITCH); if (q < 0) continue; for (const id of this.planta.porQuadra[q]) { const o = this.planta.postes[id], d = Math.hypot(o.x - p.x, o.z - p.z); if (this.apagadas.has(id)) apagado = Math.max(apagado, Math.min(1, (BREU.apagado - d) / 5)); else aceso = Math.max(aceso, Math.min(1, (BREU.aceso - d) / 5)); } }
    return Math.max(falta, apagado * (1 - aceso) * (1 - THREE.MathUtils.smoothstep(p.y, BREU.alto, BREU.alto + 4)));
  }
}
/** Até onde um poste apagado deixa no escuro, até onde um aceso ainda clareia, e até que altura isso vale. */
const BREU = { apagado: 22, aceso: 20, alto: 8 };
