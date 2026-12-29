import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Cena } from './cena/cena';
import { Partida } from './jogo/partida';
import { Som } from './jogo/som';
import { T } from './jogo/textos';
import { Icone } from './telas/icone';
import { Jogo } from './telas/jogo';
import { Menu } from './telas/menu';
import { Placar } from './telas/placar';

@Component({
  selector: 'xq-raiz',
  imports: [Icone, Jogo, Menu, Placar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(pointerdown)': 'som.acorda()', '(keydown)': 'som.acorda()', '[class.no-menu]': "p.tela() === 'menu'" },
  template: `
    <canvas #palco [attr.aria-label]="T.titulo"></canvas>
    @switch (p.tela()) {
      @case ('carregando') { <p class="carga" role="status">{{ T.carregando }}</p> }
      @case ('erro') { <div class="janela" role="alert"><p>{{ T.erro }}</p><button class="bt cheio" (click)="recarrega()">{{ T.recarregar }}</button></div> }
      @case ('menu') { <xq-menu (verRanking)="ranking.set(true)" /> }
      @case ('jogo') { <xq-jogo (virou)="vira()" /> }
    }
    @if (ranking()) {
      <div class="veu" (click)="ranking.set(false)"></div>
      <div class="janela larga" role="dialog" aria-modal="true"><header><h2>{{ T.ranking }}</h2><button class="so-icone" [attr.aria-label]="T.fechar" (click)="ranking.set(false)"><xq-icone nome="fechar" /></button></header><xq-placar /></div>
    }
  `,
})
export class App {
  protected readonly p = inject(Partida);
  protected readonly som = new Som();
  protected readonly T = T;
  protected readonly ranking = signal(false);
  private readonly palco = viewChild.required<ElementRef<HTMLCanvasElement>>('palco');
  private cena?: Cena;
  private virado = false;

  constructor() {
    afterNextRender(() => {
      this.cena = new Cena(this.palco().nativeElement, this.som);
      if (new URLSearchParams(location.search).has('teste')) Object.assign(window, { xeque: { cena: this.cena, partida: this.p } });
      void this.p.liga(this.cena, this.som);
    });
    inject(DestroyRef).onDestroy(() => this.cena?.destroi());
  }

  protected vira() { this.virado = !this.virado; this.cena?.lado((this.p.meu() === 'brancas') === this.virado ? 'pretas' : 'brancas'); }
  protected recarrega() { location.reload(); }
}
