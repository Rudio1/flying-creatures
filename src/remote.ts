import * as THREE from 'three';
import { nomeNoEscuro } from './briga';
import { BOT_HP, eventFrom, FIRST_BOT, HUMAN_HP, type Person, type Pose } from './net/protocol';
import { Character } from './render/character';
import { INCHA } from './render/estouro';
import { Cord } from './render/fx';
import { CAST, HEROES, type Look } from './render/looks';
import { MOVE } from './sim/kinds';
import type { GunId, Victim } from './sim/combat';
import { Recarga, type Marca } from './sim/recarga';
import { newPlayer, type MoveEvent, type Player, type Web } from './sim/player';
import type { City } from './sim/city';
import { quemLeva, rapidez, transporta, type Peca } from './sim/moveis';

/** Nome e vida em cima da cabeça. Quase do mesmo tamanho na tela de perto e de longe, para dar para ler. */
class Tag {
  sprite: THREE.Sprite; private ctx: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private shown = '';
  constructor() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; this.ctx = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  }
  draw(name: string, life: number) {
    const key = `${name}|${life}`; if (key === this.shown) return; this.shown = key; const g = this.ctx, v = Math.max(0, Math.min(1, life));
    const box = (x: number, y: number, w: number, h: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    g.clearRect(0, 0, 512, 160); g.font = '800 84px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 20; g.strokeStyle = '#2b1d2e'; g.strokeText(name, 256, 54, 480); g.fillStyle = '#ffffff'; g.fillText(name, 256, 54, 480);
    box(66, 106, 380, 50, 16, '#ffffff'); box(71, 111, 370, 40, 12, '#2b1d2e'); if (v > 0) box(76, 116, 360 * v, 30, Math.min(8, 180 * v), v > 0.6 ? '#5fe04a' : v > 0.3 ? '#ffc72e' : '#ff4a3a');
    this.tex.needsUpdate = true;
  }
  place(pos: THREE.Vector3, d: number) { const h = Math.max(0.55, d * THREE.MathUtils.lerp(0.052, 0.037, Math.min(1, d / 300))); this.sprite.position.copy(pos); this.sprite.position.y += 2.05 + h * 0.5; this.sprite.scale.set(h * 3.2, h, 1); }
  /** Transparência do nome, de 0 a 1. */
  apaga(k: number) { this.sprite.material.opacity = k; this.sprite.visible = k > 0.02; }
  dispose() { this.tex.dispose(); this.sprite.material.dispose(); }
}

/** Outra pessoa ou bot: mostra o que o servidor conta, deslizando entre uma notícia e outra. */
export class Remote {
  readonly id: number; readonly group = new THREE.Group(); readonly shown = new THREE.Vector3(); readonly player: Player; readonly victim: Victim; readonly cat: Character; readonly look: Look; readonly color: string; readonly shot: string;
  visible = false; firing = false; /** Quanto está no escuro de uma rua apagada, de 0 a 1. Quem calcula é `main.ts`. */ breu = 0; /** Segundos de pelo arrepiado, ou -1. */ arrepio = -1; /** Está com a arma dourada. O servidor já conferiu. */ ouro = false; gun: GunId = 'fuzil'; readonly aim = new THREE.Vector3(0, 0, -1); private cord: Cord; private tag: Tag; private ready = false; private life = 1; private bang = 0; /** Acabou de nascer e o servidor ainda protege. Acaba no primeiro tiro. */ private novo = 0;
  /** Conta cada gesto, para o som de entrar no trilho. */ gesto: (e: MoveEvent) => void = () => {};
  /** Barulho de cada parte da recarga dela. */ onRecarga: (m: Marca) => void = () => {};
  private samples: { t: number; pose: Pose; told: boolean }[] = []; private aimPoint = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  /** Quanto o desenho sai do lugar contado pelo servidor, para quem está no trem aparecer no trem, e não 100 ms atrás dele. */ private desvio = new THREE.Vector3(); private anda = new THREE.Vector3();
  constructor(public person: Person, private onGrab: (r: Remote) => void, private onBounce: (r: Remote) => void = () => {}, private onDash: (r: Remote) => void = () => {}, private onTranco: (r: Remote) => void = () => {}) {
    const look = person.bot ? CAST[person.id - FIRST_BOT][1] : HEROES[person.kind].look; this.id = person.id; this.look = look; this.color = look.trim; this.shot = HEROES[person.kind].shot;
    this.player = newPlayer(0, 0, 0, person.kind); this.cat = new Character(look); this.cord = new Cord(look); this.tag = new Tag();
    // A vida de verdade fica no servidor. Aqui o tiro só marca que acertou.
    this.victim = { pos: this.shown, hp: Infinity, dead: 1, hit: 0, radius: MOVE.radius };
    this.group.add(this.cat.group, this.cord.group, this.tag.sprite); this.group.visible = false; void this.cat.load().then(() => { this.ready = true; });
  }
  /** Vida em proporção, de 0 a 1. */
  get vida() { return this.life; }
  get protegido() { return this.novo > 0; }
  /** Onde o servidor deve estar vendo a pessoa agora, um pouco à frente do que aparece na tela. */
  adiante(out: THREE.Vector3) { const p = this.samples[this.samples.length - 1]?.pose; return p ? out.set(p.pos[0] + p.vel[0] * 0.08, p.pos[1] + p.vel[1] * 0.08, p.pos[2] + p.vel[2] * 0.08) : out.copy(this.shown); }
  push(t: number, pose: Pose) { this.samples.push({ t, pose, told: false }); if (this.samples.length > 40) this.samples.shift(); }
  /** Caiu: já não leva tiro e esquece por onde passou. Na tela, ainda incha por um instante antes de sumir. */
  vanish() { this.bang = INCHA; this.tag.sprite.visible = false; this.samples.length = 0; this.visible = false; this.arrepio = -1; this.cat.arrepia(0); this.cat.recarga = null; this.victim.dead = 1; this.player.web = null; this.cord.release(); this.cord.group.visible = false; }

