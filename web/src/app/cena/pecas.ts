import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { aceitaSangue, novaPintura, Pintura } from './sangue';

export type Tipo = 'peao' | 'cavalo' | 'bispo' | 'torre' | 'dama' | 'rei';
export type Lado = 'brancas' | 'pretas';

/** Uma peça no tabuleiro. Toda peça olha para -z quando `raiz.rotation.y` é zero. */
export interface PecaViva {
  tipo: Tipo;
  lado: Lado;
  casa: string;
  raiz: THREE.Group;
  /** Tudo o que balança junto com o corpo. */
  corpo: THREE.Group;
  direita?: THREE.Object3D;
  esquerda?: THREE.Object3D;
  pernas?: THREE.Object3D;
  orbe?: THREE.Mesh;
  olhos: THREE.Object3D[];
  pintura: Pintura;
  materiais: THREE.MeshStandardMaterial[];
  altura: number;
  frente: number;
  morrendo: boolean;
  piscar: number;
}

const cache = new Map<string, THREE.BufferGeometry>();
const guarda = (nome: string, cria: () => THREE.BufferGeometry) => {
  let g = cache.get(nome);
  if (!g) cache.set(nome, (g = cria()));
  return g;
};

const torno = (pontos: [number, number][], lados = 28) =>
  new THREE.LatheGeometry(pontos.map(([x, y]) => new THREE.Vector2(x, y)), lados);
const em = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const junta = (...gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map(g => {
  const s = g.index ? g.toNonIndexed() : g;
  s.deleteAttribute('uv');
  return s;
}))!;

const BASE: [number, number][] = [[0, 0], [0.36, 0], [0.375, 0.03], [0.37, 0.09], [0.32, 0.12], [0.33, 0.16], [0.27, 0.2]];
const anel = (r: number, y: number, t = 0.022) => em(new THREE.TorusGeometry(r, t, 8, 28), 0, y, 0, Math.PI / 2);

const corpos: Record<Tipo, () => THREE.BufferGeometry> = {
  peao: () => junta(torno([...BASE, [0.2, 0.28], [0.14, 0.42], [0.125, 0.52], [0.2, 0.55], [0.205, 0.585], [0.12, 0.61], [0, 0.62]]),
    em(new THREE.SphereGeometry(0.21, 24, 18), 0, 0.76, 0)),
  torre: () => junta(torno([...BASE, [0.25, 0.28], [0.225, 0.6], [0.235, 0.78], [0.31, 0.84], [0.315, 1.0], [0.235, 1.0], [0.235, 0.93], [0, 0.93]]),
    ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.52; return em(new RoundedBoxGeometry(0.155, 0.14, 0.09, 2, 0.015), Math.sin(a) * 0.272, 1.06, Math.cos(a) * 0.272, 0, a); })),
  bispo: () => junta(torno([...BASE, [0.2, 0.3], [0.13, 0.55], [0.115, 0.74], [0.205, 0.78], [0.205, 0.815], [0.12, 0.84], [0.17, 0.92], [0.195, 1.02], [0.165, 1.15], [0.09, 1.27], [0.035, 1.34], [0, 1.35]]),
    em(new THREE.SphereGeometry(0.048, 14, 10), 0, 1.385, 0)),
  dama: () => junta(torno([...BASE, [0.215, 0.32], [0.13, 0.62], [0.115, 0.86], [0.2, 0.9], [0.205, 0.94], [0.12, 0.97], [0.155, 1.06], [0.165, 1.18], [0.225, 1.33], [0.2, 1.335], [0.13, 1.25], [0, 1.25]])),
  rei: () => junta(torno([...BASE, [0.24, 0.32], [0.165, 0.62], [0.15, 0.88], [0.235, 0.92], [0.24, 0.965], [0.15, 1.0], [0.19, 1.1], [0.195, 1.22], [0.24, 1.38], [0.2, 1.42], [0, 1.45]])),
  // O cavalo tem corpo inteiro: sem patas de verdade, não existe coice.
  cavalo: () => junta(
    em(new THREE.CapsuleGeometry(0.165, 0.26, 8, 18), 0, 0.62, 0.02, Math.PI / 2),
    em(new THREE.CapsuleGeometry(0.105, 0.3, 6, 16), 0, 0.86, -0.22, -0.55),
    em(new RoundedBoxGeometry(0.17, 0.19, 0.36, 4, 0.07), 0, 1.06, -0.4, 0.42),
    em(new THREE.ConeGeometry(0.04, 0.13, 8), 0.055, 1.24, -0.27, -0.1), em(new THREE.ConeGeometry(0.04, 0.13, 8), -0.055, 1.24, -0.27, -0.1),
    ...[-1, 1].map(s => em(new THREE.CapsuleGeometry(0.048, 0.32, 4, 10), 0.1 * s, 0.37, -0.15)))
};

