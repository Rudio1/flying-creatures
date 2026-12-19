import * as THREE from 'three';
import { facesStreet, LONA, rng, type Box, type City } from '../sim/city';
import { arvore, banco, calcada, canteiro, mesa, parque, poste, type Poe } from './calcada';
import { cantosLivres, quadraEm, type Luzes } from '../sim/luzes';
import { ANDAR, CANTO, ESTILOS, lados, letreiros, LOJAS, RAIO, TERREO, toldo, VAO, type Estilo, type NomeEstilo } from './estilos';
import { galeria, PISO_DO_FURO } from './furos';
import { brilhos, type V3 } from './formas';
import { pertoDaPerna } from '../sim/marcos';
import { luz } from './luzes';
import { cantos, cena, fotografa, M, Massa, type Material, tintaDeLonge, tintaViva, volta } from './massa';

// A cidade de perto e de longe. As paredes ficam no mesmo lugar das caixas da simulação: nada aqui muda a física.
// Cada janela existe duas vezes: modelada, desenhada só perto da câmera, e como foto num quadrado, desenhada no resto.
// Quem troca uma pela outra é a placa de vídeo, janela por janela.

/** Até onde vale o modelo de verdade: janelas e enfeites da rua. */
const PERTO = 54, RUA = 75;
/** A lista do que está perto é refeita a cada tantos metros. A folga cobre o que se anda entre uma vez e outra. */
const PASSO = 4, FOLGA = 6;
/** Só entra na lista o que está na frente da câmera, com sobra dos lados. Ela também é refeita quando a câmera vira mais que `GIRO` (cosseno de 11 graus). */
const GIRO = 0.982;
const CREME = '#f6e6c8';

const cores = new Map<string, THREE.Color>(), tinta = (c: string) => { let k = cores.get(c); if (!k) cores.set(c, (k = new THREE.Color(c))); return k; };

