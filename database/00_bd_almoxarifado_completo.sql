-- PASSO 1 DE 2 · Criação de bd_almoxarifado em MySQL ou MariaDB.
-- Execute o arquivo inteiro no MySQL Workbench em uma instalação NOVA.
-- Para testar com dados fictícios, execute 01_insert_teste.sql em seguida.
-- Para começar sem dados de teste, pare aqui e gere o layout no sistema.
-- Banco já em uso? Consulte README.md antes de qualquer alteração.
-- As migrações históricas já estão incorporadas ao esquema.
-- A API movimenta o saldo e grava o histórico na mesma transação.
-- Não adicione triggers de movimentação.
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS bd_almoxarifado CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bd_almoxarifado;

CREATE TABLE `categoria` (
  `idcategoria` INT NOT NULL AUTO_INCREMENT,
  `tipo` VARCHAR(45) NOT NULL,
  PRIMARY KEY (`idcategoria`)
) ENGINE=InnoDB;

CREATE TABLE `setor` (
  `idsetor` INT NOT NULL AUTO_INCREMENT,
  `nome_setor` VARCHAR(45) NOT NULL,
  PRIMARY KEY (`idsetor`)
) ENGINE=InnoDB;

CREATE TABLE `fornecedor` (
  `idfornecedor` INT NOT NULL AUTO_INCREMENT,
  `contato` VARCHAR(60) NOT NULL,
  `nome_fo` VARCHAR(45) NOT NULL,
  `cnpj` VARCHAR(14) NOT NULL,
  `status_fo` CHAR(1) NOT NULL,
  PRIMARY KEY (`idfornecedor`)
) ENGINE=InnoDB;

