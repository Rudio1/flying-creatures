import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/800.css';
import * as THREE from 'three';
import './style.css';
import { Sound } from './audio';
import { Character } from './render/character';
import { loadAnimals, loadMesh } from './render/body';
import { Bits, Cord, Tracers, Wind } from './render/fx';
import { BIG, HEROES } from './render/looks';
import { Drafts } from './render/drafts';
import { Town } from './render/town';
import { makeCity, raycast } from './sim/city';
import { Link } from './net/link';
import { cleanName, eventCode, HUMAN_HP, NAME_MAX, poseOf, RATE, type Person, type Triple } from './net/protocol';
import { Remote } from './remote';
import { fire, GUN_IDS, GUNS, makeTargets, stepTargets, type GunId, type ShotEvent } from './sim/combat';
import { EYE, findAnchor, type Anchor } from './sim/hook';
import { KINDS, KITS, type Kind } from './sim/kinds';
import { knock, newPlayer, noInput, stepPlayer, type MoveEvent } from './sim/player';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const { clamp, damp, lerp } = THREE.MathUtils, V = THREE.Vector3;
const STEP = 1 / 120;

// ---- Opções ---------------------------------------------------------------
const opts = { sens: 1, fov: 78, vol: 0.7, wind: 0.5, name: '', gun: 'fuzil' as GunId, kind: 'gato' as Kind, invert: false, shake: true };
try { Object.assign(opts, JSON.parse(localStorage.getItem('bichos-no-ar') ?? '{}')); } catch { /* sem opções salvas */ }
if (!KINDS.includes(opts.kind)) opts.kind = 'gato';

// ---- Cena -----------------------------------------------------------------
await document.fonts.load('800 40px "Baloo 2"');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
$('jogo').append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(opts.fov, 1, 0.12, 3000);
const city = makeCity(), town = new Town(city, renderer), sound = new Sound(); const drafts = new Drafts(city); scene.add(town.group, drafts.group); scene.fog = town.fog;
await loadAnimals();
const bodies = Object.fromEntries(KINDS.map((k) => [k, { me: new Character(HEROES[k].look), cord: new Cord(HEROES[k].look) }])) as Record<Kind, { me: Character; cord: Cord }>;
let hero = HEROES[opts.kind], { me, cord } = bodies[opts.kind];
for (const b of Object.values(bodies)) { b.me.group.visible = false; scene.add(b.me.group, b.cord.group); }
const bits = new Bits(), tracers = new Tracers('#ffd0d6'), wind = new Wind(); scene.add(bits.mesh, tracers.mesh, wind.mesh);
const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); flash.visible = false; scene.add(flash);

const targets = makeTargets(14, city.half);
const [pigeon] = await Promise.all([loadMesh('/modelos/pombo.glb'), ...KINDS.map((k) => bodies[k].me.load())]);
pigeon.geo.computeBoundingBox(); { const b = pigeon.geo.boundingBox!, s = 2.9 / (b.max.y - b.min.y); pigeon.geo.translate(0, -(b.min.y + b.max.y) / 2, 0).scale(s, s, s); }
const wingGeo = new THREE.SphereGeometry(1, 10, 6).scale(1.15, 0.12, 0.62).translate(1.05, 0, 0), wingMat = new THREE.MeshLambertMaterial({ color: '#5d6b83' });
const birds = targets.map(() => {
  const g = new THREE.Group(), mat = pigeon.material.clone(); mat.emissive = new THREE.Color('#ffffff'); mat.emissiveIntensity = 0; mat.emissiveMap = null;
  const wings = [1, -1].map((s) => { const p = new THREE.Group(), w = new THREE.Mesh(wingGeo, wingMat); p.position.set(0.65 * s, 0.1, 0); p.scale.x = s; p.add(w); g.add(p); return p; });
  g.add(new THREE.Mesh(pigeon.geo, mat)); scene.add(g); return { g, mat, wings, last: new V() };
});

// ---- Jogador e comandos ---------------------------------------------------
const START: [number, number, number] = [34, 1, 232];
const player = newPlayer(); const input = noInput(); const prev = new V(), shown = new V();
function restart() {
  // Começa em cima de um prédio alto perto da borda, olhando para o centro.
  let best = city.boxes[0], score = -1e9;
  for (const b of city.boxes) if (b.kind === 'predio') { const s = b.y1 - Math.hypot((b.x0 + b.x1) / 2 - START[0], (b.z0 + b.z1) / 2 - START[2]) * 0.8; if (s > score) { score = s; best = b; } }
  Object.assign(player, newPlayer((best.x0 + best.x1) / 2, best.y1 + 3, best.z0 + 2.5, opts.kind)); prev.copy(player.pos); input.yaw = 0; input.pitch = -0.12; cord.release();
}
restart();

