-- Geometria visual não cabe em localizacao: corredores, grupos, dimensões e IDs arquivados.
-- Uma única tabela adicional, sem mudar as tabelas do MWB v2.
USE bd_almoxarifado;
CREATE TABLE IF NOT EXISTS planta_config (
  id INT NOT NULL,
  revisao INT NOT NULL,
  dados LONGTEXT NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
