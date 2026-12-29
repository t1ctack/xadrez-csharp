using System.Diagnostics;

namespace Xeque.Motor;

public enum Nivel { Facil, Normal, Dificil }

/// <summary>
/// O adversário. Pensa com busca alfa-beta: imagina as jogadas, as respostas, as respostas das respostas,
/// e corta os caminhos que já se mostraram piores. Cada nível muda até onde ele olha e o quanto erra.
/// </summary>
public sealed class Robo(Random? sorte = null)
{
    private const int Mate = 100_000, Infinito = 1_000_000;
    private static readonly int[] Valor = [0, 100, 320, 330, 500, 900, 0];

    private readonly Random _sorte = sorte ?? Random.Shared;
    private readonly Anotacao[] _caderno = new Anotacao[1 << 17];
    private readonly int[] _historico = new int[64 * 64];
    private readonly Lance[] _boas = new Lance[128];
    private readonly Stopwatch _relogio = new();
    private long _limite;
    private bool _parar;

    private readonly record struct Anotacao(ulong Chave, Lance Lance, int Nota, sbyte Profundidade, sbyte Tipo);

    public long Posicoes { get; private set; }

    public Lance Escolher(Posicao posicao, Nivel nivel, int milissegundos = 1500)
    {
        var legais = posicao.LancesLegais();
        if (legais.Count == 0) throw new InvalidOperationException("Não há lance possível.");
        if (legais.Count == 1) return legais[0];
        Array.Clear(_caderno);
        Array.Clear(_historico);
        Array.Clear(_boas);
        Posicoes = 0;
        _parar = false;
        _relogio.Restart();
        _limite = nivel == Nivel.Dificil ? milissegundos : 4000;

        return nivel switch
        {
            Nivel.Facil => ComErro(posicao, legais, profundidade: 1, erro: 110, distracao: 0.22),
            Nivel.Normal => ComErro(posicao, legais, profundidade: 3, erro: 18, distracao: 0),
            _ => Aprofundar(posicao, legais)
        };
    }

    /// <summary>Níveis fácil e normal: dá nota a todos os lances, erra um pouco a conta e às vezes se distrai.</summary>
    private Lance ComErro(Posicao posicao, List<Lance> legais, int profundidade, int erro, double distracao)
    {
        if (_sorte.NextDouble() < distracao) return legais[_sorte.Next(legais.Count)];
        var melhor = legais[0];
        var melhorNota = -Infinito;
        foreach (var lance in legais)
        {
            posicao.Fazer(lance);
            var nota = EmpataAqui(posicao) ? 0 : -Buscar(posicao, profundidade - 1, -Infinito, Infinito, 1, true);
            posicao.Desfazer();
            if (Math.Abs(nota) < Mate - 1000) nota += _sorte.Next(-erro, erro + 1);
            if (nota > melhorNota) (melhor, melhorNota) = (lance, nota);
        }
        return melhor;
    }

    /// <summary>Nível difícil: olha 1 lance à frente, depois 2, depois 3... até acabar o tempo.</summary>
    private Lance Aprofundar(Posicao posicao, List<Lance> legais)
    {
        // Uma variação pequena na ordem evita que as partidas saiam todas iguais.
        var ordem = legais.OrderBy(_ => _sorte.Next()).ToList();
        var melhor = ordem[0];
        for (var profundidade = 1; profundidade <= 30 && !_parar; profundidade++)
        {
            var alfa = -Infinito;
            var daVez = melhor;
            foreach (var lance in ordem)
            {
                posicao.Fazer(lance);
                int nota;
                if (EmpataAqui(posicao)) nota = 0;
                else
                {
                    nota = alfa > -Infinito ? -Buscar(posicao, profundidade - 1, -alfa - 1, -alfa, 1, true) : alfa + 1;
                    if (nota > alfa) nota = -Buscar(posicao, profundidade - 1, -Infinito, -alfa, 1, true);
                }
                posicao.Desfazer();
                if (_parar) break;
                if (nota > alfa) (alfa, daVez) = (nota, lance);
            }
            // Uma rodada interrompida ainda vale se já tinha achado algo, porque o melhor lance anterior vem primeiro.
            if (alfa > -Infinito) melhor = daVez;
            ordem.Remove(melhor);
            ordem.Insert(0, melhor);
            if (alfa > Mate - 1000 || _relogio.ElapsedMilliseconds > _limite * 0.6) break;
        }
        return melhor;
    }

    private static bool EmpataAqui(Posicao p) => p.MeiosLances >= 100 || p.Repeticoes() >= 2 || p.MaterialInsuficiente();

