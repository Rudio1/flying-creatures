import * as THREE from 'three';
import { GUNS, type GunId } from '../sim/combat';
import { raycast, type City } from '../sim/city';
import type { Kind } from '../sim/kinds';
import { newPlayer, type Mode, type MoveEvent, type Web } from '../sim/player';
import { Character } from './character';
import { Estouro, INCHA } from './estouro';
import { tela } from './formas';
import { Cord, Tracers } from './fx';
import type { Look } from './looks';
import { cena } from './massa';
import type { Town } from './town';

/** Um instante de um bicho, do jeito que ele apareceu nesta tela. `h` é a hora da sala, em segundos. */
export interface Cena { h: number; pos: THREE.Vector3; vel: THREE.Vector3; aim: THREE.Vector3; normal: THREE.Vector3; web: { point: THREE.Vector3; normal: THREE.Vector3 } | null; mode: Mode; sliding: boolean; diving: boolean; trilho: number | null; firing: boolean; gun: GunId; ouro: boolean }
export interface Tiro { h: number; id: number; fim: THREE.Vector3; ouro: boolean }
export interface Papel { id: number; look: Look; kind: Kind; cenas: Cena[]; gestos: { h: number; e: MoveEvent }[] }
/** Uma derrubada guardada: quem derrubou, quem caiu e os tiros dos dois. `h` é a hora em que o bicho estourou. */
export interface Fita { h: number; by: Papel; who: Papel; tiros: Tiro[] }

/** Segundos guardados antes e depois da derrubada, quadros por segundo do filme, e a câmera lenta: de quando até quando, e quanto. O `depois` precisa caber no atraso do telão. */
export const FILME = { antes: 3.3, depois: 1.15, ritmo: 30, lentoDe: -0.45, lentoAte: 0.25, lento: 0.35 };
const A = FILME.antes + FILME.lentoDe, B = A + (FILME.lentoAte - FILME.lentoDe) / FILME.lento;
/** Segundos que o replay dura no telão. */
export const DURA = B + FILME.depois - FILME.lentoAte;
/** Do tempo do telão para os segundos antes (negativo) ou depois da derrubada. Passa devagar em volta dela. */
export const momento = (t: number) => (t < A ? t - FILME.antes : t < B ? FILME.lentoDe + (t - A) * FILME.lento : Math.min(FILME.depois, FILME.lentoAte + t - B));

