namespace Xeque.Motor;

/// <summary>Para onde cada peça alcança a partir de cada casa, calculado uma única vez.</summary>
internal static class Mapa
{
    private static readonly (int C, int L)[] Direcoes = [(0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)];

    /// <summary>Direções 0 a 3 são retas e 4 a 7 são diagonais.</summary>
    public static readonly int[][][] Raios = [.. Direcoes.Select(d => PorCasa(casa => Raio(casa, d.C, d.L)))];
    public static readonly int[][] Cavalo = PorCasa(casa => Saltos(casa, [(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)]));
    public static readonly int[][] Rei = PorCasa(casa => Saltos(casa, Direcoes));
    public static readonly int[][][] AtaqueDoPeao = [PorCasa(c => Saltos(c, [(-1, 1), (1, 1)])), PorCasa(c => Saltos(c, [(-1, -1), (1, -1)]))];

    /// <summary>De onde um peão desta cor estaria atacando a casa.</summary>
    public static readonly int[][][] OrigemDoPeao = [AtaqueDoPeao[1], AtaqueDoPeao[0]];

    /// <summary>Mexer ou capturar nestas casas acaba com o direito ao roque.</summary>
    public static readonly int[] MantemRoque = CriarMantemRoque();

    private static int[][] PorCasa(Func<int, int[]> regra) => [.. Enumerable.Range(0, 64).Select(regra)];

    private static int[] Raio(int casa, int c, int l)
    {
        var lista = new List<int>(7);
        for (int coluna = Casa.Coluna(casa) + c, linha = Casa.Linha(casa) + l; Casa.Existe(coluna, linha); coluna += c, linha += l)
            lista.Add(Casa.De(coluna, linha));
        return [.. lista];
    }

    private static int[] Saltos(int casa, (int C, int L)[] saltos) =>
        [.. saltos.Select(s => (C: Casa.Coluna(casa) + s.C, L: Casa.Linha(casa) + s.L)).Where(p => Casa.Existe(p.C, p.L)).Select(p => Casa.De(p.C, p.L))];

    private static int[] CriarMantemRoque()
    {
        var mapa = Enumerable.Repeat(15, 64).ToArray();
        mapa[0] = 15 & ~2; mapa[4] = 15 & ~3; mapa[7] = 15 & ~1;
        mapa[56] = 15 & ~8; mapa[60] = 15 & ~12; mapa[63] = 15 & ~4;
        return mapa;
    }
}

/// <summary>Números fixos usados para dar uma impressão digital a cada posição (técnica de Zobrist).</summary>
internal static class Sorteio
{
    private static ulong _semente = 0x5845515545UL;
    public static readonly ulong[] Pecas = Lista(16 * 64);
    public static readonly ulong[] Roques = Lista(16);
    public static readonly ulong[] EnPassant = Lista(8);
    public static readonly ulong Vez = Proximo();

    private static ulong[] Lista(int n) => [.. Enumerable.Range(0, n).Select(_ => Proximo())];

    private static ulong Proximo()
    {
        var z = _semente += 0x9E3779B97F4A7C15UL;
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBUL;
        return z ^ (z >> 31);
    }
}
