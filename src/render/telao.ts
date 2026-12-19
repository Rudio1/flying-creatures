import * as THREE from 'three';
import { raycast, type City } from '../sim/city';
import { KINDS, type Kind } from '../sim/kinds';
import { M, type Massa } from './massa';
import type { Fita } from './replay';

export interface Queda { by: { name: string; kind: Kind }; who: { name: string; kind: Kind }; /** Distância em metros e velocidade de quem derrubou, em km/h. */ dist: number; kmh: number; ouro: boolean; /** A gravação, se esta tela viu tudo. */ fita?: Fita | null }
export type Quadro = { tipo: 'espera' } | { tipo: 'queda' | 'longe' | 'rapida' | 'ouro'; q: Queda };
/** Segundos até uma derrubada aparecer, tempo de cada quadro, e por quanto tempo ela ainda é novidade. O atraso é para o telão nunca contar onde alguém está. */
export const TELAO = { atraso: 4, quadro: 6, novidade: 40, guarda: 3 };

/** Escolhe o que o telão mostra: as últimas derrubadas e, sem nenhuma nova, as melhores da partida. Cada tela guarda as suas. */
export class Destaques {
  private fila: { q: Queda; t: number }[] = []; private novas: { q: Queda; t: number }[] = []; private melhor: { longe?: Queda; rapida?: Queda; ouro?: Queda } = {}; private troca = 0; private vez = 0;
  agora: Quadro = { tipo: 'espera' };
  queda(q: Queda) { this.fila.push({ q, t: TELAO.atraso }); }
  /** Devolve true quando o quadro mudou. */
  passa(dt: number) {
    let chegou = false; for (const n of this.novas) n.t -= dt; this.novas = this.novas.filter((n) => n.t > 0);
    for (const f of this.fila) f.t -= dt;
    while (this.fila.length && this.fila[0].t <= 0) {
      const { q } = this.fila.shift()!, m = this.melhor; this.novas.unshift({ q, t: TELAO.novidade }); this.novas.length = Math.min(this.novas.length, TELAO.guarda); chegou = true;
      if (!m.longe || q.dist > m.longe.dist) m.longe = q; if (!m.rapida || q.kmh > m.rapida.kmh) m.rapida = q; if (q.ouro && (!m.ouro || q.dist >= m.ouro.dist)) m.ouro = q;
    }
    if (chegou) { this.vez = 0; this.agora = { tipo: 'queda', q: this.novas[0].q }; this.troca = TELAO.quadro; return true; }
    if ((this.troca -= dt) > 0) return false; this.troca = TELAO.quadro; this.vez++;
    const l: Quadro[] = this.novas.length ? this.novas.map(({ q }) => ({ tipo: 'queda', q })) : [...(['longe', 'rapida', 'ouro'] as const).flatMap((tipo): Quadro[] => (this.melhor[tipo] ? [{ tipo, q: this.melhor[tipo]! }] : [])), { tipo: 'espera' }];
    const novo = l[this.vez % l.length], igual = novo.tipo === this.agora.tipo && (novo.tipo === 'espera' || novo.q === (this.agora as { q?: Queda }).q); this.agora = novo; return !igual;
  }
}