/** Uma peça repetida pela cidade, com a lista de todos os lugares onde ela fica. */
class Estoque {
  readonly lugar: number[] = []; /** Peças arrancadas do lugar, que outro desenha por enquanto. */ readonly fora = new Set<number>(); private material!: THREE.Material; private jeito: number[] = []; private frente: number[] = []; private perto!: THREE.InstancedMesh; private cabe = 0;
  constructor(readonly fino: Massa, private longe: Massa | null, readonly raio: number, private sombra: boolean) {}
  get total() { return this.jeito.length / 7; }
  get agora() { return this.perto.count * this.fino.tris; }
  /** `turn` diz para onde a peça olha, quando ela fica colada numa parede. */
  poe(m: THREE.Matrix4, tom: string, destaque: string, semente = 0, turn: number | null = null) {
    const a = tinta(tom), b = tinta(destaque); this.lugar.push(...m.elements); this.jeito.push(a.r, a.g, a.b, b.r, b.g, b.b, semente); this.frente.push(turn === null ? 0 : Math.sin(turn), turn === null ? 0 : Math.cos(turn));
  }
  private malha(massa: Massa, mat: THREE.Material, n: number) {
    const g = massa.pronta(), mesh = new THREE.InstancedMesh(g, mat, n); for (const [k, size] of [['aTom', 3], ['aDestaque', 3], ['aSemente', 1]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size));
    mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
  }
  private copia(mesh: THREE.InstancedMesh, de: number, para: number) {
    const g = mesh.geometry.attributes, { lugar, jeito } = this; for (let k = 0; k < 16; k++) mesh.instanceMatrix.array[para * 16 + k] = lugar[de * 16 + k];
    for (let k = 0; k < 3; k++) { g.aTom.array[para * 3 + k] = jeito[de * 7 + k]; g.aDestaque.array[para * 3 + k] = jeito[de * 7 + 3 + k]; } g.aSemente.array[para] = jeito[de * 7 + 6];
  }
  monta(group: THREE.Group, perto: THREE.Material, longe: THREE.Material | null) {
    this.material = perto; const n = this.total; if (!n) return; this.cabe = Math.min(n, 5000); this.perto = this.malha(this.fino, perto, this.cabe); this.perto.castShadow = this.sombra; this.perto.count = 0; this.perto.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(this.perto);
    if (this.longe && longe) { const l = this.malha(this.longe, longe, n); for (let i = 0; i < n; i++) this.copia(l, i, i); group.add(l); }
  }
  onde(i: number, out: THREE.Matrix4) { return out.fromArray(this.lugar, i * 16); }
  /** Cópias que andam sozinhas, com o mesmo modelo e material. `pinta` dá a uma delas as cores da peça `de`. */
  avulsas(n: number) { const m = this.malha(this.fino, this.material, n); m.castShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; }
  pinta(mesh: THREE.InstancedMesh, slot: number, de: number) { this.copia(mesh, de, slot); for (const k of ['aTom', 'aDestaque', 'aSemente']) mesh.geometry.attributes[k].needsUpdate = true; }
  /** Separa o que está perto do olho, de frente para ele e dentro da vista. Quem faz sombra entra mesmo fora da vista. */
  junta(olho: THREE.Vector3, mira: THREE.Vector3, abre: number) {
    if (!this.perto) return; const { lugar, frente } = this, R = (this.raio + FOLGA) ** 2; let c = 0;
    for (let i = 0, n = this.total; i < n && c < this.cabe; i++) {
      const dx = lugar[i * 16 + 12] - olho.x, dz = lugar[i * 16 + 14] - olho.z, h = dx * dx + dz * dz; if (h > R) continue; const dy = lugar[i * 16 + 13] - olho.y; if (h + dy * dy > R || frente[i * 2] * dx + frente[i * 2 + 1] * dz > FOLGA || (this.fora.size && this.fora.has(i))) continue;
      if (!this.sombra) { const d2 = h + dy * dy, f = dx * mira.x + dy * mira.y + dz * mira.z; if (d2 > 144 && f < abre * Math.sqrt(d2)) continue; }
      this.copia(this.perto, i, c++);
    }
    this.perto.count = c; this.perto.visible = c > 0; this.perto.instanceMatrix.needsUpdate = true; for (const k of ['aTom', 'aDestaque', 'aSemente']) this.perto.geometry.attributes[k].needsUpdate = true;
  }
}

/** As janelas de longe de uma quadra, num desenho só. */
class Fotos {
  private a: Record<'position' | 'normal' | 'aFoto' | 'aQual' | 'aTom' | 'aDestaque' | 'aCentro', number[]> = { position: [], normal: [], aFoto: [], aQual: [], aTom: [], aDestaque: [], aCentro: [] }; private idx: number[] = [];
  poe(m: THREE.Matrix4, h: number, camada: number, tom: string, destaque: string, semente: number, turn: number) {
    const v = new THREE.Vector3(), n = this.a.position.length / 3, p = tinta(tom), q = tinta(destaque), { a } = this;
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      v.set((x - 0.5) * VAO, y * h, 0).applyMatrix4(m); a.position.push(v.x, v.y, v.z); a.normal.push(Math.sin(turn), 0, Math.cos(turn)); a.aFoto.push(x, y); a.aQual.push(camada, semente); a.aTom.push(p.r, p.g, p.b); a.aDestaque.push(q.r, q.g, q.b); a.aCentro.push(m.elements[12], m.elements[13], m.elements[14]);
    }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  malha(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), size = { position: 3, normal: 3, aFoto: 2, aQual: 2, aTom: 3, aDestaque: 3, aCentro: 3 }; for (const k of Object.keys(size) as (keyof typeof size)[]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this.a[k]), size[k]));
    g.setIndex(this.idx); const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; return mesh;
  }
  get vazia() { return !this.idx.length; }
}

