CREATE TABLE partidas (
    id            uuid PRIMARY KEY,
    criada_em     timestamptz NOT NULL DEFAULT now(),
    modo          text        NOT NULL CHECK (modo IN ('robo', 'dupla')),
    nivel         text        CHECK (nivel IN ('facil', 'normal', 'dificil')),
    lado          text        CHECK (lado IN ('brancas', 'pretas')),
    brancas       text        NOT NULL CHECK (char_length(brancas) BETWEEN 1 AND 20),
    pretas        text        NOT NULL CHECK (char_length(pretas) BETWEEN 1 AND 20),
    vencedor      text        NOT NULL CHECK (vencedor IN ('brancas', 'pretas', 'empate')),
    motivo        text        NOT NULL,
    total_lances  integer     NOT NULL CHECK (total_lances > 0),
    lances        text        NOT NULL,
    -- Contra o robô, nível e lado são obrigatórios; em dupla, não existem.
    CONSTRAINT robo_tem_nivel CHECK ((modo = 'robo') = (nivel IS NOT NULL AND lado IS NOT NULL)),
    -- A mesma partida contra o robô só entra uma vez no ranking.
    CONSTRAINT partida_unica UNIQUE (brancas, pretas, lances)
);

CREATE TABLE capturas (
    partida_id  uuid     NOT NULL REFERENCES partidas (id) ON DELETE CASCADE,
    lance       smallint NOT NULL,
    cor         text     NOT NULL,
    peca        text     NOT NULL,
    vitima      text     NOT NULL,
    casa        char(2)  NOT NULL,
    PRIMARY KEY (partida_id, lance)
);

CREATE INDEX partidas_por_data ON partidas (criada_em DESC);
CREATE INDEX capturas_por_peca ON capturas (peca);
