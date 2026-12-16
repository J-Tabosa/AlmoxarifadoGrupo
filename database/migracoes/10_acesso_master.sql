-- Atualiza a tabela de contas criada na migração 09. Aplique com a API parada.
-- O acesso Master é ativado pelo terminal com --ativar-master.
USE bd_almoxarifado;

SET @notas_anteriores_master = @@SESSION.sql_notes;
SET SESSION sql_notes = 0;
DROP PROCEDURE IF EXISTS sp_migrar_acesso_master_10;
SET SESSION sql_notes = @notas_anteriores_master;

DELIMITER $$
CREATE PROCEDURE sp_migrar_acesso_master_10()
SQL SECURITY INVOKER
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'acesso_funcionario' AND column_name = 'codigo_master_expira_em')
  THEN
    ALTER TABLE acesso_funcionario
      ADD COLUMN codigo_master_expira_em DATETIME(6) NULL,
      ADD COLUMN tentativas_master INT NOT NULL DEFAULT 0;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = DATABASE() AND table_name = 'acesso_funcionario' AND constraint_name = 'ck_acesso_perfil')
  THEN
    -- MariaDB e MySQL usam sintaxes diferentes para remover a restrição anterior.
    SET @sql_master_10 = CONCAT('ALTER TABLE acesso_funcionario ',
      IF(LOCATE('MariaDB', VERSION()) > 0, 'DROP CONSTRAINT ', 'DROP CHECK '),
      'ck_acesso_perfil, ADD CONSTRAINT ck_acesso_perfil_v2 ',
      'CHECK (perfil IN (''administrador'', ''operador'', ''consulta'', ''master''))');
    PREPARE stmt_master_10 FROM @sql_master_10;
    EXECUTE stmt_master_10;
    DEALLOCATE PREPARE stmt_master_10;
  END IF;
END$$
DELIMITER ;

CALL sp_migrar_acesso_master_10();
DROP PROCEDURE sp_migrar_acesso_master_10;