/** A quadra da amostra aprovada em 2026-12-19. Continua com os mesmos três prédios. */
const AMOSTRA = { x: 0, z: 68 };
/** Cada região tem seus estilos: torres no meio, praia a leste, tijolinho a oeste, galpões ao norte e sobrados ao sul. */
function escolhe(x: number, z: number, alto: number, s: number): [NomeEstilo, number] {
  const pega = (l: NomeEstilo[]): [NomeEstilo, number] => { const n = l[Math.floor(s * l.length) % l.length]; return [n, Math.floor(((s * 977) % 1) * ESTILOS[n].cores.length)]; };
  if (x === 0 && z === 0) return ['torre', 1]; // A torre vermelha do centro continua vermelha.
  if (Math.hypot(x, z) < 110) return pega(alto > 88 ? ['torre', 'torre', 'moderno', 'loft'] : ['torre', 'tijolo', 'loft', 'vila', 'tijolo']);
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? pega(['moderno', 'moderno', 'vila', 'moderno', 'torre']) : pega(['tijolo', 'tijolo', 'loft', 'tijolo', 'vila']);
  return z < 0 ? pega(['loft', 'loft', 'tijolo', 'moderno', 'loft']) : pega(['vila', 'vila', 'tijolo', 'vila', 'moderno']);
}

/** Patona pintada no telhado, para ver de cima. */
function patona(m: Massa, y: number, s: number) {
  const up: [number, number, number] = [0, 1, 0]; m.cor('#fff0d2', M.reboco);
  for (const [a, b, rx, rz] of [[0, 0.45, 1.1, 0.85], [-1.35, -0.45, 0.4, 0.55], [-0.5, -1.15, 0.42, 0.6], [0.5, -1.15, 0.42, 0.6], [1.35, -0.45, 0.4, 0.55]]) for (let i = 0; i < 18; i++) {
    const at = (k: number): [number, number, number] => { const t = (k / 18) * Math.PI * 2; return [(a + Math.cos(t) * rx) * s, y, (b + Math.sin(t) * rz) * s]; }; m.tri([[a * s, y, b * s], at(i), at(i + 1)], [up, up, up]);
  }
}
/** Pedra clara de canto, dos prédios de tijolinho. */
const pedraDeCanto = (m: Massa, reach: number) => m.cor(CREME, M.reboco).perfil(cantos(2, 2, RAIO, reach, 3)[0].map((t) => ({ ...t, x: t.x - 1, z: t.z - 1 })), [[0, 0], [0.05, 0], [0.09, 0.06], [0.09, 0.74], [0.05, 0.8], [0, 0.8]]);

/** O que um tiro encontra: do que é feito, de que cor, e a janela, se pegou no vidro. */
export interface Batida { tipo: 'tijolo' | 'reboco' | 'madeira' | 'metal' | 'pedra'; cor: string; janela: { centro: THREE.Vector3; x: number; y: number; tam: number } | null }
interface Painel { m: THREE.Matrix4; id: string; tom: string; destaque: string; friso: string; material: Material }
const CASA = 4, chave = (x: number, y: number, z: number) => `${Math.floor(x / CASA)},${Math.floor(y / CASA)},${Math.floor(z / CASA)}`, PV = new THREE.Vector3(), MI = new THREE.Matrix4();

export class Predios {
  readonly group = new THREE.Group(); /** Lâmpadas de dentro dos prédios furados. */ private acesas: V3[] = [];
  private estoques = new Map<string, Estoque>(); private postes: { p: THREE.Vector3; id: number }[] = []; /** Cada janela, por lugar, e o piso de cada telhado. */ private paineis = new Map<string, Painel[]>(); private pisos = new Map<Box, [string, Material]>(); private furos = new Map<string, { w: number; h: number; y: number }>(); private ultimo = new THREE.Vector3(1e9, 0, 0); private virada = new THREE.Vector3(); private mira = new THREE.Vector3(); private placas = letreiros();

