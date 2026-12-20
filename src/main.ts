import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/800.css';
import * as THREE from 'three';
import './style.css';
import { Sound, type Andando } from './audio';
import { altura, ARCO, volumeDaRua, Arcos, borda, BRIGA, canto, corteDoTiro, derrubaCheio, emVao, escolheBriga, forcaDaPassagem, fraco, ladoDe, Passagem, pegaCheio, pulso, RASPA, raspou, rumo, Subida, TOPO, vidaNaTela, volumeDoTiro } from './briga';
import { Character } from './render/character';
import { loadAnimals, loadMesh } from './render/body';
import { Estouro, INCHA } from './render/estouro';
import { Pombao } from './render/pombao';
import { moldePombo } from './render/pombo';
import { Bits, Cord, Gotas, Rastros, Tracers, Wind } from './render/fx';
import { Gerador } from './render/gerador';
import { BIG, HEROES } from './render/looks';
import { Chuva, clarao, podeClarear, Raios } from './render/tempestade';
import { Drafts } from './render/drafts';
import { Town } from './render/town';
import { makeCity, raycast, type Hit } from './sim/city';
import { GERADOR } from './sim/gerador';
import { LUZ, lugarDaLuz, luzNoTiro, posteEm } from './sim/luzes';
import { ceuFechado, chuvaEm, ehNoite } from './sim/noite';
import { Link } from './net/link';
import { BOT_HP, cleanName, eventCode, HUMAN_HP, NAME_MAX, poseOf, RATE, type Person, type ToClient, type Triple } from './net/protocol';
import { Remote } from './remote';
import { damageAt, fire, GUN_IDS, GUNS, type GunId, type ShotEvent } from './sim/combat';
import { EYE, findAnchor, type Anchor } from './sim/hook';
import { KINDS, MOVE, type Kind } from './sim/kinds';
import { GUINDASTE, rapidez, relativo, VAGAO } from './sim/moveis';
import { caminho, noCaminho, TREM, trem, TRILHO, VOLTA } from './sim/trilho';
import { Conta } from './conta';
import { tela } from './render/formas';
import { Manobras, Ouro } from './sim/ouro';
import { Municao } from './sim/recarga';
import { GIANT } from './sim/pombao';
import { makePombos, stepPombos } from './sim/pombos';
import { knock, newPlayer, noInput, stepPlayer, T, type MoveEvent } from './sim/player';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const { clamp, damp, lerp } = THREE.MathUtils, V = THREE.Vector3;
const STEP = 1 / 120;

// ---- Opções ---------------------------------------------------------------
const opts = { sens: 1, fov: 78, vol: 0.7, wind: 0.5, name: '', gun: 'fuzil' as GunId, kind: 'gato' as Kind, invert: false, shake: true, /** Relâmpagos mais fracos. */ fraco: false };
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
const bits = new Bits(), tracers = new Tracers('#ffd0d6'), wind = new Wind(), gotas = new Gotas(), riscos = new Rastros(); scene.add(riscos.mesh, bits.mesh, tracers.mesh, wind.mesh, gotas.mesh);
/** Cidade viva: pó e lascas, faíscas, cacos de vidro, chuva, raios e o gerador. */
const lascas = new Bits(520), faiscas = new Bits(420, 'faisca'), cacos = new Bits(360, 'caco'), chuva = new Chuva(), raios = new Raios(), gerador = new Gerador(city); scene.add(lascas.mesh, faiscas.mesh, cacos.mesh, chuva.mesh, raios.group, gerador.group);
const estouro = new Estouro(city); scene.add(estouro.group);
const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); flash.visible = false; scene.add(flash);

const targets = makePombos(city);
const [pigeon] = await Promise.all([loadMesh('/modelos/pombo.glb'), ...KINDS.map((k) => bodies[k].me.load())]);
const pombo = moldePombo(pigeon), birds = targets.map(() => { const b = pombo(); scene.add(b.group); return { b, plana: Math.random() * 6, morto: true }; });

const pombao = new Pombao(city, pombo(), estouro, (at) => { const d = at.distanceTo(player.pos); if (playing) sound.boom(clamp(1.15 - d / 420, 0.35, 1)); town.rua.carros.alarme(at, 110); if (opts.shake) shake = Math.max(shake, clamp(1 - d / 220, 0.15, 0.8)); }); scene.add(pombao.group);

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
let wantShot = 0, clicou = false;
/** Balas no pente. `querRecarga` espera a arma ficar livre, e `saiu` é há quanto tempo foi o último tiro. */
const municao = new Municao(); let querRecarga = false, saiu = 9;
/** Troca de arma. O intervalo entre tiros de cada uma continua contando, então trocar não acelera a shotgun. A recarga no meio se perde. */
function wield(gun: GunId) { if (gun === opts.gun) return; opts.gun = gun; municao.para(); querRecarga = false; me.hold(gun); sound.swap(); showGun(); save(); }
const syncKeys = () => {
  input.x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0); input.z = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  input.jump = keys.has('Space'); input.dive = keys.has('ShiftLeft') || keys.has('ShiftRight'); input.web = mouseWeb;
};
/** Olhar para trás: `tras` é o botão apertado e `giro` quanto a câmera já virou, de 0 a 1. Enquanto isso o mouse só mexe na câmera, e o rumo do bicho não muda. */
let tras = false, giro = 0, trasYaw = 0, trasPitch = 0;
const release = () => { keys.clear(); mouseWeb = input.fire = tras = false; syncKeys(); };
addEventListener('keydown', (e) => { if (!playing) return; if (e.code === 'Escape') { setPlaying(false); return; } if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (slot >= 0) wield(GUN_IDS[slot]); if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey) querRecarga = true; keys.add(e.code); syncKeys(); });
addEventListener('keyup', (e) => { keys.delete(e.code); syncKeys(); });
addEventListener('blur', release); addEventListener('contextmenu', (e) => e.preventDefault());
const mouse = (e: MouseEvent, on: boolean) => { if (!playing) return; if (e.button === 0) { input.fire = on; if (on) { wantShot = 0.3; clicou = true; } } else if (e.button === 2) mouseWeb = on; else if (e.button === 1) { tras = on; if (on && giro <= 0) trasYaw = trasPitch = 0; } syncKeys(); };
// Sem isto, o clique da roda liga a rolagem automática do navegador.
addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); mouse(e, true); }); addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); }); addEventListener('mouseup', (e) => mouse(e, false));
addEventListener('wheel', (e) => { if (playing && !tras && Math.abs(e.deltaY) > 1 && performance.now() - wheelAt > 120) { wheelAt = performance.now(); wield(GUN_IDS[(GUN_IDS.indexOf(opts.gun) + (e.deltaY > 0 ? 1 : GUN_IDS.length - 1)) % GUN_IDS.length]); } }, { passive: true });
addEventListener('mousemove', (e) => {
  if (!playing || Math.abs(e.movementX) > 500) return;
  const dy = e.movementY * 0.0021 * opts.sens * (opts.invert ? -1 : 1); if (tras || giro > 0) { trasYaw -= e.movementX * 0.0021 * opts.sens; trasPitch = clamp(trasPitch - dy, -1.3, 1.3); return; }
  input.yaw -= e.movementX * 0.0021 * opts.sens; input.pitch = clamp(input.pitch - dy, -1.45, 1.4);
});
const conta = new Conta($('conta'), () => link.token); void conta.atualiza();
const setPlaying = (on: boolean) => { if (playing && !on) void conta.atualiza(); playing = on; document.body.classList.toggle('jogando', on); if (!on) release(); };
const nameBox = $<HTMLInputElement>('nome'); nameBox.maxLength = NAME_MAX; nameBox.value = opts.name;
nameBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('jogar').click(); });
$('jogar').addEventListener('click', async () => {
  opts.name = cleanName(nameBox.value); if (!opts.name) { nameBox.focus(); $('falta').textContent = 'Escreva seu nome para entrar.'; return; }
  $('falta').textContent = ''; nameBox.value = opts.name; save(); link.enter(opts.name, opts.kind); sound.start(); try { await renderer.domElement.requestPointerLock(); } catch { /* o navegador pede um segundo entre travas */ } setPlaying(true);
});
$('convite').addEventListener('click', async () => {
  const url = location.origin + location.pathname, b = $('convite'); try { await navigator.clipboard.writeText(url); b.textContent = 'Link copiado!'; } catch { b.textContent = url; } setTimeout(() => { b.textContent = 'Copiar link do convite'; }, 2500);
});
/** Só no modo de desenvolvimento: botão que deixa os bots parados em cima dos prédios. Não entra no jogo publicado. */
let parked = false, wantParked: boolean | null = null, showParked = () => {};
if (import.meta.env.DEV) {
  const b = document.createElement('button'); b.type = 'button'; b.id = 'bots'; $('sala').after(b); showParked = () => { b.textContent = wantParked ?? parked ? 'Dev: soltar os bots (B)' : 'Dev: parar os bots nos prédios (B)'; }; showParked();
  const flip = () => { const on = !(wantParked ?? parked); if (link.id) link.bots(on); else wantParked = on; showParked(); };
  b.addEventListener('click', flip); addEventListener('keydown', (e) => { if (playing && e.code === 'KeyB' && !e.repeat) flip(); if (playing && e.code === 'KeyN' && !e.repeat) link.hora(); });
}
/** No menu, mostra quanta gente está jogando. */
const headcount = async () => { if (playing) return; try { const s = await (await fetch('/estado')).json() as { jogando: number; vagas: number }; $('online').textContent = s.jogando ? `${s.jogando} de ${s.vagas} jogando agora` : 'Ninguém jogando ainda'; } catch { $('online').textContent = 'Servidor fora do ar'; } };
void headcount(); setInterval(headcount, 5000);
document.addEventListener('pointerlockchange', () => setPlaying(document.pointerLockElement === renderer.domElement));
const range = (id: 'sens' | 'fov' | 'vol' | 'wind') => { const el = $<HTMLInputElement>(id), out = $(`${id}Valor`), show = () => { out.textContent = id === 'vol' || id === 'wind' ? `${Math.round(opts[id] * 100)}%` : id === 'sens' ? opts.sens.toFixed(2) : `${opts[id]}`; }; el.value = String(opts[id]); show(); el.addEventListener('input', () => { opts[id] = Number(el.value); show(); sound.volume(opts.vol); sound.windVolume(opts.wind); save(); }); };
const save = () => { try { localStorage.setItem('bichos-no-ar', JSON.stringify(opts)); } catch { /* segue sem salvar */ } };
range('sens'); range('fov'); range('vol'); range('wind'); sound.volume(opts.vol); sound.windVolume(opts.wind);
for (const id of ['invert', 'shake', 'fraco'] as const) { const el = $<HTMLInputElement>(id); el.checked = opts[id]; el.addEventListener('change', () => { opts[id] = el.checked; save(); }); }
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); tela.value = innerHeight * renderer.getPixelRatio(); }; addEventListener('resize', resize); resize();