const keys = new Set<string>(); let playing = false, mouseWeb = false, wheelAt = 0;
/** Clique curto vale mesmo com a arma ainda saindo das costas. */
let wantShot = 0;
/** Troca de arma. A recarga de cada uma continua contando, então trocar não acelera a shotgun. */
function wield(gun: GunId) { if (gun === opts.gun) return; opts.gun = gun; me.hold(gun); sound.swap(); showGun(); save(); }
const syncKeys = () => {
  input.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); input.z = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  input.jump = keys.has('Space'); input.dive = keys.has('ShiftLeft') || keys.has('ShiftRight'); input.web = mouseWeb;
};
const release = () => { keys.clear(); mouseWeb = input.fire = false; syncKeys(); };
addEventListener('keydown', (e) => { if (!playing) return; if (e.code === 'Escape') { setPlaying(false); return; } if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (slot >= 0) wield(GUN_IDS[slot]); keys.add(e.code); syncKeys(); });
addEventListener('keyup', (e) => { keys.delete(e.code); syncKeys(); });
addEventListener('blur', release); addEventListener('contextmenu', (e) => e.preventDefault());
const mouse = (e: MouseEvent, on: boolean) => { if (!playing) return; if (e.button === 0) { input.fire = on; if (on) wantShot = 0.3; } else if (e.button === 2) mouseWeb = on; syncKeys(); };
addEventListener('mousedown', (e) => mouse(e, true)); addEventListener('mouseup', (e) => mouse(e, false));
addEventListener('wheel', (e) => { if (playing && Math.abs(e.deltaY) > 1 && performance.now() - wheelAt > 120) { wheelAt = performance.now(); wield(GUN_IDS[(GUN_IDS.indexOf(opts.gun) + (e.deltaY > 0 ? 1 : GUN_IDS.length - 1)) % GUN_IDS.length]); } }, { passive: true });
addEventListener('mousemove', (e) => {
  if (!playing || Math.abs(e.movementX) > 500) return;
  input.yaw -= e.movementX * 0.0021 * opts.sens; input.pitch = clamp(input.pitch - e.movementY * 0.0021 * opts.sens * (opts.invert ? -1 : 1), -1.45, 1.4);
});
const setPlaying = (on: boolean) => { playing = on; document.body.classList.toggle('jogando', on); if (!on) release(); };
const nameBox = $<HTMLInputElement>('nome'); nameBox.maxLength = NAME_MAX; nameBox.value = opts.name;
nameBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('jogar').click(); });
$('jogar').addEventListener('click', async () => {
  opts.name = cleanName(nameBox.value); if (!opts.name) { nameBox.focus(); $('falta').textContent = 'Escreva seu nome para entrar.'; return; }
  $('falta').textContent = ''; nameBox.value = opts.name; save(); link.enter(opts.name, opts.kind); sound.start(); try { await renderer.domElement.requestPointerLock(); } catch { /* o navegador pede um segundo entre travas */ } setPlaying(true);
});
$('convite').addEventListener('click', async () => {
  const url = location.origin + location.pathname, b = $('convite'); try { await navigator.clipboard.writeText(url); b.textContent = 'Link copiado!'; } catch { b.textContent = url; } setTimeout(() => { b.textContent = 'Copiar link do convite'; }, 2500);
});
/** No menu, mostra quanta gente está jogando. */
const headcount = async () => { if (playing) return; try { const s = await (await fetch('/estado')).json() as { jogando: number; vagas: number }; $('online').textContent = s.jogando ? `${s.jogando} de ${s.vagas} jogando agora` : 'Ninguém jogando ainda'; } catch { $('online').textContent = 'Servidor fora do ar'; } };
void headcount(); setInterval(headcount, 5000);
document.addEventListener('pointerlockchange', () => setPlaying(document.pointerLockElement === renderer.domElement));
const range = (id: 'sens' | 'fov' | 'vol' | 'wind') => { const el = $<HTMLInputElement>(id), out = $(`${id}Valor`), show = () => { out.textContent = id === 'vol' || id === 'wind' ? `${Math.round(opts[id] * 100)}%` : id === 'sens' ? opts.sens.toFixed(2) : `${opts[id]}`; }; el.value = String(opts[id]); show(); el.addEventListener('input', () => { opts[id] = Number(el.value); show(); sound.volume(opts.vol); sound.windVolume(opts.wind); save(); }); };
const save = () => { try { localStorage.setItem('bichos-no-ar', JSON.stringify(opts)); } catch { /* segue sem salvar */ } };
range('sens'); range('fov'); range('vol'); range('wind'); sound.volume(opts.vol); sound.windVolume(opts.wind);
for (const id of ['invert', 'shake'] as const) { const el = $<HTMLInputElement>(id); el.checked = opts[id]; el.addEventListener('change', () => { opts[id] = el.checked; save(); }); }
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();

