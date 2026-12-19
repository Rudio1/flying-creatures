import * as THREE from 'three';
import { PITCH } from '../sim/city';
import { POSTE } from '../sim/luzes';
import { GLSL_FURO, GLSL_LUZ, GLSL_QUEBRA, luz } from './luzes';
import { shared } from './daylight';

/** Do que cada peça é feita. O desenho de cada material está no shader de `tintaViva`. */
export const M = { liso: 0, tijolo: 1, reboco: 2, madeira: 3, pedra: 4, vidro: 5, luz: 6, folha: 7, telha: 8, vitrine: 9, painel: 10, metal: 11, lajota: 12, grama: 13, quina: 14, quinaFora: 15, /** Parede de dentro, que a lâmpada do teto clareia de noite. */ dentro: 16, /** Vidro sem quarto atrás: só reflexo e luz de dentro. */ vidroLiso: 17, /** Lataria pintada: cor viva, com brilho de verniz. */ pintura: 18 } as const;
export type Material = (typeof M)[keyof typeof M];
type P3 = [number, number, number];
export type P2 = [number, number];
/** Contorno visto de cima, com o lado de fora de cada ponto. */
export interface Trilho { x: number; z: number; nx: number; nz: number }

/** Contorno de janela: retângulo, com arco em cima se `arch` for maior que zero. `grow` abre o contorno para fora. */
export function vao(w: number, h: number, y0: number, arch = 0, grow = 0): P2[] {
  const x = w / 2 + grow, lo = y0 - grow, hi = y0 + h + grow, a = arch ? arch + grow : 0, out: P2[] = [[-x, lo], [x, lo]];
  if (!a) return [...out, [x, hi], [-x, hi]];
  for (let i = 0; i <= 8; i++) { const t = (i / 8) * Math.PI; out.push([Math.cos(t) * x, hi - a + Math.sin(t) * a]); }
  return out;
}

/** Retângulo de cantos redondos visto de cima, fechado. */
export function volta(w: number, d: number, r: number, steps = 4): Trilho[] {
  const out: Trilho[] = [];
  for (const [k, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]]) for (let i = 0; i <= steps; i++) {
    const a = (k + i / steps) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); out.push({ x: sx * (w / 2 - r) + nx * r, z: sz * (d / 2 - r) + nz * r, nx, nz });
  }
  return [...out, out[0]];
}
/** Só os quatro cantos do mesmo retângulo, cada um com `reach` de parede para cada lado. */
export function cantos(w: number, d: number, r: number, reach: number, steps = 4): Trilho[][] {
  const all = volta(w, d, r, steps);
  return [0, 1, 2, 3].map((k) => {
    const arc = all.slice(k * (steps + 1), (k + 1) * (steps + 1)), a = arc[0], b = arc[steps], more = reach - r;
    // O trilho anda de +x para +z, então o começo recua e o fim avança.
    return [{ ...a, x: a.x + a.nz * more, z: a.z - a.nx * more }, ...arc, { ...b, x: b.x - b.nz * more, z: b.z + b.nx * more }];
  });
}

/** Junta triângulos com cor e material. É a massinha com que os prédios são modelados. */
export class Massa {
  /** Cores de verdade para `tom` e `destaque`. Sem isso, a peça sai neutra e cada cópia dela recebe as próprias cores. */
  paleta: [string, string] | null = null;
  /** Altura da primeira pedra de canto, para os materiais `quina` e `quinaFora`. */
  fase = 0;
  private tinta = 0; private tin: number[] = []; private idx: number[] = [];
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private mat: number[] = [];
  private c = new THREE.Color(); private kind: Material = M.liso; private at: THREE.Matrix4 | null = null;
  private v = new THREE.Vector3(); private u = new THREE.Vector3(); private w = new THREE.Vector3(); private f = new THREE.Vector3();
  get tris() { return this.idx.length / 3; }

