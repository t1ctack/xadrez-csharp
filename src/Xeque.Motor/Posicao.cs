using System.Text;

namespace Xeque.Motor;

/// <summary>
/// O tabuleiro em um instante: peças, vez, roques, en passant e contadores.
/// Faz e desfaz lances sem criar objetos, porque o robô repete isso milhões de vezes.
/// </summary>
public sealed class Posicao
{
    public const string Inicial = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

    private const int RoqueBrancoCurto = 1, RoqueBrancoLongo = 2, RoquePretoCurto = 4, RoquePretoLongo = 8;

    private readonly int[] _casas = new int[64];
    private readonly int[] _reis = [-1, -1];
    private readonly List<Memoria> _pilha = new(256);
    private int _roques;

    private readonly record struct Memoria(Lance Lance, int Movida, int Capturada, int Roques, int EnPassant, int MeiosLances, ulong Chave);

    public Cor Vez { get; private set; }
    public int EnPassant { get; private set; } = -1;
    public int MeiosLances { get; private set; }
    public int NumeroDoLance { get; private set; } = 1;
    public ulong Chave { get; private set; }

    public int this[int casa] => _casas[casa];
    public int CasaDoRei(Cor cor) => _reis[(int)cor];

    public Posicao(string fen = Inicial)
    {
        var partes = fen.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (partes.Length < 4) throw new FormatException("FEN incompleta.");
        var linhas = partes[0].Split('/');
        if (linhas.Length != 8) throw new FormatException("A FEN precisa de 8 linhas.");
        for (var i = 0; i < 8; i++)
        {
            var coluna = 0;
            foreach (var letra in linhas[i])
            {
                if (char.IsAsciiDigit(letra)) { coluna += letra - '0'; continue; }
                if (coluna > 7) throw new FormatException("Linha longa demais na FEN.");
                Colocar(Casa.De(coluna++, 7 - i), Peca.Ler(letra));
            }
            if (coluna != 8) throw new FormatException("Linha incompleta na FEN.");
        }
        if (_reis[0] < 0 || _reis[1] < 0) throw new FormatException("Cada lado precisa de um rei.");
        Vez = partes[1] == "w" ? Cor.Brancas : Cor.Pretas;
        foreach (var r in partes[2])
            _roques |= r switch { 'K' => RoqueBrancoCurto, 'Q' => RoqueBrancoLongo, 'k' => RoquePretoCurto, 'q' => RoquePretoLongo, _ => 0 };
        EnPassant = partes[3] == "-" ? -1 : Casa.Ler(partes[3]);
        MeiosLances = partes.Length > 4 ? int.Parse(partes[4]) : 0;
        NumeroDoLance = partes.Length > 5 ? int.Parse(partes[5]) : 1;
        if (Vez == Cor.Pretas) Chave ^= Sorteio.Vez;
        Chave ^= Sorteio.Roques[_roques];
        if (EnPassant >= 0) Chave ^= Sorteio.EnPassant[Casa.Coluna(EnPassant)];
    }

    public string Fen()
    {
        var sb = new StringBuilder();
        for (var linha = 7; linha >= 0; linha--)
        {
            var vazias = 0;
            for (var coluna = 0; coluna < 8; coluna++)
            {
                var peca = _casas[Casa.De(coluna, linha)];
                if (peca == 0) { vazias++; continue; }
                if (vazias > 0) { sb.Append(vazias); vazias = 0; }
                sb.Append(Peca.Letra(peca));
            }
            if (vazias > 0) sb.Append(vazias);
            if (linha > 0) sb.Append('/');
        }
        var roques = string.Concat(((_roques & 1) != 0 ? "K" : ""), ((_roques & 2) != 0 ? "Q" : ""), ((_roques & 4) != 0 ? "k" : ""), ((_roques & 8) != 0 ? "q" : ""));
        return $"{sb} {(Vez == Cor.Brancas ? 'w' : 'b')} {(roques == "" ? "-" : roques)} {(EnPassant < 0 ? "-" : Casa.Nome(EnPassant))} {MeiosLances} {NumeroDoLance}";
    }

    private void Colocar(int casa, int peca)
    {
        _casas[casa] = peca;
        Chave ^= Sorteio.Pecas[peca * 64 + casa];
        if (Peca.TipoDe(peca) == Tipo.Rei) _reis[(int)Peca.CorDe(peca)] = casa;
    }