// ---- Painel ---------------------------------------------------------------
const hud = { speed: $('velocidade'), mark: $('marca'), hit: $('acerto'), say: $('aviso'), clock: $('relogio'), rank: $('rank'), feed: $('quedas'), net: $('rede'), life: $('vida'), lifeNum: $('vidaNumero'), arcs: $('arcos'), streaks: $('riscos'), hurt: $('dano'), track: $('alvo'), far: $('alvoLonge'), guns: $('armas'), cone: $('cone'), dash: $('dash'), ouro: $('ouro'), municao: $('municao'), balas: $('balas'), cheio: $('cheio'), recarga: $('recarga'), giant: $('pombao'), giantLife: $('pombaoVida'), giantFar: $('pombaoLonge') };
hud.guns.replaceChildren(...GUN_IDS.map((g, i) => { const li = document.createElement('li'), key = document.createElement('kbd'); key.textContent = String(i + 1); const balas = document.createElement('span'); li.append(key, GUNS[g].name, balas); return li; }));
function showGun() { [...hud.guns.children].forEach((li, i) => li.classList.toggle('mao', GUN_IDS[i] === opts.gun)); hud.cone.style.display = GUNS[opts.gun].pellets > 1 ? '' : 'none'; hud.cheio.textContent = `/ ${GUNS[opts.gun].pente}`; }
showGun();
/** Quem acertei por último. Fica marcado na tela, mesmo atrás de prédio, e cada acerto renova o tempo. */
const MARK_TIME = 4; let mark: { r: Remote; t: number } | null = null;
/** Ponto do ciclo do dia, de 0 a 1. Só anda durante a partida. */
let phase = 0;
let hitT = 0, sayT = 0;
// Três arcos prontos, um para cada atirador que pode aparecer ao mesmo tempo. A setinha diz se o tiro veio bem de cima ou bem de baixo.
hud.arcs.innerHTML = '<svg viewBox="-130 -130 260 260"><path d="M -38 -92 A 100 100 0 0 1 38 -92" /><polygon class="s" points="0,-128 11,-112 -11,-112" /><polygon class="d" points="0,-110 11,-126 -11,-126" /></svg>'.repeat(ARCO.max);
const arcos = new Arcos(), arcEls = [...hud.arcs.children] as SVGElement[], subida = new Subida(); let tom = 0;
const say = (text: string, time = 0.9) => { hud.say.style.animationDuration = `${time}s`; hud.say.textContent = text; hud.say.classList.remove('pop'); void hud.say.offsetWidth; hud.say.classList.add('pop'); sayT = time; };

// ---- Laço -----------------------------------------------------------------
const UP = new V(0, 1, 0), aim = new V(), olho = new V(), aimPoint = new V(), camPos = new V(), focus = new V(), lag = new V(), side = new V(), tmp = new V(), moveEvents: MoveEvent[] = [], shotEvents: ShotEvent[] = [];
const cooldown: Record<GunId, number> = { fuzil: 0, smg: 0, shotgun: 0 };
let acc = 0, dist = 6, roll = 0, fov = opts.fov, shake = 0, stepT = 0, scan = 0, spot: Anchor | null = null, time = 0, recoil = 0, flashT = 0;
focus.copy(player.pos);

/** Arma dourada: a manobra acende na hora, aqui mesmo, e o servidor confere. `tiros` conta quantos já saíram, de 0 a 63. */
const ouro = new Ouro(), manobras = new Manobras(city); let tiros = 0;
const NOME = { volta: 'Volta completa', parede: 'Pulo de parede', toldo: 'Toldo', rasante: 'Rasante' };
const lugar = new V(), anda = new V(); // lugar e velocidade em relação ao trem, para quem está em cima dele
function manobra() {
  const m = manobras.passo(player, moveEvents); relativo(city, player.pos, lugar); if (m && playing) { const novo = ouro.acende(lugar); sound.acende(novo ? 1 : 0.45); if (novo) { say(`${NOME[m]}! Arma dourada`, 1.2); bits.burst(me.muzzle, 12, ['#ffd24a', '#fff3c4', '#ffb400'], { speed: 5, size: 0.1, grav: 2, life: 0.45, drift: player.vel.clone().multiplyScalar(0.8) }); } }
  else if (ouro.anda(lugar, STEP)) sound.apaga();
}
/** Quem está no meio de um dash deixa rastro por um instante. O zero sou eu. */
const dashes = new Map<number, number>();
function rastroDoDash(dt: number) {
  for (const [id, t] of dashes) { const r = remotes.get(id); if (t <= 0 || (id ? !r?.visible : downT > 0)) { dashes.delete(id); continue; } dashes.set(id, t - dt); riscos.marca(id, id ? r!.shown : shown, id ? r!.look.trim : hero.look.trim); }
  riscos.update(dt, camera.position);
}
function onMove(e: MoveEvent) {
  me.event(e); const code = eventCode(e); if (code) told.push(...code); const feet = tmp.copy(player.pos).setY(player.pos.y - 0.9), DUST = ['#f2e3cf', '#dcc8b2', '#ffffff'];
  if (e.type === 'teia') { cord.shoot(e.point, e.normal); sound.grab(player.kind); bits.burst(e.point, 8, [hero.look.cord, '#ffffff'], { speed: 5, size: 0.12 }); }
  else if (e.type === 'soltou') { cord.release(); sound.release(e.perfect); if (e.perfect) say('Soltou no ponto!'); }
  else if (e.type === 'pousou') { const k = clamp(e.speed / 45, 0, 1); sound.land(k); if (opts.shake) shake = Math.max(shake, k * 0.55); bits.burst(feet, 5 + Math.round(k * 22), DUST, { speed: 3 + k * 8, size: 0.07 + k * 0.06, grav: 3, up: 1, life: 0.55 }); }
  else if (e.type === 'pulo') { sound.jump(); bits.burst(feet, 6, DUST, { speed: 3, grav: 3, size: 0.08 }); }
  else if (e.type === 'puloDuplo' || e.type === 'puloParede') { sound.jump(); bits.burst(feet, 10, DUST, { speed: 4, grav: 2, life: 0.4, size: 0.08 }); }
  else if (e.type === 'parede') { sound.wall(); cord.release(); bits.burst(player.pos, 8, DUST, { speed: 4, grav: 5, size: 0.08 }); }
  else if (e.type === 'dash') { sound.dash(player.kind); dashes.set(0, T.dashTime + 0.03); bits.burst(player.pos, 8, [hero.look.trim, '#ffffff'], { speed: 4, grav: 1, life: 0.35, size: 0.09 }); }
  else if (e.type === 'corrente') { sound.gust(); bits.burst(feet, 16, ['#ffffff', '#dff1fb', '#9cc356'], { speed: 5, up: 13, grav: -6, life: 0.6, size: 0.09, drift: player.vel.clone().multiplyScalar(0.5) }); }
  else if (e.type === 'toldo') { sound.boing(); town.rua.toldo(player.pos.x, player.pos.z); if (opts.shake) shake = Math.max(shake, 0.25); bits.burst(feet, 18, ['#ffffff', '#fff3dc', hero.look.trim], { speed: 7, up: 6, grav: 9, life: 0.6, size: 0.1 }); }
  else if (e.type === 'trilho') { sound.entraNoTrilho(); cord.release(); faiscas.burst(feet, 22, FAISCA, { speed: 9, size: 0.04, life: 0.5, grav: 13, up: 3, drift: player.vel.clone().multiplyScalar(0.35) }); if (opts.shake) shake = Math.max(shake, 0.16); }
  else if (e.type === 'atropelado') { cord.release(); sound.clunk(1); sound.land(1); say('O trem pegou você!', 1.1); if (opts.shake) shake = Math.max(shake, 0.9); bits.burst(player.pos, 20, [hero.look.trim, '#ffffff', '#f7c04e'], { speed: 8, up: 4, grav: 6, life: 0.6, size: 0.12 }); }
  else if (e.type === 'semTeia') { sound.fail(); say('Nenhum prédio nessa direção'); }
  else if (e.type === 'agua') { cord.release(); prev.copy(player.pos); focus.copy(player.pos); say(hero.water); }
}
/** Toca a nota do acerto e faz a marca crescer junto. O degrau sobe pelo dano que o tiro deu. */
let dourado = false; // o tiro que está saindo agora é dourado
function acerto(alvo: unknown, e: ShotEvent) {
  const g = subida.acertou(alvo, e.pellets * damageAt(opts.gun, e.pos.distanceTo(player.pos), dourado), time, opts.gun); tom = g / TOPO; hitT = 0.14; hud.hit.classList.remove('fatal'); sound.nota(g);
}
function onShot(e: ShotEvent) {
  const foe = [...remotes.values()].find((r) => r.victim === e.who);
  if (foe) {
    link.hit(foe.id, opts.gun, e.pellets, dourado); mark = { r: foe, t: MARK_TIME }; acerto(foe, e); bits.burst(e.pos, 4, [foe.color, '#ffffff'], { speed: 6, size: 0.1, drift: foe.player.vel.clone().multiplyScalar(0.5) }); return;
  }
  if (e.who === pombao.victim) { link.hit(GIANT.id, opts.gun, e.pellets, dourado); subida.zera(); tom = 0; hitT = 0.14; hud.hit.classList.remove('fatal'); sound.nota(2); if (Math.random() < 0.5) estouro.penas(e.pos, 1, pombao.vel); bits.burst(e.pos, 4, ['#c3cddd', '#ffffff'], { speed: 9, size: 0.2 }); return; }
  if (e.who === gerador.victim) { link.hit(GERADOR.id, opts.gun, e.pellets, dourado); subida.zera(); tom = 0; hitT = 0.14; hud.hit.classList.remove('fatal'); sound.nota(2); sound.bala('metal', 0.8, lado(e.pos)); faiscas.burst(e.pos, 5, FAISCA, { speed: 9, size: 0.035, life: 0.35, grav: 12 }); return; }
  if (e.type === 'parede') { bits.burst(e.pos, 2, [hero.look.trim, hero.shot], { speed: 4, size: 0.09, life: 0.35 }); if (e.hit) bateu(e.pos, e.hit); return; }
  if (e.type === 'acertou') { acerto(e.who, e); bits.burst(e.pos, 5, ['#c3cddd', '#ffffff'], { speed: 6, size: 0.12 }); }
  else { hitT = 0.14; tom = 0; hud.hit.classList.add('fatal'); sound.pop(); say(hp < HUMAN_HP ? 'Pombo derrubado! +20 de vida' : 'Pombo derrubado!'); link.pigeon(); estouro.pombo(e.pos); }
}