// ---- Painel ---------------------------------------------------------------
const hud = { speed: $('velocidade'), mark: $('marca'), hit: $('acerto'), say: $('aviso'), clock: $('relogio'), rank: $('rank'), feed: $('quedas'), net: $('rede'), life: $('vida'), hurt: $('dano'), track: $('alvo'), far: $('alvoLonge'), guns: $('armas'), cone: $('cone') };
hud.guns.replaceChildren(...GUN_IDS.map((g, i) => { const li = document.createElement('li'), key = document.createElement('kbd'); key.textContent = String(i + 1); li.append(key, GUNS[g].name); return li; }));
function showGun() { [...hud.guns.children].forEach((li, i) => li.classList.toggle('mao', GUN_IDS[i] === opts.gun)); hud.cone.style.display = GUNS[opts.gun].pellets > 1 ? '' : 'none'; }
showGun();
/** Quem acertei por último. Fica marcado na tela, mesmo atrás de prédio, e cada acerto renova o tempo. */
const MARK_TIME = 4; let mark: { r: Remote; t: number } | null = null;
/** Ponto do ciclo do dia, de 0 a 1. Só anda durante a partida. */
let phase = 0;
let hitT = 0, sayT = 0;
const say = (text: string, time = 0.9) => { hud.say.style.animationDuration = `${time}s`; hud.say.textContent = text; hud.say.classList.remove('pop'); void hud.say.offsetWidth; hud.say.classList.add('pop'); sayT = time; };

// ---- Laço -----------------------------------------------------------------
const UP = new V(0, 1, 0), aim = new V(), aimPoint = new V(), camPos = new V(), focus = new V(), lag = new V(), side = new V(), tmp = new V(), moveEvents: MoveEvent[] = [], shotEvents: ShotEvent[] = [];
const cooldown: Record<GunId, number> = { fuzil: 0, smg: 0, shotgun: 0 };
let acc = 0, dist = 6, roll = 0, fov = opts.fov, shake = 0, stepT = 0, scan = 0, spot: Anchor | null = null, time = 0, recoil = 0, flashT = 0;
focus.copy(player.pos);

