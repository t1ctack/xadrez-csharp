using System.Text.RegularExpressions;
using Dapper;
using Npgsql;
using Xeque.Motor;

namespace Xeque.Api;

public sealed record NovaPartida(string Modo, string? Nivel, string? Lado, string Brancas, string Pretas, string[] Lances);
public sealed record PartidaSalva(Guid Id, DateTime CriadaEm, string Modo, string? Nivel, string? Lado, string Brancas, string Pretas,
    string Vencedor, string Motivo, int TotalLances, string Lances);
public sealed record LinhaDoRanking(int Lugar, string Jogador, int Pontos, int Vitorias, int NoDificil, int MaisRapida);
public sealed record PecaMortal(string Peca, int Mortes, double Porcentagem, string VitimaPreferida);

public static partial class Partidas
{
    private const int MaximoDeLances = 600;

    [GeneratedRegex(@"^[\p{L}\p{N}][\p{L}\p{N} ._\-]{0,19}$")]
    private static partial Regex NomeValido();

    public static void MapearPartidas(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").RequireRateLimiting("por-ip");
        api.MapPost("/partidas", Salvar).WithSummary("Confere a partida lance a lance e guarda no banco");
        api.MapGet("/partidas/{id:guid}", Buscar).WithSummary("Uma partida, para assistir de novo");
        api.MapGet("/ranking", Ranking).WithSummary("Quem mais venceu o robô");
        api.MapGet("/estatisticas", Estatisticas).WithSummary("As peças mais mortais");
    }

    private static async Task<IResult> Salvar(NovaPartida nova, NpgsqlDataSource banco)
    {
        var erros = Conferir(nova);
        if (erros.Count > 0) return Results.ValidationProblem(erros);

        // O servidor não confia no navegador: joga tudo de novo com o mesmo motor e tira dali o resultado.
        var partida = new Partida();
        try
        {
            foreach (var lance in nova.Lances) partida.Jogar(lance);
        }
        catch (LanceInvalidoException erro)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["lances"] = [erro.Message] });
        }
        if (partida.Final() is not { } final)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["lances"] = ["A partida ainda não terminou."] });

        var id = Guid.CreateVersion7();
        await using var conexao = await banco.OpenConnectionAsync();
        await using var transacao = await conexao.BeginTransactionAsync();
        var salvas = await conexao.ExecuteAsync(
            """
            INSERT INTO partidas (id, modo, nivel, lado, brancas, pretas, vencedor, motivo, total_lances, lances)
            VALUES (@id, @Modo, @Nivel, @Lado, @Brancas, @Pretas, @Vencedor, @Motivo, @total, @lances)
            ON CONFLICT ON CONSTRAINT partida_unica DO NOTHING
            """,
            new
            {
                id, nova.Modo, nova.Nivel, nova.Lado, nova.Brancas, nova.Pretas, final.Vencedor, final.Motivo,
                total = nova.Lances.Length, lances = string.Join(' ', nova.Lances)
            }, transacao);
        if (salvas == 0) return Results.Conflict(new { mensagem = "Esta partida já foi enviada." });

        var capturas = partida.Historico.Select((h, i) => (h, lance: i + 1)).Where(x => x.h.Captura != null).ToList();
        if (capturas.Count > 0)
            await conexao.ExecuteAsync(
                """
                INSERT INTO capturas (partida_id, lance, cor, peca, vitima, casa)
                SELECT @id, * FROM unnest(@lances::smallint[], @cores::text[], @pecas::text[], @vitimas::text[], @casas::text[])
                """,
                new
                {
                    id,
                    lances = capturas.Select(c => (short)c.lance).ToArray(),
                    cores = capturas.Select(c => c.h.Cor).ToArray(),
                    pecas = capturas.Select(c => c.h.Peca).ToArray(),
                    vitimas = capturas.Select(c => c.h.Captura!.Peca).ToArray(),
                    casas = capturas.Select(c => c.h.Captura!.Casa).ToArray()
                }, transacao);
        await transacao.CommitAsync();
        return Results.Created($"/api/partidas/{id}", new { id, final.Vencedor, final.Motivo });
    }

    private static async Task<IResult> Buscar(Guid id, NpgsqlDataSource banco)
    {
        await using var conexao = await banco.OpenConnectionAsync();
        var partida = await conexao.QuerySingleOrDefaultAsync<PartidaSalva>(
            """
            SELECT id, criada_em, modo, nivel, lado, brancas, pretas, vencedor, motivo, total_lances, lances
            FROM partidas WHERE id = @id
            """, new { id });
        return partida is null ? Results.NotFound() : Results.Ok(partida);
    }

    private static async Task<IResult> Ranking(NpgsqlDataSource banco)
    {
        await using var conexao = await banco.OpenConnectionAsync();
        return Results.Ok(await conexao.QueryAsync<LinhaDoRanking>(
            "SELECT lugar, jogador, pontos, vitorias, no_dificil, mais_rapida FROM ranking ORDER BY lugar, jogador LIMIT 20"));
    }

    private static async Task<IResult> Estatisticas(NpgsqlDataSource banco)
    {
        await using var conexao = await banco.OpenConnectionAsync();
        var pecas = (await conexao.QueryAsync<PecaMortal>(
            "SELECT peca, mortes, porcentagem, vitima_preferida FROM pecas_mortais ORDER BY mortes DESC, peca")).ToList();
        var partidas = await conexao.ExecuteScalarAsync<int>("SELECT count(*)::int FROM partidas");
        return Results.Ok(new { partidas, mortes = pecas.Sum(p => p.Mortes), pecas });
    }

    private static Dictionary<string, string[]> Conferir(NovaPartida n)
    {
        var erros = new Dictionary<string, string[]>();
        if (n.Modo is not ("robo" or "dupla")) erros["modo"] = ["Use robo ou dupla."];
        if (n.Modo == "robo" && n.Nivel is not ("facil" or "normal" or "dificil")) erros["nivel"] = ["Use facil, normal ou dificil."];
        if (n.Modo == "robo" && n.Lado is not ("brancas" or "pretas")) erros["lado"] = ["Use brancas ou pretas."];
        if (n.Modo == "dupla" && (n.Nivel ?? n.Lado) != null) erros["nivel"] = ["Em dupla não há nível nem lado."];
        if (n.Brancas is null || !NomeValido().IsMatch(n.Brancas)) erros["brancas"] = ["Nome de 1 a 20 letras ou números."];
        if (n.Pretas is null || !NomeValido().IsMatch(n.Pretas)) erros["pretas"] = ["Nome de 1 a 20 letras ou números."];
        if (n.Lances is not { Length: > 0 and <= MaximoDeLances }) erros["lances"] = [$"Envie de 1 a {MaximoDeLances} lances."];
        return erros;
    }
}
