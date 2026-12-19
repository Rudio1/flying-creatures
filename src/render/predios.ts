import * as THREE from 'three';
import { rng, type Box, type City } from '../sim/city';
import { arvore, banco, calcada, canteiro, mesa, parque, poste, type Poe } from './calcada';
import { ANDAR, CANTO, ESTILOS, lados, letreiros, LOJAS, RAIO, TERREO, toldo, VAO, type Estilo, type NomeEstilo } from './estilos';
import { cantos, cena, fotografa, M, Massa, tintaDeLonge, tintaViva, volta } from './massa';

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
  private lugar: number[] = []; private jeito: number[] = []; private frente: number[] = []; private perto!: THREE.InstancedMesh; private cabe = 0;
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
    const n = this.total; if (!n) return; this.cabe = Math.min(n, 5000); this.perto = this.malha(this.fino, perto, this.cabe); this.perto.castShadow = this.sombra; this.perto.count = 0; this.perto.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(this.perto);
    if (this.longe && longe) { const l = this.malha(this.longe, longe, n); for (let i = 0; i < n; i++) this.copia(l, i, i); group.add(l); }
  }
  /** Separa o que está perto do olho, de frente para ele e dentro da vista. Quem faz sombra entra mesmo fora da vista. */
  junta(olho: THREE.Vector3, mira: THREE.Vector3, abre: number) {
    if (!this.perto) return; const { lugar, frente } = this, R = (this.raio + FOLGA) ** 2; let c = 0;
    for (let i = 0, n = this.total; i < n && c < this.cabe; i++) {
      const dx = lugar[i * 16 + 12] - olho.x, dz = lugar[i * 16 + 14] - olho.z, h = dx * dx + dz * dz; if (h > R) continue; const dy = lugar[i * 16 + 13] - olho.y; if (h + dy * dy > R || frente[i * 2] * dx + frente[i * 2 + 1] * dz > FOLGA) continue;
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

export class Predios {
  readonly group = new THREE.Group();
  private estoques = new Map<string, Estoque>(); private postes: THREE.Vector3[] = []; private ultimo = new THREE.Vector3(1e9, 0, 0); private virada = new THREE.Vector3(); private mira = new THREE.Vector3(); private placas = letreiros();

  constructor(city: City, renderer: THREE.WebGLRenderer) {
    const pronta = (nome: string, fino: Massa, longe: Massa | null, raio: number, sombra = false) => this.estoques.set(nome, new Estoque(fino, longe, raio, sombra)), faz = (make: (m: Massa) => void) => { const m = new Massa(); make(m); return m; };
    // Janelas de todos os estilos, e a foto de cada uma.
    const camadas = new Map<string, number>(), fotos: { geo: THREE.BufferGeometry; w: number; h: number }[] = [];
    for (const [nome, e] of Object.entries(ESTILOS)) {
      for (const [k, make] of Object.entries(e.desenha)) { const m = faz(make), id = `${nome}.${k}`; pronta(id, m, null, PERTO); camadas.set(id, fotos.length); fotos.push({ geo: m.pronta(), w: VAO, h: k === 'vitrine' || k === 'porta' ? TERREO : ANDAR }); }
      e.suporte?.pecas.forEach((make, i) => pronta(`${nome}.suporte${i}`, faz(make), null, RUA));
    }
    pronta('toldo', faz((m) => toldo(m, VAO, 3.95, 1.15, 0.7)), faz((m) => toldo(m, VAO, 3.95, 1.15, 0.7, false)), RUA, true);
    pronta('pedra0', faz((m) => pedraDeCanto(m, CANTO)), null, RUA); pronta('pedra1', faz((m) => pedraDeCanto(m, CANTO * 0.65)), null, RUA);
    pronta('arvore', faz((m) => arvore(m, true)), faz((m) => arvore(m, false)), RUA, true); pronta('poste', faz((m) => poste(m, true)), faz((m) => poste(m, false)), RUA, true); pronta('canteiro', faz(canteiro), null, RUA); pronta('banco', faz(banco), null, RUA, true); pronta('mesa', faz(mesa), null, RUA + 30, true);

    const fixo = tintaViva(), longe = tintaDeLonge(fotografa(renderer, fotos), PERTO), uv: number[] = [], pos: number[] = [], nor: number[] = [], idx: number[] = [], Y = new THREE.Matrix4(); let tema = 0;
    fotos.forEach((f) => f.geo.dispose());
    const letreiro = (x: number, z: number, turn: number, qual: number) => {
      const c = Math.cos(turn), s = Math.sin(turn), n = pos.length / 3, W = 3.6, H = 0.3375; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + c * a * W, 4.34 + b * H, z - s * a * W); nor.push(s, 0, c); uv.push((a + 1) / 2, 1 - (qual + (1 - b) / 2) / LOJAS.length); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };

    for (const b of city.blocks) {
      const m = new Massa(), solto = new Massa(), f = new Fotos(), r = rng(Math.round(b.x * 31 + b.z * 17 + 9000)), dentro = (x: number, z: number) => Math.abs(x - b.x) < 23 && Math.abs(z - b.z) < 23, boxes = city.boxes.filter((o) => dentro((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2));
      const poe: Poe = (peca, x, z, turn, size, cor) => { this.estoques.get(peca)!.poe(new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(b.x + x, 0.03, b.z + z), cor, cor); if (peca === 'poste' && Math.hypot(x, z) < 25) this.postes.push(new THREE.Vector3(b.x + x, 4.8, b.z + z)); };
      const bases = boxes.filter((o) => o.y0 === 0), amostra = b.x === AMOSTRA.x && b.z === AMOSTRA.z, alto = (base: Box) => Math.max(...boxes.filter((o) => o.seed === base.seed).map((o) => o.y1));
      if (amostra) bases.sort((p, q) => alto(p) - alto(q));
      bases.forEach((base, i) => { const [nome, cor] = amostra ? [(['vila', 'tijolo', 'torre'] as const)[i], 0] : escolhe(b.x, b.z, alto(base), base.seed); this.predio(nome, ESTILOS[nome].cores[cor], boxes.filter((o) => o.seed === base.seed), m, f, camadas, b, (x, z, turn) => letreiro(x, z, turn, amostra ? i : Math.floor(((base.seed * 331) % 1) * LOJAS.length))); });
      // Placas do telhado: as mesmas de sempre, com moldura.
      for (const p of city.roofs) if (dentro(p.x, p.z)) m.em(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(p.x, p.y, p.z), () => m.cor('#f3ead8').placa(p.w, p.d, 0.14, 0, 0, 0, 0.05).cor('#24507a', M.painel).placa(p.w - 0.3, p.d - 0.3, 0.05, 0, 0, 0.12, 0.02));
      const aqui = Y.clone().setPosition(b.x, 0, b.z); m.em(aqui, () => solto.em(aqui, () => {
        if (city.parks.some((p) => p.x === b.x && p.z === b.z)) { parque(m, solto, ++tema, r, poe); return; }
        const livres = ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]).filter(([sx, sz]) => !bases.some((o) => o.x0 < b.x + sx * 12 && o.x1 > b.x + sx * 12 && o.z0 < b.z + sz * 12 && o.z1 > b.z + sz * 12)); calcada(m, solto, livres, amostra ? 0 : tema, r, poe); if (!amostra) tema += livres.length;
      }));
      for (const q of [m, solto]) if (q.tris) { const mesh = new THREE.Mesh(q.pronta(), fixo); mesh.castShadow = q === solto; mesh.receiveShadow = true; this.group.add(mesh); }
      if (!f.vazia) this.group.add(f.malha(longe));
    }

    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.group.add(new THREE.Mesh(g, this.placas));
    // A sombra dos prédios vem de caixas lisas por dentro das paredes: barata, e não escurece o fundo das janelas.
    const sombra = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), city.boxes.length), mx = new THREE.Matrix4();
    city.boxes.forEach((o, i) => sombra.setMatrixAt(i, mx.makeScale(o.x1 - o.x0 - 1, o.y1 - o.y0 - 0.3, o.z1 - o.z0 - 1).setPosition((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2 - 0.2, (o.z0 + o.z1) / 2))); sombra.castShadow = true; sombra.frustumCulled = false; this.group.add(sombra);
    const mats = new Map<string, THREE.Material>(), mat = (corte: 1 | -1, raio: number) => { const k = `${corte},${raio}`; let t = mats.get(k); if (!t) mats.set(k, (t = tintaViva({ corte, raio, tinta: true }))); return t; };
    for (const e of this.estoques.values()) e.monta(this.group, mat(1, e.raio), mat(-1, e.raio));
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  private predio(nome: NomeEstilo, [tom, destaque, lona]: [string, string, string], caixas: Box[], m: Massa, f: Fotos, camadas: Map<string, number>, quadra: { x: number; z: number }, letreiro: (x: number, z: number, turn: number) => void) {
    const e = ESTILOS[nome], maior = Math.max(...caixas.map((b) => b.y1)), r = rng(Math.floor(caixas[0].seed * 1e9)), um = new THREE.Vector3(1, 1, 1); m.paleta = [tom, destaque];
    for (const b of caixas) {
      const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, chao = b.y0 === 0, y0 = b.y0 + (chao ? TERREO : 0), fim = b.y1 - 1.5, andares = Math.max(1, Math.round((fim - y0) / ANDAR)), sy = (fim - y0) / andares / ANDAR;
      for (const [turn, len, off] of lados(w, d)) {
        const s = Math.sin(turn), c = Math.cos(turn), n = Math.max(1, Math.round((len - CANTO * 2) / VAO)), g = (len - CANTO * 2) / n, rua = s * (x - quadra.x) + c * (z - quadra.z) + off > 14;
        const onde = (a: number, y: number, size: THREE.Vector3) => new THREE.Matrix4().makeRotationY(turn).scale(size).setPosition(x + s * off + c * a, y, z + c * off - s * a), vaoEm = (i: number) => (i - (n - 1) / 2) * g;
        const cola = (k: string, i: number, y: number, hy: number, h: number) => { const id = `${nome}.${k}`, t = onde(vaoEm(i), y, new THREE.Vector3(g / VAO, hy, 1)), semente = r(); this.estoques.get(id)!.poe(t, tom, destaque, semente, turn); f.poe(t, h, camadas.get(id)!, tom, destaque, semente, turn); };
        for (let i = 0; i < n; i++) {
          if (chao) { cola(i === Math.floor(n / 2) ? 'porta' : 'vitrine', i, 0, 1, TERREO); if (rua) this.estoques.get('toldo')!.poe(onde(vaoEm(i), 0, new THREE.Vector3(g / VAO, 1, 1)), lona, lona); }
          for (let k = 0; k < andares; k++) cola(e.janela(r, k, i, n), i, y0 + k * ANDAR * sy, sy, ANDAR);
        }
        if (chao && rua) letreiro(x + s * (off + 0.115), z + c * (off + 0.115), turn);
        if (e.suporte) { const q = Math.round((len - 0.9) / e.suporte.passo); for (let i = 0; i <= q; i++) this.estoques.get(`${nome}.suporte${i % e.suporte.pecas.length}`)!.poe(onde(-len / 2 + 0.45 + (i * (len - 0.9)) / q, b.y1, um), tom, destaque, 0, turn); }
      }
      if (nome === 'tijolo') for (const [turn, sx, sz] of [[0, 1, 1], [-Math.PI / 2, -1, 1], [Math.PI, -1, -1], [Math.PI / 2, 1, -1]]) for (let y = y0 + 0.25, k = 0; y < fim - 0.9; y += 0.95, k++) this.estoques.get(`pedra${k % 2}`)!.poe(new THREE.Matrix4().makeRotationY(turn).setPosition(x + sx * w / 2, y, z + sz * d / 2), CREME, CREME);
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
    m.cor(...e.pisos[topo || b.y0 === 0 ? Math.floor(((b.seed * 613) % 1) * e.pisos.length) : 0]).piso(w - 0.4, d - 0.4, b.y1 + 0.004); if (topo && (b.seed * 53) % 1 < 0.4) patona(m, b.y1 + 0.03, Math.min(w, d) * 0.17);
  }

  /** Triângulos de cada peça de perto neste momento. */
  get peso() { return Object.fromEntries([...this.estoques].filter(([, e]) => e.total && e.agora).map(([k, e]) => [k, e.agora])); }
  update(camera: THREE.PerspectiveCamera, night: number) {
    const olho = camera.position, mira = this.mira.set(0, 0, -1).applyQuaternion(camera.quaternion); cena.uOlho.value.copy(olho); this.placas.emissiveIntensity = 0.1 + night * 0.8; if (olho.distanceToSquared(this.ultimo) < PASSO * PASSO && mira.dot(this.virada) > GIRO) return; this.ultimo.copy(olho); this.virada.copy(mira);
    // Do meio até o canto da tela, mais 11 graus do giro e 14 de sobra, que cobrem também o que se anda e o tamanho das peças.
    const alto = Math.tan((camera.fov * Math.PI) / 360), canto = Math.atan(alto * Math.hypot(1, camera.aspect)), abre = Math.cos(Math.min(Math.PI, canto + 0.44));
    for (const e of this.estoques.values()) e.junta(olho, mira, abre);
    const luz = cena.uPoste.value; this.postes.sort((a, b) => a.distanceToSquared(olho) - b.distanceToSquared(olho)); luz.forEach((v, i) => { if (this.postes[i]) v.copy(this.postes[i]); });
  }
}