  update(now: number, dt: number, camera: THREE.Camera, city: City, hora: number) {
    if (this.bang > 0) { this.bang -= dt; const inflating = this.bang > 0; this.group.visible = inflating; this.firing = false; this.cat.swell(inflating ? 1 - this.bang / INCHA : 0, this.shown); this.tag.sprite.visible = !inflating; if (inflating) return; }
    const s = this.samples; while (s.length > 2 && s[1].t <= now) { this.tell(s[0]); s.shift(); }
    const last = s[s.length - 1], antes = this.visible; this.visible = this.ready && !!last && now - last.t < 600 && now > s[0].t - 50;
    this.group.visible = this.visible; this.victim.dead = this.visible ? 0 : 1; if (!this.visible) { this.firing = false; return; } this.novo = antes ? Math.max(0, this.novo - dt) : 2.1;
    const A = s[0], B = s[1] ?? A, span = Math.max(1, B.t - A.t), raw = (now - A.t) / span, p = this.player, h = span / 1000; let u = Math.max(0, Math.min(1, raw));
    this.a.fromArray(A.pose.pos); this.b.fromArray(B.pose.pos);
    if (this.a.distanceTo(this.b) > 12 + 90 * h) { u = 1; this.shown.copy(this.b); } // renasceu ou saiu da água
    else {
      // Curva que respeita a velocidade nas duas pontas, para o balanço não virar linha quebrada.
      const u2 = u * u, u3 = u2 * u, h1 = 2 * u3 - 3 * u2 + 1, h2 = u3 - 2 * u2 + u, h3 = 3 * u2 - 2 * u3, h4 = u3 - u2, at = (i: number) => A.pose.pos[i] * h1 + A.pose.vel[i] * h * h2 + B.pose.pos[i] * h3 + B.pose.vel[i] * h * h4;
      this.shown.set(at(0), at(1), at(2)); const over = Math.min(0.15, ((raw - 1) * span) / 1000); if (over > 0) this.shown.addScaledVector(this.b.fromArray(B.pose.vel), over);
    }
    p.vel.fromArray(A.pose.vel).lerp(this.b.fromArray(B.pose.vel), u); this.anda.copy(p.vel);
    // Em cima do trem ou do guindaste: leva junto até a hora em que eles estão desenhados. Correndo lá em cima, as pernas seguem a velocidade que falta.
    const de = now / 1000, q = quemLeva(city, this.shown, de, B.pose.trilho ? 0 : 1.1), junto = q && this.levado(q, p.vel, (B.pose.mode === 'teia' ? 0 : 12)) ? q : null; this.b.set(0, 0, 0); if (junto) { this.anda.sub(this.a); transporta(junto, this.b.copy(this.shown), de, hora).sub(this.shown); }
    this.desvio.lerp(this.b, 1 - Math.exp(-(antes ? 14 : 900) * dt)); this.shown.add(this.desvio); p.pos.copy(this.shown);
    const n = u < 0.5 ? A.pose : B.pose, turn = B.pose.yaw - A.pose.yaw, yaw = A.pose.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * u, pitch = A.pose.pitch + (B.pose.pitch - A.pose.pitch) * u;
    p.mode = n.mode; p.sliding = n.sliding; if (n.trilho) p.trilho ??= { s: 0, dir: 1, v: 0, lado: 0, curva: 0 }; else p.trilho = null; p.diving = n.diving; p.normal.set(n.normal[0], 0, n.normal[1]); this.firing = n.firing; if (n.firing) { this.novo = 0; this.cat.recarga = null; } if (n.gun !== this.gun) { this.gun = n.gun; this.cat.hold(n.gun); } this.ouro = !!n.ouro; this.cat.doura(this.ouro); this.life = n.hp / (this.person.bot ? BOT_HP : HUMAN_HP);
    const w0 = A.pose.web?.point, w1 = B.pose.web?.point, preso = n.web && quemLeva(city, this.b.fromArray(n.web.point), de, 0.8);
    if (n.web && p.web && preso) { // o ponto anda junto com a peça, e é o mesmo fio de antes
      this.b.fromArray(w0 ?? w1!); if (w0 && w1 && Math.hypot(w0[0] - w1[0], w0[2] - w1[2]) < 3.5) this.b.lerp(this.a.fromArray(w1), u); transporta(preso, this.a.copy(this.b), de, hora); if (p.web.point.distanceTo(this.a) < 6) { p.web.point.copy(this.a); this.cord.segue(this.a); } else p.web = null;
    }
    if (n.web) { const w = n.web.point; if (!p.web || (!preso && Math.hypot(p.web.point.x - w[0], p.web.point.y - w[1], p.web.point.z - w[2]) > 0.5)) { const point = new THREE.Vector3(...w), normal = new THREE.Vector3(n.web.normal[0], 0, n.web.normal[1]); p.web = { point, normal } as Web; this.cat.event({ type: 'teia', point, normal }); this.cord.shoot(point, normal); this.onGrab(this); } }
    else if (p.web) { p.web = null; this.cord.release(); }
    this.aim.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); this.aimPoint.copy(this.shown).addScaledVector(this.aim, 60);
    const rec = this.cat.recarga; if (rec) { for (const m of rec.passo(dt)) this.onRecarga(m); if (rec.fim) this.cat.recarga = null; }
    this.cat.update({ player: p, pos: this.shown, vel: this.anda, aim: this.aim, aimPoint: this.aimPoint, firing: this.firing }, dt);
    this.victim.hit = Math.max(0, this.victim.hit - dt * 6); this.cat.flash(this.victim.hit); this.cord.update(this.cat.webHand, camera.position, dt);
    this.tag.draw(this.person.name, this.life); const d = this.shown.distanceTo(camera.position); this.tag.place(this.shown, d); this.tag.apaga(nomeNoEscuro(this.breu, d)); this.cat.escurece(this.breu * THREE.MathUtils.lerp(0.35, 1, THREE.MathUtils.smoothstep(d, 10, 32))); if (this.arrepio >= 0) this.arrepio += dt; this.cat.arrepia(this.arrepio >= 0 ? Math.min(1, 0.45 + this.arrepio * 0.7) : 0);
  }
  /** Vai mesmo com a peça? Deixa em `a` a velocidade dela ali. Quem só passa perto não é levado. */
  private levado(q: Peca, v: THREE.Vector3, folga: number) { rapidez(q.g, this.shown.x, this.shown.y, this.shown.z, this.a); return Math.hypot(v.x - this.a.x, v.z - this.a.z) < folga; }
  private tell(s: { pose: Pose; told: boolean }) { if (s.told) return; s.told = true; for (let i = 0; i + 1 < s.pose.events.length; i += 2) { const e = eventFrom(s.pose.events[i], s.pose.events[i + 1]); if (e?.type === 'recarga') this.cat.recarga = new Recarga(s.pose.gun, Math.max(1, e.n)); else if (e) { this.cat.event(e); this.gesto(e); if (e.type === 'toldo') this.onBounce(this); else if (e.type === 'dash') this.onDash(this); else if (e.type === 'atropelado') this.onTranco(this); } } }
  dispose() {
    this.group.removeFromParent(); this.tag.dispose();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); if ((m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.dispose(); });
  }
}