function onMove(e: MoveEvent) {
  me.event(e); const code = eventCode(e); if (code) told.push(...code); const feet = tmp.copy(player.pos).setY(player.pos.y - 0.9), DUST = ['#f2e3cf', '#dcc8b2', '#ffffff'];
  if (e.type === 'teia') { cord.shoot(e.point, e.normal); sound.grab(player.kind); bits.burst(e.point, 8, [hero.look.cord, '#ffffff'], { speed: 5, size: 0.12 }); }
  else if (e.type === 'soltou') { cord.release(); sound.release(e.perfect); if (e.perfect) say('Soltou no ponto!'); }
  else if (e.type === 'pousou') { const k = clamp(e.speed / 45, 0, 1); sound.land(k); if (opts.shake) shake = Math.max(shake, k * 0.55); bits.burst(feet, 5 + Math.round(k * 22), DUST, { speed: 3 + k * 8, size: 0.07 + k * 0.06, grav: 3, up: 1, life: 0.55 }); }
  else if (e.type === 'pulo') { sound.jump(); bits.burst(feet, 6, DUST, { speed: 3, grav: 3, size: 0.08 }); }
  else if (e.type === 'puloDuplo' || e.type === 'puloParede') { sound.jump(); bits.burst(feet, 10, DUST, { speed: 4, grav: 2, life: 0.4, size: 0.08 }); }
  else if (e.type === 'parede') { sound.wall(); cord.release(); bits.burst(player.pos, 8, DUST, { speed: 4, grav: 5, size: 0.08 }); }
  else if (e.type === 'corrente') { sound.gust(); bits.burst(feet, 16, ['#ffffff', '#dff1fb', '#9cc356'], { speed: 5, up: 13, grav: -6, life: 0.6, size: 0.09, drift: player.vel.clone().multiplyScalar(0.5) }); }
  else if (e.type === 'semTeia') { sound.fail(); say('Nenhum prédio nessa direção'); }
  else if (e.type === 'agua') { cord.release(); prev.copy(player.pos); focus.copy(player.pos); say(hero.water); }
}
const DOWN = ['#ffffff', '#ffcf3f'];
function onShot(e: ShotEvent) {
  const foe = [...remotes.values()].find((r) => r.victim === e.who);
  if (foe) {
    link.hit(foe.id, opts.gun, e.pellets); mark = { r: foe, t: MARK_TIME }; hitT = 0.14; hud.hit.classList.remove('fatal'); sound.hit(); bits.burst(e.pos, 4, [foe.color, '#ffffff'], { speed: 6, size: 0.1, drift: foe.player.vel.clone().multiplyScalar(0.5) }); return;
  }
  if (e.type === 'parede') { bits.burst(e.pos, 3, [hero.look.trim, hero.shot], { speed: 4, size: 0.09, life: 0.35 }); return; }
  hitT = 0.14; hud.hit.classList.toggle('fatal', e.type === 'estourou');
  if (e.type === 'acertou') { sound.hit(); bits.burst(e.pos, 5, ['#c3cddd', '#ffffff'], { speed: 6, size: 0.12 }); }
  else { sound.pop(); say(hp < HUMAN_HP ? 'Pombo derrubado! +30 de vida' : 'Pombo derrubado!'); link.pigeon(); bits.burst(e.pos, 46, ['#8796ad', '#c3cddd', '#ffffff', hero.look.trim, '#ffcf3f'], { speed: 14, size: 0.26, life: 1.1, grav: 9 }); }
}