// ---- Partida online ---------------------------------------------------------
const remotes = new Map<number, Remote>(); let people: Person[] = [], victims: Remote['victim'][] = [], hp = HUMAN_HP, downT = 0, sendT = 0, hurtT = 0, dayLen = 600; const told: number[] = [], cool = new Map<number, number>();
const onGrab = (r: Remote) => { const d = r.shown.distanceTo(player.pos); if (playing && d < 45) sound.grab(r.player.kind, 0.3 * (1 - d / 45)); };
const onBounce = (r: Remote) => { const d = r.shown.distanceTo(player.pos); town.rua.toldo(r.shown.x, r.shown.z); if (playing && d < 60) sound.boing(0.5 * (1 - d / 60)); };
const onDash = (r: Remote) => { const d = r.shown.distanceTo(player.pos); dashes.set(r.id, T.dashTime + 0.03); if (playing && d < 50) sound.dash(r.player.kind, 0.6 * (1 - d / 50), lado(r.shown)); };
const onTranco = (r: Remote) => { const d = r.shown.distanceTo(player.pos); bits.burst(r.shown, 14, [r.look.trim, '#ffffff', '#f7c04e'], { speed: 8, up: 4, grav: 6, life: 0.6, size: 0.12 }); if (playing && d < 80) sound.clunk(0.8 * (1 - d / 80)); };
// Som e folhas da rua. De longe some, e nunca toca duas batidas coladas.
let lastBump = 0;
town.rua.liga((kind, at, force, seed) => {
  const near = 1 - at.distanceTo(player.pos) / 70; if (!playing || near <= 0) return; const v = near * near * (0.35 + 0.65 * force);
  if (kind === 'buzina' || kind === 'buzinao') { sound.horn(near * near, 0.8 + seed * 0.5, kind === 'buzinao'); return; } if (time - lastBump < 0.04) return; lastBump = time;
  if (kind === 'batida') sound.clunk(v); else if (kind === 'mesa') sound.crash(v); else if (kind === 'arvore') sound.rustle(v); else sound.clunk(v * 0.45);
}, (at, n, force) => bits.burst(at, n, ['#78b552', '#94c455', '#62a85a', '#a9c24e'], { speed: 4 + force * 6, size: 0.2, grav: 4, life: 1.5, up: 1.5 }));
/** Todo mundo que pode esbarrar nas coisas da rua. */
const walkers = () => { const l = [...remotes.values()].filter((r) => r.visible).map((r) => ({ id: r.id, pos: r.shown, vel: r.player.vel, sliding: r.player.sliding, mode: r.player.mode })); if (downT <= 0) l.push({ id: 0, pos: shown, vel: player.vel, sliding: player.sliding, mode: player.mode }); return l; };
/** Lado, no ouvido, de onde vem um som. Vale para onde a câmera olha, igual ao arco na tela. */
const camYaw = () => camera.rotation.y, lado = (p: THREE.Vector3) => ladoDe(camYaw(), p.x - shown.x, p.y - shown.y, p.z - shown.z);
/** Quem me acertou há pouco: há quanto tempo foi, e se o tiro dele já soou depois disso. */
const golpes = new Map<number, { t: number; soou: boolean }>(), raspadas = new Map<number, number>();
const nameOf = (id: number) => !id ? 'Um raio' : people.find((p) => p.id === id)?.name ?? 'Alguém';
/** O servidor manda nascer aqui: caindo do céu, já em velocidade e olhando para a briga. */
function appear([x, y, z]: Triple, vel: Triple) {
  Object.assign(player, newPlayer(x, y, z, opts.kind)); player.vel.set(...vel); municao.enche(); querRecarga = false; ouro.apaga(); manobras.zera(); dashes.clear(); sound.descida(); prev.copy(player.pos); shown.copy(player.pos); focus.copy(player.pos); lag.set(0, 0, 0); cord.release(); cord.group.visible = false;
  input.yaw = Math.atan2(-vel[0], -vel[2]); input.pitch = -0.3; downT = 0; hp = HUMAN_HP; told.length = 0; arcos.lista.length = 0; golpes.clear(); passagens.clear(); me.swell(0, shown); me.group.visible = true;
}
function showPeople() {
  for (const [id, r] of remotes) { const p = people.find((q) => q.id === id); if (!p || p.kind !== r.person.kind) { r.dispose(); remotes.delete(id); cool.delete(id); golpes.delete(id); raspadas.delete(id); passagens.delete(id); } else r.person = p; }
  for (const p of people) if (p.id !== link.id && !remotes.has(p.id)) { const r = new Remote(p, onGrab, onBounce, onDash, onTranco); r.onRecarga = (m) => { const d = r.shown.distanceTo(player.pos); if (playing && d < 32) sound.recarga(r.gun, m, 0.7 * (1 - d / 32), lado(r.shown)); }; r.gesto = (e) => { if (e.type === 'trilho' && playing) sound.entraNoTrilho(0.8 * volumeDaRua(r.shown.distanceTo(player.pos), 60), lado(r.shown)); }; remotes.set(p.id, r); scene.add(r.group); }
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
    if (s === 'caiu' || s === 'cheia') { people = []; showPeople(); pombao.leave(); gerador.some(); town.luzes.zera(); arrepio = -1; } if (s === 'cheia') document.exitPointerLock?.();
  },
  snapshot(s) { for (const { id, pose } of s.list) if (id === link.id) { if (downT <= 0) hp = pose.hp; } else remotes.get(id)?.push(s.time, pose); },
  message(m) {
    if (m.t === 'oi') { city.dia = dayLen = m.day; city.pulo = m.pulo; phase = m.phase; tempestade = m.tempestade; town.luzes.zera(); gerador.some(); appear(m.pos, m.vel); }
    else if (m.t === 'volta') appear(m.pos, m.vel);
    else if (m.t === 'bots') { if (wantParked !== null && wantParked !== m.parados) { const on = wantParked; wantParked = null; link.bots(on); return; } wantParked = null; if (parked !== m.parados) say(m.parados ? 'Bots parados nos prédios' : 'Bots soltos', 1.5); parked = m.parados; showParked(); }
    else if (ceu(m)) return;
    else if (m.t === 'pombao') { pombao.arrive(m); if (playing) sound.coo(); say('Pombão chegando! Quem derrubar ganha 80 de vida', 3); }
    else if (m.t === 'pombaoVida') pombao.hp = m.hp;
    else if (m.t === 'pombaoFim') {
      pombao.hp = 0; if (!m.by) { pombao.leave(); say('O Pombão fugiu!', 2); }
      else { const mine = m.by === link.id; pombao.burst(); news(nameOf(m.by), 'o Pombão', mine); say(mine ? 'Você derrubou o Pombão! +80 de vida' : `${nameOf(m.by)} derrubou o Pombão!`, 3); if (mine) { hitT = 0.3; hud.hit.classList.add('fatal'); } }
    }
    else if (m.t === 'gente') { people = m.list; showPeople(); }
    else if (m.t === 'dano') {
      if (downT <= 0 && !ouro.on) knock(player, m.damage); /* quem está dourado não perde o embalo */ const r = remotes.get(m.by); if (r?.visible) { arcos.leva(m.by, r.shown, m.damage, m.ouro); golpes.set(m.by, { t: 0, soou: false }); } hurtT = 1; sound.hurt(r?.visible ? lado(r.shown) : 0); if (opts.shake) shake = Math.max(shake, 0.18);
    }
    else if (m.t === 'queda') {
      const mine = m.by === link.id, r = remotes.get(m.who), by = nameOf(m.by), who = nameOf(m.who); if ([m.by, m.who].some((id) => people.some((p) => p.id === id && !p.bot))) news(by, who, mine || m.who === link.id);
      if (m.who === link.id) { downT = 3; hp = 0; ouro.apaga(); hurtT = 1; cord.release(); cord.group.visible = false; say(`${by} derrubou você!`, 2.6); estouro.bicho(shown, player.vel, hero.look, () => { sound.puff(); town.rua.golpe(shown, 8, 1); if (opts.shake) shake = Math.max(shake, 0.5); }); }
      else if (r) { const d = r.shown.distanceTo(player.pos), loud = mine ? Math.max(0.55, 1 - d / 160) : 1 - d / 90; if (r.visible) estouro.bicho(r.shown, r.player.vel, r.look, () => { town.rua.golpe(r.shown, 8, 1); if (playing && loud > 0) sound.puff(loud); }); r.vanish(); if (mine) { hitT = 0.2; hud.hit.classList.add('fatal'); subida.zera(); sound.fim(); say(hp < HUMAN_HP ? `Derrubou ${who}! +60 de vida` : `Derrubou ${who}!`); } }
    }
  },
});