    private void Tirar(int casa)
    {
        Chave ^= Sorteio.Pecas[_casas[casa] * 64 + casa];
        _casas[casa] = 0;
    }

    // ---------------------------------------------------------------- ataques

    public bool EmXeque(Cor cor) => Atacada(_reis[(int)cor], cor == Cor.Brancas ? Cor.Pretas : Cor.Brancas);

    /// <summary>A casa pode ser alcançada por alguma peça desta cor?</summary>
    public bool Atacada(int casa, Cor por)
    {
        foreach (var alvo in Mapa.Cavalo[casa]) if (_casas[alvo] == Peca.Criar(Tipo.Cavalo, por)) return true;
        foreach (var alvo in Mapa.Rei[casa]) if (_casas[alvo] == Peca.Criar(Tipo.Rei, por)) return true;
        foreach (var alvo in Mapa.OrigemDoPeao[(int)por][casa]) if (_casas[alvo] == Peca.Criar(Tipo.Peao, por)) return true;
        var dama = Peca.Criar(Tipo.Dama, por);
        for (var d = 0; d < 8; d++)
        {
            var reta = d < 4 ? Peca.Criar(Tipo.Torre, por) : Peca.Criar(Tipo.Bispo, por);
            foreach (var alvo in Mapa.Raios[d][casa])
            {
                var peca = _casas[alvo];
                if (peca == 0) continue;
                if (peca == dama || peca == reta) return true;
                break;
            }
        }
        return false;
    }

    // ------------------------------------------------------- geração de lances

    /// <summary>Lances que obedecem ao movimento das peças, mas ainda podem deixar o próprio rei em xeque.</summary>
    public int Gerar(Span<Lance> saida, bool soCapturas = false)
    {
        var n = 0;
        for (var de = 0; de < 64; de++)
        {
            var peca = _casas[de];
            if (peca == 0 || Peca.CorDe(peca) != Vez) continue;
            switch (Peca.TipoDe(peca))
            {
                case Tipo.Peao: GerarPeao(de, saida, ref n, soCapturas); break;
                case Tipo.Cavalo: GerarSalto(de, Mapa.Cavalo[de], saida, ref n, soCapturas); break;
                case Tipo.Rei:
                    GerarSalto(de, Mapa.Rei[de], saida, ref n, soCapturas);
                    if (!soCapturas) GerarRoques(de, saida, ref n);
                    break;
                case Tipo.Torre: GerarRaios(de, 0, 4, saida, ref n, soCapturas); break;
                case Tipo.Bispo: GerarRaios(de, 4, 8, saida, ref n, soCapturas); break;
                case Tipo.Dama: GerarRaios(de, 0, 8, saida, ref n, soCapturas); break;
            }
        }
        return n;
    }

    private void GerarSalto(int de, int[] alvos, Span<Lance> saida, ref int n, bool soCapturas)
    {
        foreach (var para in alvos)
        {
            var alvo = _casas[para];
            if (alvo == 0) { if (!soCapturas) saida[n++] = new Lance(de, para); }
            else if (Peca.CorDe(alvo) != Vez) saida[n++] = new Lance(de, para, Tipo.Nenhum, Sinal.Captura);
        }
    }

    private void GerarRaios(int de, int inicio, int fim, Span<Lance> saida, ref int n, bool soCapturas)
    {
        for (var d = inicio; d < fim; d++)
            foreach (var para in Mapa.Raios[d][de])
            {
                var alvo = _casas[para];
                if (alvo == 0) { if (!soCapturas) saida[n++] = new Lance(de, para); continue; }
                if (Peca.CorDe(alvo) != Vez) saida[n++] = new Lance(de, para, Tipo.Nenhum, Sinal.Captura);
                break;
            }
    }

