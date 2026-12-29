import { computed, Injectable, signal } from '@angular/core';
import type { Cena, Graficos } from '../cena/cena';
import type { Lado, Tipo } from '../cena/pecas';
import { Cancelada } from '../cena/tempo';
import { Acontecimento, Estado, Final, Motor, Nivel } from './motor';
import type { Som } from './som';
import { T } from './textos';

export interface Ajustes {
  modo: 'robo' | 'dupla';
  nivel: Nivel;
  lado: Lado | 'sorteio';
  cores: Record<Lado, string>;
  nomes: Record<Lado, string>;
  sangue: boolean;
  cameraDeLuta: boolean;
  girar: boolean;
  rapido: boolean;
  graficos: Graficos;
  menosMovimento: boolean;
  volume: number;
  musica: number;
}

interface Salva { lances: string[]; meu: Lado; ajustes: Ajustes; }

const PADRAO: Ajustes = {
  modo: 'robo', nivel: 'normal', lado: 'brancas', cores: { brancas: '#f3ead8', pretas: '#2f6fe0' }, nomes: { brancas: '', pretas: '' },
  sangue: true, cameraDeLuta: true, girar: true, rapido: false, graficos: 'auto', volume: 0.8, musica: 0.6,
  menosMovimento: matchMedia('(prefers-reduced-motion: reduce)').matches,
};

const le = <X>(chave: string): X | null => { try { return JSON.parse(localStorage.getItem(chave) ?? 'null') as X | null; } catch { return null; } };
const grava = (chave: string, v: unknown) => { try { if (v === null) localStorage.removeItem(chave); else localStorage.setItem(chave, JSON.stringify(v)); } catch { /* sem armazenamento, sem problema */ } };

/** Junta as três partes: pergunta ao motor, manda a cena mostrar e avisa a tela. */
@Injectable({ providedIn: 'root' })
export class Partida {
  readonly ajustes = signal<Ajustes>({ ...PADRAO, ...le<Partial<Ajustes>>('xeque-ajustes') });
  readonly tela = signal<'carregando' | 'menu' | 'jogo' | 'erro'>('carregando');
  readonly estado = signal<Estado | null>(null);
  readonly final = signal<Final | null>(null);
  readonly pensando = signal(false);
  readonly ocupada = signal(false);
  readonly promovendo = signal<{ de: string; para: string } | null>(null);
  readonly mortes = signal<{ peca: Tipo; cor: Lado; vitima: Tipo }[]>([]);
  readonly salva = signal<Salva | null>(null);
  readonly meu = signal<Lado>('brancas');
  readonly lances = signal<string[]>([]);
  readonly historico = computed(() => this.estado()?.historico ?? []);

  private motor!: Motor;
  private cena!: Cena;
  private som!: Som;
  private escolhida: string | null = null;
  private versao = 0;

  readonly nome = (l: Lado): string => {
    const a = this.ajustes();
    if (a.modo === 'robo') return l === this.meu() ? T.voce : `${T.nomeRobo} (${T[a.nivel].toLowerCase()})`;
    return a.nomes[l].trim() || (l === 'brancas' ? T.jogador1 : T.jogador2);
  };

  async liga(cena: Cena, som: Som) {
    this.cena = cena;
    this.som = som;
    cena.aoTocar = (peca, chao) => this.toca(peca, chao);
    this.aplica();
    try {
      this.motor = new Motor();
      const e = await this.motor.nova();
      void cena.arruma(e.fen, false);
      const s = le<Salva>('xeque-partida');
      this.salva.set(s && s.lances?.length ? s : null);
      this.tela.set('menu');
    } catch (e) {
      console.error(e);
      this.tela.set('erro');
    }
  }

  muda(a: Partial<Ajustes>) {
    this.ajustes.update(x => ({ ...x, ...a }));
    grava('xeque-ajustes', this.ajustes());
    this.aplica();
  }

  private aplica() {
    const a = this.ajustes();
    this.cena.configura({ cores: a.cores, sangue: a.sangue, cameraDeLuta: a.cameraDeLuta, ritmo: a.rapido ? 2.1 : 1, graficos: a.graficos, menosMovimento: a.menosMovimento });
    this.som.ajusta(a.volume);
    this.som.ajustaMusica(a.musica);
    this.cena.vez(this.estado()?.vez ?? 'brancas');
  }

  private euJogo(l: Lado) { return this.ajustes().modo === 'dupla' || l === this.meu(); }