// ---- Cidade viva ----------------------------------------------------------------
const FAISCA = ['#fff3c4', '#ffd24a', '#ffa62e'], RAIO_COR = ['#ffffff', '#cfe4ff', '#8fc1ff'], VIDRO_COR = ['#dff2fb', '#bfe0ee', '#ffffff'];
const ehDeNoite = () => ehNoite(phase);
/** Uma bala parou aqui: vidro estoura, parede solta lasca e pó da cor dela, e metal solta faísca. Cada tela calcula a sua, e é só enfeite. */
function bateu(at: THREE.Vector3, hit: Hit) {
  const d = at.distanceTo(camera.position); if (d > 260) return; const fora = { x: hit.nx, y: hit.ny, z: hit.nz }, carro = at.y < 2.2 && town.rua.carros.perto(at, 2.6), b = carro ? null : town.predios.bateu(at, fora, hit.box);
  if (b?.janela) {
    if (!town.luzes.quebra(b.janela.centro, b.janela.x, b.janela.y, b.janela.tam)) return; sound.vidro(playing ? volumeDaRua(d, 110) : 0, lado(at)); if (d < 110) cacos.burst(at, d < 50 ? 14 : 6, VIDRO_COR, { speed: 5, size: 0.085 * Math.max(1, d / 40), life: 1.1, grav: 15, fora }); return;
  }
  const tipo = b?.tipo ?? 'metal'; if (playing) sound.bala(tipo, volumeDaRua(d, 60), lado(at)); if (d > 85) return; const k = Math.max(1, d / 28);
  if (tipo === 'metal') { faiscas.burst(at, 5, FAISCA, { speed: 8, size: 0.03 * k, life: 0.3, grav: 13, fora }); return; }
  lascas.burst(at, d < 40 ? 3 : 2, [b!.cor, tipo === 'tijolo' ? '#8d4a38' : b!.cor], { speed: tipo === 'madeira' ? 6 : 5, size: 0.055 * k, life: 0.65, grav: 17, fora }); lascas.burst(at, 2, ['#efe6d8', b!.cor], { speed: 1.5, size: 0.17 * k, life: 0.45, grav: -1, fora });
}
/** Poste ou letreiro na linha de um tiro. Só quem atirou conta ao servidor, e só de noite. */
function tiroNaLuz(de: THREE.Vector3, ate: THREE.Vector3, meu: boolean) {
  way.copy(ate).sub(de); const len = way.length(); if (len < 0.1) return; way.divideScalar(len); const l = luzNoTiro(town.luzes.planta, de, way, len + 0.05); if (!l) return; const at = desvio.copy(de).addScaledVector(way, l.t), poste = town.luzes.planta.postes[l.id], d = at.distanceTo(camera.position);
  if (poste) { town.rua.bala(poste.x, poste.z, way.x, way.z); if (d < 90) faiscas.burst(at, 4, FAISCA, { speed: 7, size: 0.03 * Math.max(1, d / 28), life: 0.3, grav: 13 }); if (playing) sound.bala('metal', volumeDaRua(d, 60), lado(at)); } if (meu && ehDeNoite() && !town.luzes.apagada(l.id)) link.luz(l.id);
}
let trombada = 0;
/** Trombei forte num poste: de noite ele apaga. */
function trombei(dt: number) {
  if ((trombada -= dt) > 0 || downT > 0 || !ehDeNoite() || Math.hypot(player.vel.x, player.vel.z) < LUZ.forte) return; const id = posteEm(town.luzes.planta, shown.x, shown.y, shown.z); if (id >= 0 && !town.luzes.apagada(id)) { trombada = 0.4; link.luz(id); }
}
/** Tempestade: `nuvem` e `agua` seguem a hora, `clarT` é o tempo desde o último clarão, e os trovões esperam a vez. */
let tempestade = false, nuvem = 0, agua = 0, clarT = 9, trovoes: number[] = [], claro = 0, temLuz = true;
/** Meu pelo arrepiado: segundos desde que começou, ou -1. */
let arrepio = -1, calaChiado = () => {};
const clareia = () => { if (podeClarear(clarT)) clarT = 0; };
/** Notícias do céu e das luzes. Devolve true se a notícia era daqui. */
function ceu(m: ToClient) {
  if (m.t === 'dia') { tempestade = m.tempestade; city.pulo = m.pulo; if (Math.abs(((m.phase - phase + 1.5) % 1) - 0.5) > 0.01) phase = m.phase; }
  else if (m.t === 'luzes') for (const [id, resta] of m.list) town.luzes.apaga(id, resta, false);
  else if (m.t === 'luz') {
    const l = lugarDaLuz(town.luzes.planta, m.id); if (!l) return true; const at = new V(...l), d = at.distanceTo(camera.position); town.luzes.apaga(m.id, m.resta); if (playing) sound.lampada(volumeDaRua(d, 95), lado(at));
    if (d < 140) { faiscas.burst(at, 12, FAISCA, { speed: 6, size: 0.04 * Math.max(1, d / 35), life: 0.7, grav: 11 }); cacos.burst(at, 5, ['#fff3d0', '#ffffff'], { speed: 4, size: 0.07, life: 0.8, grav: 15 }); }
  }
  else if (m.t === 'gerador') gerador.muda(m.i, m.hp);
  else if (m.t === 'apagao') {
    const l = gerador.lugares[m.i]; town.luzes.apagao(l.x, l.z, m.start); gerador.muda(m.i, 0); if (!m.by) return true; const at = new V(l.x, l.y + GERADOR.meio, l.z), d = at.distanceTo(player.pos), mine = m.by === link.id;
    faiscas.burst(at, 60, FAISCA, { speed: 20, size: 0.09 * Math.max(1, d / 45), life: 1.3, grav: 13, up: 5 }); faiscas.burst(at, 30, RAIO_COR, { speed: 13, size: 0.08 * Math.max(1, d / 45), life: 0.8, grav: 4 }); lascas.burst(at, 36, ['#2b2a33', '#4a4853', '#f2b51f'], { speed: 9, size: 0.5, life: 1.5, grav: -2, up: 2 });
    if (playing) sound.estouroGerador(clamp(1.1 - d / 400, 0.3, 1), lado(at)); if (opts.shake) shake = Math.max(shake, clamp(1 - d / 120, 0, 0.8)); say(mine ? 'Você apagou a cidade!' : `${nameOf(m.by)} apagou a cidade!`, 2.6); if (mine) { hitT = 0.3; hud.hit.classList.add('fatal'); }
  }
  else if (m.t === 'relampago') { clareia(); trovoes.push(m.atraso); const longe = 900, x = camera.position.x + Math.cos(m.a) * longe, z = camera.position.z + Math.sin(m.a) * longe; raios.cai(new V(x, 560, z), new V(x + 60, 20, z), 9, camera.position, 0.5); }
  else if (m.t === 'arrepio') {
    const r = remotes.get(m.who); if (m.who === link.id) { calaChiado(); arrepio = m.on ? 0 : -1; if (m.on) { calaChiado = sound.chiado(1, 0, true); say('Arrepiou! Saia do lugar', 1); } } else if (r) { r.arrepio = m.on ? 0 : -1; if (m.on && playing) sound.chiado(0.7 * volumeDaRua(r.shown.distanceTo(player.pos), 60), lado(r.shown)); }
  }
  else if (m.t === 'raio') {
    const mine = m.who === link.id, r = remotes.get(m.who), at = mine ? shown.clone() : r?.visible ? r.shown.clone() : new V(...m.pos), d = at.distanceTo(camera.position); if (r) r.arrepio = -1; clareia(); raios.cai(new V(at.x + 26, at.y + 230, at.z - 18), at.clone().setY(at.y - 0.9), Math.max(0.9, d * 0.016), camera.position);
    faiscas.burst(at, 34, RAIO_COR, { speed: 15, size: 0.07 * Math.max(1, d / 40), life: 0.8, grav: 12, up: 3 }); lascas.burst(at, 10, ['#4a4853', '#8b8791'], { speed: 5, size: 0.3, life: 0.9, grav: -1 }); if (playing) sound.raio(mine ? 1 : clamp(1 - d / 420, 0.18, 0.9), mine ? 0 : lado(at), mine);
    if (mine && downT <= 0) { arrepio = -1; calaChiado(); player.vel.set(...m.vel); player.mode = 'ar'; player.web = null; cord.release(); hurtT = 1; say('Um raio acertou você!', 1.4); if (opts.shake) shake = Math.max(shake, 0.8); }
  }
  else return false; return true;
}
/** Tudo da cidade viva que anda a cada quadro. Roda antes de `town.setTime`. */
function cidadeViva(dt: number, now: number) {
  const { luzes } = town, noite = town.day.night; luzes.update(dt, now); trombei(dt);
  nuvem = damp(nuvem, tempestade ? ceuFechado(phase) : 0, 1.2, dt); agua = damp(agua, tempestade ? chuvaEm(phase) : 0, 1.2, dt); clarT += dt; claro = clarao(clarT) * (opts.fraco ? 0.28 : 1); if (claro < 0.003) claro = 0;
  trovoes = trovoes.map((t) => t - dt).filter((t) => { if (t > 0) return true; if (playing) sound.trovao(); return false; });
  chuva.update(dt, agua, noite); raios.update(dt); lascas.update(dt); faiscas.update(dt); cacos.update(dt); sound.chuva(playing ? agua : 0);
  // A energia caiu ou voltou aqui onde estou.
  const tem = luzes.energia(shown.x, shown.z) > 0.5; if (tem !== temLuz) { temLuz = tem; if (playing) sound.energia(tem); }
  const g = gerador.victim.pos, fumo = gerador.update(dt, camera.position), d = g.distanceTo(camera.position); if (fumo > 0.15 && Math.random() < dt * 16 * fumo) lascas.burst(way.copy(g).setY(g.y + 1), 1, ['#3b3942', '#55525c', '#6b6872'], { speed: 1, size: 0.45, life: 1.8, grav: -4 });
  sound.gerador(playing && gerador.ligado ? volumeDaRua(d, 85) : 0, d < 85 ? lado(g) : 0, gerador.ferido);
  for (const r of remotes.values()) { r.breu = r.visible && noite > 0.5 ? luzes.breu(r.shown) * (1 - claro) : 0; if (r.visible && r.arrepio >= 0) arrepia(r.shown, r.arrepio, dt); }
  me.escurece(noite > 0.5 ? luzes.breu(shown) * 0.35 : 0); if (arrepio >= 0) { arrepio += dt; if (arrepio > 1.6 || downT > 0) arrepio = -1; else arrepia(shown, arrepio, dt); } me.arrepia(arrepio >= 0 ? Math.min(1, 0.45 + arrepio * 0.7) : 0);
}
/** Trem, guindaste e trilho: som, faísca e a buzina para quem está no caminho. `h` é a hora em que eles estão desenhados. */
const noTrilho = { s: 0, d: 0 }, ponto = { x: 0, z: 0, dx: 0, dz: 0, curva: 0 }; let buzinou = 0, rangeu = 4, raspaT = 0;
/** Metros até o trem bater neste ponto, ou um número enorme para quem não está na linha dele. */
function atePegar(p: THREE.Vector3, frente: number) { if (p.y < TRILHO.y - 1 || p.y > TRILHO.y + VAGAO.cima) return 1e9; Object.assign(noTrilho, noCaminho(p.x, p.z)); return Math.abs(noTrilho.d) > VAGAO.w + 1.2 ? 1e9 : (((noTrilho.s - frente) % VOLTA) + VOLTA) % VOLTA; }
function maquinas(dt: number, h: number) {
  const { s, v } = trem(h), frente = s + TREM.comp / 2, olhoT = camera.position; let d = 1e9;
  for (let i = 0; i < TREM.vagoes; i++) { const g = city.moveis[i].g; way.set(g.x, g.y + 2, g.z); const k = Math.max(0, way.distanceTo(olhoT) - 5); if (k < d) { d = k; desvio.copy(way); } }
  // Em cima do trem o barulho é constante, então ele baixa.
  const emCima = player.base >= 0 && player.base < TREM.vagoes, perto = volumeDaRua(d, 75), longeT = clamp(1 - d / 240, 0, 1) * (1 - perto); sound.trem(playing ? perto * (emCima ? 0.4 : 1) : 0, playing ? longeT : 0, lado(desvio) * 0.8);
  if ((buzinou -= dt) <= 0 && playing) {
    const eu = downT <= 0 ? atePegar(shown, frente) : 1e9, meu = eu < v * 2.8 && eu > 2 && !emCima; let soa = meu; if (!soa && d < 130) soa = [...remotes.values()].some((r) => { if (!r.visible) return false; const k = atePegar(r.shown, frente); return k < v * 2.4 && k > 2; });
    if (soa) { buzinou = meu ? 3.5 : 7; const g = city.moveis[0].g; way.set(g.x, g.y + 2, g.z); sound.buzina(meu ? 1 : 0.6 * volumeDaRua(way.distanceTo(olhoT), 130), lado(way), meu); if (meu) say('Olha o trem!', 1); }
  }
  // Guindaste: o ponto do braço mais perto de quem ouve.
  const g = city.moveis[TREM.vagoes].g, ao = clamp((olhoT.x - g.x) * g.s + (olhoT.z - g.z) * g.c, -GUINDASTE.atras, GUINDASTE.braco); way.set(g.x + g.s * ao, g.y, g.z + g.c * ao); const dg = way.distanceTo(olhoT), vg = playing ? volumeDaRua(dg, 48) : 0; sound.guindaste(vg, vg ? lado(way) : 0);
  if ((rangeu -= dt) <= 0) { rangeu = 5 + Math.random() * 6; sound.range(vg, lado(way)); }
  // Faísca nos pés de quem desliza. O som é um só: o meu, ou o de quem está mais perto.
  let meuSom = 0, ladoSom = 0, tomSom = 1; const solta = (p: THREE.Vector3, vel: THREE.Vector3, k: number) => { caminho(noCaminho(p.x, p.z).s, ponto); faiscas.burst(way.set(p.x - vel.x * 0.01, TRILHO.y + 0.28, p.z - vel.z * 0.01), k, FAISCA, { speed: 5, size: 0.034 * Math.max(1, p.distanceTo(olhoT) / 30), life: 0.42, grav: 12, up: 3, drift: desvio.copy(vel).multiplyScalar(0.45) }); };
  const pinga = (raspaT += dt) > 1 / 45; if (pinga) raspaT = 0;
  for (const r of remotes.values()) { if (!r.visible || !r.player.trilho) continue; caminho(noCaminho(r.shown.x, r.shown.z).s, ponto); r.player.trilho.curva = ponto.curva * Math.sign(r.player.vel.x * ponto.dx + r.player.vel.z * ponto.dz); const k = r.shown.distanceTo(olhoT); if (pinga && k < 120) solta(r.shown, r.player.vel, 1); const q = 0.8 * volumeDaRua(k, 60); if (q > meuSom) { meuSom = q; ladoSom = lado(r.shown); tomSom = 0.75 + r.player.vel.length() / 90; } }
  if (player.trilho && downT <= 0) { if (pinga) solta(shown, player.vel, 3); meuSom = 1; ladoSom = 0; tomSom = 0.75 + player.trilho.v / 90; } sound.trilho(playing ? meuSom : 0, ladoSom, tomSom);
}
/** Faisquinhas em volta de quem está arrepiado, cada vez mais. */
function arrepia(p: THREE.Vector3, t: number, dt: number) { if (Math.random() < dt * (18 + 50 * t)) faiscas.burst(way.set(p.x + (Math.random() - 0.5) * 1.3, p.y + (Math.random() - 0.4) * 1.9, p.z + (Math.random() - 0.5) * 1.3), 2, RAIO_COR, { speed: 3, size: 0.028, life: 0.2, grav: 0, up: 2 }); }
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
  link.pose(poseOf(player, input.yaw, input.pitch, (input.fire && !tras && giro <= 0 && municao.pode(opts.gun)) || saiu < 0.05, hp, told.splice(0, 16), opts.gun, ouro.on, tiros));
}
/** Som do tiro de outra pessoa, do lado certo. Quem acabou de me acertar se ouve limpo e alto de qualquer distância. */
function somDoTiro(r: Remote, d: number) {
  const g = golpes.get(r.id), id = String(r.id); if (g) { g.soou = true; sound.shot(r.gun, Math.max(0.7, volumeDoTiro(d)), id, { lado: lado(r.shown), limpo: true }); return; }
  if (d < BRIGA.perto || (playing && longe.has(r.id))) sound.shot(r.gun, volumeDoTiro(d), id, { lado: lado(r.shown), corte: corteDoTiro(d) });
}
/** Dos tiroteios de longe, só os escolhidos têm som. A escolha vale por um instante, para não ficar pulando de um para outro. */
const longe = new Set<number>(); let longeT = 0;
function escutaLonge(dt: number) {
  if ((longeT -= dt) > 0) return; longeT = 0.4; longe.clear(); const on = [...remotes.values()].filter((r) => r.visible), gente = [...on.filter((r) => !r.person.bot).map((r) => r.shown), shown];
  // Briga com gente: quem atira é pessoa, ou está mirando em uma.
  const mira = (r: Remote) => gente.some((p) => { if (p === r.shown) return false; const v = way.copy(p).sub(r.shown), len = v.length(); return len < 130 && v.dot(r.aim) > len * 0.985; });
  for (const id of escolheBriga(on.filter((r) => r.firing).map((r) => ({ id: r.id, d: r.shown.distanceTo(camera.position), gente: !r.person.bot || mira(r) })))) longe.add(id);
}
/** Bala que passou raspando: zunido e risco do lado dela. Se a mesma pessoa acabou de me acertar, quem avisa é o arco. */
function raspa(r: Remote, from: THREE.Vector3, to: THREE.Vector3) {
  if (!playing || downT > 0 || (raspadas.get(r.id) ?? 0) > 0 || (golpes.get(r.id)?.t ?? 9) < 0.25 || !raspou(from, to, shown, desvio)) return;
  const len = desvio.length(); if (len > 0.5 && raycast(city, shown.x, shown.y, shown.z, desvio.x / len, desvio.y / len, desvio.z / len, len)) return;
  raspadas.set(r.id, RASPA.pausa); way.copy(desvio).applyQuaternion(giraCam.copy(camera.quaternion).invert()); const b = borda(way.x, way.y), el = hud.streaks.querySelector<HTMLElement>(`.${b}`)!; el.classList.remove('vai'); void el.offsetWidth; el.classList.add('vai');
  sound.raspando(clamp(way.x / Math.max(0.8, len), -0.95, 0.95), 1 - 0.35 * (len / RASPA.perto));
}
const way = new V(), desvio = new V(), giraCam = new THREE.Quaternion();
/** Tiros dos outros: o desenho sai daqui mesmo, pela mira que eles contam. */
function othersFire(dt: number) {
  escutaLonge(dt); for (const [id, t] of raspadas) raspadas.set(id, t - dt);
  for (const r of remotes.values()) {
    if (!r.visible || !r.firing || r.cat.draw < 1) continue; const c = (cool.get(r.id) ?? 0) - dt; const g = GUNS[r.gun]; cool.set(r.id, c > 0 ? c : g.every); if (c > 0) continue;
    const o = r.cat.muzzle, d = o.distanceTo(camera.position), across = new V().crossVectors(r.aim, UP).normalize(), over = new V().crossVectors(across, r.aim);
    for (let n = 0; n < g.pellets; n++) {
      const a = Math.random() * Math.PI * 2, k = g.spread * Math.sqrt(Math.random()), way = r.aim.clone().addScaledVector(across, Math.cos(a) * k).addScaledVector(over, Math.sin(a) * k).normalize(), w = raycast(city, o.x, o.y, o.z, way.x, way.y, way.z, g.range);
      const fim = o.clone().addScaledVector(way, w ? w.t : g.range); tracers.add(o, fim, r.ouro); raspa(r, o, fim); if (w) bateu(fim, w); tiroNaLuz(o, fim, false);
    }
    r.cat.fired(g.kick); somDoTiro(r, d); if (r.ouro && playing && d < 60) sound.brilho(0.8 * (1 - d / 60), lado(r.shown));
  }
  // O aviso de dano chega um pouco antes do desenho do tiro. Se o tiro não apareceu, como num clique muito curto, o som sai assim mesmo.
  for (const [id, g] of golpes) { g.t += dt; if (!g.soou && g.t > 0.22) { const r = remotes.get(id); if (r) somDoTiro(r, r.shown.distanceTo(camera.position)); g.soou = true; } if (g.t > 1.5) golpes.delete(id); }
}

