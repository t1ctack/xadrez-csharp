using Xeque.Motor;

namespace Xeque.Testes;

public class RoboTestes
{
    [Theory]
    [InlineData(Nivel.Normal)]
    [InlineData(Nivel.Dificil)]
    public void Acha_o_mate_em_um(Nivel nivel) =>
        Assert.Equal("d1d8", new Robo(new Random(7)).Escolher(new Posicao("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"), nivel, 500).ToString());

    [Fact]
    public void Dificil_acha_o_mate_em_dois()
    {
        // 1. Dxe8+ Txe8 2. Txe8#
        var robo = new Robo(new Random(7));
        Assert.Equal("e2e8", robo.Escolher(new Posicao("3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1"), Nivel.Dificil, 1500).ToString());
    }

    [Fact]
    public void Normal_nao_deixa_passar_uma_dama_de_graca() =>
        Assert.Equal("e4d5", new Robo(new Random(7)).Escolher(new Posicao("rnb1kbnr/ppp1pppp/8/3q4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3"), Nivel.Normal).ToString());

    [Fact]
    public void Todo_nivel_joga_ate_o_fim_sem_lance_invalido()
    {
        var robo = new Robo(new Random(42));
        foreach (var nivel in Enum.GetValues<Nivel>())
        {
            var partida = new Partida();
            while (partida.Final() == null && partida.Historico.Count < 80)
                partida.Jogar(robo.Escolher(partida.Posicao, nivel, 40).ToString());
            Assert.NotEmpty(partida.Historico);
        }
    }

    [Fact]
    public void Respeita_o_tempo()
    {
        var relogio = System.Diagnostics.Stopwatch.StartNew();
        new Robo().Escolher(new Posicao(), Nivel.Dificil, 300);
        Assert.InRange(relogio.ElapsedMilliseconds, 0, 1500);
    }
}