  async comeca() {
    const a = this.ajustes();
    const meu: Lado = a.modo === 'dupla' ? 'brancas' : a.lado === 'sorteio' ? (Math.random() < 0.5 ? 'brancas' : 'pretas') : a.lado;
    await this.abre([], meu, true);
  }

  async continua() {
    const s = this.salva();
    if (!s) return;
    this.muda({ ...s.ajustes, volume: this.ajustes().volume, musica: this.ajustes().musica, sangue: this.ajustes().sangue, graficos: this.ajustes().graficos, menosMovimento: this.ajustes().menosMovimento });
    await this.abre(s.lances, s.meu, false);
  }

  private async abre(lances: string[], meu: Lado, cai: boolean) {
    const v = ++this.versao;
    this.meu.set(meu);
    this.final.set(null);
    this.promovendo.set(null);
    this.pensando.set(false);
    this.escolhida = null;
    this.ocupada.set(true);
    this.lances.set([]);
    this.mortes.set([]);
    this.tela.set('jogo');
    this.som.trilha(true);
    try {
      let e = await this.motor.nova();
      for (const l of lances) this.anota(await this.motor.jogar(l));
      if (lances.length) e = await this.motor.estado();
      if (v !== this.versao) return;
      this.estado.set(e);
      this.cena.vez(e.vez);
      this.cena.lado(this.ajustes().modo === 'dupla' && this.ajustes().girar ? e.vez : meu);
      await this.cena.arruma(e.fen, cai);
      if (v !== this.versao) return;
      this.ocupada.set(false);
      this.guarda();
      this.clima(e);
      if (!this.euJogo(e.vez)) await this.robo(v);
    } catch (e) { this.trata(e); }
  }

  private anota(a: Acontecimento) {
    this.lances.update(x => [...x, a.lance]);
    if (a.captura) this.mortes.update(x => [...x, { peca: a.peca, cor: a.cor, vitima: a.captura!.peca }]);
  }

  /** Quanto mais mortes e menos peças, mais quente a música. Xeque acende tudo. */
  private clima(e: Estado) {
    const pecas = e.fen.split(' ')[0].replace(/[^a-z]/gi, '').length;
    this.som.musica?.clima(0.2 + ((32 - pecas) / 24) * 0.5 + Math.min(0.1, this.lances().length / 400) + (e.xeque ? 0.4 : 0));
  }

  private guarda() {
    const s: Salva | null = this.final() || !this.lances().length ? null : { lances: this.lances(), meu: this.meu(), ajustes: this.ajustes() };
    this.salva.set(s);
    grava('xeque-partida', s);
  }

  // ---------------------------------------------------------------- jogadas

  private toca(peca: string | null, chao: string | null) {
    this.som.acorda();
    if (this.tela() !== 'jogo') return;
    if (this.ocupada()) { this.cena.apressa(true); return; }
    const e = this.estado();
    if (!e || this.final() || this.promovendo() || !this.euJogo(e.vez)) return;
    // Com uma peça escolhida, vale o primeiro destino possível: a peça tocada ou a casa atrás dela.
    const destino = [peca, chao].find(c => c && e.lances.some(l => l.startsWith(this.escolhida + c)));
    const casa = peca ?? chao;
    if (this.escolhida && destino) {
      const opcoes = e.lances.filter(l => l.startsWith(this.escolhida + destino));
      if (opcoes.length > 1) { this.promovendo.set({ de: this.escolhida, para: destino }); return; }
      void this.joga(opcoes[0]);
      return;
    }
    const daqui = casa ? e.lances.filter(l => l.startsWith(casa)) : [];
    if (!casa || casa === this.escolhida || !daqui.length) {
      if (this.escolhida) this.som.clique(); else if (casa) this.som.nega();
      this.escolhida = null;
      this.cena.mostra([]);
      return;
    }
    this.escolhida = casa;
    this.som.escolhe();
    const ocupadas = this.casasOcupadas(e.fen);
    const alvos = [...new Set(daqui.map(l => l.slice(2, 4)))];
    const peao = /[pP]/.test(ocupadas.get(casa) ?? '');
    this.cena.mostra(alvos.map(para => ({ para, captura: ocupadas.has(para) || (peao && para[0] !== casa[0]) })), casa);
  }

  private casasOcupadas(fen: string) {
    const m = new Map<string, string>();
    fen.split(' ')[0].split('/').forEach((linha, i) => {
      let c = 0;
      for (const l of linha) { if (l >= '1' && l <= '8') c += +l; else m.set(String.fromCharCode(97 + c++, 56 - i), l); }
    });
    return m;
  }