// ---- Partida online ---------------------------------------------------------
const remotes = new Map<number, Remote>(); let people: Person[] = [], victims: Remote['victim'][] = [], hp = HUMAN_HP, downT = 0, sendT = 0, hurtT = 0, dayLen = 600; const told: number[] = [], cool = new Map<number, number>();
const onGrab = (r: Remote) => { const d = r.shown.distanceTo(player.pos); if (playing && d < 45) sound.grab(r.player.kind, 0.3 * (1 - d / 45)); };
const nameOf = (id: number) => people.find((p) => p.id === id)?.name ?? 'Alguém';
/** O servidor manda nascer aqui. */
function appear([x, y, z]: Triple) {
  Object.assign(player, newPlayer(x, y, z, opts.kind)); prev.copy(player.pos); shown.copy(player.pos); focus.copy(player.pos); lag.set(0, 0, 0); cord.release(); cord.group.visible = false;
  input.yaw = Math.atan2(x - 34, z); input.pitch = -0.1; downT = 0; hp = HUMAN_HP; told.length = 0; me.group.visible = true;
}
function showPeople() {
  for (const [id, r] of remotes) { const p = people.find((q) => q.id === id); if (!p || p.kind !== r.person.kind) { r.dispose(); remotes.delete(id); cool.delete(id); } else r.person = p; }
  for (const p of people) if (p.id !== link.id && !remotes.has(p.id)) { const r = new Remote(p, onGrab); remotes.set(p.id, r); scene.add(r.group); }
  victims = [...remotes.values()].map((r) => r.victim);
  // Só gente entra no rank. Mostra os cinco primeiros e, se preciso, a sua linha.
  const all = people.filter((p) => !p.bot).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id).map((p, i) => ({ p, place: i + 1 })), mine = all.find((r) => r.p.id === link.id), rows = all.slice(0, 5); if (mine && mine.place > 5) rows.push(mine);
  hud.rank.replaceChildren(...rows.map(({ p, place }) => { const li = document.createElement('li'); li.classList.toggle('eu', p.id === link.id); for (const t of [`${place}`, p.name, `${p.kills}`]) { const c = document.createElement('span'); c.textContent = t; li.append(c); } return li; }));
}
function news(by: string, who: string, mine: boolean) {
  const li = document.createElement('li'), a = document.createElement('b'), b = document.createElement('b'); a.textContent = by; b.textContent = who; li.append(a, ' derrubou ', b); li.classList.toggle('eu', mine);
  hud.feed.prepend(li); while (hud.feed.children.length > 4) hud.feed.lastChild!.remove(); setTimeout(() => li.remove(), 5000);
}
const link = new Link({
  state(s) {
    hud.net.textContent = { fora: '', dentro: '', entrando: 'Entrando na partida…', caiu: 'Conexão caiu. Tentando de novo…', cheia: 'A partida está cheia. Tente daqui a pouco.' }[s];
    if (s === 'caiu' || s === 'cheia') { people = []; showPeople(); } if (s === 'cheia') document.exitPointerLock?.();
  },
  snapshot(s) { for (const { id, pose } of s.list) if (id === link.id) { if (downT <= 0) hp = pose.hp; } else remotes.get(id)?.push(s.time, pose); },
  message(m) {
    if (m.t === 'oi') { dayLen = m.day; phase = m.phase; appear(m.pos); }
    else if (m.t === 'volta') appear(m.pos);
    else if (m.t === 'gente') { people = m.list; showPeople(); }
    else if (m.t === 'dano') { if (downT <= 0) knock(player, m.damage); hurtT = 1; sound.hurt(); if (opts.shake) shake = Math.max(shake, 0.18); }
    else if (m.t === 'queda') {
      const mine = m.by === link.id, r = remotes.get(m.who), by = nameOf(m.by), who = nameOf(m.who); if ([m.by, m.who].some((id) => people.some((p) => p.id === id && !p.bot))) news(by, who, mine || m.who === link.id);
      if (m.who === link.id) { downT = 3; hp = 0; hurtT = 1; cord.release(); cord.group.visible = false; me.group.visible = false; sound.pop(); say(`${by} derrubou você!`, 2.6); bits.burst(shown, 50, [hero.look.trim, ...DOWN], { speed: 15, size: 0.12, life: 1.1, grav: 9 }); }
      else if (r) { bits.burst(r.shown, 50, [r.color, ...DOWN], { speed: 15, size: 0.24, life: 1.1, grav: 9 }); r.vanish(); if (mine) { hitT = 0.2; hud.hit.classList.add('fatal'); sound.pop(); say(hp < HUMAN_HP ? `Derrubou ${who}! +60 de vida` : `Derrubou ${who}!`); } }
    }
  },
});
/** Marca em cima de quem acertei. Fora da tela, vira uma seta na borda apontando para ele. */
function trackMark(dt: number) {
  if (mark && ((mark.t -= dt) <= 0 || !mark.r.visible)) mark = null; hud.track.style.opacity = mark ? String(Math.min(1, mark.t / 0.8)) : '0'; if (!mark) return;
  camera.updateMatrixWorld(); const v = tmp.copy(mark.r.shown).applyMatrix4(camera.matrixWorldInverse), w = innerWidth / 2, h = innerHeight / 2, f = h / Math.tan((camera.fov * Math.PI) / 360), front = v.z < -0.1;
  let x = front ? (v.x / -v.z) * f : v.x, y = front ? (-v.y / -v.z) * f : -v.y; const out = !front || Math.abs(x) > w - 40 || Math.abs(y) > h - 40;
  if (out) { const k = Math.min((w - 70) / Math.max(1e-3, Math.abs(x)), (h - 70) / Math.max(1e-3, Math.abs(y))); x *= k; y *= k; }
  hud.track.classList.toggle('fora', out); hud.track.style.transform = `translate(${w + x}px, ${h + y}px)`; hud.track.style.setProperty('--giro', `${Math.atan2(y, x)}rad`); hud.far.textContent = `${Math.round(mark.r.shown.distanceTo(player.pos))} m`;
}
/** Conta ao servidor onde estou e o que fiz, 30 vezes por segundo. */
function report(dt: number) {
  sendT -= dt; if (sendT > 0 || downT > 0 || link.state !== 'dentro') return; sendT = Math.max(0, sendT + 1 / RATE);
  link.pose(poseOf(player, input.yaw, input.pitch, input.fire, hp, told.splice(0, 16), opts.gun));
}
/** Tiros dos outros: o desenho sai daqui mesmo, pela mira que eles contam. */
function othersFire(dt: number) {
  for (const r of remotes.values()) {
    if (!r.visible || !r.firing || r.cat.draw < 1) continue; const c = (cool.get(r.id) ?? 0) - dt; const g = GUNS[r.gun]; cool.set(r.id, c > 0 ? c : g.every); if (c > 0) continue;
    const o = r.cat.muzzle, d = o.distanceTo(camera.position), across = new V().crossVectors(r.aim, UP).normalize(), over = new V().crossVectors(across, r.aim);
    for (let n = 0; n < g.pellets; n++) {
      const a = Math.random() * Math.PI * 2, k = g.spread * Math.sqrt(Math.random()), way = r.aim.clone().addScaledVector(across, Math.cos(a) * k).addScaledVector(over, Math.sin(a) * k).normalize(), w = raycast(city, o.x, o.y, o.z, way.x, way.y, way.z, g.range);
      tracers.add(o, tmp.copy(o).addScaledVector(way, w ? w.t : g.range));
    }
    r.cat.fired(g.kick); if (d < 90) sound.shot(r.gun, 0.5 * (1 - d / 90), String(r.id));
  }
}

