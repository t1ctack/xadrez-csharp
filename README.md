# Xadrez em C#

Jogo de xadrez para dois jogadores no terminal, em **C# e .NET 8**. Fiz para praticar orientação a objetos: cada peça é uma classe e sabe os próprios movimentos.

## O que tem

- Movimentos de todas as peças, com as casas possíveis destacadas no tabuleiro.
- Xeque e xeque-mate. O jogo impede a jogada que deixa o próprio rei em xeque.
- Jogadas especiais: roque pequeno, roque grande, en passant e promoção.
- Mensagens de erro para posições e jogadas inválidas.

## Como executar

```bash
dotnet run --project Xadrez-Console
```

Digite a origem e o destino pela coluna e pela linha, como `e2` e depois `e4`.

## Organização

| Pasta | O que tem |
|---|---|
| `Tabuleiro/` | Tabuleiro, posição, peça genérica e exceções |
| `Xadrez/` | As seis peças e as regras da partida |
| `Tela.cs` | Desenho do tabuleiro e leitura das jogadas |