    private int Buscar(Posicao p, int profundidade, int alfa, int beta, int altura, bool podePular)
    {
        if ((++Posicoes & 511) == 0 && _relogio.ElapsedMilliseconds > _limite) _parar = true;
        if (_parar) return 0;
        if (EmpataAqui(p)) return 0;
        var xeque = p.EmXeque(p.Vez);
        if (xeque && altura < 40) profundidade++;
        if (profundidade <= 0) return Trocas(p, alfa, beta, altura);

        ref var anotado = ref _caderno[p.Chave & (ulong)(_caderno.Length - 1)];
        Lance dica = default;
        if (anotado.Chave == p.Chave)
        {
            dica = anotado.Lance;
            if (anotado.Profundidade >= profundidade && Math.Abs(anotado.Nota) < Mate - 1000 &&
                (anotado.Tipo == 0 || (anotado.Tipo == 1 && anotado.Nota >= beta) || (anotado.Tipo == 2 && anotado.Nota <= alfa)))
                return anotado.Nota;
        }

        if (podePular && !xeque && profundidade >= 3 && beta < Mate - 1000 && TemPecas(p))
        {
            p.Pular();
            var folga = -Buscar(p, profundidade - 3, -beta, -beta + 1, altura + 1, false);
            p.Voltar();
            if (_parar) return 0;
            if (folga >= beta) return beta;
        }

        Span<Lance> lances = stackalloc Lance[256];
        Span<int> notas = stackalloc int[256];
        var n = p.Gerar(lances);
        Ordenar(p, lances, notas, n, dica, altura);

        var alfaInicial = alfa;
        var melhorNota = -Infinito;
        Lance melhor = default;
        var feitos = 0;
        for (var i = 0; i < n; i++)
        {
            Proximo(lances, notas, i, n);
            var lance = lances[i];
            if (!p.Fazer(lance)) continue;
            feitos++;
            int nota;
            if (feitos == 1) nota = -Buscar(p, profundidade - 1, -beta, -alfa, altura + 1, true);
            else
            {
                // Lances que parecem ruins são vistos mais por cima; se surpreenderem, são vistos de novo.
                var corte = profundidade >= 3 && feitos > 4 && !lance.EhCaptura && lance.Promocao == Tipo.Nenhum && !xeque ? 1 : 0;
                nota = -Buscar(p, profundidade - 1 - corte, -alfa - 1, -alfa, altura + 1, true);
                if (nota > alfa && (corte > 0 || nota < beta)) nota = -Buscar(p, profundidade - 1, -beta, -alfa, altura + 1, true);
            }
            p.Desfazer();
            if (_parar) return 0;
            if (nota > melhorNota) (melhorNota, melhor) = (nota, lance);
            if (nota > alfa) alfa = nota;
            if (alfa < beta) continue;
            if (!lance.EhCaptura)
            {
                _boas[Math.Min(altura, 127)] = lance;
                _historico[lance.De * 64 + lance.Para] += profundidade * profundidade;
            }
            break;
        }
        if (feitos == 0) return xeque ? -Mate + altura : 0;
        anotado = new Anotacao(p.Chave, melhor, melhorNota, (sbyte)Math.Min(profundidade, 100), (sbyte)(melhorNota >= beta ? 1 : melhorNota > alfaInicial ? 0 : 2));
        return melhorNota;
    }

    /// <summary>No fim da busca, resolve as trocas pendentes. Sem isso, o robô entregaria peças sem perceber.</summary>
    private int Trocas(Posicao p, int alfa, int beta, int altura)
    {
        if ((++Posicoes & 511) == 0 && _relogio.ElapsedMilliseconds > _limite) _parar = true;
        if (_parar) return 0;
        var parado = Avaliacao.Nota(p);
        if (parado >= beta || altura > 60) return parado;
        if (parado > alfa) alfa = parado;
        Span<Lance> lances = stackalloc Lance[128];
        Span<int> notas = stackalloc int[128];
        var n = p.Gerar(lances, soCapturas: true);
        Ordenar(p, lances, notas, n, default, altura);
        for (var i = 0; i < n; i++)
        {
            Proximo(lances, notas, i, n);
            var lance = lances[i];
            if (lance.Promocao == Tipo.Nenhum && parado + Valor[p[lance.Para] & 7] + 200 < alfa) continue;
            if (!p.Fazer(lance)) continue;
            var nota = -Trocas(p, -beta, -alfa, altura + 1);
            p.Desfazer();
            if (_parar) return 0;
            if (nota >= beta) return nota;
            if (nota > alfa) alfa = nota;
        }
        return alfa;
    }

    private void Ordenar(Posicao p, Span<Lance> lances, Span<int> notas, int n, Lance dica, int altura)
    {
        for (var i = 0; i < n; i++)
        {
            var l = lances[i];
            notas[i] = l == dica ? 10_000_000
                : l.EhCaptura ? 1_000_000 + Valor[p[l.Para] & 7] * 10 - Valor[p[l.De] & 7]
                : l.Promocao == Tipo.Dama ? 900_000
                : l == _boas[Math.Min(altura, 127)] ? 800_000
                : Math.Min(_historico[l.De * 64 + l.Para], 700_000);
        }
    }

    private static void Proximo(Span<Lance> lances, Span<int> notas, int i, int n)
    {
        var m = i;
        for (var j = i + 1; j < n; j++) if (notas[j] > notas[m]) m = j;
        if (m == i) return;
        (lances[i], lances[m]) = (lances[m], lances[i]);
        (notas[i], notas[m]) = (notas[m], notas[i]);
    }

    private static bool TemPecas(Posicao p)
    {
        for (var casa = 0; casa < 64; casa++)
        {
            var peca = p[casa];
            if (peca != 0 && Peca.CorDe(peca) == p.Vez && Peca.TipoDe(peca) is not (Tipo.Peao or Tipo.Rei)) return true;
        }
        return false;
    }
}
