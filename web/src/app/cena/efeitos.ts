import * as THREE from 'three';
import { sai, Tempo } from './tempo';

interface Caco { p: THREE.Vector3; v: THREE.Vector3; g: THREE.Euler; w: THREE.Vector3; r: number; vida: number; }
interface Faisca { p: THREE.Vector3; v: THREE.Vector3; r: number; vida: number; total: number; ima?: THREE.Vector3; }

/** Cacos, faíscas, clarões e ondas de choque. Tudo reaproveitado, para não pesar no celular. */
export class Efeitos {
  private cacos: Caco[] = [];
  private faiscas: Faisca[] = [];
  private mCacos: THREE.InstancedMesh;
  private mFaiscas: THREE.InstancedMesh;
  private luz = new THREE.PointLight('#ffffff', 0, 7, 1.6);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Vector3();
  private cor = new THREE.Color();
  tremor = 0;

  constructor(private cena: THREE.Scene, private tempo: Tempo, private max: number) {
    this.mCacos = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.5, flatShading: true }), max);
    this.mFaiscas = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), max);
    for (const m of [this.mCacos, this.mFaiscas]) {
      m.count = 0;
      m.frustumCulled = false;
      for (let i = 0; i < max; i++) m.setColorAt(i, this.cor);
    }
    this.mCacos.castShadow = true;
    this.luz.position.y = 1;
    cena.add(this.mCacos, this.mFaiscas, this.luz);
  }

  quebra(onde: THREE.Vector3, cor: string, n: number, forca: number, vermelho = 0.4) {
    for (let i = 0; i < n && this.cacos.length < this.max; i++) {
      const a = Math.random() * 7, f = forca * (0.4 + Math.random());
      this.cor.set(Math.random() < vermelho ? '#6d0710' : cor);
      this.mCacos.setColorAt(this.cacos.length, this.cor);
      this.cacos.push({
        p: onde.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.3) * 0.8, (Math.random() - 0.5) * 0.3)),
        v: new THREE.Vector3(Math.cos(a) * f, (0.6 + Math.random()) * forca, Math.sin(a) * f),
        g: new THREE.Euler(a, a * 2, 0), w: new THREE.Vector3(Math.random() * 14 - 7, Math.random() * 14 - 7, 0), r: 0.03 + Math.random() ** 2 * 0.1, vida: 1.6 + Math.random(),
      });
    }
    this.mCacos.instanceColor!.needsUpdate = true;
  }

  brilha(onde: THREE.Vector3, cor: string, n: number, forca: number, opcoes: { ima?: THREE.Vector3; vida?: number; raio?: number; sobe?: number } = {}) {
    const { ima, vida = 0.8, raio = 0.1, sobe = 0 } = opcoes;
    for (let i = 0; i < n && this.faiscas.length < this.max; i++) {
      const d = new THREE.Vector3().randomDirection();
      const total = vida * (0.5 + Math.random() * 0.7);
      this.mFaiscas.setColorAt(this.faiscas.length, this.cor.set(cor).lerp(new THREE.Color('#ffffff'), Math.random() * 0.5));
      this.faiscas.push({ p: onde.clone().addScaledVector(d, raio), v: d.clone().multiplyScalar(ima ? 0 : forca * (0.3 + Math.random())).add(new THREE.Vector3(0, sobe, 0)), r: 0.014 + Math.random() * 0.03, vida: total, total, ima });
    }
    this.mFaiscas.instanceColor!.needsUpdate = true;
  }

  clarao(onde: THREE.Vector3, cor: string, forca = 40, dur = 0.5) {
    this.luz.color.set(cor);
    this.luz.position.copy(onde).setY(Math.max(0.7, onde.y));
    void this.tempo.anima(dur, k => (this.luz.intensity = forca * (1 - k)), sai).catch(() => (this.luz.intensity = 0));
  }

  onda(onde: THREE.Vector3, cor: string, raio = 2.2, dur = 0.6) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: cor, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(onde).setY(0.03);
    this.cena.add(m);
    const fim = () => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); };
    void this.tempo.anima(dur, k => { m.scale.setScalar(0.1 + raio * k); m.material.opacity = 0.9 * (1 - k); }, sai).then(fim, fim);
  }

  /** O rastro da lâmina: um arco em volta de quem golpeia, que passa pela vítima e some. */
  corte(centro: THREE.Vector3, giro: number, inclina: number, raio = 0.95) {
    const m = new THREE.Mesh(new THREE.RingGeometry(raio * 0.7, raio, 40, 1, Math.PI / 2 - 1.2, 2.4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    const tomba = new THREE.Group(), g = new THREE.Group();
    tomba.rotation.z = inclina;
    tomba.add(m);
    g.add(tomba);
    g.rotation.y = giro;
    g.position.copy(centro);
    this.cena.add(g);
    const fim = () => { g.removeFromParent(); m.geometry.dispose(); m.material.dispose(); };
    void this.tempo.anima(0.3, k => (m.material.opacity = 1 - k), sai).then(fim, fim);
  }

  raio(de: THREE.Vector3, ate: THREE.Vector3, cor: string, dur = 0.35, grossura = 0.05) {
    const meio = de.clone().lerp(ate, 0.5), d = de.distanceTo(ate), g = new THREE.Group();
    const mats = [cor, '#ffffff'].map((c, i) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: i ? 1 : 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    mats.forEach((mat, i) => g.add(new THREE.Mesh(new THREE.CylinderGeometry(grossura * (i ? 0.35 : 1), grossura * (i ? 0.35 : 1), d, 10, 1, true), mat)));
    g.position.copy(meio);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ate.clone().sub(de).normalize());
    this.cena.add(g);
    const fim = () => { g.removeFromParent(); g.children.forEach(c => (c as THREE.Mesh).geometry.dispose()); mats.forEach(m => m.dispose()); };
    void this.tempo.anima(dur, k => { g.scale.x = g.scale.z = (1 - k) * (0.8 + Math.random() * 0.5); }).then(fim, fim);
  }

  /** Tira um item da lista pondo o último no lugar dele, com a cor junto. */
  private tira<T>(lista: T[], malha: THREE.InstancedMesh, i: number) {
    const ultimo = lista.length - 1;
    if (i !== ultimo) {
      malha.getColorAt(ultimo, this.cor);
      malha.setColorAt(i, this.cor);
      malha.instanceColor!.needsUpdate = true;
      lista[i] = lista[ultimo];
    }
    lista.pop();
  }

  avanca(dt: number) {
    this.tremor = Math.max(0, this.tremor - dt * 1.7);
    if (this.cacos.length || this.mCacos.count) {
      for (let i = this.cacos.length - 1; i >= 0; i--) {
        const c = this.cacos[i];
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        c.g.x += c.w.x * dt; c.g.y += c.w.y * dt;
        const noTabuleiro = Math.abs(c.p.x) < 4.5 && Math.abs(c.p.z) < 4.5;
        if (noTabuleiro && c.p.y < c.r * 0.7 && c.v.y < 0) { c.p.y = c.r * 0.7; c.v.multiplyScalar(0.45); c.v.y *= -0.8; c.w.multiplyScalar(0.5); }
        c.vida -= dt;
        if (c.vida <= 0 || c.p.y < -2) this.tira(this.cacos, this.mCacos, i);
      }
      this.cacos.forEach((c, i) => {
        const r = c.r * Math.min(1, c.vida * 2.5);
        this.mCacos.setMatrixAt(i, this.m.compose(c.p, this.q.setFromEuler(c.g), this.e.set(r, r * 0.8, r * 1.1)));
      });
      this.mCacos.count = this.cacos.length;
      this.mCacos.instanceMatrix.needsUpdate = true;
    }
    if (this.faiscas.length || this.mFaiscas.count) {
      for (let i = this.faiscas.length - 1; i >= 0; i--) {
        const f = this.faiscas[i];
        f.vida -= dt;
        if (f.ima) f.p.lerp(f.ima, Math.min(1, dt * 7));
        else { f.p.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - Math.min(1, dt * 1.8)); }
        if (f.vida <= 0) this.tira(this.faiscas, this.mFaiscas, i);
      }
      this.q.identity();
      this.faiscas.forEach((f, i) => { const r = f.r * (f.vida / f.total); this.mFaiscas.setMatrixAt(i, this.m.compose(f.p, this.q, this.e.set(r, r * 1.6, r))); });
      this.mFaiscas.count = this.faiscas.length;
      this.mFaiscas.instanceMatrix.needsUpdate = true;
    }
  }

  limpa() {
    this.cacos = [];
    this.faiscas = [];
    this.luz.intensity = 0;
    this.tremor = 0;
  }
}