// ---- Escolha do bicho -------------------------------------------------------
const cards = new Map<Kind, HTMLButtonElement>();
/** Troca na hora, no mesmo lugar e com o mesmo embalo. */
function choose(kind: Kind) {
  cord.release(); cord.group.visible = false; me.group.visible = false;
  player.web = null; if (player.mode === 'teia') player.mode = 'ar';
  opts.kind = player.kind = kind; link.kind(kind); hero = HEROES[kind]; ({ me, cord } = bodies[kind]); me.hold(opts.gun); me.group.visible = downT <= 0; tracers.color = hero.shot;
  document.documentElement.style.setProperty('--la', hero.look.trim); $('sobre').textContent = hero.about;
  for (const [k, c] of cards) c.setAttribute('aria-pressed', String(k === kind));
}
/** Retrato de cada bicho, feito com o próprio modelo do jogo. */
function portraits() {
  const studio = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50), sun = new THREE.DirectionalLight('#fff3dc', 3), W = 220, H = 250, old = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
  sun.position.set(2, 3, -4); studio.add(sun, new THREE.HemisphereLight('#dcebff', '#b79a8a', 2.1)); cam.aspect = W / H; cam.updateProjectionMatrix(); cam.position.set(0.8 * BIG, 1.05, -5.7 * BIG); cam.lookAt(0, 0.62, 0);
  town.day.set(0); renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  for (const kind of KINDS) {
    const h = HEROES[kind], body = bodies[kind].me, p = newPlayer(0, 0, 0, kind), card = document.createElement('button'), pic = document.createElement('canvas'), name = document.createElement('b'), tool = document.createElement('span'); p.mode = 'chao';
    const f = { player: p, pos: new V(), vel: new V(), aim: new V(0.12, 0, -1).normalize(), aimPoint: new V(0, 0, -50), firing: false }; for (let i = 0; i < 150; i++) body.update(f, 1 / 60);
    studio.background = new THREE.Color(h.look.trim).lerp(new THREE.Color('#fff6ea'), 0.35); body.group.visible = true; studio.add(body.group); renderer.render(studio, cam); scene.add(body.group); body.group.visible = false;
    pic.width = W; pic.height = H; pic.getContext('2d')!.drawImage(renderer.domElement, 0, 0); name.textContent = h.name; tool.textContent = h.tool; card.type = 'button'; card.append(pic, name, tool);
    card.addEventListener('click', () => { sound.start(); choose(kind); sound.voice(kind); save(); }); cards.set(kind, card); $('bichos').append(card);
  }
  renderer.setPixelRatio(ratio); renderer.setSize(old.x, old.y);
}
portraits(); choose(opts.kind);