  constructor(private city: City, renderer: THREE.WebGLRenderer, luzes: Luzes) {
    const pronta = (nome: string, fino: Massa, longe: Massa | null, raio: number, sombra = false) => this.estoques.set(nome, new Estoque(fino, longe, raio, sombra)), faz = (make: (m: Massa) => void) => { const m = new Massa(); make(m); return m; };
    // Janelas de todos os estilos, e a foto de cada uma.
    const camadas = new Map<string, number>(), fotos: { geo: THREE.BufferGeometry; w: number; h: number }[] = [];
    for (const [nome, e] of Object.entries(ESTILOS)) {
      for (const [k, make] of Object.entries(e.desenha)) { const m = faz(make), id = `${nome}.${k}`; pronta(id, m, null, PERTO); if (m.furo) this.furos.set(id, m.furo); camadas.set(id, fotos.length); fotos.push({ geo: m.pronta(), w: VAO, h: k === 'vitrine' || k === 'porta' ? TERREO : ANDAR }); }
      e.suporte?.pecas.forEach((make, i) => pronta(`${nome}.suporte${i}`, faz(make), null, RUA));
    }
    pronta('toldo', faz((m) => toldo(m, VAO, LONA.y, LONA.out, LONA.fall)), faz((m) => toldo(m, VAO, LONA.y, LONA.out, LONA.fall, false)), RUA, true);
    pronta('pedra0', faz((m) => pedraDeCanto(m, CANTO)), null, RUA); pronta('pedra1', faz((m) => pedraDeCanto(m, CANTO * 0.65)), null, RUA);
    pronta('arvore', faz((m) => arvore(m, true)), faz((m) => arvore(m, false)), RUA, true); pronta('poste', faz((m) => poste(m, true)), faz((m) => poste(m, false)), RUA, true); pronta('canteiro', faz(canteiro), null, RUA); pronta('banco', faz(banco), null, RUA, true); pronta('mesa', faz(mesa), null, RUA + 30, true);

    const fixo = tintaViva(), longe = tintaDeLonge(fotografa(renderer, fotos), PERTO), uv: number[] = [], pos: number[] = [], nor: number[] = [], qualLuz: number[] = [], idx: number[] = [], Y = new THREE.Matrix4(); let tema = 0;
    fotos.forEach((f) => f.geo.dispose());
    const letreiro = (x: number, z: number, turn: number, qual: number) => {
      const c = Math.cos(turn), s = Math.sin(turn), n = pos.length / 3, W = 3.6, H = 0.3375, id = luzes.postes.length + city.awnings.findIndex((a) => Math.hypot(a.x - x, a.z - z) < 0.6 && a.nx * s + a.nz * c > 0.9); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + c * a * W, 4.34 + b * H, z - s * a * W); nor.push(s, 0, c); qualLuz.push(id); uv.push((a + 1) / 2, 1 - (qual + (1 - b) / 2) / LOJAS.length); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };

