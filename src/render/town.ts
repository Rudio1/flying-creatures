import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Daylight, shared } from './daylight';
import { BLOCK, N, PITCH, rng, STREET, type City } from '../sim/city';
import { GLSL_LUZ, luz, LuzesDaRua } from './luzes';
import type { Corpo } from './carros';
import { Massa, tintaViva } from './massa';
import { Predios } from './predios';
import { Rua } from './rua';
import { Obra } from './obra';
import { RelogioVisto } from './relogio';
import { RodasVistas } from './roda';
import { TremVisto } from './trem';
import { Trilhos } from './trilhos';


function colored(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, info: [number, number] = [-1, 0]) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), inf = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); inf.set(info, i * 2); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(inf, 2)); g.deleteAttribute('uv');
  return g;
}
const cube = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, info?: [number, number]) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, info);

/** Parede com janelas desenhadas na placa de vídeo. Hoje só a cidade de fundo, do outro lado da água, usa. Os prédios do mapa estão em predios.ts. */
function facade() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, luz);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; flat varying vec2 vInfo; varying vec3 vP; varying vec3 vNn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo; vP = position; vNn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec2 vInfo; varying vec3 vP; varying vec3 vNn; uniform float uNight; uniform vec3 uGlass; ${GLSL_LUZ}
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 glow = vInfo.x < -1.5 ? vec3(1., .78, .45) * uNight * 1.6 : vec3(0.);
      if (vInfo.x > -.5) {
        diffuseColor.rgb *= mix(.7, 1., smoothstep(0., 26., vP.y));
        if (abs(vNn.y) < .5) {
          float u = abs(vNn.x) > .5 ? vP.z : vP.x, st = vInfo.x;
          vec2 cell = st < .5 ? vec2(3., 3.6) : st < 1.5 ? vec2(7., 3.4) : st < 2.5 ? vec2(2.1, 7.2) : vec2(4.2, 4.);
          vec2 mg = st < .5 ? vec2(.24, .2) : st < 1.5 ? vec2(.04, .27) : st < 2.5 ? vec2(.2, .06) : vec2(.13, .2);
          vec2 g = vec2(u, vP.y) / cell, f = fract(g), id = floor(g), w = fwidth(g) + .002;
          vec2 e = smoothstep(mg - w, mg + w, f) * (1. - smoothstep(1. - mg - w, 1. - mg + w, f));
          float win = mix(e.x * e.y, (1. - 2. * mg.x) * (1. - 2. * mg.y), clamp(max(w.x, w.y) * 1.4 - .2, 0., 1.));
          float r = h21(id + floor(vInfo.y * 97.) + floor(vNn.x * 3. + .5));
          vec3 V = normalize(cameraPosition - vP); float fr = pow(1. - abs(dot(V, vNn)), 2.);
          vec3 glass = mix(mix(vec3(.13, .23, .33), vec3(.04, .06, .13), uNight), uGlass, clamp(fr * .9 + .12 + (f.y - .5) * .22, 0., 1.)) * (.75 + r * .4);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
          float lit = step(mix(.93, .6, uNight), r);
          vec3 lampada = mix(vec3(1., .7, .32), vec3(.75, .85, 1.), step(.5, fract(r * 37.)) * .7);
          glow += win * lit * lampada * mix(.28, .85, uNight) * (.7 + .3 * f.y);
          // Caixilho: sombra fina em cima de cada janela.
          float lip = smoothstep(mg.y, mg.y + .05, 1. - f.y) * (1. - smoothstep(mg.y + .05, mg.y + .17, 1. - f.y));
          diffuseColor.rgb *= 1. - lip * e.x * .4 * (1. - clamp(w.y * 4., 0., 1.));
          if (vP.y < 5.) {
            float shop = h21(vec2(floor(u / 8.), vInfo.y * 33.)); vec3 toldo = .55 + .45 * cos(6.28 * (shop + vec3(0., .33, .67)));
            float inside = step(.06, fract(u / 8.)) * step(fract(u / 8.), .94);
            diffuseColor.rgb = vP.y > 3.6 ? mix(toldo, vec3(.97), step(.5, fract(u / 1.))) : mix(vec3(.3, .24, .22), vec3(.2, .3, .36), inside);
            glow = vP.y < 3.6 ? vec3(.62, .42, .2) * inside * mix(.3, 1.3, uNight) : toldo * uNight * .25;
          }
        }
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow * energia(vP.xz);');
  };
  return mat;
}

