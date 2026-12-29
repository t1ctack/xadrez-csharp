import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import type { Lado, Tipo } from '../cena/pecas';
import { Partida } from '../jogo/partida';
import { Ranking } from '../jogo/ranking';
import { notacao, T } from '../jogo/textos';
import { Icone } from './icone';
import { Opcoes } from './opcoes';

const FIGURA: Record<Tipo, string> = { peao: '♟', cavalo: '♞', bispo: '♝', torre: '♜', dama: '♛', rei: '♚' };
const VALOR: Record<Tipo, number> = { peao: 1, cavalo: 3, bispo: 3, torre: 5, dama: 9, rei: 0 };

@Component({
  selector: 'xq-jogo',
  imports: [Icone, Opcoes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="jogadores">
      @for (l of ordem(); track l) {
        <section class="jogador" [class.vez]="p.estado()?.vez === l && !p.final()" [style.--c]="p.ajustes().cores[l]">
          <strong><i></i>{{ p.nome(l) }}</strong>
          <span class="situacao">
            @if (p.pensando() && p.estado()?.vez === l) { {{ T.pensando }}<b class="pontos"></b> }
            @else if (p.estado()?.xeque && p.estado()?.vez === l) { <em>{{ T.xeque }}</em> }
          </span>
          <span class="mortos" aria-hidden="true">@for (m of mortosPor(l); track $index) {<span>{{ figura[m] }}&#xFE0E;</span>}@if (saldo(l) > 0) {<b>+{{ saldo(l) }}</b>}</span>
        </section>
      }
    </div>

    <aside class="lances" [class.aberto]="verLances()">
      <h2>{{ T.lances }}</h2>
      <ol #lista>@for (par of pares(); track $index) { <li><span>{{ par[0] }}</span><span>{{ par[1] }}</span></li> } @empty { <p>{{ T.semLances }}</p> }</ol>
    </aside>

    <nav class="barra">
      <button (click)="p.desfaz()" [disabled]="p.ocupada() || !p.lances().length"><xq-icone nome="desfazer" />{{ T.desfazer }}</button>
      <button (click)="virou.emit()"><xq-icone nome="virar" />{{ T.virar }}</button>
      <button class="so-celular" (click)="verLances.set(!verLances())" [attr.aria-pressed]="verLances()"><xq-icone nome="lances" />{{ T.lances }}</button>
      <button (click)="painel.set('opcoes')"><xq-icone nome="opcoes" />{{ T.opcoes }}</button>
      <button (click)="painel.set('desistir')" [disabled]="!!p.final() || !p.lances().length"><xq-icone nome="desistir" />{{ T.desistir }}</button>
      <button (click)="p.sai()"><xq-icone nome="menu" />{{ T.menu }}</button>
    </nav>

    @if (painel(); as nome) {
      <div class="veu" (click)="painel.set(null)"></div>
      <div class="janela" role="dialog" aria-modal="true" tabindex="-1" #janela (keydown.escape)="painel.set(null)">
        @if (nome === 'opcoes') { <h2>{{ T.opcoes }}</h2><xq-opcoes /><p class="nota">{{ T.arraste }}</p><button class="bt" (click)="painel.set(null)">{{ T.fechar }}</button> }
        @else { <h2>{{ T.certeza }}</h2><div class="acoes"><button class="bt perigo" (click)="painel.set(null); p.desiste()">{{ T.sim }}</button><button class="bt" (click)="painel.set(null)">{{ T.nao }}</button></div> }
      </div>
    }
    @if (p.promovendo()) {
      <div class="veu" (click)="p.escolhePromocao(null)"></div>
      <div class="janela" role="dialog" aria-modal="true" tabindex="-1" #janela (keydown.escape)="p.escolhePromocao(null)">
        <h2>{{ T.promove }}</h2>
        <div class="escolha">@for (o of promocoes; track o[0]) { <button (click)="p.escolhePromocao(o[0])"><b>{{ figura[o[1]] }}&#xFE0E;</b>{{ T.pecas[o[1]] }}</button> }</div>
      </div>
    }
    @if (p.final(); as f) {
      <div class="janela fim" role="dialog" tabindex="-1" #janela>
        <h2>{{ f.vencedor === 'empate' ? T.empatou : T.venceu(p.nome(f.vencedor)) }}</h2>
        <p>{{ T.motivos[f.motivo] }}. {{ T.resumo(p.lances().length, p.mortes().length) }}.</p>
        @if (podeEnviar()) {
          @switch (envio()) {
            @case ('enviado') { <p class="ok">{{ T.enviado }}</p> }
            @case ('enviando') { <p class="nota">{{ T.enviando }}</p> }
            @default {
              <form (submit)="$event.preventDefault(); envia(campo.value)">
                <label>{{ T.seuNome }}<input #campo maxlength="20" autocomplete="nickname" /></label><button class="bt">{{ T.enviar }}</button>
              </form>
              @if (envio()) { <p class="aviso" role="alert">{{ envio() === 'nome' ? T.nomeRuim : T.falhou }}</p> }
            }
          }
        }
        <div class="acoes"><button class="bt cheio" (click)="p.comeca()">{{ T.revanche }}</button><button class="bt" (click)="p.sai()">{{ T.menu }}</button></div>
      </div>
    }
  `,
})
export class Jogo {
  readonly virou = output<void>();
  protected readonly p = inject(Partida);
  private readonly ranking = inject(Ranking);
  protected readonly T = T;
  protected readonly figura = FIGURA;
  protected readonly promocoes: [string, Tipo][] = [['q', 'dama'], ['r', 'torre'], ['b', 'bispo'], ['n', 'cavalo']];
  protected readonly painel = signal<'opcoes' | 'desistir' | null>(null);
  protected readonly verLances = signal(false);
  protected readonly envio = signal<'' | 'enviando' | 'enviado' | 'falhou' | 'nome'>('');
  protected readonly ordem = computed<Lado[]>(() => (this.p.meu() === 'brancas' ? ['brancas', 'pretas'] : ['pretas', 'brancas']));
  protected readonly pares = computed(() => {
    const h = this.p.historico().map(notacao);
    return Array.from({ length: Math.ceil(h.length / 2) }, (_, i) => [h[i * 2], h[i * 2 + 1] ?? '']);
  });
  protected readonly podeEnviar = computed(() => {
    const f = this.p.final();
    return this.ranking.ligado() && this.p.ajustes().modo === 'robo' && f?.motivo === 'xeque-mate' && f.vencedor === this.p.meu();
  });
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  private readonly janela = viewChild<ElementRef<HTMLElement>>('janela');

  constructor() {
    afterRenderEffect(() => { this.pares(); const l = this.lista()?.nativeElement; if (l) l.scrollTop = l.scrollHeight; });
    afterRenderEffect(() => this.janela()?.nativeElement.focus({ preventScroll: true }));
    afterRenderEffect(() => { if (!this.p.final()) this.envio.set(''); });
  }

  protected mortosPor(l: Lado) { return this.p.mortes().filter(m => m.cor === l).map(m => m.vitima).sort((a, b) => VALOR[b] - VALOR[a]); }
  protected saldo(l: Lado) { return this.p.mortes().reduce((s, m) => s + (m.cor === l ? 1 : -1) * VALOR[m.vitima], 0); }

  protected async envia(nome: string) {
    const n = nome.trim();
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,19}$/u.test(n)) { this.envio.set('nome'); return; }
    this.envio.set('enviando');
    const meu = this.p.meu();
    try {
      await this.ranking.envia({ modo: 'robo', nivel: this.p.ajustes().nivel, lado: meu, brancas: meu === 'brancas' ? n : 'Robô', pretas: meu === 'pretas' ? n : 'Robô', lances: this.p.lances() });
      this.envio.set('enviado');
    } catch { this.envio.set('falhou'); }
  }
}
