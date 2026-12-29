import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RUIDO } from './ruido';

/** Só as peças entram no mapa de velocidade. */
export const CAMADA_MOVEL = 1;

const velocidade = new THREE.ShaderMaterial({
  uniforms: { antes: { value: new THREE.Matrix4() }, vpAntes: { value: new THREE.Matrix4() } },
  side: THREE.DoubleSide,
  vertexShader: `uniform mat4 antes, vpAntes; varying vec4 vA, vB;
    void main() { vA = projectionMatrix * modelViewMatrix * vec4(position, 1.); vB = vpAntes * antes * vec4(position, 1.); gl_Position = vA; }`,
  fragmentShader: 'varying vec4 vA, vB; void main() { gl_FragColor = vec4((vA.xy / vA.w - vB.xy / vB.w) * .5, 0., 1.); }',
});

let quadroAtual = 0;
/** Uma malha que lembra onde estava no quadro anterior: é o que o motion blur precisa saber. */
export class Movel extends THREE.Mesh {
  private readonly antes = new THREE.Matrix4();
  private visto = -9;
  constructor(g?: THREE.BufferGeometry, m?: THREE.Material | THREE.Material[]) { super(g, m); this.layers.enable(CAMADA_MOVEL); }
  override onBeforeRender() {
    velocidade.uniforms['antes'].value.copy(this.visto === quadroAtual - 1 ? this.antes : this.matrixWorld);
    velocidade.uniformsNeedUpdate = true;
  }
  /** Guarda a posição e diz se a malha se mexeu desde o último quadro. */
  mexeu() {
    const a = this.antes.elements, b = this.matrixWorld.elements, novo = this.visto !== quadroAtual - 1;
    return !novo && (Math.abs(a[12] - b[12]) + Math.abs(a[13] - b[13]) + Math.abs(a[14] - b[14]) + Math.abs(a[0] - b[0]) + Math.abs(a[5] - b[5]) + Math.abs(a[6] - b[6]) > 0.004);
  }
  lembra() { this.antes.copy(this.matrixWorld); this.visto = quadroAtual; }
}

