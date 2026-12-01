-- Extensão mínima para o ciclo de vida de alertas e ações corretivas.
-- Execute uma vez, depois do script 01 e de um backup.
USE bd_almoxarifado;
CREATE TABLE alerta (
  id INT NOT NULL AUTO_INCREMENT,
  chave VARCHAR(80) NOT NULL,
  tipo VARCHAR(32) NOT NULL,
  gravidade VARCHAR(10) NOT NULL,
  estado VARCHAR(10) NOT NULL,
  detectado_em DATETIME NOT NULL,
  resolvido_em DATETIME NULL,
  motivo_encerramento VARCHAR(600) NULL,
  titulo VARCHAR(100) NOT NULL,
  descricao VARCHAR(500) NOT NULL,
  id_item INT NOT NULL,
  id_localizacao INT NOT NULL,
  endereco VARCHAR(150) NOT NULL,
  unidade CHAR(2) NOT NULL,
  saldo INT UNSIGNED NULL,
  minimo INT NULL,
  maximo INT NULL,
  id_inventario INT NULL,
  id_divergencia INT NULL,
  saldo_sistema INT UNSIGNED NULL,
  quantidade_contada INT NULL,
  diferenca BIGINT NULL,
  observacao_inventario VARCHAR(500) NULL,
  PRIMARY KEY (id),
  INDEX idx_alerta_chave (chave),
  FOREIGN KEY (id_item) REFERENCES item(iditem),
  FOREIGN KEY (id_localizacao) REFERENCES localizacao(idlocalizacao),
  FOREIGN KEY (id_inventario) REFERENCES inventario(idinventario),
  FOREIGN KEY (id_divergencia) REFERENCES divergencia(id_divergencia)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE contramedida (
  id INT NOT NULL AUTO_INCREMENT,
  id_alerta INT NOT NULL,
  descricao VARCHAR(600) NOT NULL,
  responsavel VARCHAR(100) NOT NULL,
  prazo DATE NULL,
  situacao VARCHAR(10) NOT NULL,
  registrada_em DATETIME NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_contramedida_alerta (id_alerta),
  FOREIGN KEY (id_alerta) REFERENCES alerta(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