    for (const b of city.blocks) {
      const m = new Massa(), solto = new Massa(), f = new Fotos(), r = rng(Math.round(b.x * 31 + b.z * 17 + 9000)), dentro = (x: number, z: number) => Math.abs(x - b.x) < 23 && Math.abs(z - b.z) < 23, boxes = city.boxes.filter((o) => dentro((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2));
      const poe: Poe = (peca, x, z, turn, size, cor) => { const id = peca === 'poste' ? luzes.porQuadra[quadraEm(b.x, b.z)].find((i) => Math.hypot(luzes.postes[i].x - b.x - x, luzes.postes[i].z - b.z - z) < 0.2) ?? 0 : 0; this.estoques.get(peca)!.poe(new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(b.x + x, 0.03, b.z + z), cor, cor, id); if (peca === 'poste' && Math.hypot(x, z) < 25) this.postes.push({ p: new THREE.Vector3(b.x + x, 4.8, b.z + z), id }); };
      const bases = boxes.filter((o) => o.y0 === 0), amostra = b.x === AMOSTRA.x && b.z === AMOSTRA.z, alto = (base: Box) => Math.max(...boxes.filter((o) => o.seed === base.seed).map((o) => o.y1));
      if (amostra) bases.sort((p, q) => alto(p) - alto(q));
      bases.forEach((base, i) => { const [nome, cor] = amostra ? [(['vila', 'tijolo', 'torre'] as const)[i], 0] : escolhe(b.x, b.z, alto(base), base.seed); this.predio(nome, ESTILOS[nome].cores[cor], boxes.filter((o) => o.seed === base.seed), m, f, camadas, b, (x, z, turn) => letreiro(x, z, turn, amostra ? i : Math.floor(((base.seed * 331) % 1) * LOJAS.length))); });
      // Placas do telhado: as mesmas de sempre, com moldura.
      for (const p of city.roofs) if (dentro(p.x, p.z)) m.em(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(p.x, p.y, p.z), () => m.cor('#f3ead8').placa(p.w, p.d, 0.14, 0, 0, 0, 0.05).cor('#24507a', M.painel).placa(p.w - 0.3, p.d - 0.3, 0.05, 0, 0, 0.12, 0.02));
      const aqui = Y.clone().setPosition(b.x, 0, b.z); m.em(aqui, () => solto.em(aqui, () => {
        if (city.parks.some((p) => p.x === b.x && p.z === b.z)) { parque(m, solto, ++tema, r, (peca, x, z, ...resto) => { if (peca !== 'arvore' || !pertoDaPerna(b.x + x, b.z + z, 4.6)) poe(peca, x, z, ...resto); }); return; }
        const livres = cantosLivres(city, b); calcada(m, solto, livres, amostra ? 0 : tema, r, poe); if (!amostra) tema += livres.length;
      }));
      for (const q of [m, solto]) if (q.tris) { const mesh = new THREE.Mesh(q.pronta(), fixo); mesh.castShadow = q === solto; mesh.receiveShadow = true; this.group.add(mesh); }
      if (!f.vazia) this.group.add(f.malha(longe));
    }

    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLuz', new THREE.Float32BufferAttribute(qualLuz, 1)); g.setIndex(idx); this.group.add(new THREE.Mesh(g, this.placas));
    // A sombra dos prédios vem de caixas lisas por dentro das paredes: barata, e não escurece o fundo das janelas.
    const caixas = city.boxes.flatMap((b) => city.furos.find((f) => f.box === b)?.partes ?? [b]); if (this.acesas.length) this.group.add(brilhos(this.acesas, 4));
    const sombra = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), caixas.length), mx = new THREE.Matrix4();
    caixas.forEach((o, i) => sombra.setMatrixAt(i, mx.makeScale(o.x1 - o.x0 - 1, o.y1 - o.y0 - 0.3, o.z1 - o.z0 - 1).setPosition((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2 - 0.2, (o.z0 + o.z1) / 2))); sombra.castShadow = true; sombra.frustumCulled = false; this.group.add(sombra);
    const mats = new Map<string, THREE.Material>(), mat = (corte: 1 | -1, raio: number) => { const k = `${corte},${raio}`; let t = mats.get(k); if (!t) mats.set(k, (t = tintaViva({ corte, raio, tinta: true, mexe: raio >= RUA }))); return t; };
    for (const e of this.estoques.values()) e.monta(this.group, mat(1, e.raio), mat(-1, e.raio));
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  private predio(nome: NomeEstilo, [tom, destaque, lona]: [string, string, string], caixas: Box[], m: Massa, f: Fotos, camadas: Map<string, number>, quadra: { x: number; z: number }, letreiro: (x: number, z: number, turn: number) => void) {
    const e = ESTILOS[nome], maior = Math.max(...caixas.map((b) => b.y1)), r = rng(Math.floor(caixas[0].seed * 1e9)), um = new THREE.Vector3(1, 1, 1); m.paleta = [tom, destaque];
    for (const b of caixas) {
      const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, chao = b.y0 === 0, y0 = b.y0 + (chao ? TERREO : 0), fim = b.y1 - 1.5, furo = this.city.furos.find((q) => q.box === b), andares = Math.max(1, Math.round((fim - y0) / ANDAR)), sy = (fim - y0) / andares / ANDAR;
      for (const [turn, len, off] of lados(w, d)) {
        const s = Math.sin(turn), c = Math.cos(turn), aberto = furo && Math.abs(furo.eixo === 'x' ? s : c) > 0.5 ? furo : null, n = Math.max(1, Math.round((len - CANTO * 2) / VAO)), g = (len - CANTO * 2) / n, rua = facesStreet(quadra, x + s * off, z + c * off, s, c);
        const onde = (a: number, y: number, size: THREE.Vector3) => new THREE.Matrix4().makeRotationY(turn).scale(size).setPosition(x + s * off + c * a, y, z + c * off - s * a), vaoEm = (i: number) => (i - (n - 1) / 2) * g;
        const cola = (k: string, i: number, y: number, hy: number, h: number, some = false) => { const id = `${nome}.${k}`, t = onde(vaoEm(i), y, new THREE.Vector3(g / VAO, hy, 1)), semente = r(); if (some) return; this.estoques.get(id)!.poe(t, tom, destaque, semente, turn); f.poe(t, h, camadas.get(id)!, tom, destaque, semente, turn); const q = chave(t.elements[12], y + h / 2, t.elements[14]), l = this.paineis.get(q), p = { m: t, id, tom, destaque, friso: e.friso, material: e.material }; if (l) l.push(p); else this.paineis.set(q, [p]); };
        for (let i = 0; i < n; i++) {
          if (chao) { cola(i === Math.floor(n / 2) ? 'porta' : 'vitrine', i, 0, 1, TERREO); if (rua) this.estoques.get('toldo')!.poe(onde(vaoEm(i), 0, new THREE.Vector3(g / VAO, 1, 1)), lona, lona); }
          for (let k = 0; k < andares; k++) cola(e.janela(r, k, i, n), i, y0 + k * ANDAR * sy, sy, ANDAR, !!aberto && i >= aberto.i0 && i < aberto.i1 && k >= aberto.k0 && k < aberto.k1);
        }
        if (chao && rua) letreiro(x + s * (off + 0.115), z + c * (off + 0.115), turn);
        if (e.suporte) { const q = Math.round((len - 0.9) / e.suporte.passo); for (let i = 0; i <= q; i++) this.estoques.get(`${nome}.suporte${i % e.suporte.pecas.length}`)!.poe(onde(-len / 2 + 0.45 + (i * (len - 0.9)) / q, b.y1, um), tom, destaque, 0, turn); }
      }
      if (nome === 'tijolo') for (const [turn, sx, sz] of [[0, 1, 1], [-Math.PI / 2, -1, 1], [Math.PI, -1, -1], [Math.PI / 2, 1, -1]]) for (let y = y0 + 0.25, k = 0; y < fim - 0.9; y += 0.95, k++) this.estoques.get(`pedra${k % 2}`)!.poe(new THREE.Matrix4().makeRotationY(turn).setPosition(x + sx * w / 2, y, z + sz * d / 2), CREME, CREME);
      if (furo) this.acesas.push(...galeria(m, furo, { friso: e.friso, destaque, tom, material: e.material }));
      m.noLugar(x, 0, z, 0, () => this.casca(e, nome, m, w, d, b, y0, fim, b.y1 === maior));
    }
    m.paleta = null;
  }

  /** O que não se repete por janela: cantos, frisos, cornija e telhado. */
  private casca(e: Estilo, nome: NomeEstilo, m: Massa, w: number, d: number, b: Box, y0: number, fim: number, topo: boolean) {
    const path = volta(w, d, RAIO, 2), chao = b.y0 === 0, curtos = cantos(w, d, RAIO, CANTO * 0.65, 2); m.fase = y0 + 0.25;
    cantos(w, d, RAIO, CANTO, 2).forEach((c, i) => {
      const q = curtos[i], sobe: [number, number][] = [[0, y0], [0, fim]];
      if (nome === 'tijolo') m.cor('tom', M.quina).perfil(q, sobe).cor('tom', M.quinaFora).perfil([c[0], q[0]], sobe).perfil([q[q.length - 1], c[c.length - 1]], sobe); else m.cor('tom', e.material).perfil(c, sobe);
      if (chao) m.cor(e.friso, M.reboco).perfil(c, [[0, 0], [0.08, 0], [0.08, 0], [0.08, 0.5], [0, 0.6], [0, TERREO]]);
    });
    m.cor('tom', e.material).perfil(path, [[0, fim - 0.02], [0, b.y1]]); e.cornija(m, w, d, b.y1);
    if (chao) m.cor(e.friso, M.reboco).perfil(path, [[0, 4.72], [0.2, 4.78], [0.3, 4.88], [0.3, 4.98], [0.22, 5.06], [0, 5.08]], (_o, _y, k) => (k < 2 ? 0.75 : 1));
    else m.cor(e.friso, M.reboco).perfil(path, [[0.16, b.y0], [0.16, b.y0 + 0.3], [0.06, b.y0 + 0.42], [0, b.y0 + 0.44]]);
    const piso = e.pisos[topo || b.y0 === 0 ? Math.floor(((b.seed * 613) % 1) * e.pisos.length) : 0]; this.pisos.set(b, piso); m.cor(...piso).piso(w - 0.4, d - 0.4, b.y1 + 0.004); if (topo && (b.seed * 53) % 1 < 0.4) patona(m, b.y1 + 0.03, Math.min(w, d) * 0.17);
  }

  /** Em que um tiro bateu. `n` é para onde a parede olha, e `box` é null no chão da rua. */
  bateu(at: THREE.Vector3, n: { x: number; y: number; z: number }, box: Box | null): Batida {
    const de = (m: Material): Batida['tipo'] => (m === M.tijolo ? 'tijolo' : m === M.madeira ? 'madeira' : m === M.reboco ? 'reboco' : 'pedra'); if (!box) return { tipo: 'pedra', cor: '#b9ada1', janela: null };
    if (box.mae) { const f = this.city.furos.find((q) => q.box === box!.mae); box = box.mae; if (f && n.y > 0.5 && Math.abs(at.y - f.y0) < 0.3) return { tipo: de(PISO_DO_FURO[1]), cor: PISO_DO_FURO[0], janela: null }; }
    if (box.kind === 'obra') return { tipo: 'pedra', cor: '#d2c5b1', janela: null }; if (box.kind !== 'predio') return { tipo: 'metal', cor: '#2c7f80', janela: null }; // trem, trilho, viga, guindaste, relógio e roda-gigante
    if (n.y > 0.5) { if (this.city.roofs.some((r) => Math.abs(r.y - at.y) < 0.3 && Math.abs(r.x - at.x) < r.w / 2 && Math.abs(r.z - at.z) < r.d / 2)) return { tipo: 'metal', cor: '#24507a', janela: null }; const p = this.pisos.get(box); return p ? { tipo: de(p[1]), cor: p[0], janela: null } : { tipo: 'pedra', cor: '#b9ada1', janela: null }; }
    let melhor: Painel | null = null, longe = 9, x = 0, y = 0;
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) for (const p of this.paineis.get(chave(at.x + dx * CASA, at.y + dy * CASA, at.z + dz * CASA)) ?? []) {
      const e = p.m.elements; if (e[8] * n.x + e[10] * n.z < 0.5) continue; PV.copy(at).applyMatrix4(MI.copy(p.m).invert()); const alto = p.id.endsWith('.porta') || p.id.endsWith('.vitrine') ? TERREO : ANDAR; if (Math.abs(PV.z) > 0.6 || PV.y < -0.05 || PV.y > alto + 0.05 || Math.abs(PV.x) > VAO / 2 + 0.05) continue;
      const d = Math.abs(PV.x); if (d < longe) { longe = d; melhor = p; x = PV.x; y = PV.y; }
    }
    if (!melhor) { const p = this.paineis.size ? this.material(box) : null; return { tipo: p ? de(p.material) : 'reboco', cor: p?.tom ?? CREME, janela: null }; }
    const p = melhor as Painel, f = this.furos.get(p.id)!, peca = p.id.split('.')[1], terreo = peca === 'porta' || peca === 'vitrine';
    if (Math.abs(x) < f.w / 2 && y > f.y && y < f.y + f.h && !(peca === 'porta' && y < 1.1)) return { tipo: 'reboco', cor: p.tom, janela: { centro: new THREE.Vector3(p.m.elements[12], p.m.elements[13], p.m.elements[14]), x, y, tam: Math.min(1.5, 0.62 * Math.min(f.w, f.h) + 0.2) } };
    if ((terreo && y < 1.1 && Math.abs(x) < 1.2) || (p.id.startsWith('vila.') && !terreo && Math.abs(x) > 0.8 && Math.abs(x) < 1.36 && y > 0.85 && y < 3)) return { tipo: 'madeira', cor: p.destaque, janela: null };
    return terreo ? { tipo: 'reboco', cor: p.friso, janela: null } : { tipo: de(p.material), cor: p.tom, janela: null };
  }
  /** Parede de um prédio, para tiro na quina ou na cornija: vale a da janela mais próxima dele. */
  private material(box: Box) { for (const [, l] of this.paineis) for (const p of l) { const e = p.m.elements; if (e[12] > box.x0 - 0.1 && e[12] < box.x1 + 0.1 && e[14] > box.z0 - 0.1 && e[14] < box.z1 + 0.1) return p; } return null; }
  peca(nome: string) { return this.estoques.get(nome)!; }
  /** Refaz a lista do que está perto no próximo quadro. */
  refaz() { this.ultimo.set(1e9, 0, 0); }
  /** Números dos seis postes de praça mais próximos do olho. */
  private seis: number[] = [];
  /** Triângulos de cada peça de perto neste momento. */
  get peso() { return Object.fromEntries([...this.estoques].filter(([, e]) => e.total && e.agora).map(([k, e]) => [k, e.agora])); }
  update(camera: THREE.PerspectiveCamera, night: number) {
    const olho = camera.position, mira = this.mira.set(0, 0, -1).applyQuaternion(camera.quaternion); cena.uOlho.value.copy(olho); this.placas.emissiveIntensity = 0.1 + night * 0.8; this.seis.forEach((id, i) => { luz.uPosteAceso.value[i] = luz.uLuzes.value.image.data![id] / 255; }); if (olho.distanceToSquared(this.ultimo) < PASSO * PASSO && mira.dot(this.virada) > GIRO) return; this.ultimo.copy(olho); this.virada.copy(mira);
    // Do meio até o canto da tela, mais 11 graus do giro e 14 de sobra, que cobrem também o que se anda e o tamanho das peças.
    const alto = Math.tan((camera.fov * Math.PI) / 360), canto = Math.atan(alto * Math.hypot(1, camera.aspect)), abre = Math.cos(Math.min(Math.PI, canto + 0.44));
    for (const e of this.estoques.values()) e.junta(olho, mira, abre);
    this.postes.sort((a, b) => a.p.distanceToSquared(olho) - b.p.distanceToSquared(olho)); cena.uPoste.value.forEach((v, i) => { const o = this.postes[i]; if (o) { v.copy(o.p); this.seis[i] = o.id; luz.uPosteAceso.value[i] = luz.uLuzes.value.image.data![o.id] / 255; } });
  }
}
