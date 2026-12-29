import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LinhaDoRanking, Numeros, Ranking } from '../jogo/ranking';
import { T } from '../jogo/textos';

@Component({
  selector: 'xq-placar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (erro()) { <p>{{ T.rankingErro }}</p> }
    @else if (!linhas()) { <p>{{ T.buscando }}</p> }
    @else {
      @if (!linhas()!.length) { <p>{{ T.rankingVazio }}</p> } @else {
        <table>
          <thead><tr><th></th><th></th><th>{{ T.pontos }}</th><th>{{ T.vitorias }}</th><th>{{ T.rapida }}</th></tr></thead>
          <tbody>@for (l of linhas(); track l.jogador) { <tr><td>{{ l.lugar }}</td><th scope="row">{{ l.jogador }}</th><td>{{ l.pontos }}</td><td>{{ l.vitorias }}</td><td>{{ l.maisRapida }}</td></tr> }</tbody>
        </table>
      }
      <p class="nota">{{ T.regraPontos }}</p>
      @if (numeros()?.pecas?.length) {
        <h3>{{ T.maisMortal }}</h3>
        <ul class="barras">@for (x of numeros()!.pecas; track x.peca) { <li><span>{{ T.pecas[x.peca] }}</span><i [style.width.%]="(x.mortes / numeros()!.pecas[0].mortes) * 100"></i><b>{{ x.mortes }}</b></li> }</ul>
      }
    }
  `,
})
export class Placar {
  protected readonly T = T;
  protected readonly linhas = signal<LinhaDoRanking[] | null>(null);
  protected readonly numeros = signal<Numeros | null>(null);
  protected readonly erro = signal(false);

  constructor() {
    const r = inject(Ranking);
    Promise.all([r.lista(), r.numeros()]).then(([l, n]) => { this.linhas.set(l); this.numeros.set(n); }, () => this.erro.set(true));
  }
}
