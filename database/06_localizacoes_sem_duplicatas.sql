-- Atualização para banco existente que já recebeu a 05. Não execute a 00 sobre ele.
-- Faça backup, pare a API e encerre inventários abertos antes de executar.
-- Mantém idlocalizacao, estoque, histórico e endereços manuais/arquivados.
USE bd_almoxarifado;

DROP PROCEDURE IF EXISTS sp_migrar_enderecos_06;
DELIMITER $$
CREATE PROCEDURE sp_migrar_enderecos_06()
MODIFIES SQL DATA SQL SECURITY INVOKER
inicio: BEGIN
  DECLARE duplicadas INT;
  DECLARE tem_indice INT;
  DECLARE tem_check INT;

  IF EXISTS (SELECT 1 FROM inventario WHERE datahora_fim IS NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conclua ou cancele o inventario antes da migracao.';
  END IF;
  SELECT COUNT(*) INTO duplicadas FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao'
      AND COLUMN_NAME IN ('grupo_numero','andar_numero','posicao_numero');
  IF duplicadas = 0 AND EXISTS (
    SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='localizacao' AND COLUMN_NAME='id_estante'
  ) AND (
    SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao' AND INDEX_NAME='uq_localizacao_coordenadas'
      AND NON_UNIQUE=0
  ) = 'sala,id_estante,andar,posicao' THEN
    LEAVE inicio;
  END IF;

  IF duplicadas <> 3 OR NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
      AND TABLE_NAME='localizacao' AND COLUMN_NAME='id_estante'
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Esquema esperado nao encontrado. Verifique a migracao 05 e o README.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM localizacao WHERE
      (id_estante IS NULL AND (grupo_numero IS NOT NULL OR andar_numero IS NOT NULL OR posicao_numero IS NOT NULL
        OR (status_l='A' AND sala LIKE '@%')))
      OR (id_estante IS NOT NULL AND (id_estante NOT BETWEEN 1 AND 46655
        OR grupo_numero IS NULL OR grupo_numero NOT BETWEEN 1 AND 9999
        OR andar_numero IS NULL OR andar_numero NOT BETWEEN 1 AND 30
        OR posicao_numero IS NULL OR posicao_numero NOT BETWEEN 1 AND 1295))
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Existem enderecos incompletos ou invalidos; revise antes de remover as colunas.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM localizacao WHERE id_estante IS NOT NULL
      GROUP BY grupo_numero, id_estante, andar_numero, posicao_numero HAVING COUNT(*) > 1
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Coordenadas de planta duplicadas; revise antes da migracao.';
  END IF;

  -- As colunas numéricas eram a referência usada pela API anterior. Normaliza só
  -- as linhas geradas pela planta, sem mexer nos IDs nem nos endereços manuais.
  UPDATE localizacao
     SET sala=CAST(grupo_numero AS CHAR), andar=CAST(andar_numero AS CHAR), posicao=CAST(posicao_numero AS CHAR)
   WHERE id_estante IS NOT NULL AND (
     CAST(sala AS BINARY)<>CAST(grupo_numero AS BINARY) OR CAST(andar AS BINARY)<>CAST(andar_numero AS BINARY)
     OR CAST(posicao AS BINARY)<>CAST(posicao_numero AS BINARY)
   );

  SELECT COUNT(*) INTO tem_check FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao'
      AND CONSTRAINT_NAME='ck_localizacao_coordenadas' AND CONSTRAINT_TYPE='CHECK';
  SELECT COUNT(*) INTO tem_indice FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao' AND INDEX_NAME='uq_localizacao_coordenadas';
  -- A troca do índice e a remoção das três colunas acontecem no mesmo ALTER.
  SET @ddl_localizacao_06 = CONCAT(
    'ALTER TABLE localizacao ',
    IF(tem_check>0,'DROP CHECK ck_localizacao_coordenadas, ',''),
    IF(tem_indice>0,'DROP INDEX uq_localizacao_coordenadas, ',''),
    'DROP COLUMN grupo_numero, DROP COLUMN andar_numero, DROP COLUMN posicao_numero, ',
    'ADD UNIQUE KEY uq_localizacao_coordenadas (sala,id_estante,andar,posicao)'
  );
  PREPARE ddl_localizacao_06 FROM @ddl_localizacao_06;
  EXECUTE ddl_localizacao_06;
  DEALLOCATE PREPARE ddl_localizacao_06;
  SET @ddl_localizacao_06 = NULL;
END$$
DELIMITER ;

CALL sp_migrar_enderecos_06();
DROP PROCEDURE sp_migrar_enderecos_06;

DROP PROCEDURE IF EXISTS sp_localizar_item;
DELIMITER $$
CREATE PROCEDURE sp_localizar_item(IN p_iditem INT)
READS SQL DATA SQL SECURITY INVOKER
BEGIN
  SELECT i.iditem, i.descricao_item, i.unidade, e.saldo, l.idlocalizacao,
         l.sala, l.id_estante, l.andar, l.posicao, l.descricao_l, l.status_l
    FROM item AS i
    JOIN estoque AS e ON e.iditem = i.iditem
    JOIN localizacao AS l ON l.idlocalizacao = e.idlocalizacao
   WHERE i.iditem = p_iditem
   ORDER BY l.sala, l.id_estante, l.andar, l.posicao, l.idlocalizacao;
END$$
DELIMITER ;
