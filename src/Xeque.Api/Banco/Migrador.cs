using System.Reflection;
using Dapper;
using Npgsql;

namespace Xeque.Api.Banco;

/// <summary>Roda, em ordem e uma única vez, os arquivos .sql desta pasta.</summary>
public static class Migrador
{
    private const long Trava = 5845515545;

    public static async Task MigrarAsync(NpgsqlDataSource banco, ILogger log, CancellationToken parar = default)
    {
        await using var conexao = await banco.OpenConnectionAsync(parar);
        await using var transacao = await conexao.BeginTransactionAsync(parar);
        // Se duas cópias da API subirem juntas, a segunda espera a primeira terminar.
        await conexao.ExecuteAsync("SELECT pg_advisory_xact_lock(@Trava)", new { Trava }, transacao);
        await conexao.ExecuteAsync("CREATE TABLE IF NOT EXISTS migracoes (nome text PRIMARY KEY, feita_em timestamptz NOT NULL DEFAULT now())", transaction: transacao);
        var feitas = (await conexao.QueryAsync<string>("SELECT nome FROM migracoes", transaction: transacao)).ToHashSet();

        var programa = Assembly.GetExecutingAssembly();
        foreach (var nome in programa.GetManifestResourceNames().Where(n => n.EndsWith(".sql")).Order(StringComparer.Ordinal))
        {
            if (feitas.Contains(nome)) continue;
            using var leitor = new StreamReader(programa.GetManifestResourceStream(nome)!);
            await conexao.ExecuteAsync(await leitor.ReadToEndAsync(parar), transaction: transacao);
            await conexao.ExecuteAsync("INSERT INTO migracoes (nome) VALUES (@nome)", new { nome }, transacao);
            log.LogInformation("Migração aplicada: {Nome}", nome);
        }
        await transacao.CommitAsync(parar);
    }
}
