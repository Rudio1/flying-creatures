import * as THREE from 'three';
import type { Kind } from '../sim/kinds';
import type { Look } from './looks';

/** Que cor da textura vira que cor do visual. Matiz em graus e o mínimo de saturação. É assim que cada bot tem a própria roupa com o mesmo modelo. */
type Rule = { hue: [number, number]; sat: number; to: 'suit' | 'trim' | 'fur' };
const RULES: Record<Kind, Rule[]> = {
  gato: [{ hue: [70, 204], sat: 0.25, to: 'suit' }, { hue: [-15, 17], sat: 0.6, to: 'trim' }],
  cachorro: [{ hue: [12, 38], sat: 0.35, to: 'fur' }, { hue: [40, 66], sat: 0.45, to: 'trim' }],
  sapo: [{ hue: [38, 56], sat: 0.55, to: 'suit' }, { hue: [64, 210], sat: 0.2, to: 'fur' }],
  rato: [{ hue: [245, 310], sat: 0.3, to: 'suit' }, { hue: [60, 160], sat: 0.2, to: 'trim' }],
};
const SIZE = 512, done = new Map<Look, THREE.Texture>();

/** Copia a textura trocando as cores de roupa e pelo. Guarda o claro e o escuro do original. */
export function paint(map: THREE.Texture, look: Look): THREE.Texture {
  const old = done.get(look); if (old) return old;
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })!; canvas.width = canvas.height = SIZE; g.drawImage(map.image as CanvasImageSource, 0, 0, SIZE, SIZE);
  const img = g.getImageData(0, 0, SIZE, SIZE), px = img.data, rules = RULES[look.kind], which = new Int8Array(SIZE * SIZE).fill(-1), hsl = new Float32Array(SIZE * SIZE * 2), sum = rules.map(() => [0, 0, 0]);
  for (let i = 0; i < which.length; i++) {
    const r = px[i * 4] / 255, gr = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255, hi = Math.max(r, gr, b), lo = Math.min(r, gr, b), c = hi - lo, l = (hi + lo) / 2, s = c < 1e-4 ? 0 : c / (1 - Math.abs(2 * l - 1)); if (c < 0.02) continue;
    const h = (hi === r ? ((gr - b) / c + 6) % 6 : hi === gr ? (b - r) / c + 2 : (r - gr) / c + 4) * 60, k = rules.findIndex((q) => s >= q.sat && l > 0.1 && ((h >= q.hue[0] && h <= q.hue[1]) || h - 360 >= q.hue[0])); if (k < 0) continue;
    which[i] = k; hsl[i * 2] = s; hsl[i * 2 + 1] = l; sum[k][0] += s; sum[k][1] += l; sum[k][2]++;
  }
  const goal = rules.map((q) => new THREE.Color(look[q.to]).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace)), col = new THREE.Color();
  for (let i = 0; i < which.length; i++) {
    const k = which[i]; if (k < 0) { if (look.tint) { const t = tintOf(look.tint); for (let q = 0; q < 3; q++) px[i * 4 + q] *= t[q]; } continue; }
    const t = goal[k], [s, l, n] = sum[k], ms = s / n, ml = l / n; col.setHSL(t.h, Math.min(1, t.s * Math.min(1.25, Math.max(0.75, hsl[i * 2] / ms))), Math.min(0.97, Math.max(0.02, t.l * (hsl[i * 2 + 1] / ml))), THREE.SRGBColorSpace);
    const v = col.getHex(THREE.SRGBColorSpace); px[i * 4] = v >> 16; px[i * 4 + 1] = (v >> 8) & 255; px[i * 4 + 2] = v & 255;
  }
  g.putImageData(img, 0, 0); const out = new THREE.CanvasTexture(canvas); out.flipY = map.flipY; out.colorSpace = THREE.SRGBColorSpace; out.wrapS = map.wrapS; out.wrapT = map.wrapT; out.anisotropy = 4; done.set(look, out); return out;
}
const tints = new Map<string, [number, number, number]>();
function tintOf(css: string) { let t = tints.get(css); if (!t) { const v = new THREE.Color(css).getHex(THREE.SRGBColorSpace); t = [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; tints.set(css, t); } return t; }