function groundMaterial() {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, luz);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uNight; ' + GLSL_LUZ)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += poca;').replace('#include <color_fragment>', `#include <color_fragment>
      float P = ${PITCH.toFixed(1)}, B = ${(BLOCK / 2).toFixed(1)}, S = ${(STREET / 2).toFixed(1)};
      vec2 q = mod(vP.xz + P * 50. ${N % 2 ? '+ P * .5' : ''}, P) - P * .5, a = abs(q); // 0 no meio da quadra
      vec2 road = P * .5 - a;                                             // distância até o meio da rua
      bool inX = a.x > B, inZ = a.y > B;
      vec3 col = vec3(.74, .69, .64);
      if (inX || inZ) {
        col = vec3(.27, .27, .31);
        if (inX != inZ) {
          float across = inX ? road.x : road.y, along = inX ? q.y : q.x, fromCorner = B - abs(along);
          if (fromCorner > 5.) {
            if (across < .16) col = vec3(.95, .75, .3);
            if (abs(across - S * .5) < .12 && fract(along / 5.) < .5) col = vec3(.85);
          } else if (fromCorner > 1. && fromCorner < 4. && fract(across / 1.5) < .5) col = vec3(.88);
        }
      } else if (max(a.x, a.y) > B - .5) col = vec3(.86, .82, .76);
      else { vec2 t = fract(q / 2.5); if (min(t.x, t.y) < .035) col *= .88; }
      diffuseColor.rgb = col;
      // Poça de luz embaixo de cada poste e a claridade das vitrines na calçada.
      vec2 poste = a - (B - 1.6); float luz = exp(-dot(poste, poste) * .018), vitrine = exp(-abs(max(a.x, a.y) - B + 1.) * .4) * .18;
      vec3 poca = col * vec3(1., .72, .4) * (luz * 1.5 * luzDaEsquina(vP.xz) + vitrine) * uNight * energia(vP.xz);`);
  };
  return mat;
}