/** Guarda os últimos segundos de todo mundo e, a cada derrubada, separa a fita dela. Nada disso vem do servidor. */
export class Gravador {
  private cenas = new Map<number, Cena[]>(); private gestos = new Map<number, { h: number; e: MoveEvent }[]>(); private tiros: Tiro[] = []; private abertas: Fita[] = []; private t = 0;
  /** Já é hora de mais um quadro? */
  hora(dt: number) { if ((this.t -= dt) > 0) return false; this.t = Math.max(0, this.t + 1 / FILME.ritmo); return true; }
  filma(id: number, c: Cena) {
    let l = this.cenas.get(id); if (!l) this.cenas.set(id, (l = [])); if (l.length && c.h < l[l.length - 1].h - 0.5) l.length = 0; l.push(c); while (l.length && l[0].h < c.h - FILME.antes - 0.6) l.shift();
    for (const f of this.abertas) if (f.by.id === id && c.h <= f.h + FILME.depois + 0.1) f.by.cenas.push(c);
  }
  gesto(id: number, h: number, e: MoveEvent) { let l = this.gestos.get(id); if (!l) this.gestos.set(id, (l = [])); l.push({ h, e }); if (l.length > 40) l.shift(); for (const f of this.abertas) if (f.by.id === id) f.by.gestos.push({ h, e }); }
  tiro(t: Tiro) { this.tiros.push(t); if (this.tiros.length > 400) this.tiros.shift(); for (const f of this.abertas) if (f.by.id === t.id) f.tiros.push(t); }
  /** Renasceu ou saiu: o que veio antes não emenda com o que vem agora. */
  esquece(id: number) { this.cenas.delete(id); this.gestos.delete(id); }
  /** Separa a derrubada. Devolve null quando esta tela não viu o suficiente de um dos dois. */
  corta(h: number, by: { id: number; look: Look; kind: Kind }, who: { id: number; look: Look; kind: Kind }): Fita | null {
    this.abertas = this.abertas.filter((f) => h < f.h + FILME.depois + 0.2); const de = h - FILME.antes - 0.1;
    const papel = (p: typeof by): Papel => ({ ...p, cenas: (this.cenas.get(p.id) ?? []).filter((c) => c.h >= de), gestos: (this.gestos.get(p.id) ?? []).filter((g) => g.h >= de) }), a = papel(by), b = papel(who);
    this.esquece(who.id); if (a.cenas.length < 12 || b.cenas.length < 12 || h - b.cenas[b.cenas.length - 1].h > 0.4) return null;
    const f: Fita = { h, by: a, who: b, tiros: this.tiros.filter((t) => t.h >= de && (t.id === by.id || t.id === who.id)) }; this.abertas.push(f); return f;
  }
}
/** Posição, velocidade e mira num instante do filme. Devolve a cena que vale para o resto, ou null fora do que foi gravado. */
export function acha(l: Cena[], h: number, pos: THREE.Vector3, vel: THREE.Vector3, aim: THREE.Vector3): Cena | null {
  if (!l.length || h < l[0].h - 1.5) return null; let i = 0; while (i < l.length - 1 && l[i + 1].h <= h) i++; const a = l[i], b = l[i + 1] ?? a, k = b === a ? 0 : THREE.MathUtils.clamp((h - a.h) / Math.max(1e-4, b.h - a.h), 0, 1);
  if (a.pos.distanceTo(b.pos) > 6) { pos.copy(a.pos); vel.copy(a.vel); aim.copy(a.aim); return a; } pos.lerpVectors(a.pos, b.pos, k); vel.lerpVectors(a.vel, b.vel, k); aim.lerpVectors(a.aim, b.aim, k).normalize(); return k < 0.5 ? a : b;
}

const { clamp, smoothstep, lerp, degToRad, radToDeg } = THREE.MathUtils, UP = new THREE.Vector3(0, 1, 0), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
/** Um bicho atuando no replay. Tem corpo e fio próprios, para não mexer em quem está jogando. */
class Ator {
  readonly group = new THREE.Group(); readonly cat: Character; readonly pos = new THREE.Vector3(); private vel = new THREE.Vector3(); readonly aim = new THREE.Vector3(0, 0, -1); private ponto = new THREE.Vector3(); private cord: Cord; readonly p; pronto = false; aqui = false; uso = 0; gun: GunId = 'fuzil';
  constructor(look: Look) { this.p = newPlayer(0, 0, 0, look.kind); this.cat = new Character(look); this.cord = new Cord(look); this.group.add(this.cat.group, this.cord.group); this.group.visible = false; void this.cat.load().then(() => { this.pronto = true; }); }
  zera() { this.p.web = null; this.cord.release(); this.cord.group.visible = false; this.cat.swell(0, this.pos); this.aqui = false; }
  passa(papel: Papel, h: number, de: number, dt: number, olho: THREE.Vector3, fim: number) {
    const { p, cat } = this, c = acha(papel.cenas, Math.min(h, fim), this.pos, this.vel, this.aim), incha = (h - fim) / INCHA; this.aqui = !!c && incha < 1; this.group.visible = this.aqui; if (!c || !this.aqui) return;
    p.pos.copy(this.pos); p.vel.copy(this.vel); p.mode = c.mode; p.sliding = c.sliding; p.diving = c.diving; p.normal.copy(c.normal); p.trilho = c.trilho === null ? null : { s: 0, dir: 1, v: 0, lado: 0, curva: c.trilho };
    this.gun = c.gun; cat.hold(c.gun); cat.doura(c.ouro); for (const g of papel.gestos) if (g.h > de && g.h <= h) cat.event(g.e);
    if (c.web && incha < 0) { const { point, normal } = c.web; if (p.web && p.web.point.distanceTo(point) < 3) { p.web.point.copy(point); this.cord.segue(point); } else { p.web = { point: point.clone(), normal: normal.clone() } as Web; this.cord.shoot(point, normal); cat.event({ type: 'teia', point, normal }); } }
    else if (p.web) { p.web = null; this.cord.release(); }
    this.ponto.copy(this.pos).addScaledVector(this.aim, 60); const n = Math.max(1, Math.ceil(dt * 45)); for (let i = 0; i < n; i++) cat.update({ player: p, pos: this.pos, vel: this.vel, aim: this.aim, aimPoint: this.ponto, firing: c.firing }, dt / n);
    cat.swell(incha > 0 ? incha : 0, this.pos); this.cord.update(cat.webHand, olho, dt);
  }
  solta() { this.group.removeFromParent(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); if ((m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.dispose(); }); }
}

