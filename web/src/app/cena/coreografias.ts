import * as THREE from 'three';
import type { Som } from '../jogo/som';
import type { Efeitos } from './efeitos';
import type { PecaViva, Tipo } from './pecas';
import { aceitaSangue, novaPintura } from './sangue';
import type { Sangue } from './sangue';
import { arco, entra, linear, mistura, passa, sai, suave, Tempo } from './tempo';

/** O que uma coreografia pode usar. */
export interface Palco {
  cena: THREE.Scene;
  tempo: Tempo;
  som: Som;
  fx: Efeitos;
  sangue: Sangue;
  cor(p: PecaViva): string;
  /** Tira a vítima do tabuleiro. */
  some(p: PecaViva): void;
  vizinhas(onde: THREE.Vector3, raio: number, menos: PecaViva[]): PecaViva[];
}

type Ataque = (p: Palco, a: PecaViva, v: PecaViva) => Promise<void>;

const POEIRA = '#8d7a66';
/** Uma névoa vermelha que fica no ar depois do golpe. */
const nevoa = (p: Palco, onde: THREE.Vector3, n: number, tam: number) => { if (p.sangue.ligado) p.fx.fumaca.solta(onde, '#7a0810', n, { abre: 1.3, sobe: 0.7, tam, vida: 0.8, forca: 0.5, espalha: 0.12 }); };

const alto = (p: PecaViva, k = 0.6) => p.raiz.position.clone().add(new THREE.Vector3(0, p.altura * k, 0));
const rumo = (de: THREE.Vector3, ate: THREE.Vector3) => ate.clone().sub(de).setY(0).normalize();
const giroPara = (d: THREE.Vector3) => Math.atan2(-d.x, -d.z);

export async function vira(p: Palco, peca: PecaViva, giro: number, dur = 0.22) {
  const de = peca.raiz.rotation.y;
  const d = Math.atan2(Math.sin(giro - de), Math.cos(giro - de));
  if (Math.abs(d) < 0.02) return;
  await p.tempo.anima(dur, k => (peca.raiz.rotation.y = de + d * k));
}

/** Chega perto da vítima, encarando. Devolve a direção do golpe. */
async function encara(p: Palco, a: PecaViva, v: PecaViva, distancia: number, dur = 0.45) {
  const d = rumo(a.raiz.position, v.raiz.position), de = a.raiz.position.clone(), alvo = v.raiz.position.clone().addScaledVector(d, -distancia).setY(0);
  const salta = a.tipo === 'cavalo' ? 0.9 : 0.16;
  void vira(p, a, giroPara(d)).catch(() => {});
  void vira(p, v, giroPara(d.clone().negate()), 0.3).catch(() => {});
  await p.tempo.anima(dur, k => {
    a.raiz.position.lerpVectors(de, alvo, k);
    a.raiz.position.y = arco(k) * salta;
  });
  return d;
}

/** A vítima percebe o que vai acontecer. */
function treme(p: Palco, v: PecaViva, dur: number) {
  const x = v.corpo.position.x;
  return p.tempo.anima(dur, () => (v.corpo.position.x = x + (Math.random() - 0.5) * 0.035), linear).then(() => { v.corpo.position.x = x; });
}

function sacode(p: Palco, onde: THREE.Vector3, menos: PecaViva[], forca = 0.16) {
  for (const v of p.vizinhas(onde, 1.9, menos))
    void p.tempo.anima(0.3 + Math.random() * 0.15, k => (v.corpo.position.y = arco(k) * forca), linear).then(() => { v.corpo.position.y = 0; }, () => { v.corpo.position.y = 0; });
}

const naMao = (p: Palco, m: THREE.Object3D | undefined, dur: number, pos: [number, number, number], giro: [number, number, number], curva = suave) => {
  if (!m) return Promise.resolve();
  const p0 = m.position.clone(), r0 = m.rotation.clone(), p1 = new THREE.Vector3(...pos);
  return p.tempo.anima(dur, k => {
    m.position.lerpVectors(p0, p1, k);
    m.rotation.set(mistura(r0.x, giro[0], k), mistura(r0.y, giro[1], k), mistura(r0.z, giro[2], k));
  }, curva);
};

/** Guarda a pose para voltar a ela no fim do golpe. */
function pose(m?: THREE.Object3D) {
  const p = m?.position.clone(), r = m?.rotation.clone();
  return (palco: Palco, dur = 0.3) => (m && p && r ? naMao(palco, m, dur, [p.x, p.y, p.z], [r.x, r.y, r.z]) : Promise.resolve());
}

