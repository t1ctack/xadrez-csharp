using System.Text;

namespace Xeque.Motor;

/// <summary>Uma partida inteira: a posição atual, o histórico e como ela terminou.</summary>
public sealed class Partida
{
    private readonly string _inicio;
    private readonly List<Acontecimento> _historico = [];

    public Posicao Posicao { get; private set; }
    public IReadOnlyList<Acontecimento> Historico => _historico;

    public Partida(string? fen = null)
    {
        _inicio = string.IsNullOrWhiteSpace(fen) ? Posicao.Inicial : fen;
        Posicao = new Posicao(_inicio);
    }

    /// <summary>Joga um lance como "e2e4" e conta tudo o que aconteceu, para a tela saber qual animação mostrar.</summary>
    public Acontecimento Jogar(string texto)
    {
        if (Final() != null) throw new LanceInvalidoException("A partida já terminou.");
        var legais = Posicao.LancesLegais();
        var i = legais.FindIndex(l => l.ToString() == texto);
        if (i < 0) throw new LanceInvalidoException($"Lance inválido: {texto}");
        var lance = legais[i];
        var peca = Posicao[lance.De];
        var cor = Posicao.Vez;
        var notacao = Notacao(lance, legais);

        Captura? captura = null;
        if (lance.EhCaptura)
        {
            var casa = lance.EhEnPassant ? lance.Para + (cor == Cor.Brancas ? -8 : 8) : lance.Para;
            captura = new Captura(Nome(Peca.TipoDe(Posicao[casa])), Casa.Nome(casa));
        }
        Roque? roque = null;
        if (lance.EhRoque)
        {
            var (de, para) = Posicao.TorreDoRoque(lance);
            roque = new Roque(Casa.Nome(de), Casa.Nome(para));
        }

        Posicao.Fazer(lance);
        var final = Final();
        var xeque = Posicao.EmXeque(Posicao.Vez);
        notacao += final?.Motivo == "xeque-mate" ? "#" : xeque ? "+" : "";
        var acontecimento = new Acontecimento(texto, notacao, Nome(Peca.TipoDe(peca)), Nome(cor), Casa.Nome(lance.De), Casa.Nome(lance.Para),
            captura, roque, lance.EhEnPassant, lance.Promocao == Tipo.Nenhum ? null : Nome(lance.Promocao), xeque, final);
        _historico.Add(acontecimento);
        return acontecimento;
    }

    public void Desfazer(int lances)
    {
        for (; lances > 0 && _historico.Count > 0; lances--)
        {
            Posicao.Desfazer();
            _historico.RemoveAt(_historico.Count - 1);
        }
    }

    /// <summary>Como a partida terminou, ou nulo se ela continua.</summary>
    public Final? Final()
    {
        if (Posicao.LancesLegais().Count == 0)
            return Posicao.EmXeque(Posicao.Vez)
                ? new Final(Posicao.Vez == Cor.Brancas ? "pretas" : "brancas", "xeque-mate")
                : new Final("empate", "afogamento");
        if (Posicao.MaterialInsuficiente()) return new Final("empate", "material insuficiente");
        if (Posicao.MeiosLances >= 100) return new Final("empate", "50 lances");
        if (Posicao.Repeticoes() >= 3) return new Final("empate", "repetição");
        return null;
    }

    public Estado Estado() => new(Posicao.Fen(), Nome(Posicao.Vez), Posicao.EmXeque(Posicao.Vez),
        Final() is { } f ? [] : [.. Posicao.LancesLegais().Select(l => l.ToString())], [.. _historico.Select(h => h.Notacao)], Final());

    /// <summary>Notação algébrica em português: "Cf3", "Dxe5", "O-O".</summary>
    private string Notacao(Lance lance, List<Lance> legais)
    {
        if (lance.EhRoque) return lance.Para > lance.De ? "O-O" : "O-O-O";
        var tipo = Peca.TipoDe(Posicao[lance.De]);
        var sb = new StringBuilder();
        if (tipo == Tipo.Peao)
        {
            if (lance.EhCaptura) sb.Append(Casa.Nome(lance.De)[0]);
        }
        else
        {
            sb.Append(Letra(tipo));
            var gemeas = legais.Where(l => l.Para == lance.Para && l.De != lance.De && Peca.TipoDe(Posicao[l.De]) == tipo).ToList();
            if (gemeas.Count > 0)
            {
                var origem = Casa.Nome(lance.De);
                if (gemeas.All(g => Casa.Coluna(g.De) != Casa.Coluna(lance.De))) sb.Append(origem[0]);
                else if (gemeas.All(g => Casa.Linha(g.De) != Casa.Linha(lance.De))) sb.Append(origem[1]);
                else sb.Append(origem);
            }
        }
        if (lance.EhCaptura) sb.Append('x');
        sb.Append(Casa.Nome(lance.Para));
        if (lance.Promocao != Tipo.Nenhum) sb.Append('=').Append(Letra(lance.Promocao));
        return sb.ToString();
    }

    private static char Letra(Tipo tipo) => tipo switch { Tipo.Cavalo => 'C', Tipo.Bispo => 'B', Tipo.Torre => 'T', Tipo.Dama => 'D', _ => 'R' };

    public static string Nome(Tipo tipo) => tipo switch
    {
        Tipo.Peao => "peao", Tipo.Cavalo => "cavalo", Tipo.Bispo => "bispo", Tipo.Torre => "torre", Tipo.Dama => "dama", Tipo.Rei => "rei", _ => ""
    };

    public static string Nome(Cor cor) => cor == Cor.Brancas ? "brancas" : "pretas";
}

public sealed class LanceInvalidoException(string mensagem) : Exception(mensagem);

public sealed record Captura(string Peca, string Casa);
public sealed record Roque(string TorreDe, string TorrePara);
public sealed record Final(string Vencedor, string Motivo);
public sealed record Acontecimento(string Lance, string Notacao, string Peca, string Cor, string De, string Para,
    Captura? Captura, Roque? Roque, bool EnPassant, string? Promocao, bool Xeque, Final? Final);
public sealed record Estado(string Fen, string Vez, bool Xeque, string[] Lances, string[] Historico, Final? Final);