const ADS: [string, string, string][] = [['MIAU COLA', '#d8343a', '#fff3df'], ['RAÇÃO DA BOA', '#2b6cb0', '#ffe28a'], ['SÓ MAIS 5 MIN', '#f2a93b', '#3a2317'], ['NOVELOS & CIA', '#7b4bb3', '#ffd9ec'], ['PETISCO 24H', '#1f7a5c', '#fff8d6'], ['CAIXA DE AREIA', '#e8e2d6', '#9a4a2c']];
function ad([text, bg, fg]: [string, string, string]) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 512, 256); g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(16, 16, 480, 224);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let size = 96; do g.font = `800 ${size--}px "Baloo 2", sans-serif`; while (g.measureText(text).width > 430);
  g.fillText(text, 256, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Town {
  group = new THREE.Group(); sun: THREE.DirectionalLight; readonly day = new Daylight(); readonly fog = new THREE.Fog('#ffffff', 160, 1050);
  private hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1.75); private cloudMat = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }); private ads: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>[] = [];
  private skyU = { sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3() }, low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, top: { value: new THREE.Color() }, night: shared.uNight, time: { value: 0 }, nuvem: { value: 0 }, clarao: { value: 0 } };
  private clouds = new THREE.Group(); readonly predios: Predios; readonly luzes: LuzesDaRua; readonly rua: Rua; readonly trem: TremVisto; readonly obra: Obra; readonly relogio: RelogioVisto; readonly rodas: RodasVistas;

  constructor(city: City, renderer: THREE.WebGLRenderer) {
    const r = rng(21), mat = facade(); this.luzes = new LuzesDaRua(city); this.predios = new Predios(city, renderer, this.luzes.planta); this.group.add(this.predios.group);

    const size = city.half * 2 + 16, ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), groundMaterial()); ground.receiveShadow = true;
    const quay = new THREE.Mesh(new THREE.BoxGeometry(size, 6, size).translate(0, -3.05, 0), new THREE.MeshLambertMaterial({ color: '#a89886' }));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4f93ad' })); sea.position.y = -4;
    this.group.add(ground, quay, sea);

    // Cidade de fundo, do outro lado da água.
    const far: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 130; i++) { const a = (i / 130) * 6.28 + r() * 0.04, d = 620 + r() * 220, h = 30 + r() * 120, w = 24 + r() * 34; far.push(cube(w, h, w, Math.cos(a) * d, h / 2 - 5, Math.sin(a) * d, ['#c79a8e', '#b48f93', '#d3a996'][i % 3], [0, r()])); }
    this.group.add(new THREE.Mesh(mergeGeometries(far)!, mat));

    // Anúncios nas fachadas altas.
    const tex = ADS.map(ad), moldura = new Massa(); let k = 0;
    // O prédio que virou obra ainda entra no sorteio, sem anúncio, para os dos outros ficarem onde sempre estiveram.
    const predios = city.obra ? [...city.boxes.slice(0, city.obraLugar), city.obra, ...city.boxes.slice(city.obraLugar)] : city.boxes;
    for (const b of predios) {
      if (b.kind !== 'predio' || b.y0 !== 0 || b.y1 < 42 || r() < 0.55 || k > 34) continue;
      const w = Math.min(13, (b.x1 - b.x0) * 0.75), m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), new THREE.MeshLambertMaterial({ map: tex[k++ % tex.length], emissive: '#ffffff', emissiveMap: tex[(k - 1) % tex.length], emissiveIntensity: 0.25 }));
      const front = r() < 0.5, desce = r() * 12; if (b === city.obra) continue;
      // Em prédio furado, o anúncio fica logo abaixo do furo, se couber acima da loja.
      const furo = city.furos.find((f) => f.box === b && f.eixo === 'z'), y = furo ? furo.y0 - w / 4 - 2 : b.y1 - w / 4 - 3 - desce; if (y < w / 4 + 6) continue; this.ads.push(m); m.position.set((b.x0 + b.x1) / 2, y, front ? b.z1 + 0.46 : b.z0 - 0.46); if (!front) m.rotation.y = Math.PI; this.group.add(m);
      moldura.noLugar(m.position.x, m.position.y, front ? b.z1 : b.z0, m.rotation.y, () => moldura.cor('#fff3dc').placa(w + 0.5, w / 2 + 0.5, 0.44, 0, 0, 0, 0.12));
    }

    const vivo = new THREE.Mesh(moldura.pronta(), tintaViva()); vivo.castShadow = true; this.group.add(vivo);

    this.rua = new Rua(city, this.predios, r); this.group.add(this.rua.group);
    this.trem = new TremVisto(city); this.obra = new Obra(city); this.relogio = new RelogioVisto(city); this.rodas = new RodasVistas(); this.group.add(new Trilhos(city).group, this.trem.group, this.obra.group, this.relogio.group, this.rodas.group);

    const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), this.cloudMat, 120), mx = new THREE.Matrix4();
    for (let i = 0; i < 24; i++) { const a = r() * 6.28, d = 420 + r() * 700, y = 210 + r() * 190; for (let j = 0; j < 5; j++) { const s = 18 + r() * 26; mx.makeScale(s * 1.6, s * 0.55, s).setPosition(Math.cos(a) * d + (j - 2) * 26, y + r() * 9, Math.sin(a) * d + r() * 20); puff.setMatrixAt(i * 5 + j, mx); } }
    puff.frustumCulled = false; this.clouds.add(puff); this.group.add(this.clouds);

    const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 sun, moon, low, high, mid, top; uniform float night, time, nuvem, clarao; varying vec3 d;
        float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        void main() { vec3 n = normalize(d); float h = n.y;
        vec3 c = mix(low, high, smoothstep(-.05, .1, h)); c = mix(c, mid, smoothstep(.06, .34, h)); c = mix(c, top, smoothstep(.3, .95, h));
        float s = max(0., dot(n, sun)), up = smoothstep(-.1, .02, sun.y); c += vec3(1., .72, .4) * (pow(s, 900.) * 2. + pow(s, 24.) * .3) * up * (1. - nuvem);
        // Estrelas: um ponto sorteado em cada cubinho do céu.
        vec3 g = n * 95., id = floor(g); float r = h31(id); vec3 o = fract(g) - .5 - (vec3(h31(id + 7.), h31(id + 13.), h31(id + 23.)) - .5) * .5;
        c += vec3(.95, .97, 1.) * step(.955, r) * smoothstep(.17, .03, length(o)) * (.65 + .35 * sin(time * 2. + r * 900.)) * night * (1. - nuvem) * smoothstep(.03, .25, h);
        float m = dot(n, moon), disco = smoothstep(.99885, .9990, m), sombra = smoothstep(.9988, .9992, dot(n, normalize(moon + vec3(.018, .012, 0.))));
        c = mix(c, vec3(1., .98, .9) * (1. - sombra * .16), disco * smoothstep(.4, .9, night) * (1. - .92 * nuvem)); c += vec3(.5, .6, .95) * pow(max(0., m), 60.) * .28 * night;
        // Nuvem de tempestade: manchas grandes e escuras. O relâmpago acende o céu todo, mais forte perto do horizonte, que é onde as silhuetas aparecem.
        float m2 = sin(n.x * 7. + time * .05) * sin(n.z * 6. - time * .04) * .5 + sin(n.x * 17. - n.z * 13. + time * .07) * .25; c *= 1. - nuvem * (.12 + .16 * m2) * smoothstep(0., .3, h);
        c += vec3(.62, .7, .95) * clarao * mix(1., .6, smoothstep(0., .8, h));
        gl_FragColor = vec4(c, 1.); }`,
    })); sky.name = 'ceu'; this.group.add(sky);

    this.group.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffd9a8', 3.1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera; c.left = c.bottom = -95; c.right = c.top = 95; c.near = 10; c.far = 520; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06;
    this.group.add(this.sun, this.sun.target);
  }

  private cinza = new THREE.Color();
  /** Acerta todas as luzes para um ponto do ciclo, de 0 a 1. `nuvem` é quanto o céu fechou, `clarao` o relâmpago, e `breu` o apagão em volta da câmera, todos de 0 a 1. */
  setTime(t: number, nuvem = 0, clarao = 0, breu = 0) {
    const d = this.day; d.set(t);
    // Céu de chuva: cada cor perde a tinta e escurece, e o sol fica atrás da nuvem.
    if (nuvem > 0) { for (const k of ['low', 'high', 'mid', 'top', 'fog', 'cloud'] as const) { const c = d.color[k], l = (c.r * 0.3 + c.g * 0.55 + c.b * 0.15) * (k === 'cloud' ? 0.38 : 0.62); c.lerp(this.cinza.setRGB(l * 0.86, l * 0.95, l * 1.16), nuvem * 0.82); } d.power *= 1 - 0.62 * nuvem; d.ambient *= 1 - 0.1 * nuvem; shared.uGlass.value.copy(d.color.low); }
    this.fog.far = 1050 - 330 * nuvem; d.ambient *= 1 - 0.34 * breu; this.skyU.nuvem.value = nuvem; this.skyU.clarao.value = clarao; if (clarao > 0) { d.color.fog.lerp(this.cinza.setRGB(0.42, 0.5, 0.75), clarao * 0.75); d.ambient += clarao * 0.9; }
    this.fog.color.copy(d.color.fog); this.cloudMat.color.copy(d.color.cloud); this.hemi.color.copy(d.color.sky); this.hemi.groundColor.copy(d.color.ground); this.hemi.intensity = d.ambient;
    this.sun.color.copy(d.color.light); this.sun.intensity = d.power; for (const m of this.ads) m.material.emissiveIntensity = (0.12 + d.night * 0.75) * this.luzes.energia(m.position.x, m.position.z);
    const u = this.skyU; u.sun.value.copy(d.sun); u.moon.value.copy(d.moon); for (const k of ['low', 'high', 'mid', 'top'] as const) u[k].value.copy(d.color[k]).convertLinearToSRGB();
  }
  /** Põe no lugar tudo que segue o relógio da sala: trem, guindaste, ponteiros e rodas-gigantes. */
  moveis(hora: number, olho: THREE.Vector3) { this.trem.update(hora, this.day.night, olho); this.obra.update(hora); this.relogio.update(hora); this.rodas.update(hora, olho); }
  /** @param focus onde a sombra fica @param eye a câmera, que decide o que é desenhado com detalhe @param corpos quem mexe nas coisas da rua @param hora relógio da sala, em segundos, para o trem e o guindaste */
  update(dt: number, focus: THREE.Vector3, eye: THREE.PerspectiveCamera, corpos: Corpo[] = [], hora = 0) {
    this.moveis(hora, eye.position);
    this.rua.update(dt, corpos, eye.position); this.predios.update(eye, this.day.night);
    // A sombra anda em passos, para não tremer.
    const s = 190 / 2048 * 8; this.sun.target.position.set(Math.round(focus.x / s) * s, Math.round(focus.y / s) * s, Math.round(focus.z / s) * s); this.sun.position.copy(this.sun.target.position).addScaledVector(this.day.light, 260);
    this.clouds.rotation.y += dt * 0.002; this.skyU.time.value += dt;
  }
}
