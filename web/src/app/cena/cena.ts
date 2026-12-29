import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Acontecimento } from '../jogo/motor';
import type { Som } from '../jogo/som';
import { Casas } from './casas';
import { anda, ATAQUES, empate, mate, Palco, promove, roque, vira, xeque } from './coreografias';
import { Efeitos } from './efeitos';
import { poeira } from './fumaca';
import { assa } from './materiais';
import { criaPeca, descarta, Lado, PecaViva, Tipo } from './pecas';
import { LUMINARIA, Movel, Pos } from './pos';
import { oscila } from './ruido';
import { Sangue } from './sangue';
import { arco, entra, mistura, suave, Tempo } from './tempo';

const LETRAS: Record<string, Tipo> = { p: 'peao', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' };
export const posicaoDa = (casa: string) => new THREE.Vector3(casa.charCodeAt(0) - 97 - 3.5, 0, 3.5 - (casa.charCodeAt(1) - 49));
const casaEm = (x: number, z: number) => {
  const c = Math.floor(x + 4), l = Math.floor(4 - z);
  return c >= 0 && c < 8 && l >= 0 && l < 8 ? String.fromCharCode(97 + c, 49 + l) : null;
};

/** No automático, o jogo começa com tudo e tira efeitos só se o aparelho não acompanhar. */
export type Graficos = 'auto' | 'alto' | 'leve';

export interface Opcoes { cores: Record<Lado, string>; sangue: boolean; ritmo: number; cameraDeLuta: boolean; graficos: Graficos; menosMovimento: boolean; }

/** O palco 3D: tabuleiro, câmera, luzes e as peças. Não conhece as regras; só mostra o que o motor contou. */
export class Cena {
  /** Recebe a peça tocada e a casa do chão sob o dedo, que podem ser diferentes quando uma peça cobre a de trás. */
  aoTocar: (peca: string | null, chao: string | null) => void = () => {};
  private readonly render: THREE.WebGLRenderer;
  private readonly cena = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  private readonly tempo = new Tempo();
  private readonly fx: Efeitos;
  private readonly sangue: Sangue;
  private readonly palco: Palco;
  private readonly pecas = new Map<string, PecaViva>();
  private readonly mortas = new Set<PecaViva>();
  private readonly casas = new Casas();
  private readonly pos: Pos;
  private readonly poeira;
  private readonly led: THREE.MeshBasicMaterial;
  private readonly luzLed: THREE.PointLight;
  private readonly corLed = new THREE.Color('#2f8cff');
  private readonly orbita = { az: 0, azA: 0, el: 0.76, elA: 0.76, zoom: 1, zoomA: 1 };
  private readonly foco = { k: 0, longe: 4, alvo: new THREE.Vector3(), lado: new THREE.Vector3(0, 0, 1) };
  private readonly dedos = new Map<number, { x: number; y: number }>();
  private readonly celular = matchMedia('(pointer: coarse)').matches;
  private opcoes: Opcoes = { cores: { brancas: '#f3ead8', pretas: '#2b2f3a' }, sangue: true, ritmo: 1, cameraDeLuta: true, graficos: 'auto', menosMovimento: false };
  private quadro = 0;
  private antes = 0;
  private relogio = 0;
  private arrastou = 0;
  private pinca = 0;
  private parado = false;
  private medidas: number[] = [];
  /** Peças que podem ser capturadas pela escolhida: pulsam em vermelho. */
  private ameacadas: PecaViva[] = [];
  private graficos: Graficos | null = null;
  private readonly redimensiona = new ResizeObserver(() => this.tamanho());

  constructor(private tela: HTMLCanvasElement, private som: Som) {
    const r = (this.render = new THREE.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, this.celular ? 1.75 : 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.98;
    r.localClippingEnabled = true;

    const ambiente = new THREE.PMREMGenerator(r);
    this.cena.environment = ambiente.fromScene(new RoomEnvironment(), 0.04).texture;
    this.cena.environmentIntensity = 0.36;
    ambiente.dispose();
    this.cena.background = new THREE.Color('#07080c');
    this.cena.fog = new THREE.Fog('#07080c', 16, 44);

    const sol = new THREE.DirectionalLight('#ffe2b8', 2.05);
    sol.position.copy(LUMINARIA);
    sol.castShadow = true;
    sol.shadow.mapSize.setScalar(this.celular ? 1024 : 2048);
    Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 2, far: 20 });
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.025;
    const contra = new THREE.DirectionalLight('#6f9dff', 0.8);
    contra.position.set(5, 5, -7);
    this.cena.add(sol, contra, new THREE.HemisphereLight('#8fa8d8', '#2a1a12', 0.45));

    this.led = new THREE.MeshBasicMaterial({ color: this.corLed });
    this.poeira = poeira(this.celular ? 90 : 200);
    this.luzLed = new THREE.PointLight(this.corLed, 14, 11, 1.7);
    this.luzLed.position.set(0, -0.25, 0);
    this.monta();
    this.sangue = new Sangue(this.cena, this.celular ? 420 : 800, this.celular ? 720 : 1080);
    this.fx = new Efeitos(this.cena, this.tempo, this.celular ? 140 : 260);

    this.cena.add(this.casas.grupo, this.poeira.malha);
    this.pos = new Pos(r, this.cena, this.camera, this.celular);

    this.palco = {
      cena: this.cena, tempo: this.tempo, som, fx: this.fx, sangue: this.sangue,
      cor: p => this.opcoes.cores[p.lado],
      some: p => { if (this.pecas.get(p.casa) === p) this.pecas.delete(p.casa); this.mortas.delete(p); descarta(p); },
      vizinhas: (onde, raio, menos) => [...this.pecas.values()].filter(p => !menos.includes(p) && p.raiz.position.distanceTo(onde) < raio),
    };
    this.eventos();
    this.redimensiona.observe(tela);
    this.tamanho();
    this.quadro = requestAnimationFrame(t => this.roda(t));
  }

  // ------------------------------------------------------------------ cenário

  private monta() {
    // Só as letras são desenhadas à mão. Madeira, mármore e latão vêm do ruído, em materiais.ts.
    const lado = this.celular ? 1024 : 2048, c = document.createElement('canvas'), x = c.getContext('2d')!, k = lado / 9;
    c.width = c.height = lado;
    x.fillStyle = '#000';
    x.fillRect(0, 0, lado, lado);
    x.fillStyle = '#fff';
    x.font = `600 ${k * 0.24}px Archivo, system-ui, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const letra = String.fromCharCode(65 + i), meio = (i + 1) * k;
      for (const [texto, tx, ty, giro] of [[letra, meio, 8.75 * k, 0], [letra, meio, 0.25 * k, Math.PI], [String(8 - i), 0.25 * k, meio, 0], [String(8 - i), 8.75 * k, meio, Math.PI]] as const) {
        x.save();
        x.translate(tx, ty);
        x.rotate(giro);
        x.fillText(texto, 0, 0);
        x.restore();
      }
    }
    const letras = new THREE.CanvasTexture(c);
    const topo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), assa(this.render, 'tabuleiro', lado, letras));
    letras.dispose();
    topo.rotation.x = -Math.PI / 2;
    topo.receiveShadow = true;
    const caixa = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.42, 9.3), new THREE.MeshStandardMaterial({ color: '#1b120d', roughness: 0.45, metalness: 0.1 }));
    caixa.position.y = -0.215;
    caixa.receiveShadow = true;
    this.cena.add(topo, caixa, this.luzLed);

    // O LED embaixo do tabuleiro mostra de quem é a vez.
    for (const [w, d, px, pz] of [[9.36, 0.06, 0, 4.65], [9.36, 0.06, 0, -4.65], [0.06, 9.36, 4.65, 0], [0.06, 9.36, -4.65, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), this.led);
      b.position.set(px, -0.4, pz);
      this.cena.add(b);
    }

    // Mesa redonda de madeira escura.
    const veio = assa(this.render, 'mesa', this.celular ? 512 : 1024);
    for (const t of [veio.map, veio.normalMap, veio.roughnessMap]) t!.repeat.set(3, 3);
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.1, 0.5, 96), veio);
    mesa.position.y = -0.87;
    mesa.receiveShadow = true;
    this.cena.add(mesa);

    // São Paulo à noite, dando a volta na sala.
    new THREE.TextureLoader().load(new URL('cidade.webp', document.baseURI).href, t => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.MirroredRepeatWrapping;
      t.repeat.set(4, 1);
      const cidade = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 19.5, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, color: '#e6e8f2' }));
      cidade.position.y = 2.5;
      this.cena.add(cidade);
    });
  }

  // ------------------------------------------------------------------ o que o jogo pede

  configura(o: Partial<Opcoes>) {
    Object.assign(this.opcoes, o);
    this.tempo.ritmo = this.opcoes.ritmo;
    this.sangue.ligado = this.opcoes.sangue;
    this.fx.calmo = this.opcoes.menosMovimento;
    this.pos.borrao = !this.opcoes.menosMovimento;
    if (o.graficos && o.graficos !== this.graficos) {
      this.graficos = o.graficos;
      this.pos.nivel = o.graficos === 'leve' ? 0 : 2;
      this.render.setPixelRatio(Math.min(devicePixelRatio, o.graficos === 'leve' ? 1.25 : this.celular ? 1.75 : 2));
      this.medidas = [];
      this.tamanho();
    }
    for (const p of this.pecas.values()) {
      p.materiais[0].color.set(this.opcoes.cores[p.lado]);
      if (p.orbe) { const m = p.orbe.material as THREE.MeshStandardMaterial; m.color.set(this.opcoes.cores[p.lado]); m.emissive.set(this.opcoes.cores[p.lado]); }
    }
    if (!this.opcoes.sangue) { this.sangue.limpa(); this.limpaPecas(); }
  }

  private limpaPecas() {
    for (const p of this.pecas.values()) for (const m of p.pintura.manchas.value) m.w = 0;
  }

  /** Arruma as peças de uma posição. Com `cai`, elas despencam do alto uma a uma. */
  async arruma(fen: string, cai: boolean) {
    this.tempo.cancela();
    this.fx.limpa();
    this.foco.k = 0;
    this.mostra([]);
    this.marcaLance();
    for (const p of [...this.pecas.values(), ...this.mortas]) descarta(p);
    this.pecas.clear();
    this.mortas.clear();
    if (cai) this.sangue.limpa();
    fen.split(' ')[0].split('/').forEach((linha, i) => {
      let c = 0;
      for (const l of linha) {
        if (l >= '1' && l <= '8') { c += +l; continue; }
        this.poe(LETRAS[l.toLowerCase()], l === l.toLowerCase() ? 'pretas' : 'brancas', String.fromCharCode(97 + c++, 56 - i));
      }
    });
    if (!cai) return;
    const todas = [...this.pecas.values()];
    for (const p of todas) { p.raiz.position.y = 9; p.raiz.visible = false; }
    await Promise.all(todas.map(async p => {
      const { x, z } = p.raiz.position;
      await this.tempo.espera(0.12 + (Math.abs(x) + (3.5 - Math.abs(z)) * 1.4) * 0.09 + Math.random() * 0.05);
      p.raiz.visible = true;
      await this.tempo.anima(0.38, k => (p.raiz.position.y = 9 * (1 - k)), entra);
      if (Math.random() < 0.4) this.som.pousa(p.tipo);
      await this.tempo.anima(0.18, k => p.corpo.scale.set(1 + 0.13 * arco(k), 1 - 0.17 * arco(k), 1 + 0.13 * arco(k)));
    }));
  }

  private poe(tipo: Tipo, lado: Lado, casa: string) {
    const p = criaPeca(tipo, lado, casa, this.opcoes.cores[lado]);
    p.raiz.position.copy(posicaoDa(casa));
    this.pecas.set(casa, p);
    this.cena.add(p.raiz);
    return p;
  }

  /** Mostra um lance: primeiro a animação do ataque, depois a peça ocupa a casa. */
  async executa(a: Acontecimento) {
    const peca = this.pecas.get(a.de);
    if (!peca) return;
    this.mostra([]);
    this.marcaLance(a.de, a.para);
    const ate = posicaoDa(a.para), p = this.palco, rival: Lado = a.cor === 'brancas' ? 'pretas' : 'brancas';
    if (a.captura) {
      const vitima = this.pecas.get(a.captura.casa);
      if (vitima) {
        // A vítima sai do mapa das casas, mas continua em cena até a animação acabar com ela.
        this.pecas.delete(a.captura.casa);
        this.mortas.add(vitima);
        if (this.opcoes.cameraDeLuta) this.aproxima(peca.raiz.position, vitima.raiz.position, peca.tipo === 'rei' ? 'alto' : peca.tipo === 'torre' ? 'meio' : 'perto');
        await ATAQUES[peca.tipo](p, peca, vitima);
      }
    }
    this.pecas.delete(a.de);
    peca.casa = a.para;
    this.pecas.set(a.para, peca);
    if (a.roque) {
      const torre = this.pecas.get(a.roque.torreDe)!;
      this.pecas.delete(a.roque.torreDe);
      torre.casa = a.roque.torrePara;
      this.pecas.set(a.roque.torrePara, torre);
      await roque(p, peca, torre, ate, posicaoDa(a.roque.torrePara));
    } else await anda(p, peca, ate);
    void this.afasta();
    await vira(p, peca, peca.frente);
    if (a.promocao) {
      if (this.opcoes.cameraDeLuta) this.aproxima(ate.clone().add(new THREE.Vector3(1, 0, 0)), ate, 'meio');
      await promove(p, peca, () => this.poe(a.promocao!, a.cor, a.para));
      void this.afasta();
    }
    const rei = [...this.pecas.values()].find(x => x.tipo === 'rei' && x.lado === rival);
    if (a.final?.motivo === 'xeque-mate' && rei) {
      this.aproxima(rei.raiz.position.clone().add(new THREE.Vector3(0, 0, rei.lado === 'brancas' ? -2 : 2)), rei.raiz.position, 'fim');
      this.mortas.add(rei);
      this.pecas.delete(rei.casa);
      await mate(p, rei, this.opcoes.cores[a.cor], [...this.pecas.values()].filter(x => x.lado === a.cor));
      void this.afasta();
    } else if (a.final) await empate(p, [...this.pecas.values()].filter(x => x.tipo === 'rei'));
    else if (a.xeque && rei) await xeque(p, rei);
  }

  /** Alguém desistiu: o rei dele cai sozinho. */
  async desiste(lado: Lado) {
    const rei = [...this.pecas.values()].find(x => x.tipo === 'rei' && x.lado === lado);
    if (!rei) return;
    this.som.condenado();
    await this.tempo.anima(0.9, k => { rei.corpo.rotation.x = 1.5 * k; rei.corpo.position.y = 0.16 * k; }, entra);
    this.som.madeira(0.7);
    this.fx.tremor = 0.25;
  }

  // ------------------------------------------------------------------ marcações e câmera

  /** Destaca a peça escolhida e para onde ela pode ir. */
  mostra(lances: { para: string; captura: boolean }[], de?: string) {
    for (const p of this.ameacadas) p.pintura.brilho.value.setRGB(0, 0, 0);
    this.ameacadas = de ? lances.filter(l => l.captura).flatMap(l => this.pecas.get(l.para) ?? []) : [];
    this.casas.mostra(lances, de);
  }

  marcaLance(...casas: string[]) { this.casas.marcaLance(casas); }

  vez(lado: Lado) { this.corLed.set(this.opcoes.cores[lado]); const h = { h: 0, s: 0, l: 0 }; this.corLed.getHSL(h); if (h.l < 0.35) this.corLed.setHSL(h.h, Math.min(1, h.s + 0.35), 0.5); }

  /** Vai para o lado de quem joga. */
  lado(l: Lado, jaEsta = false) {
    const alvo = l === 'brancas' ? 0 : Math.PI;
    this.orbita.azA = alvo;
    // Na tela em pé sobra altura: a câmera sobe e as casas ficam maiores para o dedo.
    this.orbita.elA = this.camera.aspect < 0.8 ? 1.02 : 0.76;
    if (jaEsta) this.orbita.az = alvo;
  }

  private aproxima(a: THREE.Vector3, v: THREE.Vector3, plano: 'perto' | 'meio' | 'alto' | 'fim' = 'perto') {
    const f = this.foco, de = f.k, fim = plano === 'fim';
    const vao = Math.min(6, a.distanceTo(v));
    f.alvo.copy(v).lerp(a, fim ? 0 : 0.28).setY({ perto: 0.6, meio: 0.95, alto: 1.35, fim: 0.7 }[plano]);
    f.longe = { perto: 3.6, meio: 4.6, alto: 5.6, fim: 4.2 }[plano] + (fim ? 0 : vao * 0.42);
    const d = v.clone().sub(a).setY(0).normalize(), lado = new THREE.Vector3(-d.z, 0, d.x), camera = this.camera.position.clone().sub(f.alvo).setY(0).normalize();
    if (lado.dot(camera) < 0) lado.negate();
    f.lado.copy(lado).lerp(camera, 0.42).normalize();
    void this.tempo.anima(0.55, k => (f.k = mistura(de, fim ? 0.92 : 0.86, k)), suave).catch(() => {});
  }

  private afasta() {
    const de = this.foco.k;
    return de ? this.tempo.anima(0.6, k => (this.foco.k = de * (1 - k)), suave).catch(() => {}) : Promise.resolve();
  }

  // ------------------------------------------------------------------ dedos e mouse

  private eventos() {
    const t = this.tela;
    t.style.touchAction = 'none';
    t.addEventListener('pointerdown', e => {
      t.setPointerCapture(e.pointerId);
      this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.dedos.size === 1) this.arrastou = 0;
      else { this.arrastou = 99; this.pinca = this.distancia() * this.orbita.zoomA; }
    });
    t.addEventListener('pointermove', e => {
      const d = this.dedos.get(e.pointerId);
      if (!d) { if (e.pointerType === 'mouse') t.style.cursor = Object.values(this.sob(e.clientX, e.clientY)).some(Boolean) ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      if (this.dedos.size > 1) { this.orbita.zoomA = THREE.MathUtils.clamp(this.pinca / this.distancia(), 0.55, 1.35); return; }
      this.arrastou += Math.hypot(dx, dy);
      if (this.arrastou < 8) return;
      this.orbita.azA -= dx * 0.0062;
      this.orbita.elA = THREE.MathUtils.clamp(this.orbita.elA + dy * 0.005, 0.28, 1.5);
    });
    const solta = (e: PointerEvent) => {
      if (!this.dedos.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && this.arrastou < 8) { const { peca, chao } = this.sob(e.clientX, e.clientY); this.aoTocar(peca, chao); }
    };
    t.addEventListener('pointerup', solta);
    t.addEventListener('pointercancel', solta);
    t.addEventListener('wheel', e => { e.preventDefault(); this.orbita.zoomA = THREE.MathUtils.clamp(this.orbita.zoomA * Math.exp(e.deltaY * 0.0009), 0.55, 1.35); }, { passive: false });
  }

  private distancia() {
    const [a, b] = [...this.dedos.values()];
    return a && b ? Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) : 1;
  }

  private readonly mira = new THREE.Raycaster();
  /** O que está sob o ponteiro: a casa do chão e a peça cujo corpo passa mais perto do dedo; no empate, a da frente. */
  private sob(cx: number, cy: number): { peca: string | null; chao: string | null } {
    const r = this.tela.getBoundingClientRect(), ponto = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.mira.setFromCamera(ponto, this.camera);
    const raio = this.mira.ray, chao = new THREE.Vector3(), eixo = new THREE.Vector3(), topo = new THREE.Vector3();
    let peca: string | null = null, perto = Infinity;
    for (const p of this.pecas.values()) {
      const base = p.raiz.position;
      const d = raio.distanceSqToSegment(eixo.copy(base).setY(0.15), topo.copy(base).setY(p.altura - 0.12), chao);
      const nota = d + raio.origin.distanceTo(base) * 0.015;
      if (d < 0.062 && nota < perto) { perto = nota; peca = p.casa; }
    }
    return { peca, chao: raio.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), chao) ? casaEm(chao.x, chao.z) : null };
  }

  /** Onde tocar para escolher a casa, em pixels: a cabeça da peça ou, se vazia, o chão. Usado nos testes. */
  naTela(casa: string) {
    const r = this.tela.getBoundingClientRect(), p = posicaoDa(casa).setY((this.pecas.get(casa)?.altura ?? 0.2) - 0.2).project(this.camera);
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  // ------------------------------------------------------------------ laço

  private tamanho() {
    const { clientWidth: w, clientHeight: h } = this.tela;
    if (!w || !h) return;
    this.render.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.poeira.u.altura.value = this.render.getDrawingBufferSize(new THREE.Vector2()).y;
    this.pos.tamanho();
  }

  private readonly posA = new THREE.Vector3();
  private readonly alvoA = new THREE.Vector3();
  private readonly posB = new THREE.Vector3();

  private poseCamera(dt: number) {
    const o = this.orbita, s = 1 - Math.exp(-dt * 5.5), asp = this.camera.aspect;
    o.az += (o.azA - o.az) * s;
    o.el += (o.elA - o.el) * s;
    o.zoom += (o.zoomA - o.zoom) * s;
    // Em pé, o que limita é a largura; deitado, é a altura.
    const meia = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), d = Math.max(4.75 / meia, 5.5 / (meia * asp)) * o.zoom;
    const nevoa = this.cena.fog as THREE.Fog;
    nevoa.near = d + 4;
    nevoa.far = d + 30;
    this.alvoA.set(0, asp < 1 ? -0.1 : -0.35, 0);
    this.posA.set(Math.sin(o.az) * Math.cos(o.el), Math.sin(o.el), Math.cos(o.az) * Math.cos(o.el)).multiplyScalar(d).add(this.alvoA);
    const f = this.foco, perto = f.longe * Math.max(1, 0.8 / asp);
    this.posB.copy(f.alvo).addScaledVector(f.lado, perto * 0.86).setY(f.alvo.y + perto * 0.42);
    this.camera.position.lerpVectors(this.posA, this.posB, f.k);
    this.alvoA.lerp(f.alvo, f.k);
    this.camera.lookAt(this.alvoA);
    const t = this.fx.tremor ** 2 * (this.opcoes.menosMovimento ? 0.02 : 0.085), r = this.relogio;
    if (t > 0) {
      this.camera.position.x += oscila(r, 1) * t;
      this.camera.position.y += oscila(r, 2) * t;
      this.camera.rotateZ(oscila(r, 3) * t * 0.16);
      this.camera.rotateX(oscila(r, 4) * t * 0.12);
    }
    this.camera.updateMatrixWorld();
  }

  private roda(agora: number) {
    this.quadro = requestAnimationFrame(t => this.roda(t));
    if (this.parado) return;
    const real = (agora - this.antes) / 1000;
    this.antes = agora;
    this.passo(Math.min(0.05, real || 0.016));
    this.adapta(real);
  }

  /** Avança e desenha um quadro. */
  passo(dt: number) {
    const d = this.tempo.avanca(dt);
    this.relogio += dt;
    this.fx.avanca(d);
    this.sangue.avanca(d, this.pecas.values());
    this.luzLed.color.lerp(this.corLed, 1 - Math.exp(-dt * 5));
    this.led.color.copy(this.luzLed.color).multiplyScalar(1.35);
    this.casas.avanca(dt);
    for (const p of this.ameacadas) p.pintura.brilho.value.setRGB(0.42 + 0.3 * Math.sin(this.relogio * 6.5), 0.01, 0);
    this.poeira.u.tempo.value = this.relogio;
    const moveis: Movel[] = [];
    for (const p of [...this.pecas.values(), ...this.mortas]) {
      p.raiz.updateMatrixWorld();
      p.pintura.inversa.value.copy(p.raiz.matrixWorld).invert();
      if (p.raiz.visible) moveis.push(...p.moveis);
    }
    this.poseCamera(dt);
    this.pos.desenha(dt, this.relogio, moveis, this.foco.k);
  }

  /** Se o aparelho não acompanha, abre mão primeiro de um pouco de nitidez, depois dos efeitos. */
  private adapta(real: number) {
    if (this.graficos !== 'auto' || real <= 0 || real > 0.5) return;
    this.medidas.push(real);
    if (this.medidas.length < 45) return;
    const meio = this.medidas.sort((a, b) => a - b)[22];
    this.medidas = [];
    if (meio < 0.024) return;
    const pr = this.render.getPixelRatio();
    if (pr > 1.3) this.render.setPixelRatio(Math.max(1.25, pr * 0.8));
    else if (this.pos.nivel) this.pos.nivel--;
    else if (pr > 0.8) this.render.setPixelRatio(Math.max(0.8, pr * 0.85));
    else return;
    this.tamanho();
  }

  /** Para o laço; os testes desenham quadro a quadro com `passo`. */
  congela(v: boolean) { this.parado = v; }

  /** Acelera a animação em andamento até o fim do lance. */
  apressa(v: boolean) { this.tempo.ritmo = v ? this.opcoes.ritmo * 5 : this.opcoes.ritmo; }

  destroi() {
    cancelAnimationFrame(this.quadro);
    this.tempo.cancela();
    this.redimensiona.disconnect();
    this.pos.destroi();
    this.render.dispose();
  }
}