    private void GerarPeao(int de, Span<Lance> saida, ref int n, bool soCapturas)
    {
        var passo = Vez == Cor.Brancas ? 8 : -8;
        var linha = Casa.Linha(de);
        var promove = linha == (Vez == Cor.Brancas ? 6 : 1);
        var frente = de + passo;
        if (_casas[frente] == 0 && (!soCapturas || promove))
        {
            Avancar(new Lance(de, frente), promove, saida, ref n);
            if (!soCapturas && linha == (Vez == Cor.Brancas ? 1 : 6) && _casas[frente + passo] == 0)
                saida[n++] = new Lance(de, frente + passo, Tipo.Nenhum, Sinal.PassoDuplo);
        }
        foreach (var para in Mapa.AtaqueDoPeao[(int)Vez][de])
        {
            var alvo = _casas[para];
            if (alvo != 0 && Peca.CorDe(alvo) != Vez) Avancar(new Lance(de, para, Tipo.Nenhum, Sinal.Captura), promove, saida, ref n);
            else if (alvo == 0 && para == EnPassant) saida[n++] = new Lance(de, para, Tipo.Nenhum, Sinal.Captura | Sinal.EnPassant);
        }
    }

    private static void Avancar(Lance lance, bool promove, Span<Lance> saida, ref int n)
    {
        if (!promove) { saida[n++] = lance; return; }
        saida[n++] = lance with { Promocao = Tipo.Dama };
        saida[n++] = lance with { Promocao = Tipo.Cavalo };
        saida[n++] = lance with { Promocao = Tipo.Torre };
        saida[n++] = lance with { Promocao = Tipo.Bispo };
    }

    private void GerarRoques(int de, Span<Lance> saida, ref int n)
    {
        var brancas = Vez == Cor.Brancas;
        var casa = brancas ? 4 : 60;
        if (de != casa) return;
        var rival = brancas ? Cor.Pretas : Cor.Brancas;
        var torre = Peca.Criar(Tipo.Torre, Vez);
        if ((_roques & (brancas ? RoqueBrancoCurto : RoquePretoCurto)) != 0 && _casas[casa + 3] == torre
            && _casas[casa + 1] == 0 && _casas[casa + 2] == 0
            && !Atacada(casa, rival) && !Atacada(casa + 1, rival))
            saida[n++] = new Lance(casa, casa + 2, Tipo.Nenhum, Sinal.Roque);
        if ((_roques & (brancas ? RoqueBrancoLongo : RoquePretoLongo)) != 0 && _casas[casa - 4] == torre
            && _casas[casa - 1] == 0 && _casas[casa - 2] == 0 && _casas[casa - 3] == 0
            && !Atacada(casa, rival) && !Atacada(casa - 1, rival))
            saida[n++] = new Lance(casa, casa - 2, Tipo.Nenhum, Sinal.Roque);
    }

    public List<Lance> LancesLegais()
    {
        Span<Lance> todos = stackalloc Lance[256];
        var n = Gerar(todos);
        var legais = new List<Lance>(n);
        for (var i = 0; i < n; i++)
            if (Fazer(todos[i])) { Desfazer(); legais.Add(todos[i]); }
        return legais;
    }

    // --------------------------------------------------------- fazer e desfazer

    /// <summary>Faz o lance. Se ele deixar o próprio rei em xeque, volta atrás e devolve falso.</summary>
    public bool Fazer(Lance lance)
    {
        var movida = _casas[lance.De];
        var casaCapturada = lance.EhEnPassant ? lance.Para + (Vez == Cor.Brancas ? -8 : 8) : lance.Para;
        var capturada = _casas[casaCapturada];
        _pilha.Add(new Memoria(lance, movida, capturada, _roques, EnPassant, MeiosLances, Chave));

        if (capturada != 0) Tirar(casaCapturada);
        Tirar(lance.De);
        Colocar(lance.Para, lance.Promocao == Tipo.Nenhum ? movida : Peca.Criar(lance.Promocao, Vez));
        if (lance.EhRoque)
        {
            var (torreDe, torrePara) = TorreDoRoque(lance);
            var torre = _casas[torreDe];
            Tirar(torreDe);
            Colocar(torrePara, torre);
        }

        Chave ^= Sorteio.Roques[_roques];
        _roques &= Mapa.MantemRoque[lance.De] & Mapa.MantemRoque[lance.Para];
        Chave ^= Sorteio.Roques[_roques];
        if (EnPassant >= 0) Chave ^= Sorteio.EnPassant[Casa.Coluna(EnPassant)];
        EnPassant = (lance.Sinais & Sinal.PassoDuplo) != 0 ? (lance.De + lance.Para) / 2 : -1;
        if (EnPassant >= 0) Chave ^= Sorteio.EnPassant[Casa.Coluna(EnPassant)];
        MeiosLances = capturada != 0 || Peca.TipoDe(movida) == Tipo.Peao ? 0 : MeiosLances + 1;

        var quemJogou = Vez;
        PassarVez();
        if (Vez == Cor.Brancas) NumeroDoLance++;
        if (!EmXeque(quemJogou)) return true;
        Desfazer();
        return false;
    }

