import * as THREE from 'three';
import { awningAt, near, type City } from '../sim/city';
import { Carros, type Aviso, type Corpo } from './carros';
import { cena } from './massa';
import type { Predios } from './predios';

// A rua reage a quem passa: mesa e banco voam, carro capota e buzina, árvore e poste balançam, e a lona do toldo afunda.
// É tudo enfeite. Cada tela calcula a sua, e nada aqui segura nem empurra ninguém.

type Peca = 'mesa' | 'banco';
/** Altura do centro de peso e as pontas que tocam o chão, medidas a partir dele. */
const CORPO: Record<Peca, { meio: number; pontas: [number, number, number][]; alcance: number }> = {
  mesa: { meio: 1.1, alcance: 1.5, pontas: [[0.3, -1.1, 0], [-0.3, -1.1, 0], [0, -1.1, 0.3], [0, -1.1, -0.3], [1.3, 0.85, 0], [-1.3, 0.85, 0], [0, 0.85, 1.3], [0, 0.85, -1.3], [0.92, 0.85, 0.92], [-0.92, 0.85, 0.92], [0.92, 0.85, -0.92], [-0.92, 0.85, -0.92], [0, 1.5, 0]] },
  banco: { meio: 0.5, alcance: 1.2, pontas: [[0.95, -0.48, 0.25], [-0.95, -0.48, 0.25], [0.95, -0.48, -0.25], [-0.95, -0.48, -0.25], [0.95, 0.5, -0.32], [-0.95, 0.5, -0.32]] },
};
/** Quantas peças de cada podem estar soltas, segundos deitadas antes de voltar para o lugar, e tempo para reaparecer. */
const SOLTAS = 48, DESCANSO = 9, NASCE = 0.4, PESO = 22, TREMORES = 6;
interface Solta { i: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; casa: THREE.Matrix4; parada: number; dorme: boolean; nasce: number; tam: number }
interface Tremor { at: THREE.Vector3; dir: THREE.Vector3; raio: number; amp: number; freq: number; some: number; t: number }
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), MX = new THREE.Matrix4(), T = new THREE.Matrix4();
const sorte = (a: number, b: number) => a + Math.random() * (b - a);

export class Rua {
  readonly group = new THREE.Group(); readonly carros: Carros; private malhas = {} as Record<Peca, THREE.InstancedMesh>; private soltas: Record<Peca, Solta[]> = { mesa: [], banco: [] };
  private tremores: Tremor[] = []; private antes = new Map<number, { vy: number; mode: string }>(); private calma = new Map<string, Float32Array>(); private tempo = 0; private folhas: (at: THREE.Vector3, n: number, forca: number) => void = () => {}; private aviso: Aviso = () => {};
  constructor(private city: City, private predios: Predios, r: () => number) {
    this.carros = new Carros(city, r); this.group.add(this.carros.mesh);
    for (const k of ['mesa', 'banco'] as Peca[]) { const m = (this.malhas[k] = predios.peca(k).avulsas(SOLTAS)); m.count = 0; this.group.add(m); }
    for (const k of ['arvore', 'poste'] as const) this.calma.set(k, new Float32Array(predios.peca(k).total));
  }
  /** Liga o som e as folhas, que moram fora daqui. */
  liga(aviso: Aviso, folhas: Rua['folhas']) { this.aviso = this.carros.aviso = aviso; this.folhas = folhas; }
  /** Quantas peças e carros estão fora do lugar. */
  get mexidas() { return this.soltas.mesa.length + this.soltas.banco.length; }

  private treme(at: THREE.Vector3, dir: THREE.Vector3, raio: number, amp: number, freq: number, some: number) { if (this.tremores.length >= TREMORES) this.tremores.shift(); this.tremores.push({ at: at.clone(), dir: dir.clone(), raio, amp, freq, some, t: 0 }); }
  /** Alguém quicou aqui: a lona afunda e volta balançando. */
  toldo(x: number, z: number) { const h = awningAt(this.city, x, z, 1); if (h) this.treme(A.set(x, h.y, z), B.set(0, -1, 0), 1.9, 1.05, 19, 4.5); }

