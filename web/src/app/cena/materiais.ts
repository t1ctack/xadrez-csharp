import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RUIDO } from './ruido';

/**
 * As texturas do cenário são calculadas uma vez, na placa de vídeo, a partir de ruído: cor, normal map e
 * roughness/metalness. Assim o jogo não baixa nenhuma imagem de textura, e cada casa sai diferente da outra.
 */
const SUPERFICIES = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D letras;
  uniform float passo;
  uniform int saida;
  ${RUIDO}
  struct Sup { vec3 cor; float h; float asp; float met; };

  Sup madeira(vec2 q, float s, vec3 escura, vec3 clara) {
    float onda = fbm(vec3(q * vec2(.7, 1.7), s));
    float aneis = .5 + .5 * sin((q.y * 5. + onda * 8. + s * 5.) * 2.2);
    float fibra = fbm(vec3(q.x * 2.4, q.y * 46., s + 3.));
    float poro = smoothstep(.62, .9, ruido(vec3(q.x * 4., q.y * 70., s + 9.)));
    return Sup(mix(escura, clara, clamp(aneis * .42 + fibra * .8 - .12, 0., 1.)) * (1. - .35 * poro), fibra * .22 + aneis * .1 - poro * .16, .34 + .2 * fibra + .2 * poro, 0.);
  }
  Sup marmore(vec2 q, float s) {
    vec3 p = vec3(q * 1.5, s);
    float torce = fbm(p), nuvem = fbm(p * 3. + 5.);
    float veia = smoothstep(.055, 0., abs(fbm(p * 1.5 + torce * 2.4) - .47)) * smoothstep(.25, .6, nuvem);
    vec3 cor = mix(vec3(.66, .56, .42), vec3(.85, .77, .63), clamp(nuvem * 1.25, 0., 1.));
    return Sup(mix(cor, vec3(.5, .35, .2), veia * .6), nuvem * .12 - veia * .3, .25 + .16 * nuvem + .12 * veia, 0.);
  }
  Sup tabuleiro(vec2 uv) {
    vec2 p = uv * 9.;
    float fora = max(abs(p.x - 4.5), abs(p.y - 4.5)) - 4.;
    if (fora < 0.) {
      vec2 casa = floor(p - .5), f = fract(p - .5);
      float s = casa.x * 7.3 + casa.y * 13.7;
      Sup r;
      if (mod(casa.x + casa.y, 2.) > .5) r = marmore(f, s); else r = madeira(f, s, vec3(.13, .065, .04), vec3(.44, .27, .17));
      vec2 b = min(f, 1. - f);
      float junta = smoothstep(0., .024, min(b.x, b.y));
      r.h -= (1. - junta) * 1.7; r.cor *= mix(.3, 1., junta); r.asp = mix(.95, r.asp, junta);
      return r;
    }
    Sup r = madeira(p * .7, 77., vec3(.055, .034, .025), vec3(.17, .1, .065));
    // Letras e um filete de latão, embutidos na madeira.
    float latao = max(smoothstep(.007, 0., abs(fora - .055) - .012), texture2D(letras, uv).r);
    r.cor = mix(r.cor, vec3(.89, .68, .36), latao); r.met = latao; r.asp = mix(r.asp, .27 + .14 * ruido(vec3(p * 40., 1.)), latao); r.h += latao * .7;
    return r;
  }
  Sup mesa(vec2 uv) {
    vec2 p = uv * 6.;
    float tabua = floor(p.y / 1.5), g = fract(p.y / 1.5);
    Sup r = madeira(p * vec2(.5, .8) + tabua * 3.7, 31. + tabua * 5., vec3(.1, .055, .036), vec3(.29, .175, .11));
    float junta = smoothstep(0., .012, min(g, 1. - g));
    r.h -= (1. - junta) * 1.6; r.cor *= mix(.3, 1., junta); r.asp += .12;
    return r;
  }
`;

const saida = (qual: string, unidades: number) => /* glsl */ `
  void main() {
    Sup s = ${qual}(vUv);
    if (saida == 0) gl_FragColor = vec4(s.cor, 1.);
    else if (saida == 1) {
      float x = ${qual}(vUv + vec2(passo, 0.)).h - s.h, y = ${qual}(vUv + vec2(0., passo)).h - s.h;
      gl_FragColor = vec4(normalize(vec3(-vec2(x, y) * .0075 / (passo * ${unidades.toFixed(1)}), 1.)) * .5 + .5, 1.);
    } else gl_FragColor = vec4(1., clamp(s.asp, .05, 1.), s.met, 1.);
  }`;

export function assa(render: THREE.WebGLRenderer, qual: 'tabuleiro' | 'mesa', lado: number, letras: THREE.Texture | null = null) {
  const m = new THREE.ShaderMaterial({
    uniforms: { letras: { value: letras }, passo: { value: 1 / lado }, saida: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: SUPERFICIES + saida(qual, qual === 'mesa' ? 6 : 9),
    depthTest: false, depthWrite: false,
  });
  const quadro = new FullScreenQuad(m);
  const [cor, normal, aspereza] = [0, 1, 2].map(i => {
    const alvo = new THREE.WebGLRenderTarget(lado, lado, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 8 });
    alvo.texture.wrapS = alvo.texture.wrapT = THREE.MirroredRepeatWrapping;
    m.uniforms['saida'].value = i;
    render.setRenderTarget(alvo);
    quadro.render(render);
    return alvo.texture;
  });
  render.setRenderTarget(null);
  quadro.dispose();
  m.dispose();

  const pronto = new THREE.MeshStandardMaterial({ map: cor, normalMap: normal, roughnessMap: aspereza, metalnessMap: aspereza, roughness: 1, metalness: 1 });
  pronto.onBeforeCompile = s => {
    // A cor foi guardada em sRGB, para não perder os tons escuros. De perto, um grão fino completa o que a textura não tem.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + RUIDO)
      .replace('#include <map_fragment>', `diffuseColor.rgb *= pow(texture2D(map, vMapUv).rgb, vec3(2.2)) * (.93 + .14 * ruido(vec3(vMapUv * ${lado.toFixed(1)} * .8, 3.)));`);
  };
  pronto.customProgramCacheKey = () => 'assado' + lado;
  return pronto;
}
