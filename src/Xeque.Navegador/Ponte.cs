using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json;
using System.Text.Json.Serialization;
using Xeque.Motor;

namespace Xeque.Navegador;

/// <summary>O que o JavaScript pode pedir ao motor. Roda em um Web Worker, para a tela nunca travar.</summary>
[SupportedOSPlatform("browser")]
public static partial class Ponte
{
    private static readonly Robo Robo = new();
    private static Partida _partida = new();

    public static void Main() { }

    [JSExport]
    internal static string Nova(string? fen)
    {
        _partida = new Partida(fen);
        return Estado();
    }

    [JSExport]
    internal static string Estado() => JsonSerializer.Serialize(_partida.Estado(), Formato.Default.Estado);

    [JSExport]
    internal static string Jogar(string lance) => JsonSerializer.Serialize(_partida.Jogar(lance), Formato.Default.Acontecimento);

    [JSExport]
    internal static string Desfazer(int lances)
    {
        _partida.Desfazer(lances);
        return Estado();
    }

    [JSExport]
    internal static string Pensar(string nivel, int milissegundos) =>
        Robo.Escolher(_partida.Posicao, Enum.Parse<Nivel>(nivel, ignoreCase: true), milissegundos).ToString();
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(Estado))]
[JsonSerializable(typeof(Acontecimento))]
internal sealed partial class Formato : JsonSerializerContext;