// ------------------------------------------------------------------ peão: um soco

const peao: Ataque = async (p, a, v) => {
  const d = await encara(p, a, v, 0.66), volta = pose(a.direita);
  await Promise.all([
    naMao(p, a.direita, 0.26, [0.34, 0.5, 0.24], [0, 0, 0]),
    p.tempo.anima(0.26, k => { a.corpo.rotation.x = 0.22 * k; a.corpo.rotation.y = -0.5 * k; }),
  ]);
  p.som.assobio(0.1);
  await Promise.all([
    naMao(p, a.direita, 0.075, [0.03, 0.72, -0.56], [0, 0, 0], entra),
    p.tempo.anima(0.075, k => { a.corpo.rotation.x = mistura(0.22, -0.24, k); a.corpo.rotation.y = mistura(-0.5, 0.35, k); }, entra),
  ]);
  const onde = alto(v, 0.72);
  p.som.soco();
  p.fx.tremor = 0.28;
  p.fx.onda(v.raiz.position, '#ffffff', 0.9, 0.3);
  p.fx.brilha(onde, '#ffe2a0', 22, 3.6, { vida: 0.35 });
  p.fx.fumaca.solta(v.raiz.position, POEIRA, 7, { tam: 0.22, forca: 0.3 });
  v.morrendo = true;
  p.tempo.lento = 0.25;
  await p.tempo.anima(0.03, k => { v.corpo.scale.set(1 + 0.2 * k, 1 - 0.16 * k, 1 + 0.2 * k); });
  p.tempo.lento = 1;
  // Cai duro para trás, quica e some.
  const de = v.raiz.position.clone();
  const cai = p.tempo.anima(0.55, k => {
    v.corpo.scale.setScalar(1);
    v.raiz.position.copy(de).addScaledVector(d, 0.42 * k);
    v.raiz.position.y = arco(Math.min(1, k * 1.15)) * 0.3 + 0.12 * k;
    v.corpo.rotation.x = 1.52 * k;
  }, linear).then(() => { p.som.madeira(0.9); p.fx.tremor = 0.1; p.fx.fumaca.solta(v.raiz.position.clone().setY(0.05), POEIRA, 6, { tam: 0.24, forca: 0.28 }); });
  await Promise.all([cai, volta(p, 0.3), p.tempo.anima(0.35, k => { a.corpo.rotation.x = -0.24 * (1 - k); a.corpo.rotation.y = 0.35 * (1 - k); })]);
  await p.tempo.anima(0.3, k => { v.raiz.scale.setScalar(1 - k); }, entra);
  p.fx.brilha(v.raiz.position, p.cor(v), 14, 1, { vida: 0.5, sobe: 0.8 });
  p.some(v);
};

// ------------------------------------------------------------------ torre: esmaga

const torre: Ataque = async (p, a, v) => {
  const de = a.raiz.position.clone(), alvo = v.raiz.position.clone(), topo = alvo.clone().setY(3.3);
  await p.tempo.anima(0.2, k => a.corpo.scale.set(1 + 0.14 * k, 1 - 0.2 * k, 1 + 0.14 * k));
  p.som.salto();
  void p.tempo.anima(0.12, k => a.corpo.scale.set(mistura(1.14, 0.94, k), mistura(0.8, 1.12, k), mistura(1.14, 0.94, k))).catch(() => {});
  await p.tempo.anima(0.6, k => { a.raiz.position.lerpVectors(de, topo, k); a.raiz.position.y = mistura(0, 3.3, Math.sin(k * Math.PI / 2)); });
  // A vítima olha para cima.
  await Promise.all([treme(p, v, 0.42), p.tempo.anima(0.25, k => (v.corpo.rotation.x = 0.22 * k)), p.tempo.anima(0.42, k => { a.raiz.position.y = 3.3 + 0.12 * Math.sin(k * 9); a.corpo.scale.setScalar(1); }, linear)]);
  p.som.assobio(0.16);
  await p.tempo.anima(0.15, k => (a.raiz.position.y = mistura(3.3, v.altura * 0.92, k)), entra);
  v.morrendo = true;
  p.som.esmagar();
  p.fx.tremor = 1;
  const chao = alvo.clone().setY(0.12);
  p.sangue.poca(alvo.x, alvo.z, 0.62);
  p.sangue.espirra(chao, 230, 2.9, { sobe: 0.75, abre: 1.25 });
  p.fx.quebra(chao, p.cor(v), 34, 2.4, 0.5);
  p.fx.onda(alvo, '#ff5a4a', 2.4, 0.5);
  p.fx.clarao(alvo, '#ff4030', 24, 0.35);
  p.fx.fumaca.solta(alvo, POEIRA, 18, { abre: 3.6, tam: 0.42, vida: 1.2, forca: 0.5, espalha: 0.35 });
  nevoa(p, chao, 9, 0.4);
  sacode(p, alvo, [a, v], 0.24);
  await p.tempo.anima(0.055, k => { a.raiz.position.y = v.altura * 0.92 * (1 - k) + 0.05; v.raiz.scale.set(1 + 0.75 * k, 1 - 0.95 * k, 1 + 0.75 * k); }, linear);
  await p.tempo.anima(0.22, k => a.corpo.scale.set(1 + 0.16 * arco(k), 1 - 0.16 * arco(k), 1 + 0.16 * arco(k)));
  // Esfrega, para ter certeza.
  await p.tempo.anima(0.5, k => (a.raiz.rotation.y = a.frente + Math.sin(k * Math.PI * 3) * 0.3), linear);
  p.som.jorro(0.3);
  p.some(v);
  await p.tempo.anima(0.12, k => (a.raiz.position.y = 0.05 * (1 - k)));
};

