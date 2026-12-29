/** Ruído procedural em GLSL. É a base das texturas, do relevo das peças, da fumaça e da luz no ar. */
export const RUIDO = /* glsl */ `
  float acaso(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ruido(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(acaso(i), acaso(i + vec3(1,0,0)), f.x), mix(acaso(i + vec3(0,1,0)), acaso(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(acaso(i + vec3(0,0,1)), acaso(i + vec3(1,0,1)), f.x), mix(acaso(i + vec3(0,1,1)), acaso(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * ruido(p); p = p * 2.03 + 17.; a *= .5; } return s; }
`;

/** Um tremor suave entre -1 e 1. Sorteio puro a cada quadro parece chiado, não impacto. */
export const oscila = (t: number, semente: number) =>
  (Math.sin(t * 37 + semente * 12.9) + Math.sin(t * 61.7 + semente * 4.1) * 0.7 + Math.sin(t * 23.3 + semente * 7.7) * 0.9) / 2.6;
