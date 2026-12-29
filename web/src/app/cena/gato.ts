import * as THREE from 'three';

/** O gato do Luis assiste à partida sentado na mesa. Ele acompanha os lances e se assusta com as mortes. */
export class Gato {
  readonly raiz = new THREE.Group();
  private readonly cabeca = new THREE.Group();
  private readonly olhos: THREE.Mesh[] = [];
  private readonly rabo: THREE.Group[] = [];
  private readonly alvo = new THREE.Vector3(4, 0, 0);
  private relogio = Math.random() * 9;
  private susto = 0;
  private piscar = 3;

  constructor() {
    const pelo = new THREE.MeshStandardMaterial({ color: '#121217', roughness: 0.72 }), rosa = new THREE.MeshStandardMaterial({ color: '#c07a7a', roughness: 0.6 });
    const ambar = new THREE.MeshStandardMaterial({ color: '#ffb02e', emissive: '#ff9a10', emissiveIntensity: 0.9, roughness: 0.2 }), preto = new THREE.MeshBasicMaterial({ color: '#050505' });
    const poe = (pai: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ex = 1, ey = 1, ez = 1) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.scale.set(ex, ey, ez);
      o.castShadow = true;
      pai.add(o);
      return o;
    };
    const bola = new THREE.SphereGeometry(1, 24, 18);
    poe(this.raiz, bola, pelo, 0, 0.42, 0.12, 0.42, 0.46, 0.5);
    poe(this.raiz, bola, pelo, 0, 0.78, -0.1, 0.27, 0.42, 0.29);
    for (const s of [-1, 1]) {
      poe(this.raiz, new THREE.CapsuleGeometry(0.075, 0.5, 4, 10), pelo, 0.13 * s, 0.33, -0.31);
      poe(this.raiz, bola, pelo, 0.13 * s, 0.05, -0.4, 0.1, 0.06, 0.14);
      poe(this.raiz, bola, pelo, 0.31 * s, 0.17, 0.02, 0.15, 0.18, 0.3);
    }
    this.cabeca.position.set(0, 1.24, -0.2);
    this.raiz.add(this.cabeca);
    poe(this.cabeca, bola, pelo, 0, 0, 0, 0.32, 0.27, 0.28);
    poe(this.cabeca, bola, pelo, 0, -0.08, -0.2, 0.14, 0.1, 0.11);
    poe(this.cabeca, bola, rosa, 0, -0.045, -0.31, 0.03, 0.02, 0.02);
    for (const s of [-1, 1]) {
      const orelha = poe(this.cabeca, new THREE.ConeGeometry(0.115, 0.23, 4), pelo, 0.185 * s, 0.25, 0.02);
      orelha.rotation.set(-0.1, 0.6 * s, -0.2 * s);
      const olho = poe(this.cabeca, bola, ambar, 0.125 * s, 0.035, -0.235, 0.066, 0.066, 0.035);
      olho.rotation.y = -0.4 * s;
      poe(olho, bola, preto, 0, 0, -0.75, 0.28, 0.82, 0.5);
      this.olhos.push(olho);
    }
    let pai: THREE.Object3D = this.raiz;
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      if (i) g.position.set(0, 0, 0.17); else g.position.set(0.1, 0.12, 0.52);
      poe(g, bola, pelo, 0, 0, 0.09, 0.072 - i * 0.004, 0.072 - i * 0.004, 0.125);
      pai.add(g);
      this.rabo.push(g);
      pai = g;
    }
  }

  olha(p: THREE.Vector3) { this.alvo.copy(p); }
  assusta() { this.susto = 1.4; }

  avanca(dt: number) {
    this.relogio += dt;
    this.susto = Math.max(0, this.susto - dt);
    const local = this.raiz.worldToLocal(this.alvo.clone()).sub(this.cabeca.position), k = 1 - Math.exp(-dt * 5);
    const giro = THREE.MathUtils.clamp(Math.atan2(-local.x, -local.z), -1.1, 1.1), nuca = THREE.MathUtils.clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.6, 0.3);
    this.cabeca.rotation.y += (giro - this.cabeca.rotation.y) * k;
    this.cabeca.rotation.x += (nuca - this.cabeca.rotation.x) * k;
    this.cabeca.position.y = 1.24 + (this.susto > 1.1 ? 0.1 * Math.sin((1.4 - this.susto) * 10.4) : 0);
    this.piscar -= dt;
    if (this.piscar < 0) this.piscar = 2 + Math.random() * 5;
    const abre = this.susto > 0 ? 1.35 : this.piscar < 0.14 ? 0.1 : 0.82;
    for (const o of this.olhos) { o.scale.y = 0.066 * abre; (o.children[0] as THREE.Mesh).scale.x = this.susto > 0 ? 0.66 : 0.28; }
    this.rabo.forEach((g, i) => { g.rotation.y = (i ? 0.17 : 0.5) + Math.sin(this.relogio * (this.susto > 0 ? 7 : 1.5) - i * 0.55) * 0.17; g.rotation.x = i > 3 ? -0.16 : 0; });
  }
}
