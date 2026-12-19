import * as THREE from 'three';

/** Riscos de chuva em volta da câmera. Só enfeite: a conta toda é da placa de vídeo, e não muda o movimento de ninguém. */
export class Chuva {
  readonly mesh: THREE.Mesh; private u = { uT: { value: 0 }, uForca: { value: 0 }, uCor: { value: new THREE.Color('#b9cdf2') }, uFase: { value: new THREE.Vector3() } };
  constructor(n = 2200) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), a = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aOnde', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec4 aOnde; uniform float uT, uForca; varying float vA; varying float vY;
        void main() { vec3 caixa = vec3(64., 44., 64.), queda = normalize(vec3(.1, -1., .05)); vec3 p = aOnde.xyz * caixa + queda * uT * (34. + 10. * aOnde.w);
        p = mod(p - cameraPosition + caixa * .5, caixa) - caixa * .5 + cameraPosition; vec3 ver = cameraPosition - p; float d = length(ver); vec3 lado = normalize(cross(queda, ver)); float l = .75 + .5 * aOnde.w;
        vA = step(aOnde.w, uForca) * smoothstep(1.6, 4., d) * smoothstep(34., 18., d); vY = position.y + .5; p += lado * position.x * (.013 + d * .0014) - queda * position.y * l; if (p.y < .05) vA = 0.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform vec3 uCor; varying float vA; varying float vY; void main() { gl_FragColor = vec4(uCor, vA * .5 * vY); if (gl_FragColor.a < .004) discard; }' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  update(dt: number, forca: number, noite: number) { this.mesh.visible = forca > 0.02; this.u.uForca.value = forca; this.u.uT.value = (this.u.uT.value + dt) % 4000; this.u.uCor.value.set('#dfe9f5').lerp(COR_NOITE, noite); }
}
const COR_NOITE = new THREE.Color('#8fa6d8');

/** Clarão do relâmpago no céu, de 0 a 1. Sobe uma vez e desce: nunca pisca, por causa de quem tem sensibilidade à luz. */
export const clarao = (t: number) => (t < 0 ? 0 : t < 0.06 ? t / 0.06 : Math.exp(-(t - 0.06) * 4.2));
/** Se um novo clarão pode começar `t` segundos depois do anterior. Dois raios quase juntos dividem o mesmo. */
export const podeClarear = (t: number) => t > 1;

interface Risco { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; vida: number }
/** Raios desenhados: uma linha quebrada, grossa, com galhos. */
export class Raios {
  readonly group = new THREE.Group(); private lista: Risco[] = [];
  /** De `de` até `ate`, com a largura em metros. */
  cai(de: THREE.Vector3, ate: THREE.Vector3, largo: number, olho: THREE.Vector3, vida = 0.42) {
    const pos: number[] = [], idx: number[] = [], lado = new THREE.Vector3(), eixo = ate.clone().sub(de), total = eixo.length(), P = new THREE.Vector3();
    const fita = (a: THREE.Vector3, b: THREE.Vector3, w0: number, w1: number, n: number, torto: number) => {
      const pts: THREE.Vector3[] = []; for (let i = 0; i <= n; i++) { const u = i / n, j = i && i < n ? torto : 0; pts.push(new THREE.Vector3().lerpVectors(a, b, u).add(P.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).multiplyScalar(j))); }
      pts.forEach((p, i) => { const q = pts[Math.min(n, i + 1)], r = pts[Math.max(0, i - 1)], w = (w0 + (w1 - w0) * (i / n)) / 2, k = pos.length / 3; lado.copy(q).sub(r).cross(P.copy(olho).sub(p)).normalize().multiplyScalar(w); pos.push(p.x + lado.x, p.y + lado.y, p.z + lado.z, p.x - lado.x, p.y - lado.y, p.z - lado.z); if (i) idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }); return pts;
    };
    const tronco = fita(de, ate, largo, largo * 0.7, 14, total * 0.07);
    for (let i = 0; i < 5; i++) { const p = tronco[2 + Math.floor(Math.random() * 9)], l = total * (0.12 + Math.random() * 0.16), a = Math.random() * 6.28; fita(p, new THREE.Vector3(p.x + Math.cos(a) * l * 0.7, p.y - l * 0.75, p.z + Math.sin(a) * l * 0.7), largo * 0.5, largo * 0.1, 5, l * 0.22); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#eaf2ff', transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false })); mesh.frustumCulled = false; this.group.add(mesh); this.lista.push({ mesh, t: 0, vida });
  }
  update(dt: number) {
    for (let i = this.lista.length - 1; i >= 0; i--) { const r = this.lista[i]; r.t += dt; if (r.t >= r.vida) { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); r.mesh.material.dispose(); this.lista.splice(i, 1); continue; } r.mesh.material.opacity = Math.min(1, (1 - r.t / r.vida) * 1.6); }
  }
}