const view = { player, pos: shown, vel: player.vel, aim, aimPoint, firing: false };
function frame(dt: number, draw = true) {
  time += dt;
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP; prev.copy(player.pos); moveEvents.length = shotEvents.length = 0;
    if (downT <= 0) { stepPlayer(player, input, city, STEP, moveEvents); moveEvents.forEach(onMove); }
    stepTargets(targets, STEP);
  }
  shown.lerpVectors(prev, player.pos, acc / STEP); downT = Math.max(0, downT - dt); if (downT <= 0 && hp <= 0) downT = 0.1; // espera o servidor mandar voltar
  const serverNow = link.now(last); for (const r of remotes.values()) r.update(serverNow, dt, camera);
  report(dt);
  const speed = player.mode === 'chao' ? Math.hypot(player.vel.x, player.vel.z) : player.vel.length(), fast = clamp((speed - 14) / 48, 0, 1);

  // Câmera: a mira é seca e sem atraso. Só a posição tem um leve elástico.
  aim.set(-Math.sin(input.yaw) * Math.cos(input.pitch), Math.sin(input.pitch), -Math.cos(input.yaw) * Math.cos(input.pitch)); side.set(Math.cos(input.yaw), 0, -Math.sin(input.yaw));
  lag.lerp(tmp.copy(player.vel).multiplyScalar(-0.018).clampLength(0, 1.1), 1 - Math.exp(-6 * dt));
  focus.x = shown.x; focus.z = shown.z; focus.y = player.mode === 'chao' ? damp(focus.y, shown.y, 22, dt) : shown.y; if (Math.abs(focus.y - shown.y) > 1.2) focus.y = shown.y + Math.sign(focus.y - shown.y) * 1.2;
  const pivot = tmp.copy(focus).add(lag); pivot.y += EYE.up;
  const sh = raycast(city, pivot.x, pivot.y, pivot.z, side.x, 0, side.z, EYE.side + 0.3), shoulder = sh ? Math.max(0, sh.t - 0.3) : EYE.side; pivot.addScaledVector(side, shoulder);
  const goal = lerp(5.4, 7.3, fast), back = raycast(city, pivot.x, pivot.y, pivot.z, -aim.x, -aim.y, -aim.z, goal + 0.35), free = back ? Math.max(0.5, back.t - 0.35) : goal;
  dist = free < dist ? free : damp(dist, free, 5, dt); camPos.copy(pivot).addScaledVector(aim, -dist);
  shake = damp(shake, 0, 7, dt); camera.position.copy(camPos); if (shake > 0.005) camera.position.add(new V(Math.sin(time * 71), Math.sin(time * 83 + 1), Math.sin(time * 67 + 2)).multiplyScalar(shake * 0.35));
  recoil = damp(recoil, 0, 18, dt);
  const sideways = speed > 5 ? (player.vel.x * side.x + player.vel.z * side.z) / 60 : 0; roll = damp(roll, clamp(-sideways * (player.mode === 'teia' ? 0.22 : 0.1), -0.11, 0.11), 5, dt);
  camera.rotation.set(input.pitch + recoil * 0.006, input.yaw, roll, 'YXZ'); fov = damp(fov, opts.fov + fast * 14 + (player.diving ? 5 : 0), 5, dt); if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();

  // O que a mira marca: parede, alvo ou o horizonte.
  const skip = dist * 0.9 + 0.6, hit = raycast(city, camPos.x + aim.x * skip, camPos.y + aim.y * skip, camPos.z + aim.z * skip, aim.x, aim.y, aim.z, 320);
  let far = skip + (hit ? hit.t : 320);
  for (const t of [...targets, ...victims]) { if (t.dead > 0) continue; tmp.copy(t.pos).sub(camPos); const along = tmp.dot(aim); if (along > skip && along < far && tmp.addScaledVector(aim, -along).length() < t.radius * 1.6) far = along; }
  aimPoint.copy(camPos).addScaledVector(aim, Math.max(far, skip + 3));

  view.firing = input.fire || wantShot > 0; view.vel = player.vel; me.update(view, dt);
  for (const g of GUN_IDS) cooldown[g] = Math.max(-dt, cooldown[g] - dt); wantShot -= dt; const gun = GUNS[opts.gun];
  if ((input.fire || wantShot > 0) && cooldown[opts.gun] <= 0 && me.draw >= 1 && downT <= 0) {
    cooldown[opts.gun] = Math.max(0, cooldown[opts.gun] + gun.every); wantShot = 0; shotEvents.length = 0;
    // Sai da linha da câmera, logo à frente do bicho: onde a mira está é onde acerta.
    const ends = fire(camPos.clone().addScaledVector(aim, skip), aim, targets, victims, city, shotEvents, opts.gun); shotEvents.forEach(onShot); for (const end of ends) tracers.add(me.muzzle, end);
    me.fired(gun.kick); sound.shot(opts.gun); recoil = gun.kick; if (gun.kick > 2 && opts.shake) shake = Math.max(shake, 0.12); flashT = 0.035;
  }
  flashT -= dt; flash.visible = flashT > 0; if (flash.visible) { flash.position.copy(me.muzzle); flash.rotation.set(time * 40, time * 33, 0); }
  if (player.mode === 'chao' && !player.sliding && speed > 3) { stepT += speed * dt; if (stepT > 3.2) { stepT = 0; sound.step(); } }
  if (player.sliding && Math.random() < dt * 40) bits.burst(player.mode === 'parede' ? tmp.copy(shown).addScaledVector(player.normal, -0.4) : tmp.copy(shown).setY(shown.y - 0.9), 1, ['#f2e3cf'], { speed: 2, grav: 2, up: 1, size: 0.08 });

  cord.urgent = !!player.web && player.web.t > KITS[player.kind].hold - 1.6; othersFire(dt);
  cord.update(me.webHand, camera.position, dt); tracers.update(dt); bits.update(dt); wind.update(camera.position, player.vel); if (link.state === 'dentro') phase = (phase + dt / dayLen) % 1; town.setTime(phase); town.update(dt, shown, camera); drafts.update(dt); const hour = town.day.clock(); if (hud.clock.textContent !== hour) hud.clock.textContent = hour; sound.speed(speed, !playing);
  targets.forEach((t, i) => {
    const b = birds[i]; b.g.visible = t.dead <= 0; b.g.position.copy(t.pos); tmp.copy(t.pos).sub(b.last); b.last.copy(t.pos); if (tmp.lengthSq() > 1e-8 && tmp.lengthSq() < 100) b.g.rotation.y = Math.atan2(tmp.x, tmp.z);
    b.mat.emissiveIntensity = t.hit * 0.8; b.g.scale.setScalar(1 + t.hit * 0.15); const f = Math.sin(time * 15 + i) * 0.75; b.wings[0].rotation.z = f; b.wings[1].rotation.z = -f;
  });

  // Painel
  scan -= dt; if (scan <= 0) { scan = 1 / 15; spot = player.web ? null : findAnchor(player, input, city); }
  trackMark(dt);
  if (gun.pellets > 1) { const px = (Math.tan(gun.spread) / Math.tan((camera.fov * Math.PI) / 360)) * innerHeight; hud.cone.style.width = hud.cone.style.height = `${px}px`; }
  const show = !!spot && (spot.aimed || player.mode !== 'chao'); hud.mark.classList.toggle('mirado', !!spot?.aimed); hud.mark.style.opacity = show ? '1' : '0';
  if (show) { tmp.copy(spot!.point).project(camera); if (tmp.z < 1) hud.mark.style.transform = `translate(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px)`; else hud.mark.style.opacity = '0'; }
  hud.speed.textContent = String(Math.round(speed * 3.6));
  hud.life.style.transform = `scaleX(${hp / HUMAN_HP})`; hud.life.classList.toggle('pouca', hp <= 4); hurtT = Math.max(0, hurtT - dt * 2.2); hud.hurt.style.opacity = String(hurtT * 0.75);
  hitT -= dt; hud.hit.style.opacity = hitT > 0 ? '1' : '0'; sayT -= dt; if (sayT < 0) hud.say.classList.remove('pop');
  if (draw) renderer.render(scene, camera);
}