  escolhePromocao(letra: string | null) {
    const p = this.promovendo();
    this.promovendo.set(null);
    if (p && letra) void this.joga(p.de + p.para + letra);
  }

  private async joga(lance: string) {
    const v = this.versao;
    this.escolhida = null;
    this.ocupada.set(true);
    this.cena.mostra([]);
    try {
      const a = await this.motor.jogar(lance);
      if (v !== this.versao) return;
      this.anota(a);
      const e = await this.motor.estado();
      // O robô já começa a pensar enquanto a animação roda.
      const resposta = !a.final && !this.euJogo(e.vez) ? this.motor.pensar(this.ajustes().nivel, 1600) : null;
      resposta?.catch(() => {});
      if (a.captura || a.promocao || a.final) this.som.musica?.golpe(a.final || a.peca === 'rei' || a.captura?.peca === 'dama' ? 1 : a.promocao ? 0.9 : 0.72, a.peca === 'rei' ? 8 : 5.5);
      await this.cena.executa(a);
      if (v !== this.versao) return;
      this.cena.apressa(false);
      this.estado.set(e);
      this.cena.vez(e.vez);
      this.clima(e);
      if (a.final) { this.termina(a.final); return; }
      this.guarda();
      if (this.ajustes().modo === 'dupla' && this.ajustes().girar) this.cena.lado(e.vez);
      if (resposta) await this.robo(v, resposta);
      else this.ocupada.set(false);
    } catch (e) { this.trata(e); }
  }

  private async robo(v: number, resposta = this.motor.pensar(this.ajustes().nivel, 1600)) {
    this.ocupada.set(true);
    this.pensando.set(true);
    const [lance] = await Promise.all([resposta, new Promise(ok => setTimeout(ok, 350))]);
    if (v !== this.versao) return;
    this.pensando.set(false);
    await this.joga(lance);
  }

  private termina(f: Final) {
    this.final.set(f);
    this.som.trilha(false);
    this.ocupada.set(false);
    this.guarda();
    if (f.vencedor === 'empate') return;
    if (this.ajustes().modo === 'robo' && f.vencedor !== this.meu()) this.som.derrota(); else this.som.vitoria();
  }

  async desfaz() {
    const e = this.estado();
    if (!e || this.ocupada() || !this.lances().length) return;
    // Contra o robô, volta até ser a minha vez de novo.
    const n = this.ajustes().modo === 'robo' ? (e.vez === this.meu() ? 2 : 1) : 1;
    if (this.lances().length < n) return;
    const v = ++this.versao, era = await this.motor.desfazer(n);
    if (v !== this.versao) return;
    const ficam = this.lances().slice(0, -n);
    this.lances.set(ficam);
    this.mortes.update(m => m.slice(0, era.historico.filter(h => h.includes('x')).length));
    this.escolhida = null;
    this.final.set(null);
    this.estado.set(era);
    this.som.trilha(true);
    this.clima(era);
    this.som.clique();
    void this.cena.arruma(era.fen, false);
    this.cena.vez(era.vez);
    if (this.ajustes().modo === 'dupla' && this.ajustes().girar) this.cena.lado(era.vez);
    this.guarda();
  }

  async desiste() {
    const e = this.estado();
    if (!e || this.final()) return;
    const quem = this.ajustes().modo === 'robo' ? this.meu() : e.vez;
    const v = ++this.versao;
    this.pensando.set(false);
    this.ocupada.set(true);
    try {
      await this.cena.arruma(e.fen, false);
      await this.cena.desiste(quem);
      if (v === this.versao) this.termina({ vencedor: quem === 'brancas' ? 'pretas' : 'brancas', motivo: 'desistência' });
    } catch (x) { this.trata(x); }
  }

  sai() {
    this.som.trilha(false);
    this.versao++;
    this.pensando.set(false);
    this.ocupada.set(false);
    this.promovendo.set(null);
    this.escolhida = null;
    this.cena.apressa(false);
    void this.cena.arruma('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', false);
    this.cena.lado('brancas');
    this.final.set(null);
    this.estado.set(null);
    this.cena.vez('brancas');
    this.tela.set('menu');
  }

  private trata(e: unknown) {
    if (e instanceof Cancelada) return;
    console.error(e);
    this.tela.set('erro');
  }
}