  /** `tom` é a cor da parede do prédio e `destaque` é a das portas, venezianas e toldos. */
  cor(color: string, kind: Material = M.liso) {
    const t = color === 'tom' ? 1 : color === 'destaque' ? 2 : 0, real = t ? this.paleta?.[t - 1] : color; this.tinta = real ? 0 : t; this.c.set(real ?? '#ffffff'); this.kind = kind; return this;
  }
  /** Tudo que for feito dentro de `make` sai transformado. */
  em(m: THREE.Matrix4, make: () => void) { const old = this.at; this.at = old ? old.clone().multiply(m) : m; make(); this.at = old; return this; }
  noLugar(x: number, y: number, z: number, turn: number, make: () => void) { return this.em(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z), make); }

  private put(p: P3, n: P3, s: number) {
    const { v } = this; v.set(...p); if (this.at) v.applyMatrix4(this.at); this.pos.push(v.x, v.y, v.z);
    v.set(...n); if (this.at) v.transformDirection(this.at); else v.normalize(); this.nor.push(v.x, v.y, v.z);
    this.col.push(this.c.r * s, this.c.g * s, this.c.b * s); this.mat.push(this.kind); this.tin.push(this.kind === M.quina || this.kind === M.quinaFora ? this.fase : this.tinta);
  }
  /** Diz se a ordem dos pontos dá as costas para a normal. Vazio se a face não tem área. */
  private avesso(a: P3, b: P3, c: P3, n: P3): boolean | null {
    const f = this.f.crossVectors(this.u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), this.w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])); return f.lengthSq() < 1e-12 ? null : f.x * n[0] + f.y * n[1] + f.z * n[2] < 0;
  }
  private liga(i: number, a: number, b: number, c: number, vira: boolean) { this.idx.push(i + a, i + (vira ? c : b), i + (vira ? b : c)); }
  /** `s` escurece cada ponta: é a sombra de contato pintada na peça. A frente do triângulo segue a normal. */
  tri(p: [P3, P3, P3], n: [P3, P3, P3], s: P3 = [1, 1, 1]) {
    const v = this.avesso(...p, [n[0][0] + n[1][0] + n[2][0], n[0][1] + n[1][1] + n[2][1], n[0][2] + n[1][2] + n[2][2]]); if (v === null) return;
    const i = this.pos.length / 3; for (const k of [0, 1, 2]) this.put(p[k], n[k], s[k]); this.liga(i, 0, 1, 2, v);
  }
  /** Quatro pontas em volta da face. Os dois triângulos dividem os vértices. */
  quad(p: [P3, P3, P3, P3], n: P3 | [P3, P3, P3, P3], s: [number, number, number, number] = [1, 1, 1, 1]) {
    const m = (typeof n[0] === 'number' ? [n, n, n, n] : n) as [P3, P3, P3, P3], soma: P3 = [0, 1, 2].map((k) => m[0][k] + m[1][k] + m[2][k] + m[3][k]) as P3, a = this.avesso(p[0], p[1], p[2], soma), b = this.avesso(p[0], p[2], p[3], soma); if (a === null && b === null) return this;
    const i = this.pos.length / 3; for (const k of [0, 1, 2, 3]) this.put(p[k], m[k], s[k]); if (a !== null) this.liga(i, 0, 1, 2, a); if (b !== null) this.liga(i, 0, 2, 3, b); return this;
  }
  /** Ripa fina colada na parede: só a frente e os dois lados compridos. Para caixilho, grade e veneziana. */
  ripa(w: number, h: number, d: number, x: number, y: number, z = 0) {
    const X = w / 2, Y = h / 2, f = z + d, s = 0.78; this.quad([[x - X, y - Y, f], [x + X, y - Y, f], [x + X, y + Y, f], [x - X, y + Y, f]], [0, 0, 1]);
    for (const k of [-1, 1]) if (h > w) this.quad([[x + k * X, y - Y, z], [x + k * X, y + Y, z], [x + k * X, y + Y, f], [x + k * X, y - Y, f]], [k, 0, 0], [s, s, 1, 1]); else this.quad([[x - X, y + k * Y, z], [x + X, y + k * Y, z], [x + X, y + k * Y, f], [x - X, y + k * Y, f]], [0, k, 0], [s, s, 1, 1]);
    return this;
  }
  /** Placa de quina macia colada na parede: as costas ficam em `z` e não são desenhadas. */
  placa(w: number, h: number, d: number, x: number, y: number, z = 0, b = Math.min(0.05, d * 0.5, w * 0.3, h * 0.3)) {
    const X = w / 2, Y = h / 2, f = z + d, e = f - b;
    this.quad([[x - X + b, y - Y + b, f], [x + X - b, y - Y + b, f], [x + X - b, y + Y - b, f], [x - X + b, y + Y - b, f]], [0, 0, 1]);
    for (const [nx, ny] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const tx = -ny, ty = nx, L = nx ? Y : X, D = nx ? X : Y, o = (out: number, along: number, zz: number): P3 => [x + nx * out + tx * along, y + ny * out + ty * along, zz], n: P3 = [nx, ny, 0], s = ny < 0 ? 0.72 : 1;
      this.quad([o(D, -L, e), o(D, L, e), o(D - b, L - b, f), o(D - b, -L + b, f)], [n, n, [0, 0, 1], [0, 0, 1]], [s, s, 1, 1]);
      this.quad([o(D, -L, z), o(D, L, z), o(D, L, e), o(D, -L, e)], n, [s * 0.8, s * 0.8, s, s]);
    }
    return this;
  }
  /** Parede reta com um buraco. */
  parede(outer: P2[], hole: P2[] | null, z = 0, shade = 1) {
    const v = (l: P2[]) => l.map(([x, y]) => new THREE.Vector2(x, y)), all = hole ? [...outer, ...hole] : outer, n: P3 = [0, 0, 1];
    for (const t of THREE.ShapeUtils.triangulateShape(v(outer), hole ? [v(hole)] : [])) this.tri(t.map((i) => [all[i][0], all[i][1], z]) as [P3, P3, P3], [n, n, n], [shade, shade, shade]);
    return this;
  }
  /** Faixa entre contornos com o mesmo número de pontos. `nz` é quanto a face olha para a frente e `dir` diz se os lados olham para fora (1) ou para o meio (-1). */
  faixa(rings: { p: P2[]; z: number; nz: number; s?: number }[], dir: 1 | -1) {
    for (let k = 0; k + 1 < rings.length; k++) {
      const A = rings[k], B = rings[k + 1], len = A.p.length;
      for (let i = 0; i < len; i++) {
        const j = (i + 1) % len, dx = A.p[j][0] - A.p[i][0], dy = A.p[j][1] - A.p[i][1], l = Math.hypot(dx, dy) || 1, nx = (dy / l) * dir, ny = (-dx / l) * dir;
        const n = (z: number): P3 => { const q = Math.sqrt(Math.max(0, 1 - z * z)); return [nx * q, ny * q, z]; };
        // Parte de cima do vão pega menos luz.
        const top = dir < 0 && ny < -0.3 ? 0.62 : 1, a = (A.s ?? 1) * top, b = (B.s ?? 1) * top;
        this.quad([[...A.p[i], A.z], [...A.p[j], A.z], [...B.p[j], B.z], [...B.p[i], B.z]], [n(A.nz), n(A.nz), n(B.nz), n(B.nz)], [a, a, b, b]);
      }
    }
    return this;
  }
  /** Passa um perfil [para fora, altura] por um trilho. Vai de baixo para cima por fora. Ponto repetido faz quina viva. */
  perfil(path: Trilho[], prof: P2[], shade: (o: number, y: number, k: number) => number = () => 1) {
    const seg = prof.slice(1).map((b, i) => { const x = b[0] - prof[i][0], y = b[1] - prof[i][1], l = Math.hypot(x, y); return l < 1e-6 ? null : [y / l, -x / l] as P2; });
    const nor = prof.map((_, i) => { const a = seg[i - 1], b = seg[i], x = (a?.[0] ?? 0) + (b?.[0] ?? 0), y = (a?.[1] ?? 0) + (b?.[1] ?? 0), l = Math.hypot(x, y) || 1; return [x / l, y / l] as P2; });
    for (let k = 0; k + 1 < prof.length; k++) { if (!seg[k]) continue; for (let i = 0; i + 1 < path.length; i++) {
      const g = (t: Trilho, q: number): P3 => [t.x + t.nx * prof[q][0], prof[q][1], t.z + t.nz * prof[q][0]], n = (t: Trilho, q: number): P3 => [t.nx * nor[q][0], nor[q][1], t.nz * nor[q][0]], a = shade(...prof[k], k), b = shade(...prof[k + 1], k + 1);
      this.quad([g(path[i], k), g(path[i + 1], k), g(path[i + 1], k + 1), g(path[i], k + 1)], [n(path[i], k), n(path[i + 1], k), n(path[i + 1], k + 1), n(path[i], k + 1)], [a, a, b, b]);
    } }
    return this;
  }
  /** Chão plano. */
  piso(w: number, d: number, y: number, x = 0, z = 0) { this.quad([[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], [0, 1, 0]); return this; }
  /** Uma forma pronta do three. `shade` recebe a altura de 0 a 1. */
  forma(g: THREE.BufferGeometry, shade: (t: number) => number = () => 1) {
    g.computeBoundingBox(); const i0 = this.pos.length / 3, ix = g.index, total = ix ? ix.count : g.attributes.position.count; for (let i = 0; i < total; i++) this.idx.push(i0 + (ix ? ix.getX(i) : i));
    const p = g.attributes.position, n = g.attributes.normal, { min, max } = g.boundingBox!, h = max.y - min.y || 1;
    for (let i = 0; i < p.count; i++) this.put([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], shade((p.getY(i) - min.y) / h));
    return this;
  }
  /** Buraco da janela desta peça, para saber se um tiro pegou no vidro. */
  furo: { w: number; h: number; y: number } | null = null;
  pronta() {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['aMat', this.mat, 1], ['aTinta', this.tin, 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v), n)); g.setIndex(this.idx.slice()); return g;
  }
}

