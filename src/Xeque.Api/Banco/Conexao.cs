using Npgsql;

namespace Xeque.Api.Banco;

public static class Conexao
{
    /// <summary>Aceita o formato do Npgsql e também o endereço postgres:// que os serviços gratuitos entregam.</summary>
    public static string Ler(string texto)
    {
        if (!texto.StartsWith("postgres://") && !texto.StartsWith("postgresql://")) return texto;
        var url = new Uri(texto);
        var dono = url.UserInfo.Split(':', 2);
        return new NpgsqlConnectionStringBuilder
        {
            Host = url.Host,
            Port = url.Port > 0 ? url.Port : 5432,
            Database = url.AbsolutePath.Trim('/'),
            Username = Uri.UnescapeDataString(dono[0]),
            Password = dono.Length > 1 ? Uri.UnescapeDataString(dono[1]) : null,
            SslMode = url.IsLoopback ? SslMode.Prefer : SslMode.Require
        }.ConnectionString;
    }
}
