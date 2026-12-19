import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { near, raycast, type City } from '../sim/city';
import type { Kind } from '../sim/kinds';
import type { Look } from './looks';

/** Tempo que o bicho derrubado passa inchando antes de estourar, em segundos. */
export const INCHA = 0.11;

type Peca = 'nuvem' | 'tufo' | 'pena' | 'gota' | 'pano' | 'novelo' | 'oculos' | 'chapeu' | 'queijo';
/** Como cada peça voa. `freio` alto com `peso` baixo faz subir num tranco e descer boiando. `gira` é o giro no ar e `quica` a volta do chão. */
const VOO: Record<Peca, { max: number; freio: number; peso: number; gira: number; quica: number; vida: number }> = {
  nuvem: { max: 200, freio: 7, peso: -1, gira: 0, quica: 0, vida: 0.55 },
  tufo: { max: 620, freio: 2.7, peso: 5.5, gira: 5, quica: 0, vida: 2.8 },
  pena: { max: 900, freio: 2.9, peso: 4.2, gira: 3, quica: 0, vida: 3.2 },
  gota: { max: 320, freio: 0.9, peso: 20, gira: 4, quica: 0.2, vida: 1.5 },
  pano: { max: 260, freio: 2.2, peso: 6, gira: 7, quica: 0, vida: 2.6 },
  novelo: { max: 10, freio: 0.35, peso: 20, gira: 9, quica: 0.55, vida: 3 }, oculos: { max: 10, freio: 0.5, peso: 18, gira: 8, quica: 0.3, vida: 3 },
  chapeu: { max: 10, freio: 1, peso: 13, gira: 6, quica: 0.25, vida: 3 }, queijo: { max: 10, freio: 0.35, peso: 20, gira: 8, quica: 0.4, vida: 3 },
};
const LEMBRANCA: Record<Kind, Peca> = { gato: 'novelo', cachorro: 'oculos', sapo: 'chapeu', rato: 'queijo' };

