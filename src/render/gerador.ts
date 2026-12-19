import * as THREE from 'three';
import type { City } from '../sim/city';
import type { Victim } from '../sim/combat';
import { GERADOR, geradores, type LugarGerador } from '../sim/gerador';
import { M, Massa, tintaViva } from './massa';

/** Gerador da noite, no alto de um prédio. O lugar e a vida vêm do servidor. */
export class Gerador {
  readonly group = new THREE.Group(); readonly lugares: LugarGerador[]; hp = 0; i = -1; /** Ligado e levando tiro: só de noite, e até estourar. */ ligado = false;
  /** O que leva tiro. A vida de verdade fica no servidor. */
  readonly victim: Victim = { pos: new THREE.Vector3(), hp: Infinity, dead: 1, hit: 0, radius: GERADOR.raio };
  private luz: THREE.Sprite; /** A mesma luz vista através dos prédios, para dar para achar de qualquer rua. */ private guia: THREE.Sprite; private lampada: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; private helice = new THREE.Group(); private corpo: THREE.Mesh; private t = 0; private cor = new THREE.Color();
  constructor(city: City) {
    this.lugares = geradores(city); const m = new Massa(), h = new Massa(); modelo(m); for (let k = 0; k < 4; k++) h.em(new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2), () => h.cor('#8fa3b8', M.metal).placa(0.22, 0.62, 0.05, 0, 0.36, 0, 0.02));
    const tinta = tintaViva(); this.corpo = new THREE.Mesh(m.pronta(), tinta); this.corpo.castShadow = this.corpo.receiveShadow = true; this.helice.add(new THREE.Mesh(h.pronta(), tinta)); this.helice.position.set(0.62, 1.22, 0.93);
    this.lampada = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial()); this.lampada.position.set(-0.95, 3, 0);
    this.luz = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.luz.position.copy(this.lampada.position);
    this.guia = new THREE.Sprite(new THREE.SpriteMaterial({ map: raio(), transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false })); this.guia.position.copy(this.lampada.position); this.guia.renderOrder = 8;
    this.group.add(this.corpo, this.helice, this.lampada, this.luz, this.guia); this.group.visible = false;
  }
  /** Notícia do servidor. Com `i` -1 ele desliga, mas a máquina continua no lugar até a outra noite. */
  muda(i: number, hp: number) {
    const bateu = this.ligado && hp < this.hp; this.ligado = i >= 0 && hp > 0; this.hp = hp; this.victim.dead = this.ligado ? 0 : 1; if (bateu) this.victim.hit = 1; if (i < 0) return;
    this.i = i; const l = this.lugares[i]; this.group.position.set(l.x, l.y, l.z); this.group.visible = true; this.victim.pos.set(l.x, l.y + GERADOR.meio, l.z);
  }
  some() { this.i = -1; this.ligado = false; this.victim.dead = 1; this.group.visible = false; }
  get ferido() { return this.ligado ? 1 - this.hp / GERADOR.hp : 0; }
  /** Devolve quanta fumaça soltar neste quadro. */
  update(dt: number, olho: THREE.Vector3) {
    if (!this.group.visible) return 0; this.t += dt; const { ferido } = this, v = this.victim; v.hit = Math.max(0, v.hit - dt * 6);
    this.helice.rotation.z -= this.ligado ? dt * (14 + ferido * 18) : 0; const treme = this.ligado ? 0.012 + ferido * 0.05 + v.hit * 0.06 : 0; this.corpo.position.set(Math.sin(this.t * 61) * treme, 0, Math.cos(this.t * 53) * treme); this.corpo.scale.setScalar(1 + v.hit * 0.04);
    // A luz respira devagar e vai do verde ao vermelho. Cresce com a distância, para dar para achar do outro lado da cidade.
    this.cor.set('#5dffa0').lerp(RUBRO, Math.min(1, ferido * 1.3)); this.lampada.material.color.copy(this.cor).multiplyScalar(this.ligado ? 1 : 0.12); const d = olho.distanceTo(this.group.position), k = 0.78 + 0.22 * Math.sin(this.t * (2.4 + ferido * 5));
    const g = this.guia, longe = THREE.MathUtils.smoothstep(d, 22, 45); g.visible = this.ligado && longe > 0.01; g.material.color.copy(this.cor); g.material.opacity = (0.7 + 0.3 * k) * longe; g.scale.setScalar(d * 0.1);
    this.luz.visible = this.ligado; this.luz.material.color.copy(this.cor); this.luz.material.opacity = 0.85 * k; this.luz.scale.setScalar(Math.max(2.6, d * 0.05)); return this.ligado ? ferido : this.hp <= 0 && this.i >= 0 ? 0.6 : 0;
  }
}
const RUBRO = new THREE.Color('#ff3b2e');
/** Raiozinho branco com contorno escuro e um brilho em volta. A cor vem do material. */
function raio() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgb(255 255 255 / .6)'); f.addColorStop(0.55, 'rgb(255 255 255 / .3)'); f.addColorStop(1, 'rgb(255 255 255 / 0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  g.beginPath(); for (const [x, y] of [[72, 26], [42, 70], [61, 70], [54, 102], [86, 56], [66, 56]]) g.lineTo(x, y); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#1a1420'; g.stroke(); g.fillStyle = '#fff'; g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function halo() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgb(255 255 255 / 1)'); f.addColorStop(0.25, 'rgb(255 255 255 / .45)'); f.addColorStop(1, 'rgb(255 255 255 / 0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
/** Máquina amarela com faixas de perigo, ventilador na frente, dois isoladores e um escapamento. */
function modelo(m: Massa) {
  const AMARELO = '#f2b51f', PRETO = '#2b2a33', FERRO = '#5b6675';
  m.cor('#8e96a3', M.pedra).placa(3.5, 0.28, 2.3, 0, 0.14, -1.15, 0.06).cor(AMARELO, M.metal).placa(3.1, 1.75, 1.8, 0, 1.15, -0.9, 0.14).cor(PRETO, M.metal).placa(3.2, 0.16, 1.9, 0, 2.06, -0.95, 0.05);
  for (let i = 0; i < 6; i++) m.em(new THREE.Matrix4().makeRotationZ(-0.6).setPosition(-1.2 + i * 0.48, 0.5, 0.91), () => m.cor(i % 2 ? AMARELO : PRETO).placa(0.22, 0.34, 0.04, 0, 0, 0, 0.01));
  // Boca do ventilador e o painel com o raio.
  m.cor(PRETO, M.metal).forma(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 24).rotateX(Math.PI / 2).translate(0.62, 1.22, 0.91)).cor(FERRO, M.metal).forma(new THREE.TorusGeometry(0.72, 0.07, 8, 28).translate(0.62, 1.22, 0.96));
  m.cor('#fff6e6').placa(1.1, 1, 0.05, -0.85, 1.35, 0.91, 0.03); m.cor('#e2342e'); m.tri([[-0.72, 1.76, 0.99], [-1.1, 1.3, 0.99], [-0.8, 1.36, 0.99]], [[0, 0, 1], [0, 0, 1], [0, 0, 1]]); m.tri([[-0.98, 0.94, 0.99], [-0.6, 1.4, 0.99], [-0.9, 1.34, 0.99]], [[0, 0, 1], [0, 0, 1], [0, 0, 1]]);
  for (const x of [0.2, 1]) { m.cor('#c9d4e2', M.metal).forma(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8).translate(x, 2.55, -0.2)); m.cor('#a8503c'); for (let i = 0; i < 3; i++) m.forma(new THREE.CylinderGeometry(0.17, 0.21, 0.13, 12).translate(x, 2.28 + i * 0.22, -0.2)); m.cor('#d9c07a', M.metal).forma(new THREE.SphereGeometry(0.13, 10, 8).translate(x, 3.04, -0.2)); }
  m.cor(FERRO, M.metal).forma(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 8).translate(-0.95, 2.5, 0)).forma(new THREE.CylinderGeometry(0.14, 0.14, 0.7, 10).translate(-0.4, 2.4, -0.55)).forma(new THREE.CylinderGeometry(0.19, 0.14, 0.2, 10).translate(-0.4, 2.8, -0.55));
}
