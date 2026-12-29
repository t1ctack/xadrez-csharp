import type { Lado, Tipo } from '../cena/pecas';

export interface Final { vencedor: Lado | 'empate'; motivo: 'xeque-mate' | 'afogamento' | 'material insuficiente' | '50 lances' | 'repetição' | 'desistência'; }
export interface Acontecimento {
  lance: string; notacao: string; peca: Tipo; cor: Lado; de: string; para: string;
  captura: { peca: Tipo; casa: string } | null;
  roque: { torreDe: string; torrePara: string } | null;
  enPassant: boolean; promocao: Tipo | null; xeque: boolean; final: Final | null;
}
export interface Estado { fen: string; vez: Lado; xeque: boolean; lances: string[]; historico: string[]; final: Final | null; }
export type Nivel = 'facil' | 'normal' | 'dificil';

interface Resposta { id: number; ok: boolean; valor: string; }

/** Conversa com o motor em C#, que roda em WebAssembly dentro de um Web Worker. */
export class Motor {
  private readonly operario = new Worker(new URL('./motor.worker', import.meta.url), { type: 'module' });
  private readonly esperando = new Map<number, { ok: (v: string) => void; falha: (e: Error) => void }>();
  private proximo = 0;

  constructor() {
    this.operario.onmessage = ({ data }: MessageEvent<Resposta>) => {
      const e = this.esperando.get(data.id);
      this.esperando.delete(data.id);
      if (data.ok) e?.ok(data.valor);
      else e?.falha(new Error(data.valor));
    };
    this.operario.onerror = e => {
      for (const x of this.esperando.values()) x.falha(new Error(e.message));
      this.esperando.clear();
    };
  }

  private pede(metodo: string, ...args: (string | number | null)[]): Promise<string> {
    const id = this.proximo++;
    return new Promise((ok, falha) => {
      this.esperando.set(id, { ok, falha });
      this.operario.postMessage({ id, metodo, args, base: document.baseURI });
    });
  }

  async nova(fen: string | null = null): Promise<Estado> { return JSON.parse(await this.pede('Nova', fen)) as Estado; }
  async estado(): Promise<Estado> { return JSON.parse(await this.pede('Estado')) as Estado; }
  async jogar(lance: string): Promise<Acontecimento> { return JSON.parse(await this.pede('Jogar', lance)) as Acontecimento; }
  async desfazer(lances: number): Promise<Estado> { return JSON.parse(await this.pede('Desfazer', lances)) as Estado; }
  pensar(nivel: Nivel, ms: number): Promise<string> { return this.pede('Pensar', nivel, ms); }
}