/**
 * Encena a fita de novo, dentro da cidade de verdade, e filma para o telão com a câmera atrás de quem derrubou.
 * Filma 15 vezes por segundo, num quadro pequeno e sem sombra nova, e só quando alguém está vendo o telão.
 */
export class Replay {
  readonly alvo = new THREE.WebGLRenderTarget(640, 320, { type: THREE.HalfFloatType, samples: 4 }); readonly palco = new THREE.Group();
  private atores = [new Map<Look, Ator>(), new Map<Look, Ator>()]; private tracers = new Tracers('#ffd0d6'); private estouro: Estouro; private cam = new THREE.PerspectiveCamera(52, 2, 0.12, 2400);
  private fita: Fita | null = null; private t = 0; private conta = 0; private antes = 0; private dir = new THREE.Vector3(); private vez = 0; private novo = true; /** Vezes que filmou, para conferir o custo. */ filmados = 0;
  constructor(private city: City, private town: Town, private renderer: THREE.WebGLRenderer) { this.estouro = new Estouro(city); this.palco.add(this.tracers.mesh, this.estouro.group); this.palco.visible = false; }
  private ator(i: number, look: Look) {
    const m = this.atores[i]; let a = m.get(look); if (!a) { if (m.size >= 5) { const velho = [...m].filter(([l]) => l !== (i ? this.fita?.who.look : this.fita?.by.look)).sort((x, y) => x[1].uso - y[1].uso)[0]; velho[1].solta(); m.delete(velho[0]); } m.set(look, (a = new Ator(look))); this.palco.add(a.group); } a.uso = ++this.vez; return a;
  }
  /** Carrega os dois corpos antes de a fita ir ao ar. */
  prepara(f: Fita) { this.ator(0, f.by.look); this.ator(1, f.who.look); }
  comeca(f: Fita | null) { this.fita = f; this.town.telao.liga = false; if (f) { this.prepara(f); this.volta(); } }
  private volta() { this.t = 0; this.conta = 0; this.antes = -FILME.antes; this.novo = true; for (const m of this.atores) for (const a of m.values()) { a.zera(); a.group.visible = false; } }
  /** Devolve true se filmou neste quadro. `some` é tudo que é de agora e não pode aparecer no filme. */
  passa(dt: number, camera: THREE.PerspectiveCamera, some: THREE.Object3D[], noite: number): boolean {
    const f = this.fita; if (!f) return false; this.t += dt; this.conta += dt; if (this.t > DURA + 0.4) this.volta(); if (this.conta < 1 / 15 && !this.novo) return false;
    const a = this.atores[0].get(f.by.look)!, b = this.atores[1].get(f.who.look)!; if (!a.pronto || !b.pronto) { this.volta(); return false; }
    const off = momento(this.t), h = f.h + off, passo = Math.min(0.1, Math.max(1e-3, off - this.antes)), { telao } = this.town; this.conta = 0; if (!telao.naVista(camera, this.city)) { this.antes = off; return false; }
    const { city, cam, renderer, town } = this, agora = city.hora; city.hora = h;
    // Os dois bichos, os tiros e o estouro.
    a.passa(f.by, h, f.h + this.antes, passo, cam.position, Infinity); b.passa(f.who, h, f.h + this.antes, passo, cam.position, f.h);
    let deu = false; for (const t of f.tiros) if (t.h > f.h + this.antes && t.h <= h) { const q = t.id === f.by.id ? a : b; if (!q.aqui) continue; this.tracers.add(q.cat.muzzle, t.fim, t.ouro); if (!deu) q.cat.fired(GUNS[q.gun].kick); deu = true; }
    this.tracers.update(passo); if (this.antes < 0 && off >= 0) this.estouro.bicho(b.pos, b.p.vel, f.who.look); this.estouro.update(passo, cam.position);
    this.filma(a, b, off, passo); this.antes = off;
    // Só a cidade e os atores. As janelas de perto são da câmera de quem joga, então aqui a cidade inteira usa as fotos de longe.
    const escondidos = [...some, telao.group].filter((o) => o.visible), olho = t2.copy(cena.uOlho.value), alto = tela.value, auto = renderer.shadowMap.autoUpdate; for (const o of escondidos) o.visible = false;
    cena.uOlho.value.set(0, -9999, 0); tela.value = this.alvo.height; this.palco.visible = true; town.trem.update(h, noite, cam.position); town.obra.update(h); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.alvo);
    try { renderer.render(this.palco.parent as THREE.Scene, cam); } finally {
      renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto; this.palco.visible = false; tela.value = alto; cena.uOlho.value.copy(olho); for (const o of escondidos) o.visible = true; city.hora = agora; town.trem.update(agora, noite, camera.position); town.obra.update(agora);
    }
    telao.video.value = this.alvo.texture; telao.liga = true; this.novo = false; this.filmados++; return true;
  }
  /** Atrás de quem derrubou, com os dois no quadro. Na hora do tiro final, aproxima de quem vai cair. */
  private filma(a: Ator, b: Ator, off: number, dt: number) {
    const { cam } = this, pivo = t1.copy(a.pos).addScaledVector(UP, 0.95), alvo = t2.copy(b.pos).sub(pivo), d = Math.max(1, alvo.length()), k = smoothstep(off, -2.4, -0.9) * (1 - smoothstep(off, 0.7, 1.15)); alvo.divideScalar(d);
    const quer = alvo.multiplyScalar(k).addScaledVector(a.aim, 1 - k); if (quer.lengthSq() < 0.05) quer.copy(a.aim); quer.normalize(); if (this.novo) this.dir.copy(quer); else this.dir.lerp(quer, 1 - Math.exp(-9 * dt)).normalize();
    const dir = this.dir, lado = t2.crossVectors(dir, UP); if (lado.lengthSq() < 0.01) lado.set(1, 0, 0); lado.normalize(); const sh = raycast(this.city, pivo.x, pivo.y, pivo.z, lado.x, 0, lado.z, 1.5); pivo.addScaledVector(lado, sh ? Math.max(0, sh.t - 0.35) : 1.15);
    const w = raycast(this.city, pivo.x, pivo.y, pivo.z, -dir.x, -dir.y, -dir.z, 5.9), atras = w ? Math.max(0.6, w.t - 0.35) : 5.5; cam.position.copy(pivo).addScaledVector(dir, -atras); cam.lookAt(t2.copy(cam.position).add(dir));
    const perto = clamp(radToDeg(2 * Math.atan(1.8 / (0.3 * 2 * d))), 13, 52), zoom = smoothstep(off, -0.7, -0.15) * (1 - smoothstep(off, 0.45, 0.95)), abre = 2 * Math.tan(degToRad(26)); cam.fov = radToDeg(2 * Math.atan(lerp(abre, 2 * Math.tan(degToRad(perto / 2)), zoom) / 2)); cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] = -0.24; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld(); // sobe a imagem, porque o letreiro cobre embaixo
  }
}
