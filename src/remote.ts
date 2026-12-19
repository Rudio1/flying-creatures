import * as THREE from 'three';
import { BOT_HP, eventFrom, FIRST_BOT, HUMAN_HP, type Person, type Pose } from './net/protocol';
import { Character } from './render/character';
import { Cord } from './render/fx';
import { CAST, HEROES } from './render/looks';
import { KITS } from './sim/kinds';
import type { GunId, Victim } from './sim/combat';
import { newPlayer, type Player, type Web } from './sim/player';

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
  dispose() { this.tex.dispose(); this.sprite.material.dispose(); }
}

/** Outra pessoa ou bot: mostra o que o servidor conta, deslizando entre uma notícia e outra. */
export class Remote {
  readonly id: number; readonly group = new THREE.Group(); readonly shown = new THREE.Vector3(); readonly player: Player; readonly victim: Victim; readonly cat: Character; readonly color: string; readonly shot: string;
  visible = false; firing = false; gun: GunId = 'fuzil'; readonly aim = new THREE.Vector3(0, 0, -1); private cord: Cord; private tag: Tag; private ready = false; private life = 1;
  private samples: { t: number; pose: Pose; told: boolean }[] = []; private aimPoint = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor(public person: Person, private onGrab: (r: Remote) => void) {
    const look = person.bot ? CAST[person.id - FIRST_BOT][1] : HEROES[person.kind].look; this.id = person.id; this.color = look.trim; this.shot = HEROES[person.kind].shot;
    this.player = newPlayer(0, 0, 0, person.kind); this.cat = new Character(look); this.cord = new Cord(look); this.tag = new Tag();
    // A vida de verdade fica no servidor. Aqui o tiro só marca que acertou.
    this.victim = { pos: this.shown, hp: Infinity, dead: 1, hit: 0, radius: KITS[person.kind].radius };
    this.group.add(this.cat.group, this.cord.group, this.tag.sprite); this.group.visible = false; void this.cat.load().then(() => { this.ready = true; });
  }
  push(t: number, pose: Pose) { this.samples.push({ t, pose, told: false }); if (this.samples.length > 40) this.samples.shift(); }
  /** Caiu: some na hora e esquece por onde passou. */
  vanish() { this.samples.length = 0; this.visible = false; this.victim.dead = 1; this.player.web = null; this.cord.release(); this.cord.group.visible = false; }

  update(now: number, dt: number, camera: THREE.Camera) {
    const s = this.samples; while (s.length > 2 && s[1].t <= now) { this.tell(s[0]); s.shift(); }
    const last = s[s.length - 1]; this.visible = this.ready && !!last && now - last.t < 600 && now > s[0].t - 50;
    this.group.visible = this.visible; this.victim.dead = this.visible ? 0 : 1; if (!this.visible) { this.firing = false; return; }
    const A = s[0], B = s[1] ?? A, span = Math.max(1, B.t - A.t), raw = (now - A.t) / span, p = this.player, h = span / 1000; let u = Math.max(0, Math.min(1, raw));
    this.a.fromArray(A.pose.pos); this.b.fromArray(B.pose.pos);
    if (this.a.distanceTo(this.b) > 12 + 90 * h) { u = 1; this.shown.copy(this.b); } // renasceu ou saiu da água
    else {
      // Curva que respeita a velocidade nas duas pontas, para o balanço não virar linha quebrada.
      const u2 = u * u, u3 = u2 * u, h1 = 2 * u3 - 3 * u2 + 1, h2 = u3 - 2 * u2 + u, h3 = 3 * u2 - 2 * u3, h4 = u3 - u2, at = (i: number) => A.pose.pos[i] * h1 + A.pose.vel[i] * h * h2 + B.pose.pos[i] * h3 + B.pose.vel[i] * h * h4;
      this.shown.set(at(0), at(1), at(2)); const over = Math.min(0.15, ((raw - 1) * span) / 1000); if (over > 0) this.shown.addScaledVector(this.b.fromArray(B.pose.vel), over);
    }
    p.pos.copy(this.shown); p.vel.fromArray(A.pose.vel).lerp(this.b.fromArray(B.pose.vel), u);
    const n = u < 0.5 ? A.pose : B.pose, turn = B.pose.yaw - A.pose.yaw, yaw = A.pose.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * u, pitch = A.pose.pitch + (B.pose.pitch - A.pose.pitch) * u;
    p.mode = n.mode; p.sliding = n.sliding; p.diving = n.diving; p.normal.set(n.normal[0], 0, n.normal[1]); this.firing = n.firing; if (n.gun !== this.gun) { this.gun = n.gun; this.cat.hold(n.gun); } this.life = n.hp / (this.person.bot ? BOT_HP : HUMAN_HP);
    if (n.web) { const w = n.web.point; if (!p.web || Math.hypot(p.web.point.x - w[0], p.web.point.y - w[1], p.web.point.z - w[2]) > 0.5) { const point = new THREE.Vector3(...w), normal = new THREE.Vector3(n.web.normal[0], 0, n.web.normal[1]); p.web = { point, normal } as Web; this.cat.event({ type: 'teia', point, normal }); this.cord.shoot(point, normal); this.onGrab(this); } }
    else if (p.web) { p.web = null; this.cord.release(); }
    this.aim.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); this.aimPoint.copy(this.shown).addScaledVector(this.aim, 60);
    this.cat.update({ player: p, pos: this.shown, vel: p.vel, aim: this.aim, aimPoint: this.aimPoint, firing: this.firing }, dt);
    this.victim.hit = Math.max(0, this.victim.hit - dt * 6); this.cat.flash(this.victim.hit); this.cord.update(this.cat.webHand, camera.position, dt);
    this.tag.draw(this.person.name, this.life); this.tag.place(this.shown, this.shown.distanceTo(camera.position));
  }
  private tell(s: { pose: Pose; told: boolean }) { if (s.told) return; s.told = true; for (let i = 0; i + 1 < s.pose.events.length; i += 2) { const e = eventFrom(s.pose.events[i], s.pose.events[i + 1]); if (e) this.cat.event(e); } }
  dispose() {
    this.group.removeFromParent(); this.tag.dispose();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); if ((m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.dispose(); });
  }
}