// ------------------------------------------------------------------ bispo: corta ao meio

/** Divide a peça em duas metades de verdade, cada uma com seu plano de corte. */
function divide(p: Palco, v: PecaViva, altura: number, normalLocal: THREE.Vector3) {
  v.raiz.updateMatrixWorld(true);
  return [1, -1].map(lado => {
    const g = v.raiz.clone(true), plano = new THREE.Plane(), n = normalLocal.clone().multiplyScalar(lado), centro = new THREE.Vector3(0, altura, 0);
    const novos = new Map<THREE.Material, THREE.Material>(), pintura = novaPintura();
    pintura.manchas.value.forEach((m, i) => m.copy(v.pintura.manchas.value[i]));
    g.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      let c = novos.get(m) as THREE.MeshStandardMaterial | undefined;
      if (!c) {
        c = m.clone();
        if (v.materiais.includes(m)) aceitaSangue(c, pintura, m.userData['grao']);
        c.side = THREE.DoubleSide;
        c.clippingPlanes = [plano];
        c.clipShadows = true;
        novos.set(m, c);
      }
      o.material = c;
    });
    p.cena.add(g);
    const atualiza = () => {
      g.updateMatrixWorld(true);
      pintura.inversa.value.copy(g.matrixWorld).invert();
      plano.setFromNormalAndCoplanarPoint(n.clone().transformDirection(g.matrixWorld), centro.clone().applyMatrix4(g.matrixWorld));
    };
    atualiza();
    return { g, atualiza, solta: () => { g.removeFromParent(); novos.forEach(m => m.dispose()); } };
  });
}

async function talha(p: Palco, v: PecaViva, d: THREE.Vector3, jorra: number) {
  const altura = v.altura * 0.52, normal = new THREE.Vector3(0.42, 1, 0).normalize();
  const [cima, baixo] = divide(p, v, altura, normal);
  v.morrendo = true;
  v.raiz.visible = false;
  const corte = v.raiz.position.clone().setY(altura), base = v.raiz.position.clone();
  const lado = new THREE.Vector3(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.raiz.rotation.y);
  const giro = cima.g.quaternion.clone(), eixo = new THREE.Vector3(0, 0, 1).applyQuaternion(giro);
  p.som.jorro(jorra);
  let proxima = 0;
  try {
    await p.tempo.anima(jorra, k => {
      // A metade de cima escorrega pelo corte e tomba.
      const q = Math.min(1, k * 1.5), queda = q * q;
      cima.g.position.copy(base).addScaledVector(lado, 0.16 * q + 0.52 * queda).setY(-altura * 0.97 * queda);
      cima.g.quaternion.copy(giro).premultiply(new THREE.Quaternion().setFromAxisAngle(eixo, 1.75 * queda));
      cima.g.position.y += Math.sin(queda * Math.PI) * 0.12 + 0.2 * queda;
      cima.atualiza();
      if (k >= proxima && k < 0.86) {
        proxima = k + 0.028;
        const pulso = 0.7 + 0.5 * Math.abs(Math.sin(k * 26));
        p.sangue.espirra(corte, 9, 2.7 * pulso * (1 - k * 0.55), { sobe: 1.5, abre: 0.42, lado: d.clone().multiplyScalar(0.25) });
        if (k > 0.45) p.sangue.espirra(cima.g.position.clone().setY(0.15), 2, 1, { abre: 1.2, sobe: 0.4 });
      }
    }, linear);
    p.sangue.poca(base.x + lado.x * 0.25, base.z + lado.z * 0.25, 0.46);
    p.som.madeira(0.6);
    await p.tempo.anima(0.4, k => {
      for (const m of [cima, baixo]) m.g.scale.setScalar(Math.max(0.001, 1 - k));
      cima.atualiza();
      baixo.atualiza();
    }, entra);
  } finally {
    cima.solta();
    baixo.solta();
  }
}