// ---- Peças ------------------------------------------------------------------
const pinta = (g: THREE.BufferGeometry, cor: (x: number, y: number, z: number) => THREE.ColorRepresentation) => {
  const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute('uv'); const p = out.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) k.set(cor(p.getX(i), p.getY(i), p.getZ(i))).toArray(c, i * 3); out.setAttribute('color', new THREE.BufferAttribute(c, 3)); return out;
};
const cinza = (v: number) => new THREE.Color(v, v, v);
/** Um fio grosso de pelo: sai de (`x`, `z`), abre para fora e cai para o lado, cada vez mais fino. */
function fio(x: number, z: number, comp: number, grossa: number) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 4, 4, true), p = g.attributes.position, raio = [0.7, 1, 0.8, 0.45, 0.02];
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, r = raio[Math.round(t * 4)] * grossa, cai = t * t * 0.55; p.setXYZ(i, p.getX(i) * r + x * (0.35 + t * 1.5) + cai * comp, (t - cai * 0.45) * comp, p.getZ(i) * r + z * (0.35 + t * 1.5)); }
  g.computeVertexNormals(); return pinta(g, (_x, y) => cinza(0.66 + 0.4 * Math.min(1, Math.max(0, y / comp) * 1.5)));
}
/** Tufo: fios juntos na raiz, todos caindo para o mesmo lado, como pelo arrancado de escova. */
function tufo() {
  const l = [fio(0, 0, 1, 0.075)]; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.07 + (i / 9) * 0.1; l.push(fio(Math.cos(a) * r, Math.sin(a) * r, 0.95 - (i % 4) * 0.12, 0.062)); }
  return mergeGeometries(l).translate(-0.2, -0.35, 0);
}
/** Fumaça de desenho: uma bola coberta de gomos. */
function fumaca() {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 5).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, v = new THREE.Vector3(), gomos = Array.from({ length: 16 }, (_, i) => { const y = 1 - (2 * i + 1) / 16, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let perto = 0; for (const q of gomos) perto = Math.max(perto, v.dot(q)); v.multiplyScalar(0.72 + 0.34 * Math.sqrt(Math.max(0, (perto - 0.84) / 0.16))); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return pinta(g, (x, y, z) => cinza(0.6 + 0.42 * Math.min(1, Math.max(0, (Math.hypot(x, y, z) - 0.7) / 0.3))));
}
/** Pena curva, com a haste clara e um corte na borda. */
function pena() {
  const meia = [0.02, 0.17, 0.24, 0.23, 0.19, 0.02], pos: number[] = [], cor: number[] = [], at = (i: number, lado: number) => { const t = i / 5; return [lado * meia[i], t * 1.3 - 0.65 - Math.abs(lado) * 0.07, Math.sin(t * 2.6) * 0.2 - Math.abs(lado) * 0.05]; };
  for (const lado of [-1, 1]) for (let i = 0; i < 5; i++) {
    const a = at(i, 0), b = at(i, lado), c = at(i + 1, lado * (i === 2 ? 0.72 : 1)), d = at(i + 1, 0); pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const s = i === 0 ? 0.75 : 0.9; for (const k of [1.1, s, s, 1.1, s, 1.1]) cor.push(k, k, k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.computeVertexNormals();
  return mergeGeometries([g, pinta(new THREE.CylinderGeometry(0.012, 0.022, 0.35, 4).translate(0, -0.78, 0.02), () => cinza(1.1))]);
}
/** Retalho de roupa, ondulado e de borda torta. */
function pano() {
  const g = new THREE.PlaneGeometry(1, 0.8, 3, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), b = 1 + Math.sin(i * 12.9) * 0.16; p.setXYZ(i, x * b, y * b, Math.sin(x * 5 + y * 2) * 0.12); }
  g.computeVertexNormals(); return pinta(g, (x, y) => cinza(0.85 + 0.15 * Math.sin(x * 5 + y * 2)));
}
function novelo() {
  const l = [pinta(new THREE.SphereGeometry(0.46, 14, 10), () => cinza(0.75))];
  for (let i = 0; i < 9; i++) l.push(pinta(new THREE.TorusGeometry(0.455 - (i % 3) * 0.02, 0.045, 5, 18).translate(0, 0, ((i % 3) - 1) * 0.13).rotateX(i * 0.7).rotateY(i * 1.9), () => cinza(i % 2 ? 1 : 0.88)));
  return mergeGeometries(l);
}
function oculos() {
  const l: THREE.BufferGeometry[] = [], preto = () => '#12141b';
  for (const s of [-1, 1]) {
    l.push(pinta(new THREE.CylinderGeometry(0.27, 0.23, 0.09, 12).rotateX(Math.PI / 2).scale(1.15, 0.9, 1).translate(s * 0.34, 0, 0), (_x, y, z) => (z > 0 && y > 0.06 ? '#59627a' : '#12141b')));
    l.push(pinta(new THREE.BoxGeometry(0.05, 0.06, 0.7).translate(s * 0.64, 0.08, -0.34), preto));
  }
  l.push(pinta(new THREE.BoxGeometry(0.2, 0.06, 0.07).translate(0, 0.08, 0), preto)); return mergeGeometries(l);
}
function chapeu() {
  return mergeGeometries([pinta(new THREE.SphereGeometry(0.42, 14, 7, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.95, 1), () => cinza(1)), pinta(new THREE.CylinderGeometry(0.42, 0.72, 0.16, 16, 1, true).translate(0, -0.06, 0), () => cinza(0.9)), pinta(new THREE.TorusGeometry(0.425, 0.035, 5, 16).rotateX(Math.PI / 2).translate(0, 0.04, 0), () => cinza(0.6))]);
}
function queijo() {
  const f = new THREE.Shape(); f.moveTo(-0.55, 0); f.lineTo(0.55, 0.36); f.lineTo(0.55, -0.36); f.closePath();
  const l = [pinta(new THREE.ExtrudeGeometry(f, { depth: 0.42, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }).translate(0, 0, -0.21).rotateX(-Math.PI / 2), (_x, y) => (y > 0.2 ? '#ffe07a' : '#ffc93a'))];
  for (const [x, y, z, r] of [[0.2, 0.25, 0.05, 0.11], [-0.12, 0.25, -0.02, 0.07], [0.42, 0.25, -0.14, 0.07], [0.59, 0.05, 0.12, 0.09], [0.59, -0.06, -0.15, 0.07], [0.1, 0, 0.26, 0.09]]) l.push(pinta(new THREE.SphereGeometry(r, 8, 6).scale(x > 0.55 ? 0.25 : 1, y > 0.2 ? 0.25 : 1, z > 0.2 ? 0.3 : 1).translate(x, y, z), () => '#e09a1c'));
  return mergeGeometries(l);
}

// ---- Voo --------------------------------------------------------------------
interface Voo { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; eixo: THREE.Vector3; giro: number; vida: number; max: number; tam: number; chao: number; fase: number; cor: THREE.Color }
interface Espera { em: number; at: THREE.Vector3; vel: THREE.Vector3; look: Look | null; feito?: () => void }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), D = new THREE.Vector3(), W = new THREE.Color('#ffffff');
const PENAS = ['#3d78aa', '#6d9cc2', '#a9cde4', '#dfe9f2', '#ffffff'];
const sorteia = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];

