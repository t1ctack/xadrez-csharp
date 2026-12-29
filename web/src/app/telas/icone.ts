import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const DESENHOS = {
  desfazer: 'M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3',
  virar: 'M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4',
  desistir: 'M6 21V4M6 5c4-3 8 3 13 0v9c-5 3-9-3-13 0',
  menu: 'M4 7h16M4 12h16M4 17h16',
  opcoes: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5',
  fechar: 'M6 6l12 12M18 6 6 18',
  som: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mudo: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4',
  lances: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
} as const;
export type NomeDeIcone = keyof typeof DESENHOS;

@Component({
  selector: 'xq-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="d()" /></svg>`,
  styles: `:host { display: inline-flex } svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }`,
})
export class Icone {
  readonly nome = input.required<NomeDeIcone>();
  protected readonly d = computed(() => DESENHOS[this.nome()]);
}