const bispo: Ataque = async (p, a, v) => {
  const d = await encara(p, a, v, 0.82), volta = pose(a.direita);
  p.som.desembainhar();
  await Promise.all([naMao(p, a.direita, 0.34, [0.46, 0.98, 0.12], [-0.4, 0, -1.2]), p.tempo.anima(0.34, k => (a.corpo.rotation.y = -0.75 * k)), treme(p, v, 0.34)]);
  await p.tempo.espera(0.12);
  p.som.cortar();
  p.fx.corte(a.raiz.position.clone().setY(v.altura * 0.52), giroPara(d), 0.38, 1.16);
  await Promise.all([naMao(p, a.direita, 0.085, [-0.42, 0.5, -0.34], [-1.5, 0.3, 1.5], linear), p.tempo.anima(0.085, k => (a.corpo.rotation.y = mistura(-0.75, 0.85, k)), linear)]);
  p.fx.brilha(alto(v, 0.52), '#ffffff', 12, 2.4, { vida: 0.25 });
  // Um instante de silêncio, como nos filmes de samurai.
  await p.tempo.espera(0.38);
  p.fx.tremor = 0.2;
  nevoa(p, alto(v, 0.52), 7, 0.26);
  await Promise.all([talha(p, v, d, 1.35), p.tempo.espera(0.3).then(() => Promise.all([volta(p, 0.45), p.tempo.anima(0.45, k => (a.corpo.rotation.y = 0.85 * (1 - k)))]))]);
  p.some(v);
};

// ------------------------------------------------------------------ cavalo: o coice

const cavalo: Ataque = async (p, a, v) => {
  const d = await encara(p, a, v, 0.8, 0.6);
  p.som.casco();
  p.som.relincho();
  await p.tempo.anima(0.3, k => (a.corpo.rotation.x = 0.35 * arco(k)));
  // Dá as costas para a vítima, junta as patas... e solta.
  await vira(p, a, giroPara(d.clone().negate()), 0.24);
  await p.tempo.anima(0.24, k => { a.corpo.rotation.x = -0.12 * k; if (a.pernas) a.pernas.rotation.x = 0.75 * k; });
  await p.tempo.anima(0.075, k => {
    a.corpo.rotation.x = mistura(-0.12, -0.62, k);
    a.corpo.position.y = 0.16 * k;
    if (a.pernas) a.pernas.rotation.x = mistura(0.75, -1.55, k);
  }, linear);
  v.morrendo = true;
  const onde = alto(v, 0.55);
  p.som.coice();
  p.fx.tremor = 0.6;
  p.fx.onda(v.raiz.position, '#fff3cf', 1.6, 0.35);
  p.fx.brilha(onde, '#ffe9b0', 26, 4.4, { vida: 0.4 });
  p.sangue.espirra(onde, 14, 2, { lado: d });
  p.fx.fumaca.solta(a.raiz.position, POEIRA, 12, { abre: 2, tam: 0.3, forca: 0.42 });
  p.tempo.lento = 0.18;
  await p.tempo.anima(0.03, () => {}, linear);
  p.tempo.lento = 1;
  p.som.voando();
  const de = v.raiz.position.clone(), giro = new THREE.Vector3(1.3, 0.3, 0.5).normalize(), q0 = v.raiz.quaternion.clone();
  let rastro = 0;
  const voo = p.tempo.anima(1.25, k => {
    if (k >= rastro && k < 0.7) { rastro = k + 0.035; p.fx.fumaca.solta(v.raiz.position, POEIRA, 1, { abre: 0.2, tam: 0.26, vida: 0.7, forca: 0.34 }); p.fx.brilha(v.raiz.position, p.cor(v), 2, 0.8, { vida: 0.5 }); }
    v.raiz.position.copy(de).addScaledVector(d, 15 * k);
    v.raiz.position.y = 7.2 * k - 3.4 * k * k;
    v.raiz.quaternion.copy(q0).premultiply(new THREE.Quaternion().setFromAxisAngle(giro, k * 21));
    v.raiz.scale.setScalar(1 - 0.75 * k * k);
  }, linear).then(() => {
    p.fx.brilha(v.raiz.position, '#ffffff', 26, 1.4, { vida: 0.6, raio: 0.05 });
    p.som.brilho();
    p.some(v);
  });
  await Promise.all([voo, p.tempo.anima(0.4, k => {
    a.corpo.rotation.x = -0.62 * (1 - k);
    a.corpo.position.y = 0.16 * (1 - k);
    if (a.pernas) a.pernas.rotation.x = -1.55 * (1 - k);
  }).then(() => p.som.casco())]);
};

