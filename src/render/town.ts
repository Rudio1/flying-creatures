import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Daylight, shared } from './daylight';
import { BLOCK, N, PITCH, rng, STREET, type City } from '../sim/city';

const WALLS = ['#e9b18a', '#d9776a', '#8fb5c9', '#f0d9a8', '#b9a2c9', '#7fa89a', '#e8e2d6', '#c98f6b'];
/** Marcas em aInfo.x: -1 é peça comum, -2 acende à noite. */
const LAMP: [number, number] = [-2, 0];

function colored(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, info: [number, number] = [-1, 0]) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), inf = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); inf.set(info, i * 2); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(inf, 2)); g.deleteAttribute('uv');
  return g;
}
const cube = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation, info?: [number, number]) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, info);

/** Parede com janelas desenhadas na placa de vídeo: milhares de janelas sem custo de malha. */
function facade() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; flat varying vec2 vInfo; varying vec3 vP; varying vec3 vNn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo; vP = position; vNn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying vec2 vInfo; varying vec3 vP; varying vec3 vNn; uniform float uNight; uniform vec3 uGlass;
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow;');
  };
  return mat;
}

function groundMaterial() {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform float uNight;')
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
      vec3 poca = col * vec3(1., .72, .4) * (luz * 1.5 + vitrine) * uNight;`);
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
  private hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1.75); private cloudMat = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }); private ads: THREE.MeshLambertMaterial[] = [];
  private skyU = { sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3() }, low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, top: { value: new THREE.Color() }, night: shared.uNight, time: { value: 0 } };
  private cars: THREE.InstancedMesh; private lanes: { along: 'x' | 'z'; at: number; pos: number; dir: number; speed: number }[] = [];
  private clouds = new THREE.Group();

  constructor(private city: City) {
    const r = rng(21), parts: THREE.BufferGeometry[] = [], props: THREE.BufferGeometry[] = [];
    for (const b of city.boxes) {
      const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (b.kind === 'predio') {
        const base = new THREE.Color(WALLS[b.color]).offsetHSL((b.seed - 0.5) * 0.03, 0, (b.seed - 0.5) * 0.08);
        parts.push(cube(w, h, d, cx, (b.y0 + b.y1) / 2, cz, base, [b.style, b.seed]));
        const trim = base.clone().offsetHSL(0, -0.05, 0.1);
        // Mureta em volta do telhado, só no desenho.
        for (const s of [-1, 1]) {
          props.push(cube(w + 0.7, 1, 0.5, cx, b.y1 - 0.45, cz + s * (d / 2 + 0.1), trim), cube(0.5, 1, d + 0.7, cx + s * (w / 2 + 0.1), b.y1 - 0.45, cz, trim));
        }
      }
    }
    for (const f of city.roofs) props.push(cube(f.w, 0.14, f.d, f.x, f.y + 0.07, f.z, '#4a5a6e'), cube(f.w * 0.86, 0.04, f.d * 0.86, f.x, f.y + 0.16, f.z, '#6f93ad'));
    // Postes, árvores e bancos.
    const tree = (x: number, z: number, s: number) => props.push(
      colored(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 2.4 * s, 6).translate(x, 1.2 * s, z), '#7b5138'),
      colored(new THREE.IcosahedronGeometry(1.7 * s, 1).translate(x, 3.5 * s, z), r() < 0.5 ? '#6aa84f' : '#88b04b'), colored(new THREE.IcosahedronGeometry(1.15 * s, 1).translate(x + 0.8 * s, 4.5 * s, z + 0.4 * s), '#9cc356'));
    for (const b of city.blocks) {
      const park = city.parks.some((p) => p.x === b.x && p.z === b.z), e = BLOCK / 2 - 1.6;
      for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) {
        props.push(colored(new THREE.CylinderGeometry(0.08, 0.12, 6, 6).translate(b.x + x, 3, b.z + z), '#3d4652'), colored(new THREE.SphereGeometry(0.34, 8, 6).translate(b.x + x, 6.1, b.z + z), '#ffe9b0', LAMP));
      }
      if (park) {
        props.push(cube(BLOCK - 5, 0.3, BLOCK - 5, b.x, 0, b.z, '#7fb35a'), colored(new THREE.CylinderGeometry(6, 6, 0.5, 24).translate(b.x, 0.05, b.z), '#62b6d6'));
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28, d = 10 + r() * 9; tree(b.x + Math.cos(a) * d, b.z + Math.sin(a) * d, 1 + r() * 0.8); }
      } else for (const k of [-11, 0, 11]) { if (r() < 0.3) tree(b.x + k, b.z - e, 0.85); if (r() < 0.3) tree(b.x + k, b.z + e, 0.85); }
    }
    const shadow = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); };
    const mat = facade();
    shadow(new THREE.Mesh(mergeGeometries(parts)!, mat)); shadow(new THREE.Mesh(mergeGeometries(props)!, mat));

    const size = city.half * 2 + 16, ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), groundMaterial()); ground.receiveShadow = true;
    const quay = new THREE.Mesh(new THREE.BoxGeometry(size, 6, size).translate(0, -3.05, 0), new THREE.MeshLambertMaterial({ color: '#a89886' }));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4f93ad' })); sea.position.y = -4;
    this.group.add(ground, quay, sea);

    // Cidade de fundo, do outro lado da água.
    const far: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 130; i++) { const a = (i / 130) * 6.28 + r() * 0.04, d = 620 + r() * 220, h = 30 + r() * 120, w = 24 + r() * 34; far.push(cube(w, h, w, Math.cos(a) * d, h / 2 - 5, Math.sin(a) * d, ['#c79a8e', '#b48f93', '#d3a996'][i % 3], [0, r()])); }
    this.group.add(new THREE.Mesh(mergeGeometries(far)!, mat));

    // Anúncios nas fachadas altas.
    const tex = ADS.map(ad); let k = 0;
    for (const b of city.boxes) {
      if (b.kind !== 'predio' || b.y0 !== 0 || b.y1 < 42 || r() < 0.55 || k > 34) continue;
      const w = Math.min(13, (b.x1 - b.x0) * 0.75), m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), new THREE.MeshLambertMaterial({ map: tex[k++ % tex.length], emissive: '#ffffff', emissiveMap: tex[(k - 1) % tex.length], emissiveIntensity: 0.25 }));
      const front = r() < 0.5; this.ads.push(m.material); m.position.set((b.x0 + b.x1) / 2, b.y1 - w / 4 - 3 - r() * 12, front ? b.z1 + 0.08 : b.z0 - 0.08); if (!front) m.rotation.y = Math.PI; this.group.add(m);
    }

    const car = mergeGeometries([cube(1.9, 0.75, 4.2, 0, 0.7, 0, '#ffffff'), cube(1.65, 0.65, 2.2, 0, 1.35, -0.15, '#bcd3df'), ...[-1, 1].flatMap((s) => [-1.3, 1.3].map((z) => cube(0.3, 0.65, 0.7, s * 0.85, 0.35, z, '#2b2b30'))), ...[-1, 1].map((s) => cube(0.4, 0.22, 0.1, s * 0.6, 0.75, 2.12, '#fff6d8', LAMP))])!;
    this.cars = new THREE.InstancedMesh(car, mat, 130); this.cars.frustumCulled = false; this.cars.castShadow = true;
    const paint = ['#e5544b', '#f3c13a', '#f3c13a', '#4b8fd6', '#f4f1ea', '#57b08a', '#8a6bc1'];
    for (let i = 0; i < 130; i++) {
      const dir = r() < 0.5 ? 1 : -1, line = Math.floor(r() * (N + 1)) - N / 2;
      this.lanes.push({ along: r() < 0.5 ? 'x' : 'z', at: line * PITCH + dir * (r() < 0.5 ? 2.8 : 8), pos: (r() - 0.5) * city.half * 2, dir, speed: 8 + r() * 7 }); this.cars.setColorAt(i, new THREE.Color(paint[Math.floor(r() * paint.length)]));
    }
    this.group.add(this.cars);

    const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), this.cloudMat, 120), mx = new THREE.Matrix4();
    for (let i = 0; i < 24; i++) { const a = r() * 6.28, d = 420 + r() * 700, y = 210 + r() * 190; for (let j = 0; j < 5; j++) { const s = 18 + r() * 26; mx.makeScale(s * 1.6, s * 0.55, s).setPosition(Math.cos(a) * d + (j - 2) * 26, y + r() * 9, Math.sin(a) * d + r() * 20); puff.setMatrixAt(i * 5 + j, mx); } }
    puff.frustumCulled = false; this.clouds.add(puff); this.group.add(this.clouds);

    const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 sun, moon, low, high, mid, top; uniform float night, time; varying vec3 d;
        float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        void main() { vec3 n = normalize(d); float h = n.y;
        vec3 c = mix(low, high, smoothstep(-.05, .1, h)); c = mix(c, mid, smoothstep(.06, .34, h)); c = mix(c, top, smoothstep(.3, .95, h));
        float s = max(0., dot(n, sun)), up = smoothstep(-.1, .02, sun.y); c += vec3(1., .72, .4) * (pow(s, 900.) * 2. + pow(s, 24.) * .3) * up;
        // Estrelas: um ponto sorteado em cada cubinho do céu.
        vec3 g = n * 95., id = floor(g); float r = h31(id); vec3 o = fract(g) - .5 - (vec3(h31(id + 7.), h31(id + 13.), h31(id + 23.)) - .5) * .5;
        c += vec3(.95, .97, 1.) * step(.955, r) * smoothstep(.17, .03, length(o)) * (.65 + .35 * sin(time * 2. + r * 900.)) * night * smoothstep(.03, .25, h);
        float m = dot(n, moon), disco = smoothstep(.99885, .9990, m), sombra = smoothstep(.9988, .9992, dot(n, normalize(moon + vec3(.018, .012, 0.))));
        c = mix(c, vec3(1., .98, .9) * (1. - sombra * .16), disco * smoothstep(.4, .9, night)); c += vec3(.5, .6, .95) * pow(max(0., m), 60.) * .28 * night;
        gl_FragColor = vec4(c, 1.); }`,
    })); sky.name = 'ceu'; this.group.add(sky);

    this.group.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffd9a8', 3.1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera; c.left = c.bottom = -95; c.right = c.top = 95; c.near = 10; c.far = 520; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06;
    this.group.add(this.sun, this.sun.target);
  }

  /** Acerta todas as luzes para um ponto do ciclo, de 0 a 1. */
  setTime(t: number) {
    const d = this.day; d.set(t);
    this.fog.color.copy(d.color.fog); this.cloudMat.color.copy(d.color.cloud); this.hemi.color.copy(d.color.sky); this.hemi.groundColor.copy(d.color.ground); this.hemi.intensity = d.ambient;
    this.sun.color.copy(d.color.light); this.sun.intensity = d.power; for (const m of this.ads) m.emissiveIntensity = 0.12 + d.night * 0.75;
    const u = this.skyU; u.sun.value.copy(d.sun); u.moon.value.copy(d.moon); for (const k of ['low', 'high', 'mid', 'top'] as const) u[k].value.copy(d.color[k]).convertLinearToSRGB();
  }
  private mx = new THREE.Matrix4(); private rot = new THREE.Matrix4();
  update(dt: number, focus: THREE.Vector3) {
    // A sombra anda em passos, para não tremer.
    const s = 190 / 2048 * 8; this.sun.target.position.set(Math.round(focus.x / s) * s, Math.round(focus.y / s) * s, Math.round(focus.z / s) * s); this.sun.position.copy(this.sun.target.position).addScaledVector(this.day.light, 260);
    const lim = this.city.half - 12;
    for (const [i, c] of this.lanes.entries()) {
      c.pos += c.dir * c.speed * dt; if (Math.abs(c.pos) > lim) c.pos = -Math.sign(c.pos) * lim;
      const x = c.along === 'x'; this.rot.makeRotationY(x ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.dir > 0 ? 0 : Math.PI);
      this.mx.copy(this.rot).setPosition(x ? c.pos : c.at, 0, x ? c.at : c.pos); this.cars.setMatrixAt(i, this.mx);
    }
    this.cars.instanceMatrix.needsUpdate = true; this.clouds.rotation.y += dt * 0.002; this.skyU.time.value += dt;
  }
}