// ---- Sentir a briga -----------------------------------------------------------
/** Quem passa voando perto. O som acompanha a pessoa de um ouvido para o outro. */
const ABRE = 1.4; // exagera o lado, para a travessia de um ouvido ao outro ficar clara
const passagens = new Map<number, Passagem>(); let passando: { r: Remote; som: Andando; t: number }[] = [];
function passouVoando(dt: number) {
  for (const r of remotes.values()) {
    if (!r.visible || downT > 0) { passagens.delete(r.id); continue; } let p = passagens.get(r.id); if (!p) passagens.set(r.id, (p = new Passagem()));
    const c = p.passo(way.copy(r.shown).sub(shown), desvio.copy(r.player.vel).sub(player.vel), dt); if (!c || !playing) continue; const som = sound.passou(forcaDaPassagem(c), c.em, lado(r.shown) * ABRE); if (som) passando.push({ r, som, t: 1.2 });
  }
  passando = passando.filter((p) => { if ((p.t -= dt) <= 0) return false; if (p.r.visible) p.som.lado(lado(p.r.shown) * ABRE); return true; });
}
/** Rastro de sangue de quem está com 30 de vida ou menos. Pinga por distância, e devagar em quem está parado. */
const pingos = new Map<number, { at: THREE.Vector3; t: number }>();
function pinga(id: number, pos: THREE.Vector3, vel: THREE.Vector3, dt: number) {
  let p = pingos.get(id); if (!p) pingos.set(id, (p = { at: pos.clone(), t: 0 })); p.t += dt; const d = p.at.distanceTo(pos); if (d > 30) { p.at.copy(pos); return; } if (d < 2 && p.t < 0.3) return;
  // Em quadro lento, as gotas cobrem o caminho inteiro, sem buraco.
  const n = Math.max(1, Math.floor(d / 2)); for (let i = 1; i <= n; i++) { way.lerpVectors(p.at, pos, i / n); way.y -= 0.3; const w = raycast(city, way.x, way.y, way.z, 0, -1, 0, 60); gotas.pinga(way, vel, w ? way.y - w.t : -99); } p.at.copy(pos); p.t = 0;
}
function rastros(dt: number) {
  for (const r of remotes.values()) if (r.visible && fraco(r.vida)) pinga(r.id, r.shown, r.player.vel, dt); else pingos.delete(r.id);
  if (downT <= 0 && fraco(hp / HUMAN_HP)) pinga(0, shown, player.vel, dt); else pingos.delete(0); gotas.update(dt, camera.position);
}
/** Coração e som abafado na vida baixa, eco nos vãos e o fio que canta. */
let batida = 0, vaoT = 0;
function ouvido(dt: number, speed: number) {
  const vida = hp / HUMAN_HP, mal = playing && downT <= 0 && fraco(vida); sound.fraqueza(mal); if (!mal) batida = 0.15; else if ((batida -= dt) <= 0) { batida = pulso(vida); sound.bate(1); }
  if ((vaoT -= dt) <= 0) { vaoT = 1 / 15; sound.vao(playing && emVao(city, shown)); }
  const c = player.web && playing && downT <= 0 ? canto(player.web.t, speed) : null; sound.fio(c?.volume ?? 0, c?.tom, c?.tensao);
}
/** Com a shotgun na mão: um tiro em cheio agora derrubaria alguém, com a vida que ele tem? Como ela derruba com dois, quase sempre acende depois do primeiro. */
function tiroCerto(de: THREE.Vector3, parede: number) {
  if (GUNS[opts.gun].pellets < 2 || giro > 0 || downT > 0) return false;
  for (const r of remotes.values()) {
    if (!r.visible || r.protegido) continue; way.copy(r.shown).sub(de); const along = way.dot(aim); if (along <= 0 || along > parede) continue; const fora = way.addScaledVector(aim, -along).length();
    // A distância que vale é a do servidor, que já vê a pessoa um pouco adiante. Fica a pior das duas, com uma folga.
    desvio.copy(player.pos); desvio.y += EYE.up; const d = Math.max(along, r.shown.distanceTo(desvio), r.adiante(way).distanceTo(desvio)) + 0.5;
    if (!pegaCheio(opts.gun, along, fora) || !derrubaCheio(opts.gun, d, r.vida * (r.person.bot ? BOT_HP : HUMAN_HP) + 0.05, ouro.on)) continue;
    way.copy(r.shown).sub(de); const len = way.length(); way.divideScalar(Math.max(0.01, len)); const w = raycast(city, de.x, de.y, de.z, way.x, way.y, way.z, len); if (!w || w.t > len - 0.5) return true;
  }
  return false;
}
/** Arcos em volta da mira. Acompanham a câmera e quem atirou. */
function mostraArcos(dt: number) {
  arcos.passa(dt); arcEls.forEach((el, i) => {
    const a = arcos.lista[i]; el.style.opacity = a ? String(Math.min(1, a.t / 0.45)) : '0'; if (!a) return; const r = remotes.get(a.by); if (r?.visible) a.onde.copy(r.shown);
    const x = a.onde.x - shown.x, y = a.onde.y - shown.y, z = a.onde.z - shown.z, h = altura(x, y, z); el.style.transform = `rotate(${rumo(camYaw(), x, z)}rad)`; el.style.strokeWidth = String(clamp(6 + a.dano * 1.1, 7, 18)); el.classList.toggle('ouro', a.ouro); el.classList.toggle('sobe', h > 0); el.classList.toggle('desce', h < 0);
  });
}

