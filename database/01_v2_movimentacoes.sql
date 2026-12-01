-- Base: bd_almoxarifado_v2.mwb, 26/11/2026.
-- Execute UMA vez, após backup e conferência de SHOW CREATE TABLE.
-- Apenas colunas opcionais: não inventa origens para movimentos anteriores.
-- Não execute se as colunas já existirem; compare as restrições primeiro.
USE bd_almoxarifado;
ALTER TABLE entrada ADD COLUMN idlocalizacao INT NULL,
  ADD CONSTRAINT fk_entrada_localizacao_integracao FOREIGN KEY (idlocalizacao) REFERENCES localizacao(idlocalizacao);
-- funcionario tem chave composta (idfuncionario,idsetor). Evita nova FK a
-- um prefixo não único, que versões recentes do MySQL podem recusar.
-- A API exige exatamente um funcionário ativo para cada ID e protege a exclusão.
ALTER TABLE requisicao ADD COLUMN idalmoxarife INT NULL,
  ADD INDEX idx_requisicao_almoxarife_integracao (idalmoxarife);
ALTER TABLE requisicao_item ADD COLUMN idlocalizacao INT NULL,
  ADD CONSTRAINT fk_requisicao_item_estoque_integracao FOREIGN KEY (iditem,idlocalizacao) REFERENCES estoque(iditem,idlocalizacao);
-- Histórico legado com origem nula é somente leitura. Não rebaixe nem estorne por suposição.
-- Confirme também SHOW TRIGGERS: o modelo .mwb não contém triggers.
-- Se o servidor real tiver triggers de baixa/entrada, ajuste-os antes de ativar esta API.

-- A contagem de referência precisa permanecer após futuras entradas/saídas.
ALTER TABLE divergencia ADD COLUMN saldo_sistema INT UNSIGNED NULL;
