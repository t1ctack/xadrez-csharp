import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Partida } from '../jogo/partida';
import { T } from '../jogo/textos';

/** Chaves de ligar e desligar. Aparece no menu e no meio da partida. */
@Component({
  selector: 'xq-opcoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (c of chaves; track c.id) {
      @if (c.id !== 'girar' || p.ajustes().modo === 'dupla') {
        <label class="chave"><span>{{ c.texto }}</span><input type="checkbox" role="switch" [checked]="p.ajustes()[c.id]" (change)="troca(c.id)" /></label>
      }
    }
    <label class="chave"><span>{{ T.graficos }}</span>
      <select [value]="p.ajustes().graficos" (change)="p.muda({ graficos: $any($event.target).value })">@for (g of graficos; track g) { <option [value]="g" [selected]="g === p.ajustes().graficos">{{ T[g] }}</option> }</select></label>
    <label class="chave"><span>{{ T.volume }}</span><input type="range" min="0" max="1" step="0.05" [value]="p.ajustes().volume" (input)="p.muda({ volume: +$any($event.target).value })" /></label>
    <label class="chave"><span>{{ T.musica }}</span><input type="range" min="0" max="1" step="0.05" [value]="p.ajustes().musica" (input)="p.muda({ musica: +$any($event.target).value })" /></label>
  `,
  styles: `:host { display: grid }`,
})
export class Opcoes {
  protected readonly p = inject(Partida);
  protected readonly T = T;
  protected readonly graficos = ['auto', 'alto', 'leve'] as const;
  protected readonly chaves = [
    { id: 'sangue', texto: T.sangue }, { id: 'cameraDeLuta', texto: T.cameraLuta }, { id: 'girar', texto: T.girar }, { id: 'rapido', texto: T.rapido }, { id: 'menosMovimento', texto: T.menosMovimento },
  ] as const;

  protected troca(id: (typeof this.chaves)[number]['id']) { this.p.muda({ [id]: !this.p.ajustes()[id] }); }
}
