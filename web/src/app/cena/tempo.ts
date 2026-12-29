/** Animações por tempo: cada uma é uma promessa, então a coreografia se lê de cima para baixo. */
export class Cancelada extends Error {}

interface Ativa {
  t: number;
  dur: number;
  passo: (k: number, dt: number) => void;
  ok: () => void;
  falha: (e: Error) => void;
}

export type Curva = (k: number) => number;
export const linear: Curva = k => k;
export const entra: Curva = k => k * k * k;
export const sai: Curva = k => 1 - (1 - k) ** 3;
export const suave: Curva = k => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
export const passa: Curva = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** Vai e volta: 0, 1, 0. */
export const arco: Curva = k => 4 * k * (1 - k);
export const mistura = (a: number, b: number, k: number) => a + (b - a) * k;

export class Tempo {
  private ativas: Ativa[] = [];
  /** 1 é o ritmo normal. */
  ritmo = 1;
  /** Câmera lenta por alguns instantes. */
  lento = 1;

  anima(dur: number, passo: (k: number, dt: number) => void, curva: Curva = suave): Promise<void> {
    return new Promise((ok, falha) =>
      this.ativas.push({ t: 0, dur: Math.max(dur, 0.001), passo: (k, dt) => passo(curva(k), dt), ok, falha }));
  }

  espera(dur: number): Promise<void> {
    return this.anima(dur, () => {});
  }

  avanca(dt: number): number {
    const d = dt * this.ritmo * this.lento;
    for (const a of [...this.ativas]) {
      a.t += d;
      const k = Math.min(1, a.t / a.dur);
      a.passo(k, d);
      if (k < 1) continue;
      const i = this.ativas.indexOf(a);
      if (i >= 0) this.ativas.splice(i, 1);
      a.ok();
    }
    return d;
  }

  cancela() {
    const antigas = this.ativas;
    this.ativas = [];
    this.lento = 1;
    for (const a of antigas) a.falha(new Cancelada());
  }
}
