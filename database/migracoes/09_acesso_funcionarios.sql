-- Adiciona contas de acesso sem alterar os cadastros ou históricos existentes.
USE bd_almoxarifado;

CREATE TABLE IF NOT EXISTS acesso_funcionario (
  idfuncionario INT NOT NULL,
  idsetor INT NOT NULL,
  usuario VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  perfil VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  versao CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (idfuncionario, idsetor),
  UNIQUE KEY uq_acesso_usuario (usuario),
  CONSTRAINT fk_acesso_funcionario FOREIGN KEY (idfuncionario, idsetor)
    REFERENCES funcionario (idfuncionario, idsetor) ON DELETE CASCADE,
  CONSTRAINT ck_acesso_perfil CHECK (perfil IN ('administrador', 'operador', 'consulta'))
) ENGINE=InnoDB;
