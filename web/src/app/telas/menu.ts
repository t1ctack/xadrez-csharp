import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import type { Lado, Tipo } from '../cena/pecas';
import { Partida } from '../jogo/partida';
import { Ranking } from '../jogo/ranking';
import { T } from '../jogo/textos';
import { Opcoes } from './opcoes';

const PALETA = ['#f3ead8', '#2c303b', '#2f6fe0', '#d8343a', '#1fa971', '#f0b32c', '#8e52f0', '#ff78bd', '#f5702a', '#19bccb'];
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/** Diferença aproximada entre duas cores, como o olho percebe. */
const distancia = (a: string, b: string) => {
  const [x, y] = [rgb(a), rgb(b)], m = (x[0] + y[0]) / 2, [r, g, z] = x.map((v, i) => v - y[i]);
  return Math.sqrt((2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * z * z);
};

@Component({
  selector: 'xq-menu',
  imports: [Opcoes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>{{ T.titulo }}</h1>
    <p class="sub">{{ T.sub }}</p>
    @if (p.salva(); as s) { <button class="bt" (click)="p.continua()">{{ T.continuar }}<small>{{ s.lances.length }}</small></button> }

    <fieldset><legend>{{ T.modo }}</legend>
      <div class="grupo">
        @for (m of modos; track m) { <button type="button" [attr.aria-pressed]="p.ajustes().modo === m" (click)="p.muda({ modo: m })">{{ T[m] }}</button> }
      </div>
    </fieldset>
    @if (p.ajustes().modo === 'robo') {
      <fieldset><legend>{{ T.nivel }}</legend>
        <div class="grupo">
          @for (n of niveis; track n) { <button type="button" [attr.aria-pressed]="p.ajustes().nivel === n" (click)="p.muda({ nivel: n })">{{ T[n] }}</button> }
        </div>
      </fieldset>
      <fieldset><legend>{{ T.lado }}</legend>
        <div class="grupo">
          @for (l of ladosComSorteio; track l) { <button type="button" [attr.aria-pressed]="p.ajustes().lado === l" (click)="p.muda({ lado: l })">{{ T[l] }}</button> }
        </div>
      </fieldset>
    }

    @for (l of lados; track l) {
      <fieldset class="lado"><legend>{{ T[l] }}</legend>
        @if (p.ajustes().modo === 'dupla') {
          <input class="nome" maxlength="20" autocomplete="off" [attr.aria-label]="T[l]" [placeholder]="l === 'brancas' ? T.jogador1 : T.jogador2" [value]="p.ajustes().nomes[l]" (input)="nome(l, $any($event.target).value)" />
        }
        <div class="cores">
          @for (c of paleta; track c) { <button type="button" class="cor" [style.background]="c" [attr.aria-label]="T.corDe + ' ' + T[l] + ': ' + c" [attr.aria-pressed]="p.ajustes().cores[l] === c" [disabled]="parecida(l, c)" (click)="cor(l, c)"></button> }
          <label class="cor outra" [class.usada]="!paleta.includes(p.ajustes().cores[l])" [style.--c]="p.ajustes().cores[l]" [title]="T.outraCor"><input type="color" [attr.aria-label]="T.outraCor" [value]="p.ajustes().cores[l]" (change)="cor(l, $any($event.target).value)" /></label>
        </div>
        @if (aviso() === l) { <p class="aviso" role="alert">{{ T.coresIguais }}</p> }
      </fieldset>
    }
    <button class="bt cheio" (click)="p.comeca()">{{ T.jogar }}</button>

    <details><summary>{{ T.opcoes }}</summary><xq-opcoes /></details>
    <details><summary>{{ T.mortes }}</summary>
      <dl>@for (t of tipos; track t) { <div><dt>{{ T.pecas[t] }}</dt><dd>{{ T.golpes[t] }}</dd></div> }</dl>
    </details>
    <p class="pe">
      @if (ranking.ligado()) { <button class="link" (click)="verRanking.emit()">{{ T.ranking }}</button> }
      <a href="https://github.com/t1ctack/xadrez-csharp" target="_blank" rel="noopener">{{ T.codigo }}</a>
    </p>
  `,
})
export class Menu {
  readonly verRanking = output<void>();
  protected readonly p = inject(Partida);
  protected readonly ranking = inject(Ranking);
  protected readonly T = T;
  protected readonly paleta = PALETA;
  protected readonly modos = ['robo', 'dupla'] as const;
  protected readonly niveis = ['facil', 'normal', 'dificil'] as const;
  protected readonly lados: Lado[] = ['brancas', 'pretas'];
  protected readonly ladosComSorteio = ['brancas', 'sorteio', 'pretas'] as const;
  protected readonly tipos: Tipo[] = ['peao', 'torre', 'bispo', 'cavalo', 'dama', 'rei'];
  protected readonly aviso = signal<Lado | null>(null);

  protected parecida(l: Lado, c: string) { return distancia(c, this.p.ajustes().cores[l === 'brancas' ? 'pretas' : 'brancas']) < 110; }
  protected cor(l: Lado, c: string) {
    if (this.parecida(l, c)) { this.aviso.set(l); return; }
    this.aviso.set(null);
    this.p.muda({ cores: { ...this.p.ajustes().cores, [l]: c } });
  }
  protected nome(l: Lado, n: string) { this.p.muda({ nomes: { ...this.p.ajustes().nomes, [l]: n } }); }
}
