# Xeque Brutal

**[Jogar agora](https://t1ctack.github.io/xadrez-csharp/)**, no computador ou no celular, sem instalar nada.

![Xeque Brutal](docs/capa.jpg)

Um xadrez comum, com todas as regras, em que cada peça tem o próprio jeito de matar. O golpe acontece antes do lance, e o sangue fica no tabuleiro e nas peças em volta até o fim da partida.

| Peça | Golpe |
|---|---|
| Peão | Dá um soco |
| Torre | Pula e esmaga |
| Bispo | Corta ao meio |
| Cavalo | Dá um coice para fora do tabuleiro |
| Dama | Explode com magia da cor dela |
| Rei | Um pouco de cada, na ordem |

![Os seis golpes: peão, torre, bispo, cavalo, dama e rei](docs/mortes.jpg)

Roque, promoção, xeque, xeque-mate e empate também têm animação. Os efeitos sonoros são gerados por código, e a trilha de batalha muda sozinha: começa só com cordas, e os tambores e metais entram quando a luta aperta.

- **Contra o robô**, nos níveis fácil, normal e difícil, ou **duas pessoas** no mesmo aparelho.
- Cada lado escolhe sua cor. A magia da dama e o LED do tabuleiro acompanham.
- Dá para desligar o sangue, desfazer lances e continuar a partida depois.

## Como funciona

O mesmo motor em C# roda em dois lugares: no navegador, para o jogo ser instantâneo e funcionar sem servidor, e na API, para conferir se uma vitória enviada ao ranking é verdadeira.

```mermaid
flowchart LR
  subgraph Navegador
    A[Angular<br>menus e placar] --> C[three.js<br>tabuleiro e animações]
    A --> W[Web Worker]
    W --> M1[Motor em C#<br>WebAssembly]
  end
  subgraph Servidor
    API[API ASP.NET Core] --> M2[Motor em C#<br>o mesmo código]
    API --> BD[(PostgreSQL)]
  end
  A -- "vitória, lance a lance" --> API
```

Sem a API no ar, o jogo funciona inteiro, só que sem o ranking.

| Pasta | O que tem |
|---|---|
| `src/Xeque.Motor` | Regras do xadrez e robô, em C# puro, sem dependências |
| `src/Xeque.Navegador` | A ponte entre o motor e o JavaScript, compilada para WebAssembly |
| `src/Xeque.Api` | API com ranking e estatísticas. O SQL é escrito à mão, em `Banco/` |
| `web` | A tela, em Angular e TypeScript, e a cena 3D |
| `tests/Xeque.Testes` | Testes das regras, do robô e da API com banco de verdade |
| `original` | O xadrez de console de 2024, de onde tudo começou |

### O motor

- As regras são conferidas com *perft*: o motor conta todas as posições possíveis a partir de casos conhecidos, e um único erro muda o total.
- O robô usa busca alfa-beta com aprofundamento iterativo, tabela de transposição, poda de lance nulo e resolução de trocas.
- Fazer e desfazer um lance não cria objetos, porque o robô repete isso milhões de vezes.

### A cena

- As peças são modeladas por código. Pedra, latão, aço, madeira e mármore vêm de ruído procedural, que gera cor, normal map e roughness na placa de vídeo. Nenhuma textura é baixada.
- Depois de desenhar, a imagem passa por luz volumétrica, motion blur (da câmera e de cada peça), bloom e suavização de bordas. Se o aparelho não acompanhar, o jogo desliga efeitos sozinho. Também dá para escolher nas opções.
- Fumaça, poeira e faíscas são partículas reaproveitadas, desenhadas em poucas chamadas.
- A trilha é composta e sintetizada por `ferramentas/musica.py`, em três camadas que o jogo mistura.
- O sangue é um pedaço de shader: cada peça guarda as próprias manchas e continua suja quando anda.
- O corte do bispo divide a peça de verdade, com planos de corte.
- As coreografias são funções assíncronas, que se leem de cima para baixo.

## Rodar no seu computador

Você precisa do .NET 10, do Node 22 e do Docker (só para a API).

```bash
# O motor em WebAssembly e a tela
dotnet workload install wasm-tools
dotnet publish src/Xeque.Navegador -c Release -o publicado
mkdir -p web/public/motor && cp -r publicado/wwwroot/_framework web/public/motor/
cd web && npm install && npm start      # http://localhost:4200

# A API e o banco
docker compose up                       # http://localhost:8080

# Os testes
dotnet test tests/Xeque.Testes
```

Cada envio para a `main` roda os testes, compila tudo, joga uma partida em um navegador de verdade e só então publica.

## Créditos

Criado por [Luis Felipe](https://github.com/t1ctack). Fonte Archivo, licença OFL. [three.js](https://threejs.org), licença MIT.
