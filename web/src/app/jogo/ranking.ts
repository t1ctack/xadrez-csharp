import { Injectable, signal } from '@angular/core';
import type { Lado, Tipo } from '../cena/pecas';
import type { Nivel } from './motor';

export interface LinhaDoRanking { lugar: number; jogador: string; pontos: number; vitorias: number; noDificil: number; maisRapida: number; }
export interface Numeros { partidas: number; mortes: number; pecas: { peca: Tipo; mortes: number; porcentagem: number; vitimaPreferida: Tipo }[]; }
export interface Envio { modo: 'robo' | 'dupla'; nivel: Nivel | null; lado: Lado | null; brancas: string; pretas: string; lances: string[]; }

/** Fala com a API em .NET. O endereço vem de `config.json`; sem ele, o jogo funciona igual, só sem ranking. */
@Injectable({ providedIn: 'root' })
export class Ranking {
  readonly ligado = signal(false);
  private api = '';

  constructor() { void this.descobre(); }

  private async descobre() {
    try {
      const r = await fetch(new URL('config.json', document.baseURI));
      this.api = ((await r.json()) as { api?: string }).api?.replace(/\/$/, '') ?? '';
      this.ligado.set(!!this.api);
    } catch { /* sem configuração, sem ranking */ }
  }

  // O plano gratuito dorme quando ninguém usa e leva até um minuto para acordar.
  private async pede<T>(caminho: string, corpo?: unknown): Promise<T> {
    const r = await fetch(this.api + caminho, {
      signal: AbortSignal.timeout(75_000),
      ...(corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}),
    });
    if (!r.ok && r.status !== 409) throw new Error(String(r.status));
    return (await r.json()) as T;
  }

  envia(partida: Envio) { return this.pede<{ id?: string }>('/api/partidas', partida); }
  lista() { return this.pede<LinhaDoRanking[]>('/api/ranking'); }
  numeros() { return this.pede<Numeros>('/api/estatisticas'); }
}