// ------------------------------------------------------------------ dama: magia

async function explode(p: Palco, v: PecaViva, cor: string, forca = 1) {
  const onde = alto(v, 0.5), chao = v.raiz.position.clone().setY(0);
  v.morrendo = true;
  v.raiz.visible = false;
  p.som.explosao();
  p.fx.tremor = 0.95 * forca;
  p.fx.clarao(onde, cor, 60, 0.6);
  p.fx.onda(chao, cor, 3 * forca, 0.65);
  p.fx.quebra(onde, p.cor(v), 52, 2.9 * forca, 0.4);
  p.fx.brilha(onde, cor, 70, 5, { vida: 0.8 });
  p.fx.fumaca.solta(onde, new THREE.Color(cor).lerp(new THREE.Color('#ffffff'), 0.15).multiplyScalar(1.3), 12, { abre: 2.4, sobe: 1, tam: 0.42, vida: 1.1, forca: 0.55, espalha: 0.25 });
  p.fx.fumaca.solta(chao, POEIRA, 12, { abre: 3.8, tam: 0.38, vida: 1.1, forca: 0.4, espalha: 0.3 });
  nevoa(p, onde, 10, 0.4);
  p.sangue.espirra(onde, 260, 3 * forca, { sobe: 0.8 });
  p.sangue.poca(chao.x, chao.z, 0.58);
  sacode(p, chao, [v]);
}

const dama: Ataque = async (p, a, v) => {
  const cor = p.cor(a), d = rumo(a.raiz.position, v.raiz.position), volta = pose(a.direita);
  await Promise.all([vira(p, a, giroPara(d)), vira(p, v, giroPara(d.clone().negate()), 0.3)]);
  // Flutua e junta energia no cajado.
  p.som.magiaCarga(0.95);
  const ponta = () => (a.orbe ?? a.corpo).getWorldPosition(new THREE.Vector3());
  let proxima = 0;
  await Promise.all([
    naMao(p, a.direita, 0.4, [0.26, 0.98, -0.28], [-0.25, 0, 0]),
    treme(p, v, 0.95),
    p.tempo.anima(0.95, k => {
      a.corpo.position.y = 0.38 * sai(k) + 0.02 * Math.sin(k * 20);
      a.orbe?.scale.setScalar(1 + 1.7 * k);
      if (k >= proxima) { proxima = k + 0.05; p.fx.brilha(ponta(), cor, 6, 0, { ima: ponta(), raio: 0.75, vida: 0.5 }); }
    }, linear),
  ]);
  p.som.magiaTiro();
  await naMao(p, a.direita, 0.09, [0.12, 0.86, -0.5], [-1.15, 0, 0], entra);
  const alvo = alto(v, 0.55);
  p.fx.raio(ponta(), alvo, cor, 0.55, 0.075);
  p.fx.clarao(alvo, cor, 30, 0.5);
  // O feitiço levanta a vítima, incha e estoura.
  await p.tempo.anima(0.55, k => {
    v.raiz.position.y = 0.42 * sai(k);
    const s = 1 + 0.16 * k + 0.05 * Math.sin(k * 60) * k;
    v.corpo.scale.set(s, 1 + 0.06 * k, s);
    v.pintura.brilho.value.set(cor).multiplyScalar(k * k * 2.2);
    if (Math.random() < 0.4) p.fx.brilha(alto(v, Math.random()), cor, 2, 1.2, { vida: 0.35, raio: 0.25 });
  }, linear);
  await explode(p, v, cor);
  await Promise.all([p.tempo.espera(0.55), volta(p, 0.5), p.tempo.anima(0.5, k => { a.corpo.position.y = 0.38 * (1 - k); a.orbe?.scale.setScalar(mistura(2.7, 1, k)); })]);
  p.some(v);
};