const TELA = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const cheio = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: TELA, fragmentShader, depthTest: false, depthWrite: false }));
const MUNDO = /* glsl */ `
  uniform sampler2D prof; uniform mat4 desfaz;
  vec3 mundo(vec2 uv) { vec4 p = desfaz * vec4(vec3(uv, texture2D(prof, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
  float granulado(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

/** De onde vem a luz que se vê no ar. Acompanha a direção do sol da cena. */
export const LUMINARIA = new THREE.Vector3(-5, 10, 3.9);

/**
 * O que acontece entre desenhar a cena e mostrar na tela: luz volumétrica, motion blur, bloom e revelação.
 * Nível 2 tem tudo, 1 só o bloom, e 0 desenha direto, para aparelhos mais fracos.
 */
export class Pos {
  nivel = 2;
  borrao = true;
  private cor!: THREE.WebGLRenderTarget;
  private misturada!: THREE.WebGLRenderTarget;
  private vel!: THREE.WebGLRenderTarget;
  private ar!: THREE.WebGLRenderTarget;
  private readonly bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.17, 0.55, 1.5);
  private readonly vp = new THREE.Matrix4();
  private readonly vpAntes = new THREE.Matrix4();
  private primeira = true;
  private readonly fundo = new THREE.Color();

  private readonly marcha = cheio({ prof: { value: null }, desfaz: { value: new THREE.Matrix4() }, olho: { value: new THREE.Vector3() }, lampada: { value: LUMINARIA }, tempo: { value: 0 }, forca: { value: 1 } }, /* glsl */ `
    varying vec2 vUv; uniform vec3 olho, lampada; uniform float tempo, forca;
    ${RUIDO} ${MUNDO}
    void main() {
      vec3 fim = mundo(vUv), dir = fim - olho; float longe = length(dir); dir /= longe;
      vec3 inv = 1. / (dir + 1e-5), a = (vec3(-8., -.6, -8.) - olho) * inv, b = (vec3(8., 10., 8.) - olho) * inv;
      vec3 menor = min(a, b), maior = max(a, b);
      float t0 = max(0., max(menor.x, max(menor.y, menor.z))), t1 = min(longe, min(maior.x, min(maior.y, maior.z)));
      float soma = 0.;
      if (t1 > t0) {
        float passo = (t1 - t0) / float(PASSOS), t = t0 + passo * granulado(gl_FragCoord.xy);
        vec3 eixo = normalize(-lampada);
        for (int i = 0; i < PASSOS; i++, t += passo) {
          vec3 p = olho + dir * t, q = p - lampada;
          float fundo = dot(q, eixo), lado = length(q - eixo * fundo) / (fundo * .42 + .15);
          float cone = smoothstep(1., .35, lado) * step(0., fundo);
          if (cone > 0.) soma += cone * passo * (.35 + 1.3 * ruido(p * .9 + vec3(tempo * .09, -tempo * .05, tempo * .04)) * ruido(p * 2.3 - tempo * .06)) * 9. / (4. + fundo * fundo * .32);
        }
        // Contra a luz o facho aparece mais, como na fumaça de um palco.
        soma *= .55 + .9 * pow(max(0., dot(dir, normalize(lampada - olho))), 3.);
      }
      gl_FragColor = vec4(vec3(1., .8, .56) * soma * .03 * forca, 1.);
    }`);

  private readonly junta = cheio({ cor: { value: null }, vel: { value: null }, ar: { value: null }, prof: { value: null }, desfaz: { value: new THREE.Matrix4() }, vpAntes: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, obturador: { value: 0 }, temAr: { value: 0 }, temVel: { value: 0 } }, /* glsl */ `
    varying vec2 vUv; uniform sampler2D cor, vel, ar; uniform mat4 vpAntes; uniform vec2 px; uniform float obturador, temAr, temVel;
    ${MUNDO}
    void main() {
      vec3 c = texture2D(cor, vUv).rgb;
      if (obturador > 0.) {
        vec4 antes = vpAntes * vec4(mundo(vUv), 1.);
        vec2 v = vUv - (antes.xy / antes.w * .5 + .5);
        if (temVel > 0.) {
          vec4 m = texture2D(vel, vUv);
          if (m.a > .5) v = m.xy;
          // O borrão também precisa sair da silhueta: procura uma peça rápida por perto.
          vec2 maior = vec2(0.);
          for (int i = 0; i < 12; i++) { float g = float(i) * 2.39996; vec4 o = texture2D(vel, vUv + vec2(cos(g), sin(g) * px.x / px.y) * .045 * sqrt(float(i + 1) / 12.)); if (o.a > .5 && dot(o.xy, o.xy) > dot(maior, maior)) maior = o.xy; }
          if (dot(maior, maior) > dot(v, v) * 1.5) v = maior;
        }
        v *= obturador;
        float n = length(v); if (n > .05) v *= .05 / n;
        if (length(v / px) > .8) {
          float g = granulado(gl_FragCoord.xy) - .5; vec3 s = c;
          for (int i = 0; i < 11; i++) s += texture2D(cor, clamp(vUv + v * ((float(i) + .5 + g) / 11. - .5), px, 1. - px)).rgb;
          c = s / 12.;
        }
      }
      if (temAr > 0.) { vec2 d = px * 1.6; c += (texture2D(ar, vUv + d * vec2(1., .4)).rgb + texture2D(ar, vUv + d * vec2(-1., -.4)).rgb + texture2D(ar, vUv + d * vec2(-.4, 1.)).rgb + texture2D(ar, vUv + d * vec2(.4, -1.)).rgb) * .25; }
      gl_FragColor = vec4(min(c, vec3(5.)), 1.);
    }`);

  private readonly revela = cheio({ cor: { value: null }, tempo: { value: 0 }, px: { value: new THREE.Vector2() } }, /* glsl */ `
    varying vec2 vUv; uniform sampler2D cor; uniform float tempo; uniform vec2 px;
    // Suaviza as bordas em uma escala comprimida: em HDR, um pixel muito claro venceria todos os vizinhos.
    vec4 le(vec2 o) { vec3 c = texture2D(cor, vUv + o * px).rgb; c /= 1. + max(c.r, max(c.g, c.b)); return vec4(c, sqrt(dot(c, vec3(.299, .587, .114)))); }
    vec3 bordas() {
      vec4 m = le(vec2(0.)), a = le(vec2(-1., -1.)), b = le(vec2(1., -1.)), c = le(vec2(-1., 1.)), d = le(vec2(1., 1.));
      float menor = min(m.w, min(min(a.w, b.w), min(c.w, d.w))), maior = max(m.w, max(max(a.w, b.w), max(c.w, d.w)));
      if (maior - menor < max(.035, maior * .1)) return m.rgb;
      vec2 dir = vec2(-((a.w + b.w) - (c.w + d.w)), (a.w + c.w) - (b.w + d.w));
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a.w + b.w + c.w + d.w) * .03, .008)), -6., 6.);
      vec4 p = .5 * (le(dir * (1. / 3. - .5)) + le(dir * (2. / 3. - .5))), q = p * .5 + .25 * (le(dir * -.5) + le(dir * .5));
      return q.w < menor || q.w > maior ? p.rgb : q.rgb;
    }
    void main() {
      vec2 d = vUv - .5; vec3 c = bordas(); c /= max(.02, 1. - max(c.r, max(c.g, c.b))); c *= (1. - smoothstep(.3, 1.05, length(d) * 1.25) * .5);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Um grão quase invisível, que evita faixas nos tons escuros.
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + mod(tempo, 7.) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012;
    }`);

  constructor(private render: THREE.WebGLRenderer, private cena: THREE.Scene, private camera: THREE.PerspectiveCamera, private celular: boolean) {
    (this.marcha.material as THREE.ShaderMaterial).defines = { PASSOS: celular ? 10 : 18 };
    (this.bloom.highPassUniforms as Record<string, THREE.IUniform>)['smoothWidth'].value = 0.5;
  }

  tamanho() {
    const t = this.render.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, t.x), h = Math.max(2, t.y);
    this.solta();
    if (!this.nivel) return;
    const meio = (n: number) => Math.max(1, Math.round(n / 2)), f = { type: THREE.HalfFloatType, depthBuffer: false };
    this.cor = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.celular ? 2 : 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.misturada = new THREE.WebGLRenderTarget(w, h, f);
    this.vel = new THREE.WebGLRenderTarget(meio(w), meio(h), { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.ar = new THREE.WebGLRenderTarget(meio(w), meio(h), f);
    this.bloom.setSize(this.celular ? meio(w) : w, this.celular ? meio(h) : h);
    this.primeira = true;
  }

  /** `perto` vai de 0 (tabuleiro inteiro) a 1 (câmera de luta), quando a luz no ar pode aparecer mais. */
  desenha(dt: number, tempo: number, moveis: Movel[], perto = 0) {
    const { render, cena, camera } = this;
    if (!this.nivel) { render.setRenderTarget(null); render.render(cena, camera); return; }
    quadroAtual++;
    render.setRenderTarget(this.cor);
    render.render(cena, camera);

    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.primeira) { this.vpAntes.copy(this.vp); this.primeira = false; }
    const desfaz = this.vp.clone().invert(), tudo = this.nivel > 1, borra = tudo && this.borrao;
    // Os primeiros quadros passam pelo caminho completo, para o primeiro golpe não engasgar preparando os shaders.
    let andou = borra && quadroAtual < 4;
    if (borra) for (const m of moveis) if (m.mexeu()) { andou = true; break; }

    if (borra && andou) {
      const fundo = cena.background, a = render.getClearAlpha();
      render.getClearColor(this.fundo);
      cena.background = null;
      cena.overrideMaterial = velocidade;
      velocidade.uniforms['vpAntes'].value.copy(this.vpAntes);
      render.shadowMap.autoUpdate = false;
      render.setClearColor(0, 0);
      camera.layers.set(CAMADA_MOVEL);
      render.setRenderTarget(this.vel);
      render.render(cena, camera);
      camera.layers.set(0);
      render.setClearColor(this.fundo, a);
      render.shadowMap.autoUpdate = true;
      cena.overrideMaterial = null;
      cena.background = fundo;
    }
    for (const m of moveis) m.lembra();

    if (tudo) {
      const u = (this.marcha.material as THREE.ShaderMaterial).uniforms;
      u['prof'].value = this.cor.depthTexture;
      u['desfaz'].value.copy(desfaz);
      u['olho'].value.copy(camera.position);
      u['tempo'].value = tempo;
      u['forca'].value = 0.35 + 0.6 * perto;
      render.setRenderTarget(this.ar);
      this.marcha.render(render);
    }
    const j = (this.junta.material as THREE.ShaderMaterial).uniforms;
    j['cor'].value = this.cor.texture; j['vel'].value = this.vel.texture; j['ar'].value = this.ar.texture; j['prof'].value = this.cor.depthTexture;
    j['desfaz'].value.copy(desfaz); j['vpAntes'].value.copy(this.vpAntes); j['px'].value.set(1 / this.cor.width, 1 / this.cor.height);
    j['obturador'].value = borra ? 0.62 * Math.min(1, 1 / 60 / Math.max(dt, 0.001)) : 0;
    j['temAr'].value = +tudo; j['temVel'].value = +andou;
    render.setRenderTarget(this.misturada);
    this.junta.render(render);
    this.vpAntes.copy(this.vp);

    this.bloom.render(render, this.ar, this.misturada, dt, false);
    const r = (this.revela.material as THREE.ShaderMaterial).uniforms;
    r['cor'].value = this.misturada.texture;
    r['tempo'].value = tempo;
    r['px'].value.set(1 / this.cor.width, 1 / this.cor.height);
    render.setRenderTarget(null);
    this.revela.render(render);
  }

  private solta() {
    if (!this.cor) return;
    this.cor.depthTexture?.dispose();
    for (const t of [this.cor, this.misturada, this.vel, this.ar]) t.dispose();
  }

  destroi() { this.solta(); this.bloom.dispose(); for (const q of [this.marcha, this.junta, this.revela]) { (q.material as THREE.Material).dispose(); q.dispose(); } }
}
