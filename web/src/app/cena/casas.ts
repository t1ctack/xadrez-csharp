import * as THREE from 'three';

/** O que uma casa pode mostrar. */
const enum Marca { nada, rastro, destino, captura, escolhida }

const CORES = /* glsl */ `
  vec3 corDe(float t) { return t > 3.5 ? vec3(1., .5, .02) : t > 2.5 ? vec3(1., .012, .008) : t > 1.5 ? vec3(.0, .8, .13) : vec3(1., .55, .15); }
  uniform float tempo, idade; uniform vec2 origem;
  // As casas acendem em onda, a partir da peça escolhida.
  float nasce(vec2 casa) { return smoothstep(0., .16, idade - distance(casa, origem) * .035); }
`;
const FIM = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** As casas que brilham: a escolhida, os destinos, as capturas e o último lance. Um plano só, qualquer que seja a quantidade. */
export class Casas {
  readonly grupo = new THREE.Group();
  private readonly dados = new Uint8Array(64 * 4);
  private readonly mapa = new THREE.DataTexture(this.dados, 8, 8);
  private readonly u = { mapa: { value: this.mapa }, tempo: { value: 0 }, idade: { value: 9 }, origem: { value: new THREE.Vector2() } };
  private readonly paredes: THREE.InstancedMesh;
  private readonly rastro = new Set<number>();
  private readonly m = new THREE.Matrix4();

  constructor() {
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6,
      vertexShader: 'varying vec2 vC; void main() { vC = uv * 8.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 vC; uniform sampler2D mapa; ${CORES}
        void main() {
          vec2 casa = floor(vC), f = fract(vC);
          float t = floor(texture2D(mapa, (casa + .5) / 8.).r * 255. + .5);
          if (t < .5) discard;
          vec2 b = min(f, 1. - f);
          float d = min(b.x, b.y), canto = max(b.x, b.y);
          float dentro = smoothstep(.012, .03, d), borda = dentro * smoothstep(.085, .05, d), halo = exp(-d * 7.);
          float pulso = .5 + .5 * sin(tempo * (t > 2.5 && t < 3.5 ? 6.5 : 3.4));
          vec3 cor = corDe(t);
          float a = dentro * (.72 + .16 * halo + .08 * pulso);
          vec3 c = cor * (.62 + .55 * halo + .3 * pulso);
          c = mix(c, cor * 1.9 + .04, borda); a = mix(a, .97, borda);
          // Captura também ganha cantoneiras, para não depender só da cor.
          if (t > 2.5 && t < 3.5) { float m = dentro * smoothstep(.13, .11, d) * smoothstep(.32, .3, canto); c = mix(c, vec3(1.9, .2, .12), m); a = max(a, m); }
          if (t < 1.5) { c = cor * .8; a = dentro * .7 * smoothstep(.075, .045, d); }
          else a *= nasce(casa);
          gl_FragColor = vec4(c, a);
          ${FIM}
        }`,
    }));
    chao.rotation.x = -Math.PI / 2;
    chao.position.y = 0.013;
    chao.renderOrder = 2;

    // Luz que sobe das bordas: deixa ver a casa mesmo atrás de uma peça.
    const g = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.95, Math.SQRT1_2 * 0.95, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    this.paredes = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying float vY; varying vec2 vCasa; void main() { vY = position.y; vec4 p = instanceMatrix * vec4(position, 1.); vCasa = (instanceMatrix * vec4(0., 0., 0., 1.)).xz; vCasa = vec2(vCasa.x + 3.5, 3.5 - vCasa.y); gl_Position = projectionMatrix * modelViewMatrix * p; }`,
      fragmentShader: /* glsl */ `
        varying float vY; varying vec2 vCasa; uniform sampler2D mapa; ${CORES}
        void main() {
          vec2 casa = floor(vCasa + .5); float t = floor(texture2D(mapa, (casa + .5) / 8.).r * 255. + .5);
          gl_FragColor = vec4(corDe(t) * pow(1. - vY, 2.4) * (t > 2.5 ? .7 + .3 * sin(tempo * 6.5) : .34 + .08 * sin(tempo * 3.4)) * nasce(casa), 1.);
          ${FIM}
        }`,
    }), 40);
    this.paredes.count = 0;
    this.paredes.frustumCulled = false;
    this.paredes.renderOrder = 3;
    this.grupo.add(chao, this.paredes);
    this.mapa.needsUpdate = true;
  }

  private indice(casa: string) { return casa.charCodeAt(0) - 97 + (casa.charCodeAt(1) - 49) * 8; }

  mostra(lances: { para: string; captura: boolean }[], de?: string) {
    this.dados.fill(0);
    for (const i of this.rastro) this.dados[i * 4] = Marca.rastro;
    if (de) {
      this.dados[this.indice(de) * 4] = Marca.escolhida;
      this.u.origem.value.set(de.charCodeAt(0) - 97, de.charCodeAt(1) - 49);
      this.u.idade.value = 0;
    }
    let n = 0;
    for (const l of lances) {
      const i = this.indice(l.para);
      this.dados[i * 4] = l.captura ? Marca.captura : Marca.destino;
      this.paredes.setMatrixAt(n++, this.m.makeScale(1, l.captura ? 1.1 : 0.42, 1).setPosition((i % 8) - 3.5, 0.014, 3.5 - Math.floor(i / 8)));
    }
    this.paredes.count = n;
    this.paredes.instanceMatrix.needsUpdate = true;
    this.mapa.needsUpdate = true;
  }

  /** De onde a última peça saiu e onde ela parou. */
  marcaLance(casas: string[]) {
    this.rastro.clear();
    for (const c of casas) this.rastro.add(this.indice(c));
    this.mostra([]);
  }

  avanca(dt: number) { this.u.tempo.value += dt; this.u.idade.value += dt; }
}
