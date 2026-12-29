import type { Tipo } from '../cena/pecas';
import { Musica } from './musica';

/** Todos os efeitos sonoros nascem aqui, por código, na hora. Só a trilha é gravada. */
export class Som {
  private ctx?: AudioContext;
  private saida!: GainNode;
  private sala!: ConvolverNode;
  private chiado!: AudioBuffer;
  volume = 0.8;
  musica?: Musica;
  private volumeMusica = 0.5;
  private tocando = false;

  /** O navegador só libera som depois de um toque, então isto roda no primeiro clique. */
  acorda() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const Contexto = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Contexto) return;
    const c = (this.ctx = new Contexto());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    this.saida = c.createGain();
    this.saida.gain.value = this.volume;
    this.saida.connect(comp).connect(c.destination);
    this.chiado = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.chiado.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const eco = c.createBuffer(2, c.sampleRate * 1.4, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const e = eco.getChannelData(ch); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / e.length) ** 3.2; }
    this.sala = c.createConvolver();
    this.sala.buffer = eco;
    const s = c.createGain();
    s.gain.value = 0.3;
    this.sala.connect(s).connect(this.saida);
    this.musica = new Musica(c);
    this.musica.ajusta(this.volumeMusica);
    if (this.tocando) void this.musica.toca();
  }

  /** A trilha pode ser pedida antes do primeiro toque; ela espera o som ser liberado. */
  trilha(liga: boolean) { this.tocando = liga; if (liga) void this.musica?.toca(); else this.musica?.para(); }
  ajustaMusica(v: number) { this.volumeMusica = v; this.musica?.ajusta(v); }

  ajusta(v: number) {
    this.volume = v;
    if (this.ctx) this.saida.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
  }

  private env(t: number, pico: number, dur: number, ataque = 0.004) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(pico, 0.0002), t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.saida);
    g.connect(this.sala);
    return g;
  }

  private tom(tipo: OscillatorType, de: number, ate: number, dur: number, vol: number, atraso = 0, ataque = 0.004) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + atraso, o = this.ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(ate, 1), t + dur);
    o.connect(this.env(t, vol, dur, ataque));
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private sopro(tipo: BiquadFilterType, de: number, ate: number, dur: number, vol: number, q = 1, atraso = 0, ataque = 0.004) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + atraso, n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    n.buffer = this.chiado;
    n.loop = true;
    f.type = tipo;
    f.Q.value = q;
    f.frequency.setValueAtTime(de, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(ate, 10), t + dur);
    n.connect(f).connect(this.env(t, vol, dur, ataque));
    n.start(t, Math.random());
    n.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- golpes
  assobio(dur: number) { this.sopro('bandpass', 500, 2600, dur + 0.08, 0.35, 1.4, 0, dur * 0.7); }
  soco() { this.tom('sine', 170, 42, 0.2, 1); this.tom('triangle', 320, 90, 0.07, 0.5); this.sopro('lowpass', 2400, 260, 0.11, 0.9); }
  salto() { this.tom('sine', 90, 260, 0.22, 0.4); this.sopro('bandpass', 300, 1100, 0.25, 0.22, 1, 0, 0.1); }
  esmagar() {
    this.tom('sine', 120, 26, 0.75, 1.2);
    this.sopro('lowpass', 1500, 70, 0.6, 1.2);
    for (let i = 0; i < 7; i++) this.sopro('bandpass', 900 + Math.random() * 2600, 300, 0.05, 0.55, 3, i * 0.026 + Math.random() * 0.02);
    this.jorro(0.5, 0.05);
  }
  desembainhar() { this.sopro('highpass', 2200, 7000, 0.4, 0.22, 4, 0, 0.12); this.tom('sine', 2700, 3900, 0.5, 0.05, 0.05, 0.1); }
  cortar() { this.sopro('bandpass', 5200, 900, 0.17, 0.95, 1.2); this.tom('triangle', 3300, 2900, 0.55, 0.11); this.tom('sine', 4950, 4700, 0.7, 0.05); }
  jorro(dur: number, atraso = 0) {
    this.sopro('bandpass', 1300, 480, dur, 0.4, 0.8, atraso, 0.03);
    for (let t = 0; t < dur; t += 0.045 + Math.random() * 0.06) { const f = 260 + Math.random() * 500; this.tom('sine', f, f * 0.45, 0.06, 0.16, atraso + t); }
  }
  coice() { this.tom('sine', 210, 34, 0.32, 1.25); this.sopro('lowpass', 3600, 200, 0.16, 1.1); this.sopro('bandpass', 2300, 1500, 0.06, 0.9, 4); }
  relincho() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(620, t);
    o.frequency.linearRampToValueAtTime(1180, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.75);
    v.frequency.value = 17;
    vg.gain.value = 95;
    v.connect(vg).connect(o.frequency);
    f.type = 'bandpass';
    f.frequency.value = 1500;
    f.Q.value = 1.6;
    o.connect(f).connect(this.env(t, 0.34, 0.78, 0.04));
    for (const x of [o, v]) { x.start(t); x.stop(t + 0.85); }
  }
  voando() { this.tom('sine', 1500, 240, 1.2, 0.13, 0, 0.05); this.sopro('bandpass', 1800, 300, 1.1, 0.16, 2, 0, 0.05); }
  brilho() { [2100, 3150, 4200].forEach((f, i) => this.tom('sine', f, f, 0.5, 0.09, i * 0.045)); }
  magiaCarga(dur: number) {
    this.tom('sawtooth', 90, 620, dur, 0.13, 0, dur * 0.8);
    this.tom('sine', 330, 1400, dur, 0.13, 0, dur * 0.8);
    for (let i = 0; i < 12; i++) this.tom('sine', 900 + i * 170, 1100 + i * 190, 0.16, 0.05, (i / 12) * dur);
  }
  magiaTiro() { this.tom('sawtooth', 1900, 140, 0.32, 0.3); this.tom('square', 950, 60, 0.26, 0.14); this.sopro('bandpass', 4200, 500, 0.35, 0.5, 1); }
  explosao() { this.tom('sine', 150, 24, 0.95, 1.25); this.sopro('lowpass', 4600, 60, 1, 1.2); this.sopro('highpass', 1800, 4200, 0.25, 0.3); this.jorro(0.7, 0.08); }
  trovao() { this.sopro('highpass', 900, 3600, 0.14, 1.1); this.sopro('lowpass', 900, 40, 1.9, 1, 0.7, 0.05); this.tom('sine', 75, 24, 1.6, 0.9, 0.04); }

  // ---------------------------------------------------------------- passos
  madeira(f = 1) { this.tom('triangle', 210 * f, 90 * f, 0.09, 0.55); this.sopro('lowpass', 1500, 300, 0.05, 0.4); }
  casco() { this.madeira(1.25); setTimeout(() => this.madeira(1.1), 85); }
  arrasta(dur: number) { this.sopro('lowpass', 260, 190, dur, 0.7, 2, 0, 0.06); }
  pousa(t: Tipo) { if (t === 'torre' || t === 'rei') this.tom('sine', 95, 48, 0.16, 0.6); this.madeira({ peao: 1.35, cavalo: 1.1, bispo: 1.15, torre: 0.7, dama: 1, rei: 0.8 }[t]); }

  // ---------------------------------------------------------------- avisos
  clique() { this.tom('triangle', 640, 520, 0.05, 0.16); }
  escolhe() { this.tom('triangle', 420, 640, 0.08, 0.22); }
  nega() { this.tom('square', 170, 120, 0.13, 0.1); }
  roque() { this.tom('sine', 80, 40, 0.35, 0.8); [392, 523].forEach((f, i) => this.tom('triangle', f, f, 0.3, 0.16, i * 0.08)); }
  xeque() { [698, 659, 698].forEach((f, i) => { this.tom('sawtooth', f, f, 0.2, 0.1, i * 0.12); this.tom('sine', f / 2, f / 2, 0.25, 0.2, i * 0.12); }); }
  promocao() { [392, 494, 587, 784, 988, 1175].forEach((f, i) => { this.tom('triangle', f, f, 0.55, 0.16, i * 0.15); this.tom('sine', f * 2, f * 2, 0.4, 0.05, i * 0.15 + 0.03); }); }
  condenado() { for (let i = 0; i < 3; i++) { this.tom('sine', 62, 44, 0.16, 1, i * 0.32); this.tom('sine', 58, 40, 0.18, 0.7, i * 0.32 + 0.13); } }
  vitoria() { [523, 659, 784, 1047].forEach((f, i) => { this.tom('triangle', f, f, i === 3 ? 1.2 : 0.22, 0.24, i * 0.15); this.tom('sawtooth', f / 2, f / 2, i === 3 ? 1 : 0.2, 0.07, i * 0.15); }); }
  derrota() { [392, 370, 349, 262].forEach((f, i) => this.tom('triangle', f, i === 3 ? f * 0.94 : f, i === 3 ? 1.3 : 0.3, 0.22, i * 0.26)); }
  empate() { [440, 440, 415].forEach((f, i) => this.tom('triangle', f, f, 0.35, 0.18, i * 0.24)); }
}