const detalhes: Record<Tipo, () => THREE.BufferGeometry> = {
  peao: () => junta(anel(0.335, 0.12), anel(0.17, 0.555, 0.018)),
  torre: () => junta(anel(0.335, 0.12), anel(0.275, 0.82), em(new RoundedBoxGeometry(0.15, 0.2, 0.05, 2, 0.02), 0, 0.33, -0.235)),
  bispo: () => junta(anel(0.335, 0.12), anel(0.19, 0.8), anel(0.196, 1.02, 0.014)),
  dama: () => junta(anel(0.335, 0.12), anel(0.19, 0.92), anel(0.212, 1.33, 0.02),
    ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return junta(em(new THREE.ConeGeometry(0.04, 0.13, 8), Math.sin(a) * 0.205, 1.39, Math.cos(a) * 0.205), em(new THREE.SphereGeometry(0.026, 10, 8), Math.sin(a) * 0.205, 1.465, Math.cos(a) * 0.205)); })),
  rei: () => junta(anel(0.335, 0.12), anel(0.22, 0.945, 0.026), anel(0.225, 1.37, 0.028),
    em(new RoundedBoxGeometry(0.055, 0.25, 0.05, 2, 0.012), 0, 1.57, 0), em(new RoundedBoxGeometry(0.17, 0.055, 0.05, 2, 0.012), 0, 1.6, 0)),
  cavalo: () => junta(torno([[0, 0], [0.36, 0], [0.375, 0.03], [0.36, 0.09], [0.3, 0.12], [0, 0.125]]),
    ...Array.from({ length: 6 }, (_, i) => em(new RoundedBoxGeometry(0.05, 0.11, 0.09, 2, 0.02), 0, 1.2 - i * 0.075, -0.24 + i * 0.05, -0.5)),
    ...[-1, 1].map(s => em(new THREE.CylinderGeometry(0.055, 0.062, 0.07, 10), 0.1 * s, 0.16, -0.15)))
};

const lamina = (c: number, l: number) => junta(
  em(new THREE.ConeGeometry(l, c, 4), 0, c / 2 + 0.1, 0, 0, Math.PI / 4).scale(1, 1, 0.28),
  em(new RoundedBoxGeometry(l * 4.2, 0.035, 0.05, 2, 0.01), 0, 0.09, 0),
  em(new THREE.CylinderGeometry(0.018, 0.018, 0.15, 8), 0, 0, 0));

const olho = guarda('olho', () => new THREE.SphereGeometry(0.043, 14, 10));
const pupila = guarda('pupila', () => new THREE.SphereGeometry(0.022, 10, 8));
const branco = new THREE.MeshStandardMaterial({ color: '#fff7e8', roughness: 0.3, emissive: '#fff1d0', emissiveIntensity: 0.25 });
const preto = new THREE.MeshStandardMaterial({ color: '#0b0a0c', roughness: 0.15 });
const ALTURA_OLHOS: Record<Tipo, [number, number, number]> = {
  peao: [0.78, 0.195, 0.075], torre: [0.68, 0.225, 0.085], bispo: [0.97, 0.18, 0.065], dama: [1.1, 0.145, 0.06], rei: [1.14, 0.175, 0.07], cavalo: [1.13, 0.43, 0.085],
};
const ALTURA: Record<Tipo, number> = { peao: 0.97, torre: 1.13, bispo: 1.43, dama: 1.49, rei: 1.7, cavalo: 1.3 };