// ------------------------------------------------------------------ rei: um pouco de todos

const rei: Ataque = async (p, a, v) => {
  const cor = p.cor(a), d = await encara(p, a, v, 0.8), esq = pose(a.esquerda), dir = pose(a.direita);
  const base = v.raiz.position.clone();
  // 1. O soco do peão, duas vezes.
  for (let i = 0; i < 2; i++) {
    await naMao(p, a.esquerda, 0.13, [-0.36, 0.7, 0.2], [0, 0, 0]);
    await naMao(p, a.esquerda, 0.065, [-0.04, 0.8, -0.62], [0, 0, 0], entra);
    p.som.soco();
    p.fx.tremor = 0.35;
    p.fx.brilha(alto(v, 0.7), '#ffe2a0', 12, 3, { vida: 0.3 });
    p.sangue.espirra(alto(v, 0.75), 16, 1.7, { lado: d });
    void p.tempo.anima(0.16, k => { v.corpo.rotation.x = 0.35 * arco(k); v.corpo.rotation.z = (i ? -0.25 : 0.25) * arco(k); }, linear).catch(() => {});
  }
  // 2. Os cortes do bispo.
  void esq(p, 0.2).catch(() => {});
  for (const s of [1, -1]) {
    await Promise.all([naMao(p, a.direita, 0.13, [0.46 * s, 0.98, 0.05], [-0.4, 0, -1.2 * s]), p.tempo.anima(0.13, k => (a.corpo.rotation.y = -0.6 * s * k))]);
    p.som.cortar();
    p.fx.corte(a.raiz.position.clone().setY(v.altura * (s > 0 ? 0.62 : 0.45)), giroPara(d), 0.4 * s, 1.12);
    await naMao(p, a.direita, 0.075, [-0.42 * s, 0.5, -0.4], [-1.5, 0, 1.4 * s], linear);
    p.sangue.espirra(alto(v, 0.58), 46, 2.1, { lado: d, sobe: 1.1 });
    nevoa(p, alto(v, 0.58), 4, 0.22);
    p.som.jorro(0.35);
    p.fx.tremor = 0.3;
  }
  a.corpo.rotation.y = 0;
  // 3. O pontapé do cavalo, só que para cima.
  await p.tempo.anima(0.12, k => (a.corpo.rotation.x = 0.35 * k));
  p.som.coice();
  p.fx.tremor = 0.5;
  v.morrendo = true;
  void p.tempo.anima(0.25, k => (a.corpo.rotation.x = 0.35 * (1 - k))).catch(() => {});
  const q0 = v.raiz.quaternion.clone(), eixo = new THREE.Vector3(1, 0.2, 0.4).normalize();
  const gira = (k: number) => v.raiz.quaternion.copy(q0).premultiply(new THREE.Quaternion().setFromAxisAngle(eixo, k));
  void naMao(p, a.direita, 0.3, [0.3, 1.35, -0.1], [0.1, 0, 0]).catch(() => {});
  await p.tempo.anima(0.5, k => { v.raiz.position.y = 2.7 * k; gira(6 * k); }, sai);
  // 4. A magia da dama, com a vítima ainda no ar.
  p.som.magiaTiro();
  const alvo = v.raiz.position.clone().add(new THREE.Vector3(0, 0.4, 0));
  p.fx.raio(alto(a, 1.15), alvo, cor, 0.5, 0.09);
  p.fx.clarao(alvo, cor, 50, 0.5);
  p.tempo.lento = 0.55;
  await p.tempo.anima(0.4, k => { v.raiz.position.y = 2.7 + 0.12 * k; gira(6 + 1.4 * k); v.pintura.brilho.value.set(cor).multiplyScalar(1.8 * k); p.fx.brilha(alvo, cor, 2, 1.6, { vida: 0.4, raio: 0.3 }); }, linear);
  p.tempo.lento = 1;
  // 5. E a pancada da torre, de cima para baixo.
  const deA = a.raiz.position.clone(), topo = base.clone().addScaledVector(d, -0.3).setY(3.5);
  p.som.salto();
  await p.tempo.anima(0.3, k => { a.raiz.position.lerpVectors(deA, topo, k); a.corpo.rotation.x = 0.4 * k; }, sai);
  await naMao(p, a.direita, 0.12, [0.1, 1.25, 0.35], [1.1, 0, 0]);
  p.som.assobio(0.14);
  await Promise.all([
    naMao(p, a.direita, 0.13, [0.05, 0.4, -0.6], [-1.7, 0, 0], entra),
    p.tempo.anima(0.13, k => { a.raiz.position.lerpVectors(topo, base.clone().addScaledVector(d, -0.45), k); a.corpo.rotation.x = mistura(0.4, -0.35, k); v.raiz.position.y = mistura(2.8, 0.05, k); }, entra),
  ]);
  p.som.esmagar();
  p.sangue.poca(base.x, base.z, 0.95);
  p.sangue.espirra(base.clone().setY(0.15), 180, 3.6, { sobe: 0.7, abre: 1.4 });
  await explode(p, v, cor, 1.25);
  p.some(v);
  await p.tempo.espera(0.35);
  await Promise.all([dir(p, 0.45), p.tempo.anima(0.4, k => (a.corpo.rotation.x = -0.35 * (1 - k)))]);
};