/** O que muda a cada quadro e vale para a cidade toda. */
export const cena = { uOlho: { value: new THREE.Vector3() }, uPoste: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -999, 0)) },
  /** Tremores da rua: centro e raio de cada um, e para onde ele empurra agora. Quem calcula é `rua.ts`. */
  uAbalo: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 1)) }, uEmpurra: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } };

/** Clarão pintado dos postes: o da esquina sai de conta, e os das pracinhas vêm em `uPoste`. Sem luz de verdade, que custaria caro. */
const CLARAO = `${GLSL_LUZ}
      uniform float uPosteAceso[6];
      float clarao(vec3 W, vec3 N) {
        vec2 q = mod(W.xz + ${(PITCH * 50.5).toFixed(1)}, ${PITCH.toFixed(1)}) - ${(PITCH / 2).toFixed(1)}, lado = vec2(q.x < 0. ? -1. : 1., q.y < 0. ? -1. : 1.), g = (${POSTE.toFixed(2)} - abs(q)) * lado; float luz = 0.;
        for (int i = 0; i < 7; i++) { vec3 ate = i == 6 ? vec3(g.x, 4.8 - W.y, g.y) : uPoste[i] - W; float d2 = dot(ate, ate) + .01; luz += (i == 6 ? luzDaEsquina(W.xz) : uPosteAceso[i]) * (.35 + .65 * max(0., dot(ate / sqrt(d2), N))) / (1. + d2 * .045) * smoothstep(260., 40., d2); }
        return min(luz, 1.6) * .75 * energia(W.xz);
      }`;
