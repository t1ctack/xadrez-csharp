using System.Threading.RateLimiting;
using Dapper;
using Microsoft.AspNetCore.HttpOverrides;
using Npgsql;
using Xeque.Api;
using Xeque.Api.Banco;

DefaultTypeMap.MatchNamesWithUnderscores = true;

var builder = WebApplication.CreateBuilder(args);
var endereco = builder.Configuration["DATABASE_URL"] ?? builder.Configuration.GetConnectionString("Banco")
    ?? throw new InvalidOperationException("Defina DATABASE_URL com o endereço do PostgreSQL.");
var sites = (builder.Configuration["SITES"] ?? "https://t1ctack.github.io,http://localhost:4200").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(Conexao.Ler(endereco)));
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(sites).WithMethods("GET", "POST").WithHeaders("Content-Type")));
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    // A hospedagem fica atrás de um proxy; sem isso, todos os visitantes teriam o mesmo IP.
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("por-ip", contexto => RateLimitPartition.GetFixedWindowLimiter(
        contexto.Connection.RemoteIpAddress?.ToString() ?? "sem-ip",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1) }));
});
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 32 * 1024);

var app = builder.Build();
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseCors();
app.UseRateLimiter();
app.MapOpenApi();
app.MapGet("/", () => Results.Redirect("/openapi/v1.json")).ExcludeFromDescription();
app.MapGet("/saude", () => Results.Ok(new { tudo = "bem" }));
app.MapearPartidas();

await Migrador.MigrarAsync(app.Services.GetRequiredService<NpgsqlDataSource>(), app.Logger);
app.Run();

public partial class Program;
