import * as THREE from 'three';
import type { PecaViva } from './pecas';

const MANCHAS = 10;
const VERMELHO = '#8c0710';

export interface Pintura {
  manchas: { value: THREE.Vector4[] };
  inversa: { value: THREE.Matrix4 };
  brilho: { value: THREE.Color };
}

export const novaPintura = (): Pintura => ({
  manchas: { value: Array.from({ length: MANCHAS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  inversa: { value: new THREE.Matrix4() },
  brilho: { value: new THREE.Color(0, 0, 0) },
});

/**
 * Ensina um material a receber sangue. As manchas ficam presas à peça (não ao mundo), então ela continua suja
 * quando anda. O lado de dentro é vermelho: é o que aparece quando o bispo corta alguém ao meio.
 */
export function aceitaSangue(m: THREE.MeshStandardMaterial, p: Pintura) {
  m.onBeforeCompile = s => {
    s.uniforms['manchas'] = p.manchas;
    s.uniforms['inversa'] = p.inversa;
    s.uniforms['brilho'] = p.brilho;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 inversa; varying vec3 vPeca;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPeca = (inversa * modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 manchas[${MANCHAS}]; uniform vec3 brilho; varying vec3 vPeca; float molhado = 0.;
        float acaso(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float ruido(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(acaso(i), acaso(i + vec3(1,0,0)), f.x), mix(acaso(i + vec3(0,1,0)), acaso(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(acaso(i + vec3(0,0,1)), acaso(i + vec3(1,0,1)), f.x), mix(acaso(i + vec3(0,1,1)), acaso(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        for (int i = 0; i < ${MANCHAS}; i++) { vec4 m = manchas[i]; if (m.w <= 0.) continue;
          vec2 roda = normalize(vPeca.xz + 1e-4) - normalize(m.xz + 1e-4); vec3 d = vec3(roda.x * .17, vPeca.y - m.y, roda.y * .17); d.y *= d.y < 0. ? .42 + .3 * ruido(vec3(vPeca.xz * 30., 1.)) : 1.25;
          molhado = max(molhado, smoothstep(m.w, m.w * .78, length(d) + (ruido(vPeca * 17.) - .4) * m.w * .9)); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.26, .004, .01), molhado);
        if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.34, .01, .015) * (.6 + .6 * ruido(vPeca * 22.)); molhado = 1.; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .2, molhado);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0., molhado);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += brilho;');
  };
  m.customProgramCacheKey = () => 'sangue';
}

export function suja(peca: PecaViva, noMundo: THREE.Vector3, raio: number) {
  const { manchas, inversa } = peca.pintura;
  const local = noMundo.clone().applyMatrix4(inversa.value);
  // Guarda só a direção e a altura: assim a mancha gruda na superfície, seja o pescoço fino ou a base larga.
  const longe = Math.hypot(local.x, local.z), r = 0.17;
  if (longe > 0) { local.x *= r / longe; local.z *= r / longe; }
  const perto = manchas.value.find(m => m.w > 0 && Math.hypot(m.x - local.x, m.y - local.y, m.z - local.z) < 0.09);
  if (perto) { perto.w = Math.min(0.26, perto.w + raio * 0.35); return; }
  const m = manchas.value.reduce((a, b) => (b.w < a.w ? b : a));
  m.set(local.x, local.y, local.z, Math.max(m.w, raio));
}

interface Gota { p: THREE.Vector3; v: THREE.Vector3; r: number; vida: number; mancha: boolean; }

/** Gotas de sangue (ou confete, para quem prefere sem sangue) e o tabuleiro que elas mancham. */
export class Sangue {
  readonly malha: THREE.InstancedMesh;
  readonly camada: THREE.Mesh;
  ligado = true;
  private gotas: Gota[] = [];
  private tela = document.createElement('canvas');
  private textura: THREE.CanvasTexture;
  private sujou = false;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Vector3();
  private readonly cima = new THREE.Vector3(0, 1, 0);
  private readonly cor = new THREE.Color();

  constructor(cena: THREE.Scene, private max: number, resolucao: number) {
    this.malha = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }), max);
    this.malha.frustumCulled = false;
    this.malha.count = 0;
    for (let i = 0; i < max; i++) this.malha.setColorAt(i, this.cor.set(VERMELHO));
    this.tela.width = this.tela.height = resolucao;
    this.textura = new THREE.CanvasTexture(this.tela);
    this.textura.colorSpace = THREE.SRGBColorSpace;
    this.camada = new THREE.Mesh(new THREE.PlaneGeometry(9, 9),
      new THREE.MeshStandardMaterial({ map: this.textura, transparent: true, roughness: 0.16, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.camada.rotation.x = -Math.PI / 2;
    this.camada.position.y = 0.004;
    this.camada.receiveShadow = true;
    cena.add(this.malha, this.camada);
  }

  /** Espirra a partir de um ponto. `lado` empurra para uma direção; sem ele, vai para todo lado. */
  espirra(de: THREE.Vector3, quantas: number, forca: number, opcoes: { lado?: THREE.Vector3; sobe?: number; abre?: number } = {}) {
    const { lado, sobe = 1, abre = 1 } = opcoes;
    const n = this.ligado ? quantas : Math.round(quantas * 0.35);
    for (let i = 0; i < n && this.gotas.length < this.max; i++) {
      const a = Math.random() * Math.PI * 2, f = forca * (0.25 + Math.random() * 0.9);
      const v = new THREE.Vector3(Math.cos(a) * f * abre, (0.35 + Math.random()) * forca * sobe, Math.sin(a) * f * abre);
      if (lado) v.addScaledVector(lado, f * 1.3);
      const r = 0.01 + Math.random() ** 3 * 0.034;
      this.malha.setColorAt(this.gotas.length, this.cor.set(this.ligado ? VERMELHO : `hsl(${Math.random() * 360} 90% 60%)`));
      this.gotas.push({ p: de.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.12)), v, r, vida: 3, mancha: this.ligado });
    }
    if (this.malha.instanceColor) this.malha.instanceColor.needsUpdate = true;
  }

  avanca(dt: number, pecas: Iterable<PecaViva>) {
    if (!this.gotas.length && !this.malha.count && !this.sujou) return;
    const lista = [...pecas];
    for (let i = this.gotas.length - 1; i >= 0; i--) {
      const g = this.gotas[i];
      g.v.y -= 9.8 * dt;
      g.p.addScaledVector(g.v, dt);
      g.vida -= dt;
      let some = g.vida <= 0 || g.p.y < -0.6;
      if (!some && g.mancha) {
        for (const p of lista) {
          if (p.morrendo) continue;
          const dx = g.p.x - p.raiz.position.x, dz = g.p.z - p.raiz.position.z, y = g.p.y - p.raiz.position.y;
          if (y > 0.05 && y < p.altura && dx * dx + dz * dz < 0.075) { suja(p, g.p, 0.042 + g.r * 2.4); some = true; break; }
        }
      }
      if (!some && g.p.y <= 0.01 && Math.abs(g.p.x) < 4.45 && Math.abs(g.p.z) < 4.45) {
        if (g.mancha) this.respinga(g.p.x, g.p.z, g.r * 2.1, g.v);
        some = true;
      }
      if (some) {
        const ultima = this.gotas.length - 1;
        if (i !== ultima) {
          this.malha.getColorAt(ultima, this.cor);
          this.malha.setColorAt(i, this.cor);
          this.malha.instanceColor!.needsUpdate = true;
          this.gotas[i] = this.gotas[ultima];
        }
        this.gotas.pop();
      }
    }
    this.gotas.forEach((g, i) => {
      const vel = g.v.length();
      this.e.copy(g.v).normalize();
      this.q.setFromUnitVectors(this.cima, this.e);
      this.m.compose(g.p, this.q, this.e.set(g.r, g.r * (1 + Math.min(1.7, vel * 0.26)), g.r));
      this.malha.setMatrixAt(i, this.m);
    });
    this.malha.count = this.gotas.length;
    this.malha.instanceMatrix.needsUpdate = true;
    if (this.sujou) { this.textura.needsUpdate = true; this.sujou = false; }
  }

  /** Uma marca pequena, esticada na direção em que a gota vinha. */
  private respinga(x: number, z: number, r: number, v: THREE.Vector3) {
    const c = this.tela.getContext('2d')!, k = this.tela.width / 9;
    c.save();
    c.translate((x + 4.5) * k, (z + 4.5) * k);
    c.rotate(Math.atan2(v.z, v.x));
    c.fillStyle = `rgba(${95 + Math.random() * 35 | 0},4,10,.93)`;
    c.beginPath();
    c.ellipse(0, 0, r * k * (1 + Math.min(1.4, Math.hypot(v.x, v.z) * 0.22)), r * k, 0, 0, 7);
    c.fill();
    c.restore();
    this.sujou = true;
  }

  /** Uma poça irregular, para as mortes mais feias. */
  poca(x: number, z: number, raio: number) {
    if (!this.ligado) return;
    const c = this.tela.getContext('2d')!, k = this.tela.width / 9, n = 26;
    c.save();
    c.translate((x + 4.5) * k, (z + 4.5) * k);
    c.fillStyle = 'rgba(98,4,10,.94)';
    c.beginPath();
    const raios = Array.from({ length: n }, () => raio * k * (0.72 + Math.random() * 0.5));
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2, r1 = raios[i % n], r2 = (raios[i % n] + raios[(i + 1) % n]) / 2;
      if (!i) c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      c.quadraticCurveTo(Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(b) * r2, Math.sin(b) * r2);
    }
    c.fill();
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 7, d = raio * k * (1.05 + Math.random() ** 2 * 1.1), r = raio * k * (0.02 + Math.random() * 0.07);
      c.beginPath();
      c.ellipse(Math.cos(a) * d, Math.sin(a) * d, r * (1 + Math.random() * 1.8), r, a, 0, 7);
      c.fill();
    }
    c.restore();
    this.sujou = true;
  }

  limpa() {
    this.gotas = [];
    this.tela.getContext('2d')!.clearRect(0, 0, this.tela.width, this.tela.height);
    this.sujou = true;
  }
}