// Enquanto está no menu, a cidade segue viva ao fundo.
let last = performance.now(), manual = false;
function loop(now: number) { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!manual) frame(dt); }
$('carregando').remove(); requestAnimationFrame(loop);

if (import.meta.env.DEV) Object.assign(window, {
  jogo: {
    player, input, bodies, choose, get cat() { return me; }, get cord() { return cord; }, city, targets, remotes, link, get people() { return people; }, get hp() { return hp; }, sound, renderer, camera, scene, town, restart, setPlaying,
    /** Avança o jogo na mão, para testar e tirar foto. */
    avanca(seconds: number, each?: (t: number) => void) { manual = true; for (let t = 0; t < seconds; t += 1 / 60) { each?.(t); frame(1 / 60, false); } frame(1 / 60); },
    solta() { manual = false; },
    /** Pula para um ponto do dia, de 0 a 1. */
    hora(t: number) { phase = t; },
    /** Foto de perto, de um ângulo em volta do bicho. */
    foto(out: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, angle: number, up = 0.25, d = 3.6, who = shown) {
      const cam = new THREE.PerspectiveCamera(40, w / h, 0.1, 3000), old = renderer.getSize(new THREE.Vector2());
      cam.position.set(who.x + Math.sin(angle) * d, who.y + up * d, who.z + Math.cos(angle) * d); cam.lookAt(who.x, who.y + 0.15, who.z);
      renderer.setSize(w, h, false); renderer.render(scene, cam); out.drawImage(renderer.domElement, x, y, w, h); renderer.setSize(old.x, old.y);
    },
  },
});
