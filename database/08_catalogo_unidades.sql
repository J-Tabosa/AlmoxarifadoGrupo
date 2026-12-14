-- MySQL 8.0.16+. Faça backup e pare a API antes de executar uma vez.
-- Preserva as siglas dos itens existentes, sem alterar seus saldos ou histórico.
USE bd_almoxarifado;
CREATE TABLE IF NOT EXISTS unidade_medida (
  codigo CHAR(2) NOT NULL,
  descricao VARCHAR(60) NOT NULL,
  PRIMARY KEY (codigo)
) ENGINE=InnoDB;

INSERT INTO unidade_medida (codigo, descricao)
VALUES ('UN','Unidade'), ('CX','Caixa'), ('PC','Peça'), ('L','Litro'), ('KG','Quilograma')
ON DUPLICATE KEY UPDATE codigo = unidade_medida.codigo;

INSERT INTO unidade_medida (codigo, descricao)
SELECT DISTINCT i.unidade, CONCAT('Unidade ', i.unidade)
FROM item i WHERE NOT EXISTS (SELECT 1 FROM unidade_medida u WHERE u.codigo = i.unidade);
-- A FK impede exclusão de unidades usadas mesmo fora da API.
-- Se a base legada tiver collation diferente, alinhe a coluna codigo à coluna item.unidade antes deste ALTER.
ALTER TABLE item ADD CONSTRAINT fk_item_unidade_medida
  FOREIGN KEY (unidade) REFERENCES unidade_medida(codigo) ON DELETE RESTRICT ON UPDATE RESTRICT;