export function criaPeca(tipo: Tipo, lado: Lado, casa: string, cor: string): PecaViva {
  const pintura = novaPintura();
  const principal = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.38, metalness: 0.12 });
  const metal = new THREE.MeshStandardMaterial({ color: lado === 'brancas' ? '#e2b04a' : '#9aa3b2', roughness: 0.28, metalness: 0.9 });
  const aco = new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.16, metalness: 0.95 });
  const materiais = [principal, metal, aco];
  for (const m of materiais) aceitaSangue(m, pintura);

  const malha = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const x = new THREE.Mesh(g, m);
    x.castShadow = true;
    x.receiveShadow = true;
    return x;
  };
  const raiz = new THREE.Group(), corpo = new THREE.Group();
  raiz.add(corpo);
  corpo.add(malha(guarda('c-' + tipo, corpos[tipo]), principal), malha(guarda('d-' + tipo, detalhes[tipo]), metal));

  const olhos: THREE.Object3D[] = [];
  const [ay, az, ax] = ALTURA_OLHOS[tipo];
  for (const s of [-1, 1]) {
    const o = new THREE.Group();
    o.position.set(ax * s, ay, -az);
    if (tipo === 'cavalo') o.rotation.y = -s * 0.9;
    const p = new THREE.Mesh(pupila, preto);
    p.position.z = -0.029;
    o.add(new THREE.Mesh(olho, branco), p);
    corpo.add(o);
    olhos.push(o);
  }

  const peca: PecaViva = { tipo, lado, casa, raiz, corpo, olhos, pintura, materiais, altura: ALTURA[tipo], frente: lado === 'brancas' ? 0 : Math.PI, morrendo: false, piscar: 1 + Math.random() * 6 };
  const mao = (r: number, m: THREE.Material) => malha(guarda('mao' + r, () => new THREE.SphereGeometry(r, 18, 14)), m);
  const segura = (x: number, y: number, z: number, ...o: THREE.Object3D[]) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(...o);
    corpo.add(g);
    return g;
  };

  switch (tipo) {
    case 'peao': {
      const luva = () => { const g = mao(0.1, metal); g.scale.set(1, 0.95, 1.15); return g; };
      peca.direita = segura(0.27, 0.5, -0.14, luva());
      peca.esquerda = segura(-0.27, 0.5, -0.14, luva());
      break;
    }
    case 'bispo':
      peca.direita = segura(0.3, 0.62, -0.1, mao(0.062, principal), malha(guarda('espada', () => lamina(0.62, 0.05)), aco));
      peca.esquerda = segura(-0.27, 0.62, -0.08, mao(0.062, principal));
      break;
    case 'dama': {
      const orbe = new THREE.Mesh(guarda('orbe', () => new THREE.IcosahedronGeometry(0.075, 2)), new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: 1.6, roughness: 0.2 }));
      orbe.position.y = 0.62;
      const cajado = malha(guarda('cajado', () => junta(em(new THREE.CylinderGeometry(0.017, 0.022, 0.95, 10), 0, 0.08, 0), em(new THREE.TorusGeometry(0.085, 0.014, 8, 20, 4.4), 0, 0.62, 0, 0, 0, -0.62))), metal);
      peca.direita = segura(0.3, 0.68, -0.1, mao(0.055, principal), cajado, orbe);
      peca.esquerda = segura(-0.27, 0.68, -0.1, mao(0.055, principal));
      peca.orbe = orbe;
      break;
    }
    case 'rei':
      peca.direita = segura(0.33, 0.66, -0.1, mao(0.075, principal), malha(guarda('espadao', () => lamina(0.85, 0.075)), aco));
      peca.esquerda = segura(-0.31, 0.66, -0.12, mao(0.075, principal));
      break;
    case 'cavalo': {
      const pernas = new THREE.Group();
      pernas.position.set(0, 0.6, 0.17);
      pernas.add(malha(guarda('pernas', () => junta(...[-1, 1].map(s => em(new THREE.CapsuleGeometry(0.052, 0.32, 4, 10), 0.1 * s, -0.23, 0)))), principal),
        malha(guarda('cascos', () => junta(...[-1, 1].map(s => em(new THREE.CylinderGeometry(0.058, 0.066, 0.08, 10), 0.1 * s, -0.44, 0)))), metal));
      corpo.add(pernas);
      peca.pernas = pernas;
      const rabo = malha(guarda('rabo', () => em(new THREE.CapsuleGeometry(0.035, 0.26, 4, 8), 0, -0.1, 0.06, -0.5)), metal);
      rabo.position.set(0, 0.72, 0.29);
      corpo.add(rabo);
      peca.esquerda = rabo;
      break;
    }
    case 'torre': break;
  }
  raiz.rotation.y = peca.frente;
  return peca;
}

export function descarta(p: PecaViva) {
  p.raiz.removeFromParent();
  for (const m of p.materiais) m.dispose();
}
