using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Xeque.Testes;

/// <summary>Testa a API de ponta a ponta, com um PostgreSQL de verdade. Sem DATABASE_URL, são pulados.</summary>
public class ApiTestes(ApiTestes.Fabrica fabrica) : IClassFixture<ApiTestes.Fabrica>
{
    public sealed class Fabrica : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder) =>
            builder.UseSetting("DATABASE_URL", Environment.GetEnvironmentVariable("DATABASE_URL"));
    }

    private sealed class ComBanco : FactAttribute
    {
        public ComBanco()
        {
            if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("DATABASE_URL"))) Skip = "Precisa de DATABASE_URL.";
        }
    }

    private static object Partida(string nome, string lances) =>
        new { modo = "robo", nivel = "dificil", lado = "pretas", brancas = "Robô", pretas = nome, lances = lances.Split(' ') };

    private static string Alguem() => "Teste " + Guid.NewGuid().ToString("N")[..8];

    [ComBanco]
    public async Task Vitoria_entra_no_banco_e_no_ranking()
    {
        var cliente = fabrica.CreateClient();
        var nome = Alguem();
        var resposta = await cliente.PostAsJsonAsync("/api/partidas", Partida(nome, "f2f3 e7e5 g2g4 d8h4"));
        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);

        var salva = await cliente.GetFromJsonAsync<JsonElement>(resposta.Headers.Location);
        Assert.Equal("pretas", salva.GetProperty("vencedor").GetString());
        Assert.Equal("xeque-mate", salva.GetProperty("motivo").GetString());

        var ranking = await cliente.GetFromJsonAsync<JsonElement[]>("/api/ranking");
        var linha = ranking!.Single(l => l.GetProperty("jogador").GetString() == nome);
        Assert.Equal(10, linha.GetProperty("pontos").GetInt32());
        Assert.Equal(2, linha.GetProperty("maisRapida").GetInt32());
    }

    [ComBanco]
    public async Task Nao_aceita_a_mesma_partida_duas_vezes()
    {
        var cliente = fabrica.CreateClient();
        var partida = Partida(Alguem(), "f2f3 e7e5 g2g4 d8h4");
        await cliente.PostAsJsonAsync("/api/partidas", partida);
        Assert.Equal(HttpStatusCode.Conflict, (await cliente.PostAsJsonAsync("/api/partidas", partida)).StatusCode);
    }

    [ComBanco]
    public async Task Recusa_partida_inventada_ou_sem_fim()
    {
        var cliente = fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync("/api/partidas", Partida(Alguem(), "e2e5"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync("/api/partidas", Partida(Alguem(), "e2e4 e7e5"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync("/api/partidas", Partida("<script>", "f2f3 e7e5 g2g4 d8h4"))).StatusCode);
    }

    [ComBanco]
    public async Task Estatisticas_contam_as_mortes_por_peca()
    {
        var cliente = fabrica.CreateClient();
        // Mate do pastor: a dama mata um peão.
        await cliente.PostAsJsonAsync("/api/partidas", new
        {
            modo = "dupla", brancas = Alguem(), pretas = "Rival", lances = "e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7".Split(' ')
        });
        var numeros = await cliente.GetFromJsonAsync<JsonElement>("/api/estatisticas");
        var dama = numeros.GetProperty("pecas").EnumerateArray().Single(p => p.GetProperty("peca").GetString() == "dama");
        Assert.True(dama.GetProperty("mortes").GetInt32() >= 1);
        Assert.Equal("peao", dama.GetProperty("vitimaPreferida").GetString());
    }
}
