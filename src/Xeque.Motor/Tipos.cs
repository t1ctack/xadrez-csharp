namespace Xeque.Motor;

public enum Cor { Brancas = 0, Pretas = 1 }

public enum Tipo { Nenhum = 0, Peao = 1, Cavalo = 2, Bispo = 3, Torre = 4, Dama = 5, Rei = 6 }

[Flags]
public enum Sinal { Nenhum = 0, Captura = 1, EnPassant = 2, Roque = 4, PassoDuplo = 8 }

/// <summary>Uma jogada. Casas vão de 0 (a1) a 63 (h8).</summary>
public readonly record struct Lance(int De, int Para, Tipo Promocao = Tipo.Nenhum, Sinal Sinais = Sinal.Nenhum)
{
    public bool EhCaptura => (Sinais & Sinal.Captura) != 0;
    public bool EhEnPassant => (Sinais & Sinal.EnPassant) != 0;
    public bool EhRoque => (Sinais & Sinal.Roque) != 0;

    /// <summary>Notação de coordenadas, a mesma dos programas de xadrez: "e2e4", "e7e8q".</summary>
    public override string ToString() => Casa.Nome(De) + Casa.Nome(Para) + Promocao switch
    {
        Tipo.Dama => "q", Tipo.Torre => "r", Tipo.Bispo => "b", Tipo.Cavalo => "n", _ => ""
    };
}

public static class Casa
{
    public static int Coluna(int casa) => casa & 7;
    public static int Linha(int casa) => casa >> 3;
    public static int De(int coluna, int linha) => linha * 8 + coluna;
    public static bool Existe(int coluna, int linha) => (uint)coluna < 8 && (uint)linha < 8;
    public static string Nome(int casa) => $"{(char)('a' + Coluna(casa))}{(char)('1' + Linha(casa))}";

    public static int Ler(string nome)
    {
        if (nome.Length != 2 || !Existe(nome[0] - 'a', nome[1] - '1')) throw new FormatException($"Casa inválida: {nome}");
        return De(nome[0] - 'a', nome[1] - '1');
    }
}

/// <summary>Uma peça cabe em um número: o tipo nos três primeiros bits e a cor no quarto. Zero é casa vazia.</summary>
public static class Peca
{
    public static int Criar(Tipo tipo, Cor cor) => (int)tipo | ((int)cor << 3);
    public static Tipo TipoDe(int peca) => (Tipo)(peca & 7);
    public static Cor CorDe(int peca) => (Cor)(peca >> 3);

    private const string Letras = " pnbrqk";
    public static char Letra(int peca) => CorDe(peca) == Cor.Brancas ? char.ToUpperInvariant(Letras[peca & 7]) : Letras[peca & 7];

    public static int Ler(char letra)
    {
        var tipo = Letras.IndexOf(char.ToLowerInvariant(letra));
        if (tipo < 1) throw new FormatException($"Peça inválida: {letra}");
        return Criar((Tipo)tipo, char.IsUpper(letra) ? Cor.Brancas : Cor.Pretas);
    }
}