/** `corte` 1 só desenha a menos de `raio` do olho, -1 só desenha além dele, e 0 desenha sempre. Os dois lados se completam. */
export interface Modo { corte: -1 | 0 | 1; raio: number; tinta: boolean; /** Balança com os tremores da rua. */ mexe: boolean; /** Coisa que anda: a textura fica grudada nela, e não no mundo. */ solto?: boolean }

/** O material único da cidade: textura pintada, relevo fino, vidro com quarto atrás e luz da noite, tudo calculado na placa de vídeo. */
export function tintaViva({ corte, raio, tinta, mexe, solto }: Modo = { corte: 0, raio: 0, tinta: false, mexe: false }) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, cena, luz); s.uniforms.uRaio = { value: raio };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${corte ? GLSL_LUZ + GLSL_QUEBRA : ''} flat varying float vAceso; flat varying vec4 vFuro;
      attribute float aMat, aTinta; flat varying float vMat; flat varying float vSeed, vFase; varying vec3 vW, vWn, vL, vLd, vTinta; uniform vec3 uOlho; uniform float uRaio; ${solto ? 'varying vec3 vNl;' : ''}
      ${tinta ? 'attribute vec3 aTom, aDestaque; attribute float aSemente;' : ''} ${mexe ? 'uniform vec4 uAbalo[6]; uniform vec3 uEmpurra[6];' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vMat = aMat; vFase = aTinta; vL = position; ${solto ? 'vNl = normal;' : ''} vec4 wp = vec4(position, 1.); vec3 wn = normal, cam = cameraPosition; vSeed = 0.; vTinta = vec3(1.); vAceso = 1.; vFuro = vec4(0.);
      ${tinta ? 'vSeed = aSemente; if (aTinta > 1.5) vTinta = aDestaque; else if (aTinta > .5) vTinta = aTom;' : ''}
      #ifdef USE_INSTANCING
        mat3 giro = mat3(instanceMatrix); vec3 sz = vec3(dot(giro[0], giro[0]), dot(giro[1], giro[1]), dot(giro[2], giro[2]));
        ${corte && tinta ? 'if (abs(aMat - 6.) < .5) vAceso = luzDe(int(aSemente + .5)); else if (abs(aMat - 5.) < .5 || abs(aMat - 9.) < .5) vFuro = quebrada(instanceMatrix[3].xyz);' : ''}
        wp = instanceMatrix * wp; wn = giro * wn; cam = ((cam - instanceMatrix[3].xyz) * giro) / sz;
        ${corte ? `if (${corte > 0 ? '' : '!'}(distance(instanceMatrix[3].xyz, uOlho) >= uRaio)) transformed = vec3(0.);${mexe ? ' else { vec3 soma = vec3(0.); for (int i = 0; i < 6; i++) { vec3 d = wp.xyz - uAbalo[i].xyz; soma += uEmpurra[i] * exp(-dot(d, d) / (uAbalo[i].w * uAbalo[i].w)); } transformed += (soma * giro) / sz; wp.xyz += soma; }' : ''}` : ''}
      #endif
      vLd = position - cam; vW = (modelMatrix * wp).xyz; vWn = mat3(modelMatrix) * wn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying float vMat; flat varying float vSeed, vFase, vAceso; flat varying vec4 vFuro; varying vec3 vW, vWn, vL, vLd, vTinta; ${solto ? 'varying vec3 vNl;' : ''} uniform float uNight; float tipo; uniform vec3 uGlass, uPoste[6];
      ${CLARAO}
      ${GLSL_FURO}
      float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
      float is(float k) { return step(abs(tipo - k), .5); }
      /** Junta entre peças: 1 no miolo e 0 na fresta. Some de longe, antes de virar chuvisco. */
      float junta(vec2 f, vec2 w, vec2 m) { vec2 e = smoothstep(vec2(0.), m + w, min(f, 1. - f)); return e.x * e.y; }
      vec3 viva = vec3(0.); float altura = 0., aspero = .82, metal = 0.;
      /** Quarto atrás do vidro: acha onde o olhar bate numa caixa com o tamanho do andar. */
      vec3 quarto(vec3 p, vec3 d, float sd, float loja, out float claro) {
        vec3 room = vec3(1.5, loja > .5 ? 4.1 : 3.5, loja > .5 ? 5. : 3.2); d = normalize(d); d.z = min(d.z, -.02);
        float tx = ((d.x > 0. ? room.x : -room.x) - p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), ty = ((d.y > 0. ? room.y : .12) - p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y), tz = (-room.z - p.z) / d.z;
        float t = min(tz, min(max(tx, 0.), max(ty, 0.))); vec3 q = p + d * t;
        vec3 tom = .62 + .3 * cos(6.283 * (sd * 3.7 + vec3(.02, .16, .34))); vec3 c;
        if (t == tz) {
          c = tom; float quadro = step(abs(q.x - (sd - .5) * 1.2), .42) * step(abs(q.y - 2.05), .34); c = mix(c, .5 + .5 * cos(6.283 * (sd * 9. + vec3(0., .4, .7))), quadro);
          if (loja > .5) { float pra = step(.82, fract(q.y * 1.15)), id = h1(vec2(floor(q.x * 5.), floor(q.y * 1.15)) + sd); c = mix(mix(tom * .75, .45 + .5 * cos(6.283 * (id + vec3(0., .33, .67))), step(fract(q.y * 1.15), .35 + .4 * id) * step(.12, fract(q.x * 5.))), vec3(.5, .32, .2), pra); }
          else c = mix(c, vec3(.42, .27, .2) * (.7 + .6 * h1(vec2(sd, 3.))), step(q.y, 1.05) * step(abs(q.x + (sd - .5)), .8));
        } else if (t == max(ty, 0.)) c = d.y > 0. ? vec3(.9, .86, .78) : vec3(.5, .33, .22); else c = tom * .82;
        claro = exp(q.z * (loja > .5 ? .1 : .22)); return c * claro;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      tipo = vMat; float lampada = is(16.); if (lampada > .5) tipo = 0.;
      // Quina de tijolo com pedra clara: uma fileira curta e uma comprida. De perto, as pedras de relevo ficam por cima.
      if (tipo > 13.5 && tipo < 15.5) { float f = (vW.y - vFase) / .95; if (fract(f) < .84 && (tipo < 14.5 || mod(floor(f), 2.) > .5)) { tipo = 2.; diffuseColor.rgb = vec3(${new THREE.Color('#f6e6c8').toArray().map((v) => v.toFixed(3)).join(', ')}); } else tipo = 1.; }
      vec3 N0 = normalize(vWn), V0 = normalize(cameraPosition - vW); float longe = length(cameraPosition - vW);
      vec3 PP = ${solto ? 'vL' : 'vW'}, NN = ${solto ? 'normalize(vNl)' : 'N0'}; vec2 uv0 = abs(NN.y) > .6 ? PP.xz : vec2(abs(NN.x) > abs(NN.z) ? PP.z : PP.x, PP.y); vec2 fw = fwidth(uv0);
      float fino = 1. - smoothstep(.02, .09, max(fw.x, fw.y)), medio = 1. - smoothstep(.06, .3, max(fw.x, fw.y));
      float mancha = nz(uv0 * .35) * .6 + nz(uv0 * 1.3) * .4; diffuseColor.rgb *= vTinta; vec3 base = diffuseColor.rgb;
      if (is(0.) > .5) diffuseColor.rgb *= .95 + .1 * mancha;
      else if (is(1.) > .5) {
        vec2 g = uv0 / vec2(.62, .24); g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g); float r = h1(id), e = junta(fract(g), fw / vec2(.62, .24), vec2(.05, .12));
        vec3 t = base * (.8 + .36 * r); t = mix(t, base * vec3(1.16, .98, .86), step(.86, h1(id + 9.))); t = mix(t, base * vec3(.7, .66, .72), step(.93, h1(id + 21.)));
        diffuseColor.rgb = mix(base * .98, mix(base * .55 + vec3(.1, .085, .075), t, e), medio) * (.88 + .22 * mancha); altura = e * .02 * fino;
      } else if (is(2.) > .5) { float grao = nz(uv0 * 7.); diffuseColor.rgb *= .88 + .2 * mancha + (grao - .5) * .06 * fino; altura = (nz(uv0 * 2.6) * .7 + grao * .3) * .012 * fino; }
      else if (is(3.) > .5) { vec2 g = uv0 / vec2(.34, 2.6); g.y += h1(vec2(floor(g.x), 1.)); float r = h1(floor(g)), e = junta(fract(g), fw / vec2(.34, 2.6), vec2(.07, .008)); diffuseColor.rgb *= mix(1., (.78 + .34 * r) * mix(.45, 1., e) * (.92 + .16 * nz(uv0 * vec2(14., 1.6))), medio); altura = e * .015 * fino; }
      else if (is(4.) > .5 || is(12.) > .5) {
        vec2 sz = is(4.) > .5 ? vec2(1.5, .95) : vec2(1.1); vec2 g = uv0 / sz; if (is(4.) > .5) g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g); float r = h1(id), e = junta(fract(g), fw / sz, vec2(.035));
        vec3 t = base * (.86 + .22 * r); if (is(12.) > .5) t = mix(t, base * vec3(1.12, .94, .84), step(.7, h1(id + 5.)));
        diffuseColor.rgb = mix(base * .97, t * mix(.6, 1., e), medio) * (.9 + .18 * mancha); altura = e * .02 * fino;
      } else if (is(7.) > .5) { float f = nz(uv0 * 3.1) * .6 + nz(uv0 * 7.3 + 4.) * .4; diffuseColor.rgb *= .72 + .56 * f; altura = f * .12 * fino; aspero = .95; }
      else if (is(13.) > .5) { float f = nz(uv0 * 5.) * .5 + nz(uv0 * 17.) * .5; diffuseColor.rgb *= .8 + .24 * mancha + .2 * (f - .5) * fino; altura = f * .05 * fino; aspero = .95; }
      else if (is(8.) > .5) { vec2 g = vec2(uv0.x / .5, vW.y / .3); g.x += .5 * mod(floor(g.y), 2.); vec2 f = fract(g); float r = h1(floor(g)), arco = smoothstep(.0, .25, f.y - .42 * pow(abs(f.x * 2. - 1.), 2.)); diffuseColor.rgb *= mix(1., (.8 + .34 * r) * mix(.5, 1., arco), medio); altura = arco * .03 * fino; }
      else if (is(10.) > .5) { float e = junta(fract(uv0 / .5), fw / .5, vec2(.05)); diffuseColor.rgb *= mix(1.6, 1., e) * (.85 + .3 * mancha); aspero = .25; }
      else if (is(11.) > .5) { aspero = .38; metal = .25; }
      else if (is(18.) > .5) { diffuseColor.rgb *= .97 + .06 * mancha; aspero = .36; }
      else if (is(6.) > .5) viva = base * mix(mix(.3, .04, uNight), 2.1, uNight * ${corte ? 'vAceso * energia(vW.xz)' : '1.'}); // farol de carro não depende da energia da rua
      else if (is(5.) > .5 || is(9.) > .5) {
        float loja = is(9.), claro; vec3 q = quarto(vL, vLd, vSeed, loja, claro); float r2 = fract(vSeed * 57.3), r3 = fract(vSeed * 131.7);
        float acesa = max(loja, step(mix(.9, .5, uNight), r2)) * energia(vW.xz), risco = 0., vazio = 0.; if (vFuro.w > 0.) { vazio = furo(vL.xy, vFuro, risco); acesa = 0.; }
        if (loja < .5) {
          float x = abs(vL.x), dobra = .82 + .18 * sin(vL.x * 34.); vec3 pano = mix(vec3(.96, .9, .8), .62 + .34 * cos(6.283 * (r3 + vec3(0., .35, .62))), step(.45, r2));
          float cortina = step(.35, r3) * smoothstep(.34, .38, x + .12 * smoothstep(1.2, 2.9, vL.y) + (r3 - .7) * .5); q = mix(q, pano * dobra * .8, cortina); if (r3 < .35) q = mix(q, pano * (.8 + .12 * step(.5, fract(vL.y * 9.))), step(2.9 - r2 * 1.5, vL.y));
        }
        vec3 R = reflect(-V0, N0); float fr = pow(1. - clamp(dot(V0, N0), 0., 1.), 3.); float faixa = smoothstep(.0, .05, sin((vL.x * .8 + vL.y) * 1.35 + vSeed * 6.) - .72) * .1;
        vec3 ceu = uGlass * mix(.62, 1.05, smoothstep(-.3, .6, R.y)) * mix(1., .55, uNight); float esp = clamp(.17 + fr * .75 + faixa, 0., .92) * (1. - vazio); q *= mix(1., .7, vazio);
        diffuseColor.rgb = q * (1. - esp) * mix(.6, .22, uNight); aspero = .12;
        viva = ceu * esp * mix(.62, .5, uNight) + q * (1. - esp) * acesa * vec3(1., .78, .5) * mix(loja > .5 ? .42 : .2, loja > .5 ? 1.5 : 1.25, uNight);
        viva += ceu * risco * .55; diffuseColor.rgb += risco * .25;
      }
      else if (is(17.) > .5) {
        vec3 R = reflect(-V0, N0); float fr = pow(1. - clamp(dot(V0, N0), 0., 1.), 3.), esp = clamp(.34 + fr * .6 + smoothstep(.0, .05, sin((PP.x + PP.z) * 1.2 + PP.y * 1.7) - .74) * .14, 0., .95); vec3 ceu = uGlass * mix(.62, 1.05, smoothstep(-.3, .6, R.y)) * mix(1., .55, uNight);
        diffuseColor.rgb = base * (1. - esp) * .6; aspero = .12; viva = ceu * esp * mix(.62, .5, uNight) + vec3(1., .76, .46) * (1. - esp) * .75 * uNight;
      }
      if (lampada > .5) viva += diffuseColor.rgb * mix(vec3(.12), vec3(.95, .72, .46), uNight);
      // Clarão dos postes e das vitrines no chão, nas paredes e nas árvores.
      if (uNight > .01 && is(5.) + is(6.) + is(9.) < .5 && vW.y < 14.) viva += diffuseColor.rgb * vec3(1., .7, .4) * clarao(vW, N0) * uNight;
      // Sombra de contato perto da calçada.
      if (tipo < 4.5 && abs(N0.y) < .6) diffuseColor.rgb *= mix(.74, 1., smoothstep(-.4, 7., vW.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = aspero;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec2 dh = vec2(dFdx(altura), dFdy(altura));
        if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += viva;');
  };
  mat.customProgramCacheKey = () => `viva${corte}${tinta}${mexe}${!!solto}`; return mat;
}