/** O bicho derrubado estoura em pelos, retalhos da roupa e um objeto seu. Só enfeite: cada tela sorteia o seu. */
export class Estouro {
  readonly group = new THREE.Group(); private malhas = {} as Record<Peca, THREE.InstancedMesh>; private voos = {} as Record<Peca, Voo[]>; private fila: Espera[] = [];
  constructor(private city: City) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), molhado = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2 }), claro = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.16 });
    // Um pouco de luz própria, da cor de cada peça, para o estouro não sumir de noite.
    for (const m of [mat, molhado]) m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .22;'); };
    const pingo = pinta(new THREE.SphereGeometry(0.5, 9, 7).scale(0.8, 1.15, 0.8), () => cinza(1));
    const formas: Record<Peca, THREE.BufferGeometry> = { nuvem: fumaca(), tufo: tufo(), pena: pena(), gota: pingo, pano: pano(), novelo: novelo(), oculos: oculos(), chapeu: chapeu(), queijo: queijo() };
    for (const k of Object.keys(formas) as Peca[]) {
      const m = new THREE.InstancedMesh(formas[k], k === 'nuvem' ? claro : k === 'gota' ? molhado : mat, VOO[k].max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, W); m.frustumCulled = false; m.count = 0; this.malhas[k] = m; this.voos[k] = []; this.group.add(m);
    }
  }
  get total() { let n = 0; for (const l of Object.values(this.voos)) n += l.length; return n; }
  /** Marca um estouro para daqui a pouco, quando o bicho acabar de inchar. */
  bicho(at: THREE.Vector3, vel: THREE.Vector3, look: Look, feito?: () => void) { this.fila.push({ em: INCHA, at: at.clone(), vel: vel.clone(), look, feito }); }
  pombo(at: THREE.Vector3) { this.fila.push({ em: 0, at: at.clone(), vel: new THREE.Vector3(), look: null }); }

  private solta(tipo: Peca, n: number, at: THREE.Vector3, vel: THREE.Vector3, cores: string[], forca: number, tam: number, sobe = 2, dura = 1, espalha = 1) {
    const lista = this.voos[tipo], { max, freio, gira, vida } = VOO[tipo];
    for (let i = 0; i < n; i++) {
      if (lista.length >= max) lista.shift();
      const v = new THREE.Vector3().randomDirection(), p = at.clone().addScaledVector(v, (0.35 + Math.random() * 0.3) * espalha); p.y += v.y * 0.5; v.multiplyScalar(forca * (0.35 + Math.random() * 0.85)).addScaledVector(vel, 0.35); v.y += sobe;
      // Não atravessa parede: se houver uma no caminho, o embalo acaba antes dela.
      const alcance = Math.hypot(v.x, v.z) / freio; let x = p.x, z = p.z;
      if (alcance > 0.5) { D.set(v.x, 0, v.z).normalize(); const h = raycast(this.city, at.x, at.y, at.z, D.x, 0, D.z, alcance + 0.8); if (h) { const k = Math.max(0, h.t - 0.8) / alcance; v.x *= k; v.z *= k; p.x = at.x; p.z = at.z; } x = p.x + v.x / freio; z = p.z + v.z / freio; }
      const alto = Math.max(p.y, at.y), baixo = raycast(this.city, x, alto, z, 0, -1, 0, 300), t = vida * dura * (0.65 + Math.random() * 0.5);
      lista.push({ p, v, q: new THREE.Quaternion().random(), eixo: new THREE.Vector3().randomDirection(), giro: gira * (0.5 + Math.random()), vida: t, max: t, tam: tam * (0.65 + Math.random() * 0.7), chao: baixo ? alto - baixo.t : -1e3, fase: Math.random() * 6.28, cor: new THREE.Color(sorteia(cores)).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06) });
    }
  }
  /** Uma ou outra pena que solta quando o pombo gigante leva tiro. */
  penas(at: THREE.Vector3, n: number, vel: THREE.Vector3) { this.solta('pena', n, at, vel, PENAS, 9, 1.5, 1, 1.3); }
  /** O pombo gigante estoura, e por uns segundos chove pena em cima de todo mundo. */
  pombao(at: THREE.Vector3, vel: THREE.Vector3, tam: number) {
    this.solta('nuvem', 46, at, vel, ['#ffffff', '#f3f5fa', '#dfe6f2'], 42, tam * 1.15, 0, 2.2, tam * 1.6); this.solta('pena', 260, at, vel, PENAS, 62, tam * 0.75, 8, 3.2, tam * 1.6); this.chuva = 9;
  }
  /** Segundos de chuva de penas que faltam. */
  private chuva = 0; private gota = 0;
  private chove(dt: number, olho: THREE.Vector3) {
    if (this.chuva <= 0) return; this.chuva -= dt; this.gota += dt * 120 * Math.min(1, this.chuva / 3); const lista = this.voos.pena;
    for (; this.gota >= 1; this.gota--) {
      if (lista.length >= VOO.pena.max) lista.shift(); const a = Math.random() * 6.28, d = 3 + Math.sqrt(Math.random()) * 30, p = new THREE.Vector3(olho.x + Math.cos(a) * d, olho.y + 3 + Math.random() * 22, olho.z + Math.sin(a) * d), h = raycast(this.city, p.x, p.y, p.z, 0, -1, 0, 300), t = 6 + Math.random() * 4;
      if (near(this.city, p.x, p.z, 0.5).some((b) => b.y1 > p.y && b.y0 < p.y)) continue;
      lista.push({ p, v: new THREE.Vector3((Math.random() - 0.5) * 3, -2, (Math.random() - 0.5) * 3), q: new THREE.Quaternion().random(), eixo: new THREE.Vector3().randomDirection(), giro: 2 + Math.random() * 3, vida: t, max: t, tam: 0.9 + Math.random() * 1.1, chao: h ? p.y - h.t : -1e3, fase: Math.random() * 6.28, cor: new THREE.Color(sorteia(PENAS)) });
    }
  }
  private estoura({ at, vel, look }: Espera, olho: THREE.Vector3) {
    // De longe as peças crescem um pouco, senão a derrubada some na tela.
    const longe = THREE.MathUtils.clamp(at.distanceTo(olho) / 15, 1, 4), claro = (c: string) => `#${new THREE.Color(c).lerp(W, 0.6).getHexString()}`;
    if (!look) { this.solta('nuvem', 7, at, vel, ['#ffffff', '#e4e9f2'], 9, 0.55 * Math.min(2.4, longe), 0); this.solta('pena', 34, at, vel, PENAS, 15, 0.75 * longe); return; }
    const meio = at.clone(); meio.y += 0.35; const { fur, sock, belly, suit, trim, kind } = look;
    this.solta('nuvem', 15, meio, vel, ['#ffffff', claro(fur), claro(fur)], 15, 0.72 * Math.min(2.4, longe), 0);
    if (kind === 'sapo') { this.solta('gota', 64, meio, vel, [fur, fur, sock, belly], 14, 0.27 * longe, 5); this.solta('pano', 22, meio, vel, [suit], 15, 0.62 * longe); }
    else { this.solta('tufo', 76, meio, vel, kind === 'cachorro' ? [fur, fur, fur, belly] : [fur, fur, fur, fur, sock], 17, 0.62 * longe); this.solta('pano', 16, meio, vel, [suit, suit, trim], 15, 0.5 * longe); }
    const item = LEMBRANCA[kind]; this.solta(item, 1, meio, vel, [item === 'novelo' ? look.cord : item === 'chapeu' ? suit : '#ffffff'], 4, 0.95 * Math.min(2.6, longe), 9);
  }

  update(dt: number, olho: THREE.Vector3) {
    for (let i = this.fila.length - 1; i >= 0; i--) { const e = this.fila[i]; if ((e.em -= dt) > 0) continue; this.fila.splice(i, 1); this.estoura(e, olho); e.feito?.(); }
    this.chove(dt, olho);
    for (const tipo of Object.keys(this.voos) as Peca[]) {
      const lista = this.voos[tipo], m = this.malhas[tipo], { freio, peso, quica } = VOO[tipo], leve = tipo === 'tufo' || tipo === 'pena' || tipo === 'pano', resta = Math.exp(-freio * dt); let n = 0;
      for (const b of lista) {
        if ((b.vida -= dt) <= 0) continue; lista[n] = b; const idade = b.max - b.vida, deitado = b.tam * (tipo === 'novelo' || tipo === 'gota' ? 0.4 : 0.14);
        b.v.y -= peso * dt; b.v.multiplyScalar(resta); b.p.addScaledVector(b.v, dt); let gira = b.giro;
        if (leve) { const boia = Math.min(1, idade); b.p.x += Math.sin(idade * 2.6 + b.fase) * 0.9 * boia * dt; b.p.z += Math.cos(idade * 2.1 + b.fase) * 0.9 * boia * dt; gira *= 0.25 + 2 * Math.exp(-idade * 3); }
        if (b.p.y < b.chao + deitado) { b.p.y = b.chao + deitado; if (b.v.y < -2 && quica) { b.v.y *= -quica; b.v.x *= 0.7; b.v.z *= 0.7; } else { b.v.set(0, 0, 0); if (leve) { b.p.x -= Math.sin(idade * 2.6 + b.fase) * 0.9 * Math.min(1, idade) * dt; b.p.z -= Math.cos(idade * 2.1 + b.fase) * 0.9 * Math.min(1, idade) * dt; } gira = 0; } }
        if (gira) b.q.premultiply(Q.setFromAxisAngle(b.eixo, gira * dt));
        // A nuvem cresce de uma vez e murcha. O resto só encolhe no fim.
        const u = idade / b.max, s = b.tam * (tipo === 'nuvem' ? Math.min(1, 0.35 + u * 4) * Math.min(1, (1 - u) * 1.7) : Math.min(1, (1 - u) * 4));
        m.setMatrixAt(n, M.compose(b.p, b.q, S.setScalar(Math.max(1e-3, s)))); m.setColorAt(n++, b.cor);
      }
      lista.length = n; if (!n && !m.count) continue; m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true;
    }
  }
}