export const ATAQUES: Record<Tipo, Ataque> = { peao, torre, bispo, cavalo, dama, rei };

// ------------------------------------------------------------------ o que mais acontece

/** Andar também tem personalidade. */
export async function anda(p: Palco, a: PecaViva, ate: THREE.Vector3) {
  const de = a.raiz.position.clone().setY(0), d = de.distanceTo(ate);
  if (d < 0.01) { a.raiz.position.copy(ate); return; }
  const dur = Math.min(0.75, 0.26 + d * 0.075);
  if (a.tipo === 'cavalo') {
    await p.tempo.anima(dur + 0.1, k => { a.raiz.position.lerpVectors(de, ate, k); a.raiz.position.y = 1.15 * arco(k); a.corpo.rotation.x = 0.4 * Math.cos(k * Math.PI) * arco(k); });
    a.corpo.rotation.x = 0;
    p.som.casco();
    p.fx.fumaca.solta(ate, POEIRA, 8, { abre: 1.7, tam: 0.22, vida: 0.7, forca: 0.32, espalha: 0.3 });
    return;
  }
  if (a.tipo === 'torre') p.som.arrasta(dur);
  const pulos = a.tipo === 'peao' ? Math.max(1, Math.round(d)) : 1, alto_ = { peao: 0.24, torre: 0, bispo: 0.08, dama: 0.2, rei: 0.12 }[a.tipo];
  await p.tempo.anima(dur, k => {
    a.raiz.position.lerpVectors(de, ate, k);
    a.raiz.position.y = alto_ * Math.abs(Math.sin(k * Math.PI * pulos));
    a.corpo.rotation.x = (a.tipo === 'bispo' ? -0.2 : -0.09) * arco(k);
  });
  a.raiz.position.copy(ate);
  a.corpo.rotation.x = 0;
  p.som.pousa(a.tipo);
  p.fx.fumaca.solta(ate, POEIRA, a.tipo === 'torre' ? 8 : 5, { abre: 1.5, sobe: 0.1, tam: 0.17, vida: 0.6, forca: 0.24, espalha: 0.3 });
}

/** Roque: o rei dá dois passos e a torre salta por cima dele. */
export async function roque(p: Palco, rei_: PecaViva, torre_: PecaViva, reiAte: THREE.Vector3, torreAte: THREE.Vector3) {
  const de = torre_.raiz.position.clone();
  p.som.salto();
  await Promise.all([
    anda(p, rei_, reiAte),
    p.tempo.espera(0.12).then(() => p.tempo.anima(0.62, k => { torre_.raiz.position.lerpVectors(de, torreAte, k); torre_.raiz.position.y = 2.1 * arco(k); torre_.corpo.rotation.y = Math.PI * 2 * k; })),
  ]);
  torre_.corpo.rotation.y = 0;
  torre_.raiz.position.copy(torreAte);
  p.som.roque();
  p.fx.tremor = 0.3;
  p.fx.onda(torreAte, p.cor(torre_), 1.1, 0.4);
  p.fx.fumaca.solta(torreAte, POEIRA, 12, { abre: 2.4, tam: 0.3, forca: 0.42, espalha: 0.3 });
  await p.tempo.anima(0.2, k => torre_.corpo.scale.set(1 + 0.14 * arco(k), 1 - 0.16 * arco(k), 1 + 0.14 * arco(k)));
}