/** Tamanho da "foto" de cada janela. */
const FOTO = { w: 128, h: 160 };
/** Fotografa cada peça de frente: numa camada, as partes de cor própria. Na outra, quanto há de parede, de destaque e de vidro. Somar as partes, em vez de misturar, não deixa uma cor vazar na outra quando a foto encolhe. */
export function fotografa(renderer: THREE.WebGLRenderer, pecas: { geo: THREE.BufferGeometry; w: number; h: number }[]) {
  const { w, h } = FOTO, size = w * h * 4, alvo = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), cena2 = new THREE.Scene(), antes = renderer.getRenderTarget(), um = new Uint8Array(size);
  const mat = new THREE.ShaderMaterial({ uniforms: { qual: { value: 0 } }, vertexShader: 'attribute vec3 color; attribute float aMat, aTinta; varying vec3 c, n; flat varying float m, t; void main() { c = color; n = normal; m = aMat; t = aTinta; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float qual; varying vec3 c, n; flat varying float m, t; void main() { vec3 N = normalize(n); bool janela = abs(m - 5.) < .5, loja = abs(m - 9.) < .5, vidro = janela || loja;
      float luz = .84 + .16 * N.z + .16 * N.y; vec3 k = clamp(c * luz, 0., 1.); if (qual < .5) gl_FragColor = vec4(vidro || t > .5 ? vec3(0.) : mix(k * 12.92, 1.055 * pow(k, vec3(1. / 2.4)) - .055, step(.0031308, k)), 1.); else gl_FragColor = vec4(!vidro && t > .5 && t < 1.5 ? k.r : 0., !vidro && t > 1.5 ? k.r : 0., vidro ? 1. : 0., loja ? 1. : 0.); }` });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat), tex = [0, 1].map((qual) => {
    const px = new Uint8Array(size * pecas.length); mat.uniforms.qual.value = qual; cena2.add(mesh);
    pecas.forEach((p, i) => {
      const cam = new THREE.OrthographicCamera(-p.w / 2, p.w / 2, p.h, 0, 0.1, 20); cam.position.z = 10; mesh.geometry = p.geo; renderer.setRenderTarget(alvo); renderer.render(cena2, cam); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, um); px.set(um, i * size);
    });
    const t = new THREE.DataArrayTexture(px, w, h, pecas.length); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (!qual) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  });
  renderer.setRenderTarget(antes); alvo.dispose(); mat.dispose(); return { cor: tex[0], onde: tex[1] };
}

/** Parede de longe: um quadrado por janela, com a foto dela. Some onde a peça de verdade aparece. */
export function tintaDeLonge(foto: { cor: THREE.Texture; onde: THREE.Texture }, raio: number) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, cena, luz); s.uniforms.uRaio = { value: raio }; s.uniforms.uCor = { value: foto.cor }; s.uniforms.uOnde = { value: foto.onde };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aFoto; attribute vec3 aTom, aDestaque, aCentro; attribute vec2 aQual; flat varying vec2 vQual; varying vec2 vFoto; varying vec3 vTom, vDestaque, vW, vWn; uniform vec3 uOlho; uniform float uRaio; ${GLSL_QUEBRA} flat varying vec4 vFuro; varying vec2 vLugar;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuro = quebrada(aCentro); vLugar = vec2((aFoto.x - .5) * 3., position.y - aCentro.y); vQual = aQual; vFoto = aFoto; vTom = aTom; vDestaque = aDestaque; vW = position; vWn = normal; if (distance(aCentro, uOlho) < uRaio) transformed = aCentro;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec2 vQual; varying vec2 vFoto; varying vec3 vTom, vDestaque, vW, vWn; uniform highp sampler2DArray uCor, uOnde; uniform float uNight; uniform vec3 uGlass, uPoste[6]; float aspero = .82; flat varying vec4 vFuro; varying vec2 vLugar;
      ${CLARAO}
      ${GLSL_FURO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 viva = vec3(0.), N0 = normalize(vWn), V0 = normalize(cameraPosition - vW), foto = texture(uCor, vec3(vFoto, vQual.x)).rgb; vec4 onde = texture(uOnde, vec3(vFoto, vQual.x));
      vec3 muro = (foto + vTom * onde.r + vDestaque * onde.g) * .94; float sd = vQual.y, r2 = fract(sd * 57.3), r3 = fract(sd * 131.7), loja = onde.b > .01 ? min(1., onde.a / onde.b) : 0.;
      // As mesmas contas do vidro de perto, sem o quarto: assim a janela acesa continua acesa quando se chega perto.
      vec3 q = mix((.62 + .3 * cos(6.283 * (sd * 3.7 + vec3(.02, .16, .34)))) * .55, mix(vec3(.96, .9, .8), .62 + .34 * cos(6.283 * (r3 + vec3(0., .35, .62))), step(.45, r2)) * .7, step(.35, r3) * .45 * (1. - loja));
      float risco = 0., vazio = 0.; if (vFuro.w > 0.) vazio = furo(vLugar, vFuro, risco);
      float acesa = max(loja, step(mix(.9, .5, uNight), r2)) * energia(vW.xz) * (vFuro.w > 0. ? 0. : 1.), fr = pow(1. - clamp(dot(V0, N0), 0., 1.), 3.), esp = clamp(.18 + fr * .75, 0., .92) * (1. - vazio); vec3 R = reflect(-V0, N0), ceu = uGlass * mix(.62, 1.05, smoothstep(-.3, .6, R.y)) * mix(1., .55, uNight);
      vec3 vidro = q * (1. - esp) * mix(.6, .22, uNight), brilho = ceu * esp * mix(.62, .5, uNight) + q * (1. - esp) * acesa * vec3(1., .78, .5) * mix(mix(.2, .42, loja), mix(1.25, 1.5, loja), uNight); brilho += ceu * risco * .55;
      diffuseColor.rgb = (muro + vidro * onde.b) * mix(.74, 1., smoothstep(-.4, 7., vW.y)); viva = brilho * onde.b; if (uNight > .01 && vW.y < 14.) viva += diffuseColor.rgb * vec3(1., .7, .4) * clarao(vW, N0) * uNight * (1. - onde.b);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += viva;');
  };
  mat.customProgramCacheKey = () => 'longe'; return mat;
}