    public Lance Desfazer()
    {
        var m = _pilha[^1];
        _pilha.RemoveAt(_pilha.Count - 1);
        if (Vez == Cor.Brancas) NumeroDoLance--;
        PassarVez();
        if (m.Lance.EhRoque)
        {
            var (torreDe, torrePara) = TorreDoRoque(m.Lance);
            var torre = _casas[torrePara];
            Tirar(torrePara);
            Colocar(torreDe, torre);
        }
        Tirar(m.Lance.Para);
        Colocar(m.Lance.De, m.Movida);
        if (m.Capturada != 0) Colocar(m.Lance.EhEnPassant ? m.Lance.Para + (Vez == Cor.Brancas ? -8 : 8) : m.Lance.Para, m.Capturada);
        _roques = m.Roques;
        EnPassant = m.EnPassant;
        MeiosLances = m.MeiosLances;
        Chave = m.Chave;
        return m.Lance;
    }

    /// <summary>Passa a vez sem jogar. Só o robô usa, para descobrir se já está ganhando com folga.</summary>
    internal void Pular()
    {
        _pilha.Add(new Memoria(default, 0, 0, _roques, EnPassant, MeiosLances, Chave));
        if (EnPassant >= 0) Chave ^= Sorteio.EnPassant[Casa.Coluna(EnPassant)];
        EnPassant = -1;
        PassarVez();
    }

    internal void Voltar()
    {
        var m = _pilha[^1];
        _pilha.RemoveAt(_pilha.Count - 1);
        PassarVez();
        EnPassant = m.EnPassant;
        Chave = m.Chave;
    }

    private void PassarVez()
    {
        Vez = Vez == Cor.Brancas ? Cor.Pretas : Cor.Brancas;
        Chave ^= Sorteio.Vez;
    }

    public static (int De, int Para) TorreDoRoque(Lance lance) =>
        lance.Para > lance.De ? (lance.De + 3, lance.De + 1) : (lance.De - 4, lance.De - 1);

    // ------------------------------------------------------------------ empates

    /// <summary>Quantas vezes esta mesma posição já apareceu, contando agora.</summary>
    public int Repeticoes()
    {
        var vezes = 1;
        for (var i = _pilha.Count - 1; i >= 0 && _pilha.Count - i <= MeiosLances; i--)
            if (_pilha[i].Chave == Chave) vezes++;
        return vezes;
    }

    /// <summary>Nem com a ajuda do rival dá para dar mate: rei contra rei, com no máximo um bispo ou cavalo, ou só bispos da mesma cor de casa.</summary>
    public bool MaterialInsuficiente()
    {
        int leves = 0, bispos = 0, casasClaras = 0;
        for (var casa = 0; casa < 64; casa++)
        {
            switch (Peca.TipoDe(_casas[casa]))
            {
                case Tipo.Peao or Tipo.Torre or Tipo.Dama: return false;
                case Tipo.Cavalo: leves++; break;
                case Tipo.Bispo: leves++; bispos++; casasClaras += (Casa.Coluna(casa) + Casa.Linha(casa)) & 1; break;
            }
        }
        return leves <= 1 || (leves == bispos && (casasClaras == 0 || casasClaras == bispos));
    }

    /// <summary>Conta as posições possíveis até certa profundidade. É a prova clássica de que as regras estão certas.</summary>
    public long Perft(int profundidade)
    {
        if (profundidade == 0) return 1;
        Span<Lance> lances = stackalloc Lance[256];
        var n = Gerar(lances);
        long total = 0;
        for (var i = 0; i < n; i++)
        {
            if (!Fazer(lances[i])) continue;
            total += Perft(profundidade - 1);
            Desfazer();
        }
        return total;
    }
}
