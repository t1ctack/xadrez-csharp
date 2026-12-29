-- Quem mais venceu o robô. Cada nível vale mais que o anterior, e o desempate é a vitória mais rápida.
CREATE VIEW ranking AS
WITH vitorias AS (
    SELECT CASE lado WHEN 'brancas' THEN brancas ELSE pretas END      AS jogador,
           nivel,
           (total_lances + 1) / 2                                     AS lances,
           CASE nivel WHEN 'dificil' THEN 10 WHEN 'normal' THEN 3 ELSE 1 END AS pontos
    FROM partidas
    WHERE modo = 'robo' AND vencedor = lado
),
placar AS (
    SELECT lower(jogador)                             AS chave,
           min(jogador)                               AS jogador,
           sum(pontos)::int                           AS pontos,
           count(*)::int                              AS vitorias,
           count(*) FILTER (WHERE nivel = 'dificil')::int AS no_dificil,
           min(lances)::int                           AS mais_rapida
    FROM vitorias
    GROUP BY lower(jogador)
)
SELECT (rank() OVER (ORDER BY pontos DESC, mais_rapida))::int AS lugar,
       jogador, pontos, vitorias, no_dificil, mais_rapida
FROM placar;

-- As peças mais mortais, e quem elas mais matam.
CREATE VIEW pecas_mortais AS
WITH pares AS (
    SELECT peca, vitima, count(*) AS vezes,
           row_number() OVER (PARTITION BY peca ORDER BY count(*) DESC, vitima) AS ordem
    FROM capturas
    GROUP BY peca, vitima
)
SELECT p.peca,
       sum(p.vezes)::int                                             AS mortes,
       round(100.0 * sum(p.vezes) / sum(sum(p.vezes)) OVER (), 1)::float8 AS porcentagem,
       max(p.vitima) FILTER (WHERE p.ordem = 1)                      AS vitima_preferida
FROM pares p
GROUP BY p.peca;