/** Promoção: o peão sobe em uma coluna de luz e volta outra peça. */
export async function promove(p: Palco, peao_: PecaViva, cria: () => PecaViva) {
  const cor = p.cor(peao_), onde = peao_.raiz.position.clone();
  p.som.promocao();
  const luz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 6, 32, 1, true), new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  luz.position.copy(onde).setY(3);
  p.cena.add(luz);
  try {
    let proxima = 0;
    await p.tempo.anima(1.1, k => {
      luz.material.opacity = 0.42 * Math.min(1, k * 3);
      peao_.raiz.position.y = 1.15 * sai(k);
      peao_.raiz.rotation.y = peao_.frente + k * k * 26;
      peao_.pintura.brilho.value.set(cor).multiplyScalar(k * k * 3);
      if (k >= proxima) { proxima = k + 0.05; const a = k * 24; p.fx.brilha(onde.clone().add(new THREE.Vector3(Math.cos(a) * 0.5, 0.1 + k * 1.3, Math.sin(a) * 0.5)), cor, 4, 0.5, { vida: 0.7, sobe: 0.7, raio: 0.04 }); }
    }, linear);
    p.fx.clarao(onde.clone().setY(1.2), cor, 80, 0.7);
    p.fx.onda(onde, cor, 2.6, 0.7);
    p.fx.brilha(onde.clone().setY(1.4), cor, 60, 3.4, { vida: 1 });
    p.fx.tremor = 0.5;
    p.some(peao_);
    const nova = cria();
    nova.raiz.position.copy(onde).setY(1.15);
    await p.tempo.anima(0.6, k => { nova.raiz.scale.setScalar(Math.max(0.01, k)); nova.raiz.rotation.y = nova.frente + (1 - Math.min(1, k)) * 5; luz.material.opacity = 0.42 * Math.max(0, 1 - k); }, passa);
    nova.raiz.scale.setScalar(1);
    nova.raiz.rotation.y = nova.frente;
    await p.tempo.anima(0.24, k => (nova.raiz.position.y = 1.15 * (1 - k)), entra);
    p.som.pousa(nova.tipo);
    p.fx.tremor = 0.35;
  } finally {
    luz.removeFromParent();
    luz.geometry.dispose();
    luz.material.dispose();
  }
}

/** Xeque: o rei sente. */
export async function xeque(p: Palco, r: PecaViva) {
  p.som.xeque();
  p.fx.onda(r.raiz.position, '#ff2d2d', 1.5, 0.6);
  await p.tempo.anima(0.5, k => {
    r.corpo.position.x = Math.sin(k * 40) * 0.04 * (1 - k);
    r.pintura.brilho.value.setRGB(0.9 * arco(k), 0.03 * arco(k), 0);
  }, linear);
  r.corpo.position.x = 0;
  r.pintura.brilho.value.setRGB(0, 0, 0);
}

/** Xeque-mate: um raio da cor de quem venceu, e o exército comemora. */
export async function mate(p: Palco, r: PecaViva, cor: string, vencedoras: PecaViva[]) {
  p.som.condenado();
  const onde = r.raiz.position.clone(), espada = r.direita;
  await p.tempo.anima(0.9, k => {
    r.corpo.position.x = (Math.random() - 0.5) * 0.05;
    r.pintura.brilho.value.setRGB(0.5 * k, 0, 0);
    if (espada) { espada.position.y = mistura(0.66, 0.08, Math.min(1, k * 2) ** 2); espada.rotation.x = -1.5 * Math.min(1, k * 2); }
    r.corpo.rotation.x = -0.28 * k;
  }, linear);
  p.som.trovao();
  p.tempo.lento = 0.35;
  for (let i = 0; i < 3; i++) p.fx.raio(onde.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 7, (Math.random() - 0.5) * 2)), onde.clone().setY(0.6), cor, 0.4, 0.14);
  await p.tempo.espera(0.07);
  await explode(p, r, cor, 1.35);
  p.sangue.poca(onde.x, onde.z, 1.05);
  p.sangue.espirra(onde.clone().setY(1), 200, 4, { sobe: 1.1 });
  await p.tempo.espera(0.28);
  p.tempo.lento = 1;
  p.some(r);
  await Promise.all(vencedoras.map((v, i) => p.tempo.espera((i % 5) * 0.07).then(() => p.tempo.anima(1.1, k => (v.corpo.position.y = 0.32 * Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k * 0.4)), linear)).then(() => { v.corpo.position.y = 0; })));
}

/** Empate: os dois reis balançam a cabeça. */
export async function empate(p: Palco, reis: PecaViva[]) {
  p.som.empate();
  await p.tempo.anima(1.2, k => reis.forEach(r => (r.corpo.rotation.y = Math.sin(k * Math.PI * 5) * 0.4 * (1 - k))), linear);
  reis.forEach(r => (r.corpo.rotation.y = 0));
}