  /** Arranca a peça `i` do lugar. Se ela já estiver solta, leva outro empurrão. */
  private arranca(k: Peca, i: number, vx: number, vy: number, vz: number, gira: number) {
    const lista = this.soltas[k], stock = this.predios.peca(k); let s = lista.find((o) => o.i === i);
    if (!s) {
      if (lista.length >= SOLTAS) return; const casa = stock.onde(i, new THREE.Matrix4()); s = { i, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), casa, parada: 0, dorme: false, nasce: -1, tam: 1 };
      casa.decompose(s.p, s.q, S); s.tam = S.x; s.p.y += CORPO[k].meio * s.tam; lista.push(s); stock.fora.add(i); this.predios.refaz();
    } else if (s.nasce >= 0 || s.v.y > 4) return;
    s.v.set(vx, vy, vz); s.w.set(sorte(-1, 1), sorte(-0.6, 0.6), sorte(-1, 1)).multiplyScalar(gira); s.dorme = false; s.parada = 0; this.aviso('mesa', s.p, Math.min(1, Math.hypot(vx, vy, vz) / 18), Math.random());
  }
  private empurra(k: Peca, i: number, x: number, z: number, b: Corpo, hs: number) {
    // Vai para onde a pessoa vai, abrindo um pouco para o lado em que foi pega.
    const força = b.sliding ? 1.45 : 1, d = Math.hypot(x - b.pos.x, z - b.pos.z) || 1, lado = hs * 0.3; this.arranca(k, i, (b.vel.x * 0.62 + ((x - b.pos.x) / d) * lado) * força, (5 + hs * 0.2) * força * sorte(0.85, 1.2), (b.vel.z * 0.62 + ((z - b.pos.z) / d) * lado) * força, Math.min(13, 3 + hs * 0.22 * força));
  }
  /** Pancada no chão: pouso pesado ou bicho estourando. Joga para longe tudo que estiver em `raio`. */
  golpe(at: THREE.Vector3, raio: number, forca: number) {
    if (at.y > 9) return; this.carros.golpe(at, raio, forca);
    for (const k of ['mesa', 'banco'] as Peca[]) this.perto(k, at, raio, (i, x, z, d) => { const f = forca * (1 - d / (raio + 3)), u = Math.max(0.4, d); this.arranca(k, i, ((x - at.x) / u) * 13 * f, 5 + 10 * f, ((z - at.z) / u) * 13 * f, 10 * f); });
    this.perto('arvore', at, raio + 2, (i, x, z) => this.sacode(i, x, z, x - at.x, z - at.z, forca));
  }
  /** Tiro no poste: ele balança de leve. */
  bala(x: number, z: number, dx: number, dz: number) { if (this.tempo < this.zunido) return; this.zunido = this.tempo + 0.25; const d = Math.hypot(dx, dz) || 1; this.treme(A.set(x, 5, z), B.set(dx / d, 0, dz / d), 2.4, 0.28, 21, 2.6); }
  private zunido = 0;
  private sacode(i: number, x: number, z: number, dx: number, dz: number, forca: number) {
    const c = this.calma.get('arvore')!; if (this.tempo < c[i]) return; c[i] = this.tempo + 0.7; const d = Math.hypot(dx, dz) || 1; A.set(x, 4.1, z); this.treme(A, B.set(dx / d, 0, dz / d), 2.4, 0.6 + 1.1 * forca, 12, 2.2); this.folhas(A, Math.round(12 + 26 * forca), forca); this.aviso('arvore', A, forca, Math.random());
  }
  /** Passa pelas peças a menos de `raio`. As que estão soltas contam de onde estão agora. */
  private perto(k: Peca | 'arvore' | 'poste', at: THREE.Vector3, raio: number, faz: (i: number, x: number, z: number, d: number) => void) {
    const stock = this.predios.peca(k), { lugar, fora } = stock, r2 = raio * raio;
    for (let i = 0, n = stock.total; i < n; i++) { const x = lugar[i * 16 + 12], z = lugar[i * 16 + 14], dx = x - at.x, dz = z - at.z, d2 = dx * dx + dz * dz; if (d2 < r2 && !fora.has(i)) faz(i, x, z, Math.sqrt(d2)); }
    if (k === 'mesa' || k === 'banco') for (const s of [...this.soltas[k]]) { const d = Math.hypot(s.p.x - at.x, s.p.z - at.z); if (d < raio && s.p.y < at.y + 2) faz(s.i, s.p.x, s.p.z, d); }
  }

  update(dt: number, corpos: Corpo[], olho: THREE.Vector3) {
    this.tempo += dt; const c = corpos.filter((b) => b.pos.distanceToSquared(olho) < 130 ** 2); this.carros.update(dt, c);
    for (const b of c) {
      const era = this.antes.get(b.id); this.antes.set(b.id, { vy: b.vel.y, mode: b.mode }); const hs = Math.hypot(b.vel.x, b.vel.z);
      if (b.pos.y < 2.2 && b.mode === 'chao' && era && era.mode !== 'chao' && era.vy < -20) this.golpe(b.pos, 3.5 + (-era.vy - 20) * 0.11, Math.min(1.1, -era.vy / 42));
      if (hs < 6) continue;
      if (b.pos.y < 3) for (const k of ['mesa', 'banco'] as Peca[]) this.perto(k, b.pos, CORPO[k].alcance + (b.sliding ? 0.9 : 0.2), (i, x, z) => this.empurra(k, i, x, z, b, hs));
      if (b.pos.y < 6.5 && hs > 9) this.perto('arvore', b.pos, b.pos.y > 2.4 ? 2.4 : 1.7, (i, x, z) => this.sacode(i, x, z, b.vel.x, b.vel.z, Math.min(1, hs / 38)));
      if (b.pos.y < 5.8 && hs > 9) this.perto('poste', b.pos, 1.2, (i, x, z) => { const k = this.calma.get('poste')!; if (this.tempo < k[i]) return; k[i] = this.tempo + 0.8; A.set(x, 5, z); this.treme(A, B.set(b.vel.x / hs, 0, b.vel.z / hs), 2.4, Math.min(0.9, 0.25 + hs * 0.016), 17, 2); this.aviso('poste', A, Math.min(1, hs / 35), i); });
    }
    for (const k of ['mesa', 'banco'] as Peca[]) this.anda(k, dt, c);
    // As lonas, árvores e postes são dobrados pela placa de vídeo, em volta de até seis pontos.
    for (let i = this.tremores.length - 1; i >= 0; i--) { const t = this.tremores[i]; t.t += dt; if (t.t * t.some > 5) this.tremores.splice(i, 1); }
    for (let i = 0; i < TREMORES; i++) { const t = this.tremores[i], e = cena.uEmpurra.value[i]; if (!t) { e.set(0, 0, 0); continue; } cena.uAbalo.value[i].set(t.at.x, t.at.y, t.at.z, t.raio); e.copy(t.dir).multiplyScalar(t.amp * Math.cos(t.t * t.freq) * Math.exp(-t.t * t.some) * Math.min(1, t.t * 40)); }
  }

  private anda(k: Peca, dt: number, corpos: Corpo[]) {
    const lista = this.soltas[k], mesh = this.malhas[k]; if (!lista.length && !mesh.count) return; const { meio } = CORPO[k], stock = this.predios.peca(k);
    for (let n = lista.length - 1; n >= 0; n--) {
      const s = lista[n]; s.parada += dt;
      if (s.nasce >= 0) { s.nasce += dt; if (s.nasce >= NASCE) { stock.fora.delete(s.i); this.predios.refaz(); lista.splice(n, 1); } continue; }
      if (s.dorme) { const x = s.casa.elements[12], z = s.casa.elements[14]; if (s.parada > DESCANSO && !corpos.some((b) => b.pos.y < 8 && Math.hypot(b.pos.x - x, b.pos.z - z) < 9)) s.nasce = 0; continue; }
      const passos = Math.ceil(dt / (1 / 90)); for (let j = 0; j < passos; j++) this.passo(k, s, dt / passos);
    }
    mesh.count = lista.length; mesh.visible = lista.length > 0;
    lista.forEach((s, i) => {
      stock.pinta(mesh, i, s.i);
      if (s.nasce >= 0) { const u = s.nasce / NASCE, pulo = u < 0.7 ? (u / 0.7) * 1.15 : 1.15 - ((u - 0.7) / 0.3) * 0.15; mesh.setMatrixAt(i, MX.copy(s.casa).scale(S.setScalar(Math.max(0.01, pulo)))); return; }
      const some = s.dorme ? THREE.MathUtils.clamp((DESCANSO - s.parada) * 4, 0.01, 1) : 1; mesh.setMatrixAt(i, MX.compose(s.p, s.q, S.setScalar(s.tam * some)).multiply(T.makeTranslation(0, -meio, 0)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  private passo(k: Peca, s: Solta, dt: number) {
    s.v.y -= PESO * dt; s.p.addScaledVector(s.v, dt); const giro = s.w.length(); if (giro > 1e-4) s.q.premultiply(Q.setFromAxisAngle(D.copy(s.w).divideScalar(giro), giro * dt)).normalize();
    for (const b of near(this.city, s.p.x, s.p.z, 0.7)) {
      if (s.p.y > b.y1 || s.p.y < b.y0) continue; const l = s.p.x - b.x0 + 0.7, r = b.x1 + 0.7 - s.p.x, n = s.p.z - b.z0 + 0.7, f = b.z1 + 0.7 - s.p.z, m = Math.min(l, r, n, f); if (m <= 0) continue;
      if (m === l || m === r) { s.p.x += m === l ? -m : m; s.v.x *= -0.5; } else { s.p.z += m === n ? -m : m; s.v.z *= -0.5; } s.w.multiplyScalar(0.8);
    }
    // Acha as pontas mais baixas. Elas seguram a peça e a fazem tombar até deitar.
    let low = Infinity; const pts = CORPO[k].pontas; for (const q of pts) low = Math.min(low, A.set(...q).applyQuaternion(s.q).y * s.tam); const chao = 0.04; if (s.p.y + low > chao) return;
    B.set(0, 0, 0); let n = 0; for (const q of pts) { A.set(...q).applyQuaternion(s.q).multiplyScalar(s.tam); if (A.y < low + 0.05) { B.add(A); n++; } } B.divideScalar(n); s.p.y = chao - low;
    if (s.v.y < -3) { const bate = -s.v.y; if (bate > 6) this.aviso('mesa', s.p, Math.min(0.6, bate / 28), Math.random()); s.v.y = bate * 0.36; s.v.x *= 0.7; s.v.z *= 0.7; s.w.multiplyScalar(0.6); s.w.x += -B.z * bate * 0.35; s.w.z += B.x * bate * 0.35; return; }
    s.v.y = Math.max(0, s.v.y); const atrito = Math.exp(-4 * dt); s.v.x *= atrito; s.v.z *= atrito; s.w.x += -B.z * PESO * 1.3 * dt; s.w.z += B.x * PESO * 1.3 * dt; s.w.multiplyScalar(Math.exp(-4.5 * dt));
    if (Math.hypot(s.v.x, s.v.z) < 0.5 && s.w.length() < 0.7 && Math.hypot(B.x, B.z) < 0.25) { s.dorme = true; s.parada = 0; } else if (s.parada > 7) { s.dorme = true; s.parada = 0; }
  }
}
