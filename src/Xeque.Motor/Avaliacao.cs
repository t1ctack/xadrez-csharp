namespace Xeque.Motor;

/// <summary>Dá uma nota à posição, em centésimos de peão, para quem vai jogar.</summary>
internal static class Avaliacao
{
    private static readonly int[] Valor = [0, 100, 320, 330, 500, 900, 0];

    // Cada tabela é vista do lado das brancas, com a oitava linha em cima, e premia as boas casas de cada peça.
    private static readonly int[] Peao =
    [
         0,  0,  0,  0,  0,  0,  0,  0,
        50, 50, 50, 50, 50, 50, 50, 50,
        10, 10, 20, 30, 30, 20, 10, 10,
         5,  5, 10, 25, 25, 10,  5,  5,
         0,  0,  0, 20, 20,  0,  0,  0,
         5, -5,-10,  0,  0,-10, -5,  5,
         5, 10, 10,-20,-20, 10, 10,  5,
         0,  0,  0,  0,  0,  0,  0,  0
    ];

    private static readonly int[][] Tabelas =
    [
        [], Peao,
        Montar((c, l) => 18 - 11 * Borda(c, l)),                                             // cavalo: longe das bordas
        Montar((c, l) => 12 - 6 * Borda(c, l) + (l == 1 && c is 1 or 6 ? 8 : 0)),            // bispo: diagonais longas
        Montar((c, l) => l == 6 ? 10 : l == 0 && c is 3 or 4 ? 5 : c is 0 or 7 && l > 0 ? -5 : 0), // torre: sétima linha
        Montar((c, l) => 5 - 4 * Borda(c, l)),                                               // dama: leve preferência pelo centro
        Montar((c, l) => l == 0 ? (c is 1 or 2 or 6 ? 30 : c is 0 or 7 ? 20 : 0) : l == 1 ? -10 : -20 - 8 * l), // rei: abrigado
    ];

    private static readonly int[] ReiNoFinal = Montar((c, l) => 30 - 20 * Borda(c, l));

    /// <summary>0 no centro do tabuleiro, 3 na borda.</summary>
    private static int Borda(int c, int l) => Math.Max(Math.Max(3 - c, c - 4), Math.Max(3 - l, l - 4));

    private static int[] Montar(Func<int, int, int> regra) =>
        [.. Enumerable.Range(0, 64).Select(i => regra(i & 7, 7 - (i >> 3)))];

    public static int Nota(Posicao p)
    {
        int nota = 0, pecas = 0;
        Span<int> bispos = stackalloc int[2];
        Span<int> colunas = stackalloc int[16];
        for (var casa = 0; casa < 64; casa++)
        {
            var peca = p[casa];
            if (peca == 0) continue;
            var tipo = peca & 7;
            var cor = peca >> 3;
            if (tipo == (int)Tipo.Rei) continue;
            var valor = Valor[tipo] + Tabelas[tipo][cor == 0 ? casa ^ 56 : casa];
            if (tipo == (int)Tipo.Peao) colunas[cor * 8 + (casa & 7)]++;
            else pecas += Valor[tipo];
            if (tipo == (int)Tipo.Bispo) bispos[cor]++;
            nota += cor == 0 ? valor : -valor;
        }
        if (bispos[0] >= 2) nota += 30;
        if (bispos[1] >= 2) nota -= 30;
        for (var c = 0; c < 8; c++)
        {
            if (colunas[c] > 1) nota -= 12 * (colunas[c] - 1);
            if (colunas[8 + c] > 1) nota += 12 * (colunas[8 + c] - 1);
        }
        var rei = pecas < 2600 ? ReiNoFinal : Tabelas[(int)Tipo.Rei];
        nota += rei[p.CasaDoRei(Cor.Brancas) ^ 56] - rei[p.CasaDoRei(Cor.Pretas)];
        return p.Vez == Cor.Brancas ? nota : -nota;
    }
}
