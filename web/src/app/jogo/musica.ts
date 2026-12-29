const CAMADAS = ['base', 'guerra', 'gloria'] as const;
type Camada = (typeof CAMADAS)[number];

/**
 * A trilha de batalha. São três gravações que tocam sempre juntas; o que muda é o volume de cada uma.
 * No começo só se ouvem as cordas. Os tambores entram quando a luta aperta, e os metais, nos momentos decisivos.
 */
export class Musica {
  private readonly saida: GainNode;
  private readonly ganhos = {} as Record<Camada, GainNode>;
  private fontes: AudioBufferSourceNode[] = [];
  private carregando?: Promise<AudioBuffer[]>;
  private calor = 0.2;
  private pico = 0;
  private querTocar = false;
  private volume = 0.5;
  private relogio = 0;

  constructor(private ctx: AudioContext) {
    this.saida = ctx.createGain();
    this.saida.gain.value = 0;
    this.saida.connect(ctx.destination);
    for (const c of CAMADAS) { const g = (this.ganhos[c] = ctx.createGain()); g.gain.value = 0; g.connect(this.saida); }
    // Ninguém quer tambor de guerra tocando em uma aba esquecida.
    document.addEventListener('visibilitychange', () => this.nivela(0.2));
  }

  ajusta(v: number) { this.volume = v; if (this.querTocar && v > 0) void this.toca(); this.nivela(0.1); }

  async toca() {
    this.querTocar = true;
    if (this.fontes.length || this.volume <= 0) { this.nivela(0.8); return; }
    try {
      this.carregando ??= Promise.all(CAMADAS.map(async c => this.ctx.decodeAudioData(await (await fetch(new URL(`musica/${c}.mp3`, document.baseURI))).arrayBuffer())));
      const sons = await this.carregando;
      if (!this.querTocar || this.fontes.length) return;
      const quando = this.ctx.currentTime + 0.1;
      this.fontes = sons.map((som, i) => {
        const f = this.ctx.createBufferSource();
        f.buffer = som;
        f.loop = true;
        // Há 1 segundo repetido em cada ponta: o laço emenda no meio dele, longe do silêncio que o MP3 acrescenta.
        f.loopStart = 1;
        f.loopEnd = 1 + LACO;
        f.connect(this.ganhos[CAMADAS[i]]);
        f.start(quando, 1);
        return f;
      });
      this.mistura(0.05);
      this.nivela(1.2);
    } catch { this.carregando = undefined; /* sem rede, o jogo segue sem trilha */ }
  }

  para(some = 1.4) {
    this.querTocar = false;
    this.pico = 0;
    clearTimeout(this.relogio);
    this.nivela(some / 3);
    const velhas = this.fontes;
    this.fontes = [];
    for (const f of velhas) f.stop(this.ctx.currentTime + some * 1.6);
  }

  /** De 0 (abertura tranquila) a 1 (tudo ou nada). */
  clima(calor: number) { this.calor = Math.min(1, Math.max(0, calor)); this.mistura(1.4); }

  /** Um golpe: a batalha explode por alguns segundos e volta ao clima da partida. */
  golpe(forca: number, dura = 5) {
    this.pico = Math.max(this.pico, forca);
    this.mistura(0.12);
    clearTimeout(this.relogio);
    this.relogio = window.setTimeout(() => { this.pico = 0; this.mistura(1.8); }, dura * 1000);
  }

  private mistura(rapidez: number) {
    const c = Math.max(this.calor, this.pico), sobe = (a: number, b: number) => Math.min(1, Math.max(0, (c - a) / (b - a)));
    const alvo: Record<Camada, number> = { base: 0.85, guerra: sobe(0.2, 0.6), gloria: sobe(0.5, 0.9) };
    for (const k of CAMADAS) this.ganhos[k].gain.setTargetAtTime(alvo[k], this.ctx.currentTime, rapidez);
  }

  private nivela(rapidez: number) {
    this.saida.gain.setTargetAtTime(this.querTocar && !document.hidden ? this.volume ** 1.6 * 0.9 : 0, this.ctx.currentTime, rapidez);
  }
}

/** Duração do laço: 32 compassos a 138 batidas por minuto. Muda junto com ferramentas/musica.py. */
const LACO = (32 * 4 * 60) / 138;
