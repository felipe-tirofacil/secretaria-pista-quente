-- Fluxo em dois passos da campanha mensal de competição (11/12/2026):
-- a inscrição (de casa, antes da prova) não pede mais pontuação nem
-- foto; o resultado (pontuação + foto do alvo) chega depois da prova
-- pelo link pessoal /?resultado=<resultado_token>, válido até o
-- encerramento da semana. Novo estado "inscrito" = inscrição feita,
-- aguardando o resultado; "pendente" passa a ser resultado enviado,
-- aguardando aprovação. Inscrições antigas (já com pontos e foto)
-- ficam com o token vazio e continuam "pendente".
ALTER TABLE campanha_inscricoes ADD COLUMN resultado_token TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS campanha_inscricoes_resultado_token_idx ON campanha_inscricoes (resultado_token);
