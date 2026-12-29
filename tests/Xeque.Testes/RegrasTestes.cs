using Xeque.Motor;

namespace Xeque.Testes;

public class RegrasTestes
{
    // Quantidades conhecidas de posições possíveis. Um único erro de regra muda esses números.
    [Theory]
    [InlineData(Posicao.Inicial, 4, 197_281)]
    [InlineData("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97_862)]
    [InlineData("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 5, 674_624)]
    [InlineData("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", 3, 62_379)]
    [InlineData("r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", 3, 89_890)]
    public void Conta_as_posicoes_certas(string fen, int profundidade, long esperado) =>
        Assert.Equal(esperado, new Posicao(fen).Perft(profundidade));

    [Fact]
    public void Desfazer_volta_exatamente_ao_que_era()
    {
        var partida = new Partida();
        foreach (var lance in "e2e4 c7c5 g1f3 d7d6 f1b5 c8d7 e1g1 g8f6 e4e5 d6e5".Split(' ')) partida.Jogar(lance);
        partida.Desfazer(10);
        Assert.Equal(Posicao.Inicial, partida.Posicao.Fen());
        Assert.Equal(new Posicao().Chave, partida.Posicao.Chave);
    }

    [Fact]
    public void Reconhece_o_xeque_mate()
    {
        var ultimo = Jogar(null, "f2f3 e7e5 g2g4 d8h4");
        Assert.Equal("Dh4#", ultimo.Notacao);
        Assert.Equal(new Final("pretas", "xeque-mate"), ultimo.Final);
    }

    [Fact]
    public void Captura_en_passant_aponta_a_casa_do_peao_morto()
    {
        var ultimo = Jogar(null, "e2e4 a7a6 e4e5 d7d5 e5d6");
        Assert.True(ultimo.EnPassant);
        Assert.Equal(new Captura("peao", "d5"), ultimo.Captura);
    }

    [Fact]
    public void Roque_conta_para_onde_vai_a_torre()
    {
        var ultimo = Jogar(null, "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1");
        Assert.Equal("O-O", ultimo.Notacao);
        Assert.Equal(new Roque("h1", "f1"), ultimo.Roque);
    }

    [Theory]
    [InlineData("q", "dama", "a8=D+")]
    [InlineData("n", "cavalo", "a8=C")]
    public void Peao_escolhe_no_que_vira(string letra, string peca, string notacao)
    {
        var ultimo = Jogar("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a7a8" + letra);
        Assert.Equal(peca, ultimo.Promocao);
        Assert.Equal(notacao, ultimo.Notacao);
    }

    [Theory]
    [InlineData("7k/5Q2/8/6K1/8/8/8/8 w - - 0 1", "g5g6", "afogamento")]
    [InlineData("4k3/8/8/8/8/8/4p3/4K3 w - - 0 1", "e1e2", "material insuficiente")]
    [InlineData("4k3/8/8/8/8/8/R7/4K3 w - - 99 80", "a2a3", "50 lances")]
    [InlineData(null, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8", "repetição")]
    public void Reconhece_os_empates(string? fen, string lances, string motivo) =>
        Assert.Equal(new Final("empate", motivo), Jogar(fen, lances).Final);

    [Fact]
    public void Recusa_lance_que_deixa_o_rei_em_xeque() =>
        Assert.Throws<LanceInvalidoException>(() => Jogar("4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1", "e2d3"));

    [Fact]
    public void Notacao_separa_pecas_gemeas() =>
        Assert.Equal("Tad1", Jogar("4k3/8/8/8/8/8/4K3/R6R w - - 0 1", "a1d1").Notacao);

    private static Acontecimento Jogar(string? fen, string lances)
    {
        var partida = new Partida(fen);
        // O ToArray garante que todos os lances sejam jogados: sem ele, o Last pula direto para o último.
        return lances.Split(' ').Select(partida.Jogar).ToArray()[^1];
    }
}
