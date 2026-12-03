-- Atualiza o banco EXISTENTE após a 06. Não execute a 00 sobre uma base em uso.
-- Faça backup (inclusive prazo/situação antigos), pare a API e não use --force.
-- DDL do MySQL faz commit implícito: em caso de erro interrompa e corrija antes de voltar a API.
USE bd_almoxarifado;

DROP PROCEDURE IF EXISTS sp_migrar_inventario_07;
DELIMITER $$
CREATE PROCEDURE sp_migrar_inventario_07()
MODIFIES SQL DATA SQL SECURITY INVOKER
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao' AND COLUMN_NAME='id_estante')
    OR EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='localizacao' AND COLUMN_NAME IN ('grupo_numero','andar_numero','posicao_numero'))
    OR NOT EXISTS (SELECT 1 FROM information_schema.TABLES
      WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='contramedida') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Aplique as migracoes anteriores ate a 06 primeiro.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='item' AND COLUMN_NAME='i_minimo') THEN
    ALTER TABLE item ADD COLUMN i_minimo INT NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='item' AND COLUMN_NAME='i_maximo') THEN
    ALTER TABLE item ADD COLUMN i_maximo INT NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='item' AND CONSTRAINT_NAME='ck_item_limites_totais') THEN
    ALTER TABLE item ADD CONSTRAINT ck_item_limites_totais
      CHECK (i_minimo >= 0 AND i_maximo >= 0 AND (i_maximo = 0 OR i_maximo >= i_minimo));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='contramedida' AND COLUMN_NAME='tipo') THEN
    ALTER TABLE contramedida ADD COLUMN tipo VARCHAR(10) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='contramedida' AND CONSTRAINT_NAME='ck_contramedida_tipo') THEN
    ALTER TABLE contramedida ADD CONSTRAINT ck_contramedida_tipo CHECK (tipo IS NULL OR tipo IN ('entrada','saida'));
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='contramedida' AND COLUMN_NAME='prazo') THEN
    ALTER TABLE contramedida DROP COLUMN prazo;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='contramedida' AND COLUMN_NAME='situacao') THEN
    ALTER TABLE contramedida DROP COLUMN situacao;
  END IF;
END$$
DELIMITER ;
CALL sp_migrar_inventario_07();
DROP PROCEDURE sp_migrar_inventario_07;

CREATE TABLE IF NOT EXISTS inventario_localizacao (
  idinventario INT NOT NULL,
  idlocalizacao INT NOT NULL,
  PRIMARY KEY (idinventario, idlocalizacao),
  INDEX idx_inventario_localizacao_local (idlocalizacao),
  CONSTRAINT fk_inventario_escopo_inventario FOREIGN KEY (idinventario) REFERENCES inventario(idinventario),
  CONSTRAINT fk_inventario_escopo_local FOREIGN KEY (idlocalizacao) REFERENCES localizacao(idlocalizacao)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventario_contagem (
  idinventario INT NOT NULL,
  idlocalizacao INT NOT NULL,
  iditem INT NOT NULL,
  saldo_sistema BIGINT NOT NULL,
  saldo_total BIGINT NOT NULL,
  saldo_fisico INT NULL,
  observacao VARCHAR(500) NULL,
  PRIMARY KEY (idinventario, idlocalizacao, iditem),
  CONSTRAINT fk_inventario_contagem_escopo FOREIGN KEY (idinventario,idlocalizacao)
    REFERENCES inventario_localizacao(idinventario,idlocalizacao),
  CONSTRAINT fk_inventario_contagem_item FOREIGN KEY (iditem) REFERENCES item(iditem),
  CONSTRAINT ck_inventario_contagem_saldos CHECK (saldo_sistema >= 0 AND saldo_total >= saldo_sistema
    AND (saldo_fisico IS NULL OR saldo_fisico >= 0))
) ENGINE=InnoDB;
-- O movimento de ajuste é registrado sem inventar fornecedor ou requisição.
CREATE TABLE IF NOT EXISTS contramedida_movimento (
  id_contramedida INT NOT NULL,
  chave_operacao CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  quantidade INT NOT NULL,
  PRIMARY KEY (id_contramedida),
  UNIQUE KEY uq_contramedida_movimento_operacao (chave_operacao),
  CONSTRAINT fk_contramedida_movimento FOREIGN KEY (id_contramedida) REFERENCES contramedida(id),
  CONSTRAINT ck_contramedida_movimento_quantidade CHECK (quantidade > 0)
) ENGINE=InnoDB;
