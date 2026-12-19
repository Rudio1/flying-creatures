import * as THREE from 'three';

/** Um momento do dia. `at` vai de 0 a 1 ao longo do ciclo e `hour` é a hora que aparece na tela. */
interface Moment {
  at: number; hour: number;
  low: string; high: string; mid: string; top: string; fog: string; cloud: string;
  light: string; power: number; sky: string; ground: string; ambient: number;
  /** 0 = dia, 1 = noite: janelas, postes, faróis e estrelas. */
  night: number;
}
const DAY: Omit<Moment, 'at' | 'hour'> = { low: '#d3e8f0', high: '#c2e0ee', mid: '#7fbfe6', top: '#3f8fd6', fog: '#c4dde8', cloud: '#ffffff', light: '#fff3dc', power: 3.3, sky: '#d6ebff', ground: '#c9ab90', ambient: 1.9, night: 0 };
const NIGHT: Omit<Moment, 'at' | 'hour'> = { low: '#3d4a7c', high: '#2f3d70', mid: '#1b2855', top: '#0d1536', fog: '#2c3763', cloud: '#4a568a', light: '#a9c0ff', power: 1.15, sky: '#7f97dd', ground: '#4d4668', ambient: 1.35, night: 1 };
const MOMENTS: Moment[] = [
  { at: 0, hour: 9, ...DAY },
  { at: 0.3, hour: 15, ...DAY },
  { at: 0.46, hour: 17.5, low: '#f3bd8f', high: '#f7d4ad', mid: '#8fbdd6', top: '#4d87c2', fog: '#f3c9a6', cloud: '#fff1e2', light: '#ffd9a8', power: 3.1, sky: '#cfe4f5', ground: '#c08d74', ambient: 1.75, night: 0.15 },
  { at: 0.56, hour: 18.5, low: '#ff8f5e', high: '#f79a78', mid: '#9a7fae', top: '#4a5796', fog: '#e59a80', cloud: '#ffc0a0', light: '#ff9a5c', power: 2.0, sky: '#b7a8d8', ground: '#a8705f', ambient: 1.5, night: 0.55 },
  { at: 0.63, hour: 19.2, low: '#8c5f8d', high: '#7a5a94', mid: '#40457f', top: '#1d2557', fog: '#65578a', cloud: '#8a6f9d', light: '#b49bd0', power: 0.45, sky: '#8f8fd0', ground: '#635072', ambient: 1.4, night: 0.9 },
  { at: 0.7, hour: 20.5, ...NIGHT },
  { at: 0.9, hour: 28.5, ...NIGHT },
  { at: 0.95, hour: 30, low: '#f0a58c', high: '#e8b5ac', mid: '#8b9cc9', top: '#4a6bab', fog: '#d8aaa4', cloud: '#ffd9cc', light: '#ffc49a', power: 1.4, sky: '#b9c4ea', ground: '#a5857c', ambient: 1.55, night: 0.45 },
  { at: 1, hour: 33, ...DAY },
];
const HUES = ['low', 'high', 'mid', 'top', 'fog', 'cloud', 'light', 'sky', 'ground'] as const;

/** Valores que os materiais da cidade leem direto. */
export const shared = { uNight: { value: 0 }, uGlass: { value: new THREE.Color() } };

const a = new THREE.Color(), b = new THREE.Color();
export class Daylight {
  readonly color = Object.fromEntries(HUES.map((k) => [k, new THREE.Color()])) as Record<(typeof HUES)[number], THREE.Color>;
  readonly sun = new THREE.Vector3(); readonly moon = new THREE.Vector3(0.45, 0.62, -0.5).normalize(); readonly light = new THREE.Vector3();
  power = 0; ambient = 0; night = 0; hour = 0;
  /** @param t posição no ciclo, de 0 a 1 */
  set(t: number) {
    t = ((t % 1) + 1) % 1; let i = 0; while (i < MOMENTS.length - 2 && MOMENTS[i + 1].at <= t) i++;
    const p = MOMENTS[i], q = MOMENTS[i + 1], raw = (t - p.at) / (q.at - p.at), k = raw * raw * (3 - 2 * raw), mix = (x: number, y: number) => x + (y - x) * k;
    for (const h of HUES) this.color[h].copy(a.set(p[h]).lerp(b.set(q[h]), k));
    this.power = mix(p.power, q.power); this.ambient = mix(p.ambient, q.ambient); this.night = mix(p.night, q.night); this.hour = (p.hour + (q.hour - p.hour) * raw) % 24;
    // O sol cruza o céu e se põe por volta de 0.6. Nasce de novo do outro lado perto de 0.93.
    const arc = t < 0.8 ? THREE.MathUtils.lerp(0.95, -0.12, Math.pow(t / 0.62, 1.6)) : THREE.MathUtils.lerp(-0.12, 0.95, (t - 0.91) / 0.2), side = t < 0.8 ? -1 : 1;
    this.sun.set(side * (0.35 + 0.5 * (1 - arc)), arc, 0.42).normalize();
    // Quem faz sombra é o sol ou a lua. A troca acontece no escuro do anoitecer, quando a luz está fraca.
    const byMoon = t > 0.63 && t < 0.925; this.light.copy(byMoon ? this.moon : this.sun); if (!byMoon) this.light.setY(Math.max(this.light.y, 0.2)).normalize();
    shared.uNight.value = this.night; shared.uGlass.value.copy(this.color.low);
  }
  clock() { const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 6) * 10; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
}