CREATE TABLE `funcionario` (
  `idfuncionario` INT NOT NULL AUTO_INCREMENT,
  `idsetor` INT NOT NULL,
  `nome_fu` VARCHAR(50) NOT NULL,
  `cargo` VARCHAR(45) NOT NULL,
  `status_fu` CHAR(1) NOT NULL,
  `senha` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`idfuncionario`, `idsetor`),
  KEY `fk_funcionario_setor1_idx` (`idsetor`),
  CONSTRAINT `fk_funcionario_setor1` FOREIGN KEY (`idsetor`) REFERENCES `setor` (`idsetor`),
  UNIQUE KEY uq_funcionario_id (idfuncionario)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS acesso_funcionario (
  idfuncionario INT NOT NULL,
  idsetor INT NOT NULL,
  usuario VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  perfil VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  versao CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  codigo_master_expira_em DATETIME(6) NULL,
  tentativas_master INT NOT NULL DEFAULT 0,
  PRIMARY KEY (idfuncionario, idsetor),
  UNIQUE KEY uq_acesso_usuario (usuario),
  CONSTRAINT fk_acesso_funcionario FOREIGN KEY (idfuncionario, idsetor)
    REFERENCES funcionario (idfuncionario, idsetor) ON DELETE CASCADE,
  CONSTRAINT ck_acesso_perfil_v2 CHECK (perfil IN ('administrador', 'operador', 'consulta', 'master'))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS unidade_medida (
  codigo CHAR(2) NOT NULL,
  descricao VARCHAR(60) NOT NULL,
  PRIMARY KEY (codigo)
) ENGINE=InnoDB;

-- Catálogo mínimo necessário mesmo em uma instalação sem exemplos.
INSERT INTO unidade_medida (codigo, descricao)
VALUES ('UN','Unidade'), ('CX','Caixa'), ('PC','Peça'), ('L','Litro'), ('KG','Quilograma')
ON DUPLICATE KEY UPDATE codigo = unidade_medida.codigo;

CREATE TABLE `item` (
  `iditem` INT NOT NULL AUTO_INCREMENT,
  `idcategoria` INT NOT NULL,
  `descricao_item` VARCHAR(100) NOT NULL,
  `unidade` CHAR(2) NOT NULL,
  `status_it` CHAR(1) NOT NULL,
  i_minimo INT NOT NULL DEFAULT 0,
  i_maximo INT NOT NULL DEFAULT 0,
  CONSTRAINT ck_item_limites_totais CHECK (i_minimo >= 0 AND i_maximo >= 0 AND (i_maximo = 0 OR i_maximo >= i_minimo)),
  PRIMARY KEY (`iditem`),
  KEY `fk_item_categoria1_idx` (`idcategoria`),
  CONSTRAINT `fk_item_categoria1` FOREIGN KEY (`idcategoria`) REFERENCES `categoria` (`idcategoria`),
  CONSTRAINT fk_item_unidade_medida FOREIGN KEY (unidade) REFERENCES unidade_medida(codigo) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE `localizacao` (
  `idlocalizacao` INT NOT NULL AUTO_INCREMENT,
  `sala` CHAR(4) NOT NULL,
  `andar` CHAR(4) NOT NULL,
  `status_l` CHAR(1) NOT NULL,
  `posicao` CHAR(4) NOT NULL,
  `descricao_l` VARCHAR(45) NULL,
  -- NULL para os endereços manuais anteriores ao editor da planta.
  id_estante INT NULL,
  PRIMARY KEY (idlocalizacao),
  UNIQUE KEY uq_localizacao_coordenadas (sala, id_estante, andar, posicao)
) ENGINE=InnoDB;

CREATE TABLE `endereco` (
  `idendereco` INT NOT NULL AUTO_INCREMENT,
  `idfornecedor` INT NOT NULL,
  `cep` CHAR(8) NOT NULL,
  `logradouro` VARCHAR(45) NOT NULL,
  `numero` CHAR(5) NOT NULL,
  `complemento` VARCHAR(60) NULL,
  `cidade` VARCHAR(45) NOT NULL,
  `bairro` VARCHAR(45) NOT NULL,
  `estado` VARCHAR(45) NOT NULL,
  `pais` VARCHAR(45) NOT NULL,
  PRIMARY KEY (`idendereco`),
  KEY `fk_endereco_fornecedor1_idx` (`idfornecedor`),
  CONSTRAINT `fk_endereco_fornecedor1` FOREIGN KEY (`idfornecedor`) REFERENCES `fornecedor` (`idfornecedor`)
) ENGINE=InnoDB;

CREATE TABLE `estoque` (
  `iditem` INT NOT NULL,
  `idlocalizacao` INT NOT NULL,
  `saldo` INT UNSIGNED NOT NULL,
  `e_minimo` INT NOT NULL,
  `e_maximo` INT NOT NULL,
  PRIMARY KEY (`iditem`, `idlocalizacao`),
  KEY `fk_estoque_item_idx` (`iditem`),
  KEY `fk_estoque_localizacao1_idx` (`idlocalizacao`),
  CONSTRAINT `fk_estoque_item` FOREIGN KEY (`iditem`) REFERENCES `item` (`iditem`),
  CONSTRAINT `fk_estoque_localizacao1` FOREIGN KEY (`idlocalizacao`) REFERENCES `localizacao` (`idlocalizacao`)
) ENGINE=InnoDB;

CREATE TABLE `entrada` (
  `identrada` INT NOT NULL AUTO_INCREMENT,
  `iditem` INT NOT NULL,
  `idfuncionario` INT NOT NULL,
  `idfornecedor` INT NOT NULL,
  `num_lote` VARCHAR(45) NOT NULL,
  `quantidade_e` INT NOT NULL,
  `datahora_e` DATETIME NOT NULL,
  `tipo_e` VARCHAR(45) NOT NULL,
  `data_validade` DATE NULL,
  `idlocalizacao` INT NULL,
  PRIMARY KEY (`identrada`, `iditem`),
  KEY idx_entrada_data (datahora_e),
  KEY idx_entrada_validade (data_validade),
  KEY `fk_entrada_estoque_fornecedor1_idx` (`idfornecedor`),
  KEY `fk_entrada_estoque_item1_idx` (`iditem`),
  KEY `fk_entrada_funcionario1_idx` (`idfuncionario`),
  CONSTRAINT `fk_entrada_estoque_fornecedor1` FOREIGN KEY (`idfornecedor`) REFERENCES `fornecedor` (`idfornecedor`),
  CONSTRAINT `fk_entrada_estoque_item1` FOREIGN KEY (`iditem`) REFERENCES `item` (`iditem`),
  CONSTRAINT `fk_entrada_funcionario1` FOREIGN KEY (`idfuncionario`) REFERENCES `funcionario` (`idfuncionario`),
  CONSTRAINT fk_entrada_localizacao_integracao FOREIGN KEY (idlocalizacao) REFERENCES localizacao(idlocalizacao)
) ENGINE=InnoDB;

CREATE TABLE `requisicao` (
  `idrequisicao` INT NOT NULL AUTO_INCREMENT,
  `idfuncionario` INT NOT NULL,
  `datahora_s` DATETIME NOT NULL,
  `justificativa` VARCHAR(100) NOT NULL,
  `tipo_s` VARCHAR(45) NOT NULL,
  `idalmoxarife` INT NULL,
  PRIMARY KEY (`idrequisicao`, `idfuncionario`),
  KEY idx_requisicao_data (datahora_s),
  KEY `fk_saida_funcionario1_idx` (`idfuncionario`),
  CONSTRAINT `fk_saida_funcionario1` FOREIGN KEY (`idfuncionario`) REFERENCES `funcionario` (`idfuncionario`),
  UNIQUE KEY uq_requisicao_id (idrequisicao),
  KEY idx_requisicao_almoxarife_integracao (idalmoxarife)
) ENGINE=InnoDB;

CREATE TABLE `requisicao_item` (
  `iditem` INT NOT NULL,
  `idrequisicao` INT NOT NULL,
  `quantidade_s` INT NOT NULL,
  `idlocalizacao` INT NULL,
  PRIMARY KEY (`iditem`, `idrequisicao`),
  KEY `fk_movimentacao_item_movimentacao1_idx` (`idrequisicao`),
  CONSTRAINT `fk_movimentacao_item_item1` FOREIGN KEY (`iditem`) REFERENCES `item` (`iditem`),
  CONSTRAINT `fk_movimentacao_item_movimentacao1` FOREIGN KEY (`idrequisicao`) REFERENCES `requisicao` (`idrequisicao`),
  CONSTRAINT fk_requisicao_item_estoque_integracao FOREIGN KEY (iditem,idlocalizacao) REFERENCES estoque(iditem,idlocalizacao)
) ENGINE=InnoDB;

CREATE TABLE `inventario` (
  `idinventario` INT NOT NULL AUTO_INCREMENT,
  `idlocalizacao` INT NOT NULL,
  `idfuncionario` INT NOT NULL,
  `datahora_inicio` DATETIME NOT NULL,
  `datahora_fim` DATETIME NULL,
  `status_i` CHAR(1) NOT NULL,
  PRIMARY KEY (`idinventario`),
  KEY idx_inventario_inicio (datahora_inicio),
  KEY `fk_inventario_localizacao1_idx` (`idlocalizacao`),
  KEY `fk_inventario_funcionario1_idx` (`idfuncionario`),
  CONSTRAINT `fk_inventario_localizacao1` FOREIGN KEY (`idlocalizacao`) REFERENCES `localizacao` (`idlocalizacao`),
  CONSTRAINT `fk_inventario_funcionario1` FOREIGN KEY (`idfuncionario`) REFERENCES `funcionario` (`idfuncionario`)
) ENGINE=InnoDB;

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

CREATE TABLE `divergencia` (
  `id_divergencia` INT NOT NULL AUTO_INCREMENT,
  `iditem` INT NOT NULL,
  `idlocalizacao` INT NOT NULL,
  `saldo_fisico` INT NOT NULL,
  `descricao` VARCHAR(500) NOT NULL,
  `saldo_sistema` INT UNSIGNED NULL,
  PRIMARY KEY (`id_divergencia`),
  KEY `fk_divergencia_estoque1_idx` (`iditem`, `idlocalizacao`),
  CONSTRAINT `fk_divergencia_estoque1` FOREIGN KEY (`iditem`, `idlocalizacao`) REFERENCES `estoque` (`iditem`, `idlocalizacao`)
) ENGINE=InnoDB;

CREATE TABLE `inventario_divergencia` (
  `idinventario` INT NOT NULL,
  `id_divergencia` INT NOT NULL,
  PRIMARY KEY (`idinventario`, `id_divergencia`),
  KEY `fk_inventario_divergencia_divergencia1_idx` (`id_divergencia`),
  CONSTRAINT `fk_inventario_divergencia_inventario1` FOREIGN KEY (`idinventario`) REFERENCES `inventario` (`idinventario`),
  CONSTRAINT `fk_inventario_divergencia_divergencia1` FOREIGN KEY (`id_divergencia`) REFERENCES `divergencia` (`id_divergencia`)
) ENGINE=InnoDB;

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
  tipo VARCHAR(10) NULL, -- NULL só para registros históricos sem movimento comprovado.
  registrada_em DATETIME NOT NULL,
  PRIMARY KEY (id),
  INDEX idx_contramedida_alerta (id_alerta),
  CONSTRAINT ck_contramedida_tipo CHECK (tipo IS NULL OR tipo IN ('entrada', 'saida')),
  FOREIGN KEY (id_alerta) REFERENCES alerta(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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

CREATE TABLE IF NOT EXISTS planta_config (
  id INT NOT NULL,
  revisao INT NOT NULL,
  dados LONGTEXT NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Consulta opcional: CALL sp_localizar_item(1);  Não altera o estoque.
DELIMITER $$
CREATE PROCEDURE sp_localizar_item(IN p_iditem INT)
READS SQL DATA SQL SECURITY INVOKER
BEGIN
  SELECT i.iditem, i.descricao_item, i.unidade, e.saldo, l.idlocalizacao,
         l.sala, l.id_estante, l.andar, l.posicao,
         l.descricao_l, l.status_l
    FROM item AS i
    JOIN estoque AS e ON e.iditem = i.iditem
    JOIN localizacao AS l ON l.idlocalizacao = e.idlocalizacao
   WHERE i.iditem = p_iditem
   ORDER BY l.sala, l.id_estante, l.andar, l.posicao, l.idlocalizacao;
END$$
DELIMITER ;

SELECT DATABASE() AS banco,
       (SELECT COUNT(*) FROM information_schema.tables
          WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE') AS tabelas,
       (SELECT COUNT(*) FROM unidade_medida) AS unidades,
       'Para carregar a base de teste, execute 01_insert_teste.sql.' AS proximo_passo;
