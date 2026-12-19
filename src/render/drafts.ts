import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './daylight';
import { rng, type City } from '../sim/city';

const STREAKS = 18, LEAVES = 8, LEAF = ['#6aa84f', '#9cc356', '#e0a13c', '#c8643c', '#fffaf0', '#fffaf0'];

/** Peça da saída de ar. `spin` gira com o ventilador e `glow` acende à noite. */
function piece(g: THREE.BufferGeometry, color: string, spin = 0, glow = 0) {
  if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), inf = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); inf.set([spin, glow], i * 2); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(inf, 2)); return g;
}

/**
 * Correntes de ar: um ventilador na base, riscos claros subindo em espiral e folhas levadas para cima.
 * São duas chamadas de desenho para todas as colunas, e o movimento inteiro é feito na placa de vídeo.
 */
export class Drafts {
  readonly group = new THREE.Group(); private time = { value: 0 };
  constructor(city: City) { this.group.add(this.vents(city), this.air(city)); }
  update(dt: number) { this.time.value = (this.time.value + dt) % 3600; }

  private vents(city: City) {
    const up = -Math.PI / 2, parts = [
      piece(new THREE.CircleGeometry(0.97, 32).rotateX(up).translate(0, 0.016, 0), '#262c38'),
      piece(new THREE.TorusGeometry(0.97, 0.034, 6, 36).rotateX(up).translate(0, 0.022, 0), '#f4efe4', 0, 1),
      piece(new THREE.CylinderGeometry(0.15, 0.17, 0.045, 14).translate(0, 0.035, 0), '#f3c13a', 1),
      ...[0, 1, 2, 3, 4].map((i) => piece(new THREE.BoxGeometry(0.74, 0.008, 0.24).rotateX(0.07).translate(0.5, 0.03, 0).rotateY((i / 5) * Math.PI * 2), '#8fa3b8', 1)),
      ...[0, 1].map((i) => piece(new THREE.BoxGeometry(1.9, 0.012, 0.035).translate(0, 0.048, 0).rotateY(Math.PI * (0.25 + i / 2)), '#4a5568')),
    ];
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.time; s.uniforms.uNight = shared.uNight;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPart; varying float vGlow; uniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aPart.y; float ga = uTime * 9. * aPart.x, gc = cos(ga), gs = sin(ga); transformed.xz = mat2(gc, -gs, gs, gc) * transformed.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uNight;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.45, .85, 1.) * vGlow * uNight;');
    };
    const mesh = new THREE.InstancedMesh(mergeGeometries(parts)!, mat, city.drafts.length), m = new THREE.Matrix4();
    city.drafts.forEach((d, i) => mesh.setMatrixAt(i, m.makeScale(d.r, d.r, d.r).setPosition(d.x, d.y0, d.z)));
    mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
  }

  private air(city: City) {
    const r = rng(77), each = STREAKS + LEAVES + 1, n = city.drafts.length * each, strip = new THREE.PlaneGeometry(1, 1, 1, 12), geo = new THREE.InstancedBufferGeometry();
    geo.index = strip.index; geo.setAttribute('position', strip.attributes.position); geo.setAttribute('uv', strip.attributes.uv); geo.instanceCount = n;
    const base = new Float32Array(n * 4), info = new Float32Array(n * 4), tint = new Float32Array(n * 3), c = new THREE.Color();
    city.drafts.forEach((d, k) => {
      for (let j = 0; j < each; j++) {
        const i = k * each + j, veil = j === each - 1, leaf = !veil && j >= STREAKS;
        base.set([d.x, d.y0, d.z, d.y1 - d.y0], i * 4); info.set(veil ? [d.r, 0, 0, 2] : [d.r * (leaf ? 0.2 + r() * 0.7 : 0.5 + r() * 0.5), (j + r()) / (leaf ? LEAVES : STREAKS), r() * 6.283, leaf ? 1 : 0], i * 4);
        c.set(leaf ? LEAF[Math.floor(r() * LEAF.length)] : '#ffffff'); tint.set([c.r, c.g, c.b], i * 3);
      }
    });
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4)); geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: this.time, uNight: shared.uNight },
      vertexShader: `attribute vec4 aBase, aInfo; attribute vec3 aTint; uniform float uTime; varying vec2 vUv; varying vec3 vTint; varying float vA, vLeaf;
        vec3 spiral(float y, float a) { return vec3(aBase.x + cos(a) * aInfo.x, aBase.y + y, aBase.z + sin(a) * aInfo.x); }
        void main() {
          vUv = uv; vTint = aTint; vLeaf = aInfo.w; float H = aBase.w, L = 14.; vec3 p;
          if (vLeaf < .5) {
            float head = fract(aInfo.y + uTime * 26. / (H + L)) * (H + L), y = clamp(head - (1. - uv.y) * L, 0., H), a = aInfo.z + y * .17 + uTime * .7;
            p = spiral(y, a); vec3 along = normalize(vec3(-sin(a) * aInfo.x * .17, 1., cos(a) * aInfo.x * .17)), eye = cameraPosition - p; float d = length(eye);
            // De longe o risco engrossa, para não virar um fio invisível. Colado na câmera, some.
            p += normalize(cross(along, eye)) * position.x * clamp(d * .0075, .12, 1.3);
            vA = sin(uv.y * 3.1416) * smoothstep(0., 2., y) * (1. - smoothstep(H * .7, H, y)) * smoothstep(2., 8., d) * mix(1., .45, smoothstep(200., 800., d));
          } else if (vLeaf > 1.5) {
            // Véu: uma faixa larga e quase transparente, sempre de frente para a câmera. É o que se vê de longe.
            p = vec3(aBase.x, aBase.y + uv.y * H, aBase.z); vec3 eye = cameraPosition - p; eye.y = 0.; float d = length(eye); p += normalize(vec3(eye.z, 0., -eye.x)) * position.x * aInfo.x * 2.;
            vA = smoothstep(0., .03, uv.y) * (1. - smoothstep(.55, 1., uv.y)) * smoothstep(6., 22., d);
          } else {
            float f = fract(aInfo.y + uTime * 13. / H), y = f * H, a = aInfo.z + y * .3 + uTime, t = uTime * 5. + aInfo.z * 9.; p = spiral(y, a);
            vec3 u = vec3(cos(t), sin(t * .7), sin(t)), v = normalize(cross(u, vec3(sin(t * .4), .6, cos(t * .9))));
            p += (normalize(u) * position.x * .8 + v * position.y * .55) * mix(.4, 1., smoothstep(8., 45., distance(cameraPosition, p))); vA = smoothstep(0., .04, f) * (1. - smoothstep(.8, 1., f));
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `uniform float uNight; varying vec2 vUv; varying vec3 vTint; varying float vA, vLeaf;
        void main() {
          vec3 c; float a;
          if (vLeaf < .5) { c = mix(vec3(1.), vec3(.5, .78, 1.), uNight); a = vA * mix(.9, .6, uNight) * (1. - pow(abs(vUv.x * 2. - 1.), 2.)); }
          else if (vLeaf > 1.5) { float e = 1. - pow(abs(vUv.x * 2. - 1.), 2.); c = mix(vec3(.9, .97, 1.), vec3(.4, .7, 1.), uNight); a = vA * e * .2; }
          else { vec2 q = vUv * 2. - 1.; if (vTint.b < .8 && abs(q.y) > 1. - q.x * q.x) discard; c = vTint * mix(1., .4, uNight); a = vA; }
          if (a < .01) discard; gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
  }
}
