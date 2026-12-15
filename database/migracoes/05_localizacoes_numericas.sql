-- Atualização para banco EXISTENTE, MySQL 8.0.16+.
-- Faça backup; execute com o backend parado e sem inventário aberto.
-- A migração mantém idlocalizacao, estoque e vínculos históricos.
-- Os ALTERs fazem commit implícito; em caso de erro não ignore a mensagem.
USE bd_almoxarifado;
CREATE TABLE IF NOT EXISTS planta_config (
  id INT NOT NULL, revisao INT NOT NULL, dados LONGTEXT NOT NULL, PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

DROP PROCEDURE IF EXISTS sp_migrar_enderecos_05;
DELIMITER $$
CREATE PROCEDURE sp_migrar_enderecos_05()
MODIFIES SQL DATA SQL SECURITY INVOKER
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    DROP TEMPORARY TABLE IF EXISTS tmp_almox_grupos_05;
    RESIGNAL;
  END;
  IF EXISTS (SELECT 1 FROM inventario WHERE datahora_fim IS NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conclua ou cancele o inventario antes da migracao.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao' AND COLUMN_NAME='grupo_numero') THEN
    ALTER TABLE localizacao
      ADD COLUMN grupo_numero INT NULL,
      ADD COLUMN id_estante INT NULL,
      ADD COLUMN andar_numero INT NULL,
      ADD COLUMN posicao_numero INT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='localizacao' AND INDEX_NAME='uq_localizacao_coordenadas') THEN
    ALTER TABLE localizacao ADD UNIQUE KEY uq_localizacao_coordenadas (grupo_numero,id_estante,andar_numero,posicao_numero);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='localizacao' AND CONSTRAINT_NAME='ck_localizacao_coordenadas') THEN
    ALTER TABLE localizacao ADD CONSTRAINT ck_localizacao_coordenadas CHECK (
      (grupo_numero IS NULL AND id_estante IS NULL AND andar_numero IS NULL AND posicao_numero IS NULL)
      OR (grupo_numero IS NOT NULL AND id_estante IS NOT NULL AND andar_numero IS NOT NULL AND posicao_numero IS NOT NULL
        AND grupo_numero BETWEEN 1 AND 9999 AND id_estante BETWEEN 1 AND 46655
        AND andar_numero BETWEEN 1 AND 30 AND posicao_numero BETWEEN 1 AND 1295)
    );
  END IF;
  DROP TEMPORARY TABLE IF EXISTS tmp_almox_grupos_05;
  CREATE TEMPORARY TABLE tmp_almox_grupos_05 (codigo CHAR(4) PRIMARY KEY, numero INT NOT NULL UNIQUE);
  INSERT INTO tmp_almox_grupos_05 (codigo,numero)
  SELECT CASE WHEN j.chave='central' THEN '@000'
              ELSE CONCAT('@',LPAD(CONV(SUBSTRING(j.chave,7),10,36),3,'0')) END,
         COALESCE(j.numero,j.ordem)
    FROM planta_config AS p JOIN JSON_TABLE(p.dados,'$.groups[*]' COLUMNS (
      ordem FOR ORDINALITY, chave VARCHAR(24) PATH '$.key', numero INT PATH '$.numero'
    )) AS j ON TRUE
   WHERE p.id=1 AND (j.chave='central' OR j.chave REGEXP '^grupo-[0-9]+$');

  START TRANSACTION;
  IF EXISTS (
    SELECT 1 FROM localizacao AS l LEFT JOIN tmp_almox_grupos_05 AS g ON g.codigo=l.sala
     WHERE l.grupo_numero IS NULL AND l.sala LIKE '@%' AND l.status_l='A' AND (
       g.numero IS NULL OR NOT (l.andar REGEXP '^[0-9A-Z]{4}$' AND l.posicao REGEXP '^[0-9]{2}[0-9A-Z]{2}$')
       OR (CAST(CONV(l.andar,36,10) AS UNSIGNED) NOT BETWEEN 1 AND 46655)
       OR (CAST(LEFT(l.posicao,2) AS UNSIGNED) NOT BETWEEN 1 AND 30)
       OR (CAST(CONV(RIGHT(l.posicao,2),36,10) AS UNSIGNED) NOT BETWEEN 1 AND 1295)
     )
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Endereco de planta ativo sem grupo ou codigo valido; revise os registros @.';
  END IF;

  -- Decodifica só endereços do editor vinculados a grupos conhecidos.
  -- Endereços manuais e endereços arquivados de grupos removidos ficam como estão.
  UPDATE localizacao AS l JOIN tmp_almox_grupos_05 AS g ON g.codigo=l.sala
     SET l.grupo_numero=g.numero,
         l.id_estante=CAST(CONV(l.andar,36,10) AS UNSIGNED),
         l.andar_numero=CAST(LEFT(l.posicao,2) AS UNSIGNED),
         l.posicao_numero=CAST(CONV(RIGHT(l.posicao,2),36,10) AS UNSIGNED)
   WHERE l.grupo_numero IS NULL AND l.andar REGEXP '^[0-9A-Z]{4}$' AND l.posicao REGEXP '^[0-9]{2}[0-9A-Z]{2}$'
     AND CAST(CONV(l.andar,36,10) AS UNSIGNED) BETWEEN 1 AND 46655
     AND CAST(LEFT(l.posicao,2) AS UNSIGNED) BETWEEN 1 AND 30
     AND CAST(CONV(RIGHT(l.posicao,2),36,10) AS UNSIGNED) BETWEEN 1 AND 1295;
  UPDATE localizacao SET sala=CAST(grupo_numero AS CHAR), andar=CAST(andar_numero AS CHAR),
      posicao=CAST(posicao_numero AS CHAR) WHERE grupo_numero IS NOT NULL AND sala LIKE '@%';
  COMMIT;
  DROP TEMPORARY TABLE IF EXISTS tmp_almox_grupos_05;
END$$
DELIMITER ;

CALL sp_migrar_enderecos_05();
DROP PROCEDURE sp_migrar_enderecos_05;

-- Recria apenas a rotina de consulta distribuída com o projeto.
DROP PROCEDURE IF EXISTS sp_localizar_item;
-- Consulta opcional: CALL sp_localizar_item(1);  Não altera o estoque.
DELIMITER $$
CREATE PROCEDURE sp_localizar_item(IN p_iditem INT)
READS SQL DATA SQL SECURITY INVOKER
BEGIN
  SELECT i.iditem, i.descricao_item, i.unidade, e.saldo, l.idlocalizacao,
         l.grupo_numero, l.id_estante, l.andar_numero, l.posicao_numero,
         l.descricao_l, l.status_l
    FROM item AS i
    JOIN estoque AS e ON e.iditem = i.iditem
    JOIN localizacao AS l ON l.idlocalizacao = e.idlocalizacao
   WHERE i.iditem = p_iditem
   ORDER BY l.grupo_numero, l.id_estante, l.andar_numero, l.posicao_numero, l.idlocalizacao;
END$$
DELIMITER ;