// ---- Escolha do bicho -------------------------------------------------------
const cards = new Map<Kind, HTMLButtonElement>();
/** Troca na hora, no mesmo lugar e com o mesmo embalo. */
function choose(kind: Kind) {
  cord.release(); cord.group.visible = false; me.swell(0, shown); me.group.visible = false;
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

/** Relógio da sala nesta tela, em `city.hora`. Anda junto com o passo da física e se acerta devagar com o servidor, para o trem nunca dar um pulo com alguém em cima. */
let ritmo = 1; function relogio(dt: number) { if (link.state !== 'dentro') { ritmo = 1; return; } const falta = link.now(last, 0) / 1000 - city.hora - dt; if (!Number.isFinite(falta)) { ritmo = 1; return; } /* ainda não chegou notícia do servidor */ if (Math.abs(falta) > 0.6 && !manual) { city.hora += falta; ritmo = 1; } else ritmo = 1 + clamp(falta * 0.2, -0.012, 0.012); }
const view = { player, pos: shown, vel: player.vel, aim, aimPoint, firing: false };
/** Recarga: começa sozinha no pente vazio, ou com R. Um clique no meio, com bala sobrando, larga a recarga e atira. */
function recarrega(dt: number) {
  const gun = opts.gun; saiu += dt; if (downT > 0) { municao.para(); querRecarga = clicou = false; me.recarga = null; return; }
  if (clicou && giro <= 0 && !tras && playing) { if (municao.recarga) municao.interrompe(); if (municao.pente[gun] <= 0) sound.seco(); } clicou = false;
  if (!municao.recarga && (querRecarga || municao.pente[gun] <= 0) && cooldown[gun] <= 0 && me.draw >= (municao.pente[gun] <= 0 && !querRecarga ? 1 : 0)) { querRecarga = false; const r = municao.comeca(gun); if (r) told.push(...eventCode({ type: 'recarga', n: r.n })!); }
  for (const m of municao.anda(dt)) if (playing) sound.recarga(gun, m); me.recarga = municao.recarga;
}
/** Balas no canto e barrinha em cima da mira, só enquanto recarrega. Só mexe na página quando muda. */
let balasNaTela = '';
function mostraMunicao(anel: number) {
  const n = municao.pente[opts.gun], g = GUNS[opts.gun], r = municao.recarga, key = GUN_IDS.map((id) => municao.pente[id]).join() + opts.gun;
  if (key !== balasNaTela) { balasNaTela = key; hud.balas.textContent = String(n); hud.municao.classList.toggle('pouca', n <= g.pente * 0.25); [...hud.guns.children].forEach((li, i) => { li.lastChild!.textContent = String(municao.pente[GUN_IDS[i]]); }); }
  hud.recarga.classList.toggle('vai', !!r); if (r) hud.recarga.style.setProperty('--k', (r.t / r.dur).toFixed(3)); hud.recarga.style.marginTop = `${-anel / 2 - 22}px`;
}
let last = performance.now(), manual = false;
function frame(dt: number, draw = true) {
  time += dt; relogio(dt);
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP; city.hora += STEP * ritmo; prev.copy(player.pos); moveEvents.length = shotEvents.length = 0;
    if (downT <= 0) { stepPlayer(player, input, city, STEP, moveEvents); moveEvents.forEach(onMove); manobra(); }
    stepPombos(targets, city, STEP);
  }
  shown.lerpVectors(prev, player.pos, acc / STEP); downT = Math.max(0, downT - dt); if (downT <= 0 && hp <= 0) downT = 0.1; // espera o servidor mandar voltar
  const serverNow = link.now(last), horaDaTela = city.hora - STEP + acc; for (const r of remotes.values()) r.update(serverNow, dt, camera, city, horaDaTela); pombao.update(serverNow, dt);
  report(dt);
  // No trem, o que conta para as pernas e para a câmera é a velocidade em relação a ele.
  anda.copy(player.vel); if (player.base >= 0) { rapidez(city.moveis[player.base].g, player.pos.x, player.pos.y, player.pos.z, tmp); anda.sub(tmp); } if (player.web?.peca !== undefined) cord.segue(player.web.point);
  const speed = player.mode === 'chao' ? Math.hypot(anda.x, anda.z) : anda.length(), fast = clamp((speed - 14) / 48, 0, 1);

  // Câmera: a mira é seca e sem atraso. Só a posição tem um leve elástico.
  aim.set(-Math.sin(input.yaw) * Math.cos(input.pitch), Math.sin(input.pitch), -Math.cos(input.yaw) * Math.cos(input.pitch)); // Olhar para trás vira só a câmera, em 0,1 segundo: `olho` é para onde ela olha, e `aim` segue sendo o rumo do bicho.
  giro = clamp(giro + (tras ? dt : -dt) / 0.1, 0, 1); const meia = giro * giro * (3 - 2 * giro), yawCam = input.yaw + (Math.PI + trasYaw) * meia, pitchCam = lerp(input.pitch, clamp(trasPitch - 0.08, -1.3, 1.3), meia); document.body.classList.toggle('tras', giro > 0);
  olho.set(-Math.sin(yawCam) * Math.cos(pitchCam), Math.sin(pitchCam), -Math.cos(yawCam) * Math.cos(pitchCam)); side.set(Math.cos(yawCam), 0, -Math.sin(yawCam));
  lag.lerp(tmp.copy(anda).multiplyScalar(-0.018).clampLength(0, 1.1), 1 - Math.exp(-6 * dt));
  focus.x = shown.x; focus.z = shown.z; focus.y = player.mode === 'chao' ? damp(focus.y, shown.y, 22, dt) : shown.y; if (Math.abs(focus.y - shown.y) > 1.2) focus.y = shown.y + Math.sign(focus.y - shown.y) * 1.2;
  const pivot = tmp.copy(focus).add(lag); pivot.y += EYE.up;
  const sh = raycast(city, pivot.x, pivot.y, pivot.z, side.x, 0, side.z, EYE.side + 0.3), shoulder = sh ? Math.max(0, sh.t - 0.3) : EYE.side; pivot.addScaledVector(side, shoulder);
  const goal = lerp(5.4, 7.3, fast), back = raycast(city, pivot.x, pivot.y, pivot.z, -olho.x, -olho.y, -olho.z, goal + 0.35), free = back ? Math.max(0.5, back.t - 0.35) : goal;
  dist = free < dist ? free : damp(dist, free, 5, dt); camPos.copy(pivot).addScaledVector(olho, -dist);
  shake = damp(shake, 0, 7, dt); camera.position.copy(camPos); if (shake > 0.005) camera.position.add(new V(Math.sin(time * 71), Math.sin(time * 83 + 1), Math.sin(time * 67 + 2)).multiplyScalar(shake * 0.35));
  recoil = damp(recoil, 0, 18, dt);
  const sideways = speed > 5 ? (anda.x * side.x + anda.z * side.z) / 60 : 0; roll = damp(roll, clamp(-sideways * (player.mode === 'teia' ? 0.22 : 0.1), -0.11, 0.11), 5, dt);
  camera.rotation.set(pitchCam + recoil * 0.006, yawCam, roll, 'YXZ'); fov = damp(fov, opts.fov + fast * 14 + (player.diving ? 5 : 0), 5, dt); if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();

  // O que a mira marca: parede, alvo ou o horizonte.
  const skip = dist * 0.9 + 0.6, hit = raycast(city, camPos.x + aim.x * skip, camPos.y + aim.y * skip, camPos.z + aim.z * skip, aim.x, aim.y, aim.z, 320);
  let far = skip + (hit ? hit.t : 320);
  for (const t of [...targets, ...victims, pombao.victim, gerador.victim]) { if (t.dead > 0) continue; tmp.copy(t.pos).sub(camPos); const along = tmp.dot(aim); if (along > skip && along < far && tmp.addScaledVector(aim, -along).length() < t.radius * 1.6) far = along; }
  aimPoint.copy(camPos).addScaledVector(aim, Math.max(far, skip + 3)); if (giro > 0) aimPoint.copy(shown).addScaledVector(aim, 60);

  if (giro > 0) wantShot = 0; const quer = giro <= 0 && (input.fire || wantShot > 0); // olhando para trás não atira
  recarrega(dt); view.firing = quer && municao.pode(opts.gun); view.vel = anda; me.doura(ouro.on); me.update(view, dt);
  if (downT > 0) { const k = (3 - downT) / INCHA; me.group.visible = k < 1; me.swell(k < 1 ? k : 0, shown); } // incha e some no estouro
  for (const g of GUN_IDS) cooldown[g] = Math.max(-dt, cooldown[g] - dt); wantShot -= dt; const gun = GUNS[opts.gun];
  if (quer && municao.pode(opts.gun) && cooldown[opts.gun] <= 0 && me.draw >= 1 && downT <= 0) {
    cooldown[opts.gun] = Math.max(0, cooldown[opts.gun] + gun.every); wantShot = 0; shotEvents.length = 0; dourado = ouro.on; tiros = (tiros + 1) % 64; municao.gasta(opts.gun); saiu = 0;
    // Sai da linha da câmera, logo à frente do bicho: onde a mira está é onde acerta.
    const cano = camPos.clone().addScaledVector(aim, skip), ends = fire(cano, aim, targets, [...victims, pombao.victim, gerador.victim], city, shotEvents, opts.gun, Math.random, dourado); shotEvents.forEach(onShot); for (const end of ends) { tracers.add(me.muzzle, end, dourado); tiroNaLuz(cano, end, true); }
    me.fired(gun.kick); sound.shot(opts.gun); if (dourado) { sound.brilho(); ouro.gasta(opts.gun); if (!ouro.on) sound.apaga(); } recoil = gun.kick; if (gun.kick > 2 && opts.shake) shake = Math.max(shake, 0.12); flashT = 0.035;
  }
  flashT -= dt; flash.visible = flashT > 0; if (flash.visible) { flash.position.copy(me.muzzle); flash.rotation.set(time * 40, time * 33, 0); }
  if (player.mode === 'chao' && !player.sliding && speed > 3) { stepT += speed * dt; if (stepT > 3.2) { stepT = 0; sound.step(); } }
  if (player.sliding && !player.trilho && Math.random() < dt * 40) bits.burst(player.mode === 'parede' ? tmp.copy(shown).addScaledVector(player.normal, -0.4) : tmp.copy(shown).setY(shown.y - 0.9), 1, ['#f2e3cf'], { speed: 2, grav: 2, up: 1, size: 0.08 });

  cord.urgent = !!player.web && player.web.t > MOVE.hold - 1.6; othersFire(dt); passouVoando(dt); rastros(dt); rastroDoDash(dt); ouvido(dt, speed);
  cord.update(me.webHand, camera.position, dt); tracers.update(dt); bits.update(dt); estouro.update(dt, camera.position); wind.update(camera.position, player.vel); if (link.state === 'dentro') phase = (phase + dt / dayLen) % 1; cidadeViva(dt, serverNow); town.setTime(phase, nuvem, claro, (1 - town.luzes.energia(camera.position.x, camera.position.z)) * town.day.night); town.update(dt, shown, camera, walkers(), horaDaTela); maquinas(dt, horaDaTela); drafts.update(dt); const hour = town.day.clock(); if (hud.clock.textContent !== hour) hud.clock.textContent = hour; sound.speed(speed, !playing);
  targets.forEach((t, i) => {
    const p = birds[i], { group } = p.b; group.visible = t.dead <= 0; if (t.dead > 0) { p.morto = true; return; } if (p.morto) { p.morto = false; p.b.solta(); }
    // Bate asa quase sempre, com força para subir. Descendo, ou de tempos em tempos, plana um pouco.
    p.plana -= dt; if (p.plana < -1.3) p.plana = 2.5 + Math.random() * 4; const sobe = t.climb, forca = sobe < -0.16 ? 0.08 : sobe < 0.12 && p.plana < 0 ? 0.05 : clamp(0.75 + sobe * 0.8, 0, 1);
    group.position.copy(t.pos).addScaledVector(t.vel, acc); p.b.voa(t.vel, dt, { ritmo: 3.4, forca: Math.max(forca, t.hit) }); p.b.brilho(t.hit * 0.5); group.scale.setScalar(1 + t.hit * 0.12);
  });

  // Painel
  scan -= dt; if (scan <= 0) { scan = 1 / 15; spot = player.web ? null : findAnchor(player, input, city); }
  trackMark(dt); let anel = 50; // o anel dourado fica por fora do círculo da shotgun
  if (gun.pellets > 1) { const px = (Math.tan(gun.spread) / Math.tan((camera.fov * Math.PI) / 360)) * innerHeight; hud.cone.style.width = hud.cone.style.height = `${px}px`; anel = Math.max(anel, px + 20); hud.cone.classList.toggle('derruba', tiroCerto(tmp.copy(camPos).addScaledVector(aim, skip).clone(), hit ? hit.t : 320)); }
  mostraArcos(dt); mostraMunicao(anel);
  // Dash: a barrinha embaixo da mira enche em 3 segundos e some quando está pronto. Dourado: o anel em volta da mira é o que resta.
  const pronto = 1 - player.dashCool / T.dashRest; hud.dash.classList.toggle('espera', pronto < 1); hud.dash.style.setProperty('--k', pronto.toFixed(3));
  hud.ouro.style.setProperty('--k', ouro.resta.toFixed(3)); hud.ouro.style.setProperty('--d', `${anel}px`); hud.dash.style.marginTop = `${anel / 2 - 10}px`; document.body.classList.toggle('dourado', ouro.on);
  const show = !!spot && (spot.aimed || player.mode !== 'chao'); hud.mark.classList.toggle('mirado', !!spot?.aimed); hud.mark.style.opacity = show ? '1' : '0';
  if (show) { tmp.copy(spot!.point).project(camera); if (tmp.z < 1) hud.mark.style.transform = `translate(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px)`; else hud.mark.style.opacity = '0'; }
  hud.giant.classList.toggle('aqui', pombao.here); if (pombao.here) { hud.giantLife.style.transform = `scaleX(${pombao.hp / pombao.max})`; hud.giantFar.textContent = `${Math.round(pombao.victim.pos.distanceTo(player.pos))} m`; }
  hud.speed.textContent = String(Math.round(speed * 3.6));
  hud.life.style.transform = `scaleX(${hp / HUMAN_HP})`; hud.life.classList.toggle('pouca', fraco(hp / HUMAN_HP)); const num = String(vidaNaTela(hp)); if (hud.lifeNum.textContent !== num) hud.lifeNum.textContent = num; hurtT = Math.max(0, hurtT - dt * 2.2); hud.hurt.style.opacity = String(hurtT * 0.32); // fraca de propósito: quem conta o tiro é o arco
  hitT -= dt; hud.hit.style.opacity = hitT > 0 ? '1' : '0'; hud.hit.style.transform = `scale(${1 + tom * 0.6})`; sayT -= dt; if (sayT < 0) hud.say.classList.remove('pop');
  if (draw) renderer.render(scene, camera);
}

// Enquanto está no menu, a cidade segue viva ao fundo.
function loop(now: number) { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!manual) frame(dt); }
$('carregando').remove(); requestAnimationFrame(loop);

if (import.meta.env.DEV) Object.assign(window, {
  jogo: {
    player, input, bodies, municao, choose, get cat() { return me; }, get cord() { return cord; }, city, targets, remotes, link, get people() { return people; }, get hp() { return hp; }, sound, arcos, gotas, ouro, manobras, dashes, longe, passagens, get giro() { return giro; }, olhaTras(on: boolean) { tras = on; if (on && giro <= 0) trasYaw = trasPitch = 0; }, renderer, camera, scene, town, gerador, raios, faiscas, lascas, cacos, ceu, bateu, get claro() { return claro; }, get nuvem() { return nuvem; }, get agua() { return agua; }, get arrepio() { return arrepio; }, estouro, pombao, restart, setPlaying,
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