const TITULO = { queda: 'DERRUBOU', longe: 'A MAIS LONGE', rapida: 'A MAIS RÁPIDA', ouro: 'ARMA DOURADA' }, FUNDO: Record<Kind, string> = { gato: '#ff5d73', cachorro: '#e0b13c', sapo: '#57b04a', rato: '#8a5cd0' };
/** Telão nas quatro laterais da torre do centro. As quatro mostram a mesma imagem, de um desenho só. */
export class Telao {
  readonly group = new THREE.Group(); readonly destaques = new Destaques(); /** Retrato de cada bicho, o mesmo do menu. */ readonly retratos = new Map<Kind, HTMLCanvasElement>();
  private g: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private mat: THREE.MeshBasicMaterial; private t = 0;
  /** Imagem do replay, e se ela já pode aparecer por trás do letreiro. */ readonly video: { value: THREE.Texture | null } = { value: null }; private uLiga = { value: 0 }; set liga(on: boolean) { this.uLiga.value = on ? 1 : 0; }
  private faces: { c: THREE.Vector3; n: THREE.Vector3; l: THREE.Vector3 }[] = []; private largura = 0; /** Avisa quando entra outro quadro. */ troca: (q: Quadro) => void = () => {};
  constructor(city: City, moldura: Massa) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.g = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
    // O replay aparece onde o letreiro é transparente. Ele chega em luz crua, e aqui ganha as mesmas cores do jogo.
    this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uVideo: this.video, uLiga: this.uLiga }); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uVideo; uniform float uLiga;
        vec3 filme(vec3 c) { c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * (c * 1.7); c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }`)
        .replace('#include <map_fragment>', `vec4 letreiro = texture2D(map, vMapUv); vec3 fundo = uLiga > .5 ? filme(texture2D(uVideo, vMapUv).rgb) : vec3(.03, .015, .035); diffuseColor.rgb *= mix(fundo, letreiro.rgb, letreiro.a);`);
    };
    const alta = city.boxes.filter((b) => Math.abs(b.x0 + b.x1) < 1 && Math.abs(b.z0 + b.z1) < 1).sort((a, b) => b.y1 - a.y1)[0], W = Math.min(21, Math.min(alta.x1 - alta.x0, alta.z1 - alta.z0) - 2.6), H = W / 2, y = alta.y1 - 5 - H / 2, geo = new THREE.PlaneGeometry(W, H);
    for (const [turn, off] of [[0, alta.z1], [Math.PI / 2, alta.x1], [Math.PI, -alta.z0], [-Math.PI / 2, -alta.x0]]) {
      const s = Math.sin(turn), k = Math.cos(turn); this.largura = W; this.faces.push({ c: new THREE.Vector3(s * (off + 0.9), y, k * (off + 0.9)), n: new THREE.Vector3(s, 0, k), l: new THREE.Vector3(k, 0, -s) }); const m = new THREE.Mesh(geo, this.mat); m.position.set(s * (off + 0.46), y, k * (off + 0.46)); m.rotation.y = turn; this.group.add(m);
      moldura.noLugar(s * off, y, k * off, turn, () => moldura.cor('#2f3540', M.metal).placa(W + 0.9, H + 0.9, 0.44, 0, 0, 0, 0.14).cor('#f7c04e', M.metal).placa(W + 1.3, 0.22, 0.5, 0, H / 2 + 0.5, 0, 0.08).placa(W + 1.3, 0.22, 0.5, 0, -H / 2 - 0.5, 0, 0.08));
    }
    this.desenha();
  }
  /** `energia` é a da rua da torre: no apagão, o telão também apaga. */
  update(dt: number, noite: number, energia: number) {
    this.t += dt; if (this.destaques.passa(dt)) { this.desenha(); this.troca(this.destaques.agora); } this.mat.color.setScalar(THREE.MathUtils.lerp(0.82, 1, noite) * Math.max(0.02, energia));
  }
  private raio = new THREE.Sphere(); private corte = new THREE.Frustum(); private mx = new THREE.Matrix4(); private v = new THREE.Vector3();
  /** Alguma das quatro telas aparece nesta câmera, sem prédio na frente? */
  naVista(camera: THREE.PerspectiveCamera, city: City) {
    const p = camera.position, { v, largura: W } = this; this.corte.setFromProjectionMatrix(this.mx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return this.faces.some(({ c, n, l }) => {
      if (v.copy(p).sub(c).dot(n) < 1 || v.length() > 480 || !this.corte.intersectsSphere(this.raio.set(c, W * 0.56))) return false;
      return [[0, 0], [-0.45, 0.2], [0.45, 0.2], [-0.45, -0.2], [0.45, -0.2]].some(([a, b]) => { v.copy(c).addScaledVector(l, a * W); v.y += b * W; v.sub(p); const d = v.length(); v.divideScalar(d); return !raycast(city, p.x, p.y, p.z, v.x, v.y, v.z, d - 0.2); });
    });
  }
  /** Letreiro por cima do replay: deixa o meio livre para a imagem. */
  private legenda({ tipo, q }: Exclude<Quadro, { tipo: 'espera' }>) {
    const { g } = this, { by, who } = q, f = g.createLinearGradient(0, 330, 0, 512); f.addColorStop(0, 'rgb(43 29 46 / 0)'); f.addColorStop(0.45, 'rgb(43 29 46 / .82)'); f.addColorStop(1, 'rgb(43 29 46 / .96)'); g.clearRect(0, 0, 1024, 512); g.fillStyle = f; g.fillRect(0, 330, 1024, 182);
    g.fillStyle = '#2b1d2e'; g.beginPath(); g.roundRect(22, 20, tipo === 'queda' ? 232 : 452, 66, 33); g.fill(); g.fillStyle = '#ff3b4e'; g.beginPath(); g.arc(58, 53, 14, 0, 7); g.fill(); this.texto(tipo === 'queda' ? 'REPLAY' : TITULO[tipo], tipo === 'queda' ? 160 : 270, 56, 46, tipo === 'queda' ? 160 : 350, '#fff6ea');
    this.rosto(by.kind, 108, 418, 160); this.rosto(who.kind, 932, 428, 136, true); this.texto(by.name, 208, 408, 70, 330, '#ffffff', 'left'); this.texto(who.name, 846, 408, 60, 270, '#d9dbe6', 'right');
    this.texto('derrubou', 208, 470, 40, 200, '#ffcf3f', 'left'); this.texto(`${Math.round(q.dist)} m  ·  ${Math.round(q.kmh)} km/h`, 846, 470, 40, 320, q.ouro ? '#ffcf3f' : '#fff6ea', 'right'); g.lineWidth = 12; g.strokeStyle = FUNDO[by.kind]; g.strokeRect(6, 6, 1012, 500); this.tex.needsUpdate = true;
  }
  private texto(t: string, x: number, y: number, size: number, max: number, cor: string, alinha: CanvasTextAlign = 'center') {
    const { g } = this; g.textAlign = alinha; g.textBaseline = 'middle'; do g.font = `800 ${size--}px "Baloo 2", sans-serif`; while (g.measureText(t).width > max && size > 20); g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = '#2b1d2e'; g.strokeText(t, x, y); g.fillStyle = cor; g.fillText(t, x, y);
  }
  private rosto(kind: Kind, x: number, y: number, s: number, caiu = false) {
    const { g } = this, pic = this.retratos.get(kind); g.save(); g.translate(x, y); if (caiu) g.rotate(0.16); g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fillStyle = FUNDO[kind]; g.fill(); g.clip(); if (pic) g.drawImage(pic, 30, 12, 160, 160, -s / 2, -s / 2, s, s); g.restore();
    g.beginPath(); g.arc(x, y, s / 2, 0, 7); g.lineWidth = 12; g.strokeStyle = caiu ? '#8d93a5' : '#fff6ea'; g.stroke();
    if (caiu) { g.lineCap = 'round'; for (const [w, c] of [[34, '#2b1d2e'], [20, '#ff3b4e']] as const) { g.lineWidth = w; g.strokeStyle = c; const r = s * 0.3; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); } }
  }
  /** Redesenha o quadro de agora. */
  desenha() {
    const { g } = this, a = this.destaques.agora; if (a.tipo !== 'espera' && a.q.fita) { this.legenda(a); return; } const kind = a.tipo === 'espera' ? 'gato' : a.q.by.kind, f = g.createLinearGradient(0, 0, 1024, 512); f.addColorStop(0, a.tipo === 'espera' ? '#2c7da0' : FUNDO[kind]); f.addColorStop(1, '#2b1d2e'); g.fillStyle = f; g.fillRect(0, 0, 1024, 512);
    // Raios de desenho animado saindo do meio.
    g.save(); g.translate(512, 250); g.fillStyle = 'rgb(255 246 234 / .09)'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(900, -110); g.lineTo(900, 110); g.fill(); } g.restore();
    if (a.tipo === 'espera') { this.texto('BICHOS NO AR', 512, 130, 140, 940, '#ffcf3f'); KINDS.forEach((k, i) => this.rosto(k, 152 + i * 240, 340, 205)); }
    else {
      const { by, who, dist, kmh, ouro } = a.q; this.rosto(by.kind, 235, 205, 320); this.rosto(who.kind, 815, 225, 230, true); this.texto(by.name, 235, 425, 92, 430, '#ffffff'); this.texto(who.name, 815, 400, 66, 360, '#d9dbe6');
      this.texto(TITULO[a.tipo], 545, a.tipo === 'queda' ? 195 : 60, a.tipo === 'queda' ? 62 : 72, a.tipo === 'queda' ? 260 : 560, '#ffcf3f'); if (a.tipo !== 'queda') this.texto('derrubou', 545, 195, 50, 250, '#fff6ea');
      this.texto(a.tipo === 'rapida' ? `${Math.round(kmh)} km/h` : `${Math.round(dist)} m`, 545, 270, 64, 230, '#ffffff'); if (ouro && a.tipo !== 'ouro') this.texto('arma dourada', 545, 475, 40, 260, '#ffcf3f');
    }
    this.tex.needsUpdate = true;
  }
}
