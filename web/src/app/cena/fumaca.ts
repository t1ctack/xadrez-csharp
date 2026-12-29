import * as THREE from 'three';
import { LUMINARIA } from './pos';
import { RUIDO } from './ruido';

interface Nuvem { p: THREE.Vector3; v: THREE.Vector3; cor: THREE.Color; r: number; forca: number; vida: number; total: number; semente: number; }

const FIM = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** Poeira, fumaça e névoa. Cada nuvem é um quadrado virado para a câmera, com a forma tirada do ruído. */
export class Fumaca {
  readonly malha: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private nuvens: Nuvem[] = [];
  private readonly onde: THREE.InstancedBufferAttribute;
  private readonly cor: THREE.InstancedBufferAttribute;
  private readonly dados: THREE.InstancedBufferAttribute;

  constructor(private max: number) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index;
    g.setAttribute('position', q.getAttribute('position'));
    g.setAttribute('onde', (this.onde = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)));
    g.setAttribute('cor', (this.cor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)));
    g.setAttribute('dados', (this.dados = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4)));
    g.instanceCount = 0;
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 onde, cor; attribute vec4 dados; varying vec2 vP; varying vec3 vCor; varying vec3 vD; varying float vY;
        void main() {
          vP = position.xy; vCor = cor; vD = dados.yzw;
          vec4 mv = viewMatrix * vec4(onde, 1.); mv.xy += position.xy * dados.x;
          vY = onde.y + (vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y).y * dados.x;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vCor; varying vec3 vD; varying float vY; ${RUIDO}
        void main() {
          float c = cos(vD.z), s = sin(vD.z); vec2 p = mat2(c, -s, s, c) * vP;
          float n = fbm(vec3(p * 1.7, vD.y)), r = length(vP) + (n - .47) * 1.3;
          // Some devagar perto do chão, em vez de cortar em linha reta.
          float a = smoothstep(1., .15, r) * smoothstep(1., .8, length(vP)) * vD.x * smoothstep(-.02, .24, vY);
          if (a < .004) discard;
          gl_FragColor = vec4(vCor * (.55 + .75 * n + .25 * vP.y), a);
          ${FIM}
        }`,
    }));
    this.malha.frustumCulled = false;
    this.malha.renderOrder = 5;
  }

  solta(onde: THREE.Vector3, cor: THREE.ColorRepresentation, n: number, o: { abre?: number; sobe?: number; tam?: number; vida?: number; forca?: number; espalha?: number } = {}) {
    const { abre = 1.2, sobe = 0.25, tam = 0.35, vida = 0.9, forca = 0.4, espalha = 0.15 } = o;
    for (let i = 0; i < n && this.nuvens.length < this.max; i++) {
      const a = (i / n + Math.random() * 0.15) * Math.PI * 2, f = abre * (0.6 + Math.random() * 0.6), total = vida * (0.7 + Math.random() * 0.6);
      this.nuvens.push({
        p: onde.clone().add(new THREE.Vector3(Math.cos(a) * espalha, Math.random() * espalha * 0.6, Math.sin(a) * espalha)),
        v: new THREE.Vector3(Math.cos(a) * f, sobe * (0.5 + Math.random()), Math.sin(a) * f),
        cor: new THREE.Color(cor), r: tam * (0.7 + Math.random() * 0.6), forca, vida: total, total, semente: Math.random() * 60,
      });
    }
  }

  avanca(dt: number) {
    const g = this.malha.geometry;
    if (!this.nuvens.length && !g.instanceCount) return;
    this.nuvens = this.nuvens.filter(n => (n.vida -= dt) > 0);
    this.nuvens.forEach((n, i) => {
      const k = 1 - n.vida / n.total;
      n.p.addScaledVector(n.v, dt);
      n.v.multiplyScalar(1 - Math.min(1, dt * 3.2));
      this.onde.setXYZ(i, n.p.x, n.p.y, n.p.z);
      this.cor.setXYZ(i, n.cor.r, n.cor.g, n.cor.b);
      this.dados.setXYZW(i, n.r * (0.55 + 1.5 * Math.sqrt(k)), n.forca * Math.min(1, k * 9) * (1 - k) ** 1.4, n.semente + k * 0.7, n.semente + k * 0.8);
    });
    g.instanceCount = this.nuvens.length;
    this.onde.needsUpdate = this.cor.needsUpdate = this.dados.needsUpdate = true;
  }

  limpa() { this.nuvens = []; }
}

/** Grãos de poeira parados no ar, que só aparecem dentro do facho de luz. */
export function poeira(quantos: number) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(quantos * 3), s = new Float32Array(quantos);
  for (let i = 0; i < quantos; i++) { p.set([Math.random() * 14 - 7, Math.random() * 7, Math.random() * 14 - 7], i * 3); s[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('semente', new THREE.BufferAttribute(s, 1));
  const u = { tempo: { value: 0 }, lampada: { value: LUMINARIA }, altura: { value: 800 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float semente; uniform float tempo, altura; uniform vec3 lampada; varying float vA;
      void main() {
        vec3 p = position + vec3(sin(tempo * .13 + semente * 40.), sin(tempo * .1 + semente * 90.) * .6, cos(tempo * .11 + semente * 70.)) * .9;
        vec3 q = p - lampada, e = normalize(-lampada); float f = dot(q, e);
        vA = smoothstep(1., .5, length(q - e * f) / (f * .42)) * (.35 + .65 * pow(.5 + .5 * sin(tempo * (.6 + semente) + semente * 50.), 2.)) * smoothstep(0., .4, p.y);
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(altura * (.014 + .02 * semente) / -mv.z, 1., 14.);
      }`,
    fragmentShader: `varying float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .82, .58) * vA * smoothstep(1., 0., r) * .5, 1.);
      ${FIM} }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 6;
  return { malha: m, u };
}
