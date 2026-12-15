-- PASSO 2 DE 2 · Dados fictícios para uma instalação nova de teste.
-- Antes, execute 00_bd_almoxarifado_completo.sql. Execute este arquivo inteiro.
-- Datas relativas ao dia da importação. Não importa dados de outra máquina.
-- Se houver dados de trabalho, a carga é ignorada. Não use --force.
SET NAMES utf8mb4;
USE bd_almoxarifado;

-- O procedimento é auxiliar apenas deste script. Um erro desfaz a carga inteira.
-- Permite retomar uma execução interrompida sem a nota 1305 na primeira importação.
SET @notas_antes_da_carga = @@SESSION.sql_notes;
SET SESSION sql_notes = 0;
DROP PROCEDURE IF EXISTS sp_carga_teste_almoxarifado_01;
SET SESSION sql_notes = @notas_antes_da_carga;
DELIMITER $$
CREATE PROCEDURE sp_carga_teste_almoxarifado_01()
SQL SECURITY INVOKER
carga: BEGIN
  DECLARE hoje DATE DEFAULT (CURRENT_DATE);
  DECLARE numero_estante INT DEFAULT 1;
  DECLARE linha INT;
  DECLARE coluna INT;
  DECLARE estantes LONGTEXT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  -- As cinco unidades básicas são os únicos registros esperados após o passo 1.
  IF EXISTS (SELECT 1 FROM categoria) OR EXISTS (SELECT 1 FROM setor)
    OR EXISTS (SELECT 1 FROM funcionario) OR EXISTS (SELECT 1 FROM fornecedor)
    OR EXISTS (SELECT 1 FROM endereco) OR EXISTS (SELECT 1 FROM item)
    OR EXISTS (SELECT 1 FROM planta_config) OR EXISTS (SELECT 1 FROM localizacao)
    OR EXISTS (SELECT 1 FROM estoque) OR EXISTS (SELECT 1 FROM entrada)
    OR EXISTS (SELECT 1 FROM requisicao) OR EXISTS (SELECT 1 FROM requisicao_item)
    OR EXISTS (SELECT 1 FROM inventario) OR EXISTS (SELECT 1 FROM inventario_localizacao)
    OR EXISTS (SELECT 1 FROM inventario_contagem) OR EXISTS (SELECT 1 FROM divergencia)
    OR EXISTS (SELECT 1 FROM inventario_divergencia) OR EXISTS (SELECT 1 FROM alerta)
    OR EXISTS (SELECT 1 FROM contramedida) OR EXISTS (SELECT 1 FROM contramedida_movimento)
    OR EXISTS (SELECT 1 FROM unidade_medida WHERE codigo NOT IN ('UN','CX','PC','L','KG'))
  THEN
    ROLLBACK;
    SELECT 'Carga ignorada. O banco já contém dados. Nenhum registro foi alterado.' AS resultado;
    LEAVE carga;
  END IF;

  IF (SELECT COUNT(*) FROM unidade_medida) <> 5 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Confira o catálogo de unidades do passo 1.';
  END IF;

  INSERT INTO categoria (idcategoria, tipo) VALUES
    (1, 'Expediente'), (2, 'Limpeza'), (3, 'Informática'),
    (4, 'Proteção individual'), (5, 'Manutenção'), (6, 'Copa');

  INSERT INTO setor (idsetor, nome_setor) VALUES
    (1, 'Almoxarifado'), (2, 'Administrativo'), (3, 'Tecnologia da Informação'),
    (4, 'Manutenção'), (5, 'Serviços Gerais'), (6, 'Produção');

  -- Funcionários fictícios para os seletores. Sem senha compartilhada ou login utilizável.
  INSERT INTO funcionario (idfuncionario, idsetor, nome_fu, cargo, status_fu, senha) VALUES
    (1, 1, 'Ana Ribeiro',     'Almoxarife',              'A', CONCAT('!', UUID())),
    (2, 1, 'Caio Nunes',      'Conferente',              'A', CONCAT('!', UUID())),
    (3, 2, 'Beatriz Santos',  'Assistente',              'A', CONCAT('!', UUID())),
    (4, 3, 'Rafael Almeida',  'Técnico de informática',  'A', CONCAT('!', UUID())),
    (5, 4, 'Lucas Oliveira',  'Técnico de manutenção',   'A', CONCAT('!', UUID())),
    (6, 5, 'Lívia Carvalho',  'Auxiliar de serviços',    'A', CONCAT('!', UUID())),
    (7, 6, 'Bruno Costa',     'Supervisor',              'A', CONCAT('!', UUID())),
    (8, 2, 'Laura Rocha',     'Assistente',              'I', CONCAT('!', UUID()));

  INSERT INTO fornecedor (idfornecedor, contato, nome_fo, cnpj, status_fo) VALUES
    (1, 'papel@example.invalid',  'Papelaria Modelo',     '00000000000001', 'A'),
    (2, 'limpa@example.invalid',  'Limpeza Modelo',       '00000000000002', 'A'),
    (3, 'dados@example.invalid',  'Informática Modelo',   '00000000000003', 'A'),
    (4, 'oficina@example.invalid','Oficina Modelo',       '00000000000004', 'A'),
    (5, 'copa@example.invalid',   'Distribuidora Modelo', '00000000000005', 'A');

  INSERT INTO endereco (idfornecedor, cep, logradouro, numero, cidade, bairro, estado, pais) VALUES
    (1, '49000000', 'Rua de Teste A', '10', 'Aracaju',       'Centro', 'SE', 'Brasil'),
    (2, '49100000', 'Rua de Teste B', '20', 'São Cristóvão', 'Centro', 'SE', 'Brasil'),
    (3, '50000000', 'Rua de Teste C', '30', 'Recife',        'Centro', 'PE', 'Brasil'),
    (4, '40000000', 'Rua de Teste D', '40', 'Salvador',      'Centro', 'BA', 'Brasil'),
    (5, '57000000', 'Rua de Teste E', '50', 'Maceió',        'Centro', 'AL', 'Brasil');

  INSERT INTO item (iditem, idcategoria, descricao_item, unidade, status_it, i_minimo, i_maximo) VALUES
    ( 1, 1, 'Papel A4 (resma)',       'UN', 'A', 20, 150),
    ( 2, 1, 'Caneta azul',            'CX', 'A',  5,  40),
    ( 3, 1, 'Pasta suspensa',         'UN', 'A', 12,  80),
    ( 4, 1, 'Grampeador de mesa',     'UN', 'A',  3,  15),
    ( 5, 2, 'Detergente neutro',      'L',  'A', 10,  80),
    ( 6, 2, 'Desinfetante',           'L',  'A',  8,  50),
    ( 7, 2, 'Pano de limpeza',        'PC', 'A', 10,  60),
    ( 8, 2, 'Sabão em pó',            'KG', 'A',  4,  30),
    ( 9, 3, 'Mouse USB',              'UN', 'A',  5,  35),
    (10, 3, 'Teclado USB',            'UN', 'A',  3,  20),
    (11, 3, 'Cabo de rede 2 m',       'UN', 'A',  5,  60),
    (12, 3, 'Toner preto',            'UN', 'A',  2,  12),
    (13, 4, 'Luvas de proteção',      'CX', 'A',  6,  30),
    (14, 4, 'Óculos de proteção',     'UN', 'A',  5,  40),
    (15, 4, 'Protetor auricular',     'PC', 'A', 10, 100),
    (16, 4, 'Capacete de segurança',  'UN', 'A',  3,  25),
    (17, 5, 'Fita isolante',          'UN', 'A',  6,  50),
    (18, 5, 'Lâmpada LED 12 W',       'UN', 'A',  8,  50),
    (19, 5, 'Parafuso M6',            'CX', 'A',  3,  20),
    (20, 5, 'Abraçadeira de nylon',   'PC', 'A',  0,   0),
    (21, 6, 'Café torrado e moído',   'KG', 'A',  5,  40),
    (22, 6, 'Açúcar cristal',         'KG', 'A',  3,  25),
    (23, 6, 'Copo descartável',       'CX', 'A',  4,  30),
    (24, 6, 'Filtro de café',         'CX', 'A',  2,  20),
    (25, 1, 'Bloco de anotações',     'UN', 'A',  0,   0);

  -- Uma planta 8 x 8 igual ao padrão do Painel, com 5 andares de 5 posições.
  -- A estante N ocupa os endereços 25*(N-1)+1 até 25*N.
  -- No MariaDB, os CASTs evitam que as variáveis inteiras virem texto no JSON.
  -- JSON_EXTRACT preserva o booleano e a lista ao montar o JSON em MySQL e MariaDB.
  SET estantes = JSON_ARRAY();
  WHILE numero_estante <= 64 DO
    SET linha = 1 + (numero_estante - 1) DIV 8;
    SET coluna = 1 + MOD(numero_estante - 1, 8);
    SET estantes = JSON_ARRAY_APPEND(estantes, '$', JSON_OBJECT(
      'idlocalizacao', CAST(numero_estante AS SIGNED),
      'r', CAST(linha AS SIGNED), 'c', CAST(coluna AS SIGNED),
      'blocked', JSON_EXTRACT('false', '$'), 'descricao', CASE numero_estante
        WHEN 1 THEN 'Expediente' WHEN 9 THEN 'Limpeza' WHEN 17 THEN 'Informática'
        WHEN 25 THEN 'Proteção individual' WHEN 33 THEN 'Manutenção' WHEN 41 THEN 'Copa'
        WHEN 49 THEN 'Reserva' ELSE '' END
    ));
    INSERT INTO localizacao (idlocalizacao, sala, id_estante, andar, posicao, status_l, descricao_l)
    SELECT 25 * (numero_estante - 1) + 5 * (a.n - 1) + p.n,
           '1', numero_estante, a.n, p.n, 'A',
           CONCAT('Depósito Principal / ', LPAD(linha, 2, '0'), '-', LPAD(coluna, 2, '0'),
                  ' / P', a.n, ' / ', p.n)
      FROM (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) a
      CROSS JOIN (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) p;
    SET numero_estante = numero_estante + 1;
  END WHILE;

  INSERT INTO planta_config (id, revisao, dados)
  VALUES (1, 1, JSON_OBJECT(
    'activeKey', 'central', 'nextId', 65, 'nextGroupNumber', 2,
    'defaultShelfCount', 5, 'defaultPositionCount', 5,
    'groups', JSON_ARRAY(JSON_OBJECT(
      'key', 'central', 'numero', 1, 'name', 'Depósito Principal',
      'rows', 8, 'cols', 8, 'slots', JSON_EXTRACT(estantes, '$'), 'archived', JSON_ARRAY()
    ))
  ));

  -- Primeiro recebimento de cada vínculo. Papel A4 ocupa duas estantes.
  -- O material 25 fica disponível para testar uma primeira entrada.
  INSERT INTO estoque (iditem, idlocalizacao, saldo, e_minimo, e_maximo) VALUES
    (1,1,35,12,100), (2,6,12,5,40), (3,26,40,12,80), (4,51,8,3,15),
    (5,201,30,10,80), (6,207,20,8,50), (7,226,32,10,60), (8,251,16,4,30),
    (9,401,15,5,35), (10,411,12,3,20), (11,426,25,5,60), (12,451,6,2,12),
    (13,601,15,6,30), (14,607,22,5,40), (15,626,50,10,100), (16,651,18,3,25),
    (17,801,28,6,50), (18,816,26,8,50), (19,826,10,3,20), (20,851,90,0,0),
    (21,1001,20,5,40), (22,1006,15,3,25), (23,1026,18,4,30), (24,1051,12,2,20),
    (1,1201,30,8,50);

  INSERT INTO entrada (identrada, iditem, idlocalizacao, idfuncionario, idfornecedor,
                       num_lote, quantidade_e, datahora_e, tipo_e, data_validade)
  SELECT ROW_NUMBER() OVER (ORDER BY e.idlocalizacao), e.iditem, e.idlocalizacao, 1,
         CASE i.idcategoria WHEN 6 THEN 5 ELSE LEAST(i.idcategoria,4) END,
         CONCAT('INI-', e.idlocalizacao), e.saldo,
         TIMESTAMP(hoje - INTERVAL (59 - MOD(e.iditem, 9)) DAY, '08:00:00'), 'recebimento',
         CASE e.iditem WHEN 5 THEN hoje + INTERVAL 18 DAY WHEN 6 THEN hoje + INTERVAL 80 DAY
                       WHEN 8 THEN hoje + INTERVAL 130 DAY WHEN 21 THEN hoje + INTERVAL 6 DAY
                       WHEN 22 THEN hoje + INTERVAL 24 DAY END
    FROM estoque e JOIN item i ON i.iditem = e.iditem
   ORDER BY e.idlocalizacao;

  INSERT INTO entrada (iditem, idlocalizacao, idfuncionario, idfornecedor,
                       num_lote, quantidade_e, datahora_e, tipo_e, data_validade) VALUES
    (1,1,1,1,'PAP-02',10, TIMESTAMP(hoje - INTERVAL 29 DAY, '08:30'), 'recebimento', NULL),
    (3,26,2,1,'PAS-02',15, TIMESTAMP(hoje - INTERVAL 27 DAY, '10:30'), 'recebimento', NULL),
    (6,207,1,2,'DES-02',12, TIMESTAMP(hoje - INTERVAL 24 DAY, '09:00'), 'recebimento', hoje + INTERVAL 120 DAY),
    (11,426,2,3,'CAB-02',10, TIMESTAMP(hoje - INTERVAL 21 DAY, '08:00'), 'recebimento', NULL),
    (15,626,1,4,'PRO-02',20, TIMESTAMP(hoje - INTERVAL 18 DAY, '10:45'), 'recebimento', NULL),
    (22,1006,1,5,'ACU-02',6, TIMESTAMP(hoje - INTERVAL 15 DAY, '10:00'), 'recebimento', hoje + INTERVAL 180 DAY),
    (17,801,2,4,'FIT-02',10, TIMESTAMP(hoje - INTERVAL 12 DAY, '13:45'), 'recebimento', NULL),
    (9,401,1,3,'MOU-02',8, TIMESTAMP(hoje - INTERVAL 9 DAY, '15:00'), 'recebimento', NULL),
    (7,226,2,2,'PAN-02',12, TIMESTAMP(hoje - INTERVAL 6 DAY, '10:00'), 'recebimento', NULL),
    (23,1026,1,5,'COP-02',4, TIMESTAMP(hoje - INTERVAL 4 DAY, '09:00'), 'recebimento', NULL),
    (4,51,1,1,'GRA-02',3, TIMESTAMP(hoje - INTERVAL 2 DAY, '13:30'), 'recebimento', NULL);

  INSERT INTO requisicao (idrequisicao, idfuncionario, idalmoxarife, datahora_s, justificativa, tipo_s) VALUES
    ( 1,3,1,TIMESTAMP(hoje - INTERVAL 49 DAY,'09:10'),'Abertura do escritório','consumo'),
    ( 2,6,2,TIMESTAMP(hoje - INTERVAL 46 DAY,'15:30'),'Limpeza geral','consumo'),
    ( 3,4,1,TIMESTAMP(hoje - INTERVAL 43 DAY,'09:30'),'Equipar laboratório','consumo'),
    ( 4,5,2,TIMESTAMP(hoje - INTERVAL 41 DAY,'10:15'),'Manutenção preventiva','consumo'),
    ( 5,7,1,TIMESTAMP(hoje - INTERVAL 38 DAY,'14:20'),'Integração de turma','consumo'),
    ( 6,3,1,TIMESTAMP(hoje - INTERVAL 35 DAY,'08:15'),'Reposição da copa','consumo'),
    ( 7,6,2,TIMESTAMP(hoje - INTERVAL 31 DAY,'16:00'),'Limpeza semanal','consumo'),
    ( 8,3,1,TIMESTAMP(hoje - INTERVAL 28 DAY,'09:00'),'Impressão de apostilas','consumo'),
    ( 9,4,2,TIMESTAMP(hoje - INTERVAL 26 DAY,'13:00'),'Novas estações de trabalho','consumo'),
    (10,6,1,TIMESTAMP(hoje - INTERVAL 25 DAY,'12:15'),'Reposição de materiais','consumo'),
    (11,7,2,TIMESTAMP(hoje - INTERVAL 23 DAY,'09:15'),'Proteção da equipe','consumo'),
    (12,5,1,TIMESTAMP(hoje - INTERVAL 22 DAY,'10:10'),'Troca de iluminação','consumo'),
    (13,3,1,TIMESTAMP(hoje - INTERVAL 20 DAY,'08:00'),'Reunião de planejamento','consumo'),
    (14,4,2,TIMESTAMP(hoje - INTERVAL 19 DAY,'14:30'),'Impressoras do setor','consumo'),
    (15,5,1,TIMESTAMP(hoje - INTERVAL 17 DAY,'15:00'),'Revisão da oficina','consumo'),
    (16,6,1,TIMESTAMP(hoje - INTERVAL 16 DAY,'16:10'),'Reposição de higiene','consumo'),
    (17,7,2,TIMESTAMP(hoje - INTERVAL 14 DAY,'11:00'),'Turma de produção','consumo'),
    (18,3,1,TIMESTAMP(hoje - INTERVAL 13 DAY,'10:00'),'Arquivo e formulários','consumo'),
    (19,6,2,TIMESTAMP(hoje - INTERVAL 11 DAY,'08:30'),'Copa do setor','consumo'),
    (20,4,1,TIMESTAMP(hoje - INTERVAL 10 DAY,'13:45'),'Revisão da rede','consumo'),
    (21,5,1,TIMESTAMP(hoje - INTERVAL  8 DAY,'09:30'),'Inspeção elétrica','consumo'),
    (22,3,2,TIMESTAMP(hoje - INTERVAL  7 DAY,'14:20'),'Atendimento ao público','consumo'),
    (23,7,1,TIMESTAMP(hoje - INTERVAL  5 DAY,'10:15'),'Distribuição de EPIs','consumo'),
    (24,6,1,TIMESTAMP(hoje - INTERVAL  4 DAY,'14:00'),'Higienização das salas','consumo'),
    (25,4,2,TIMESTAMP(hoje - INTERVAL  3 DAY,'13:15'),'Última troca de toner','consumo'),
    (26,3,1,TIMESTAMP(hoje - INTERVAL  2 DAY,'15:00'),'Capacitação da equipe','consumo'),
    (27,5,2,TIMESTAMP(hoje - INTERVAL  1 DAY,'11:20'),'Reparo de luminárias','consumo');

  INSERT INTO requisicao_item (idrequisicao, iditem, idlocalizacao, quantidade_s) VALUES
    (1,1,1,10), (1,2,6,2), (1,3,26,8),
    (2,5,201,4), (2,6,207,5), (2,7,226,6),
    (3,9,401,4), (3,10,411,3), (3,11,426,4),
    (4,17,801,6), (4,18,816,4),
    (5,13,601,2), (5,14,607,6), (5,15,626,10),
    (6,21,1001,4), (6,22,1006,3), (6,23,1026,2),
    (7,8,251,3), (7,5,201,5),
    (8,1,1,12), (8,12,451,1),
    (9,9,401,5), (9,10,411,5), (9,11,426,6),
    (10,5,201,6), (10,6,207,4), (10,8,251,3),
    (11,13,601,4), (11,14,607,3), (11,15,626,12),
    (12,17,801,4), (12,18,816,9),
    (13,21,1001,5), (13,22,1006,4), (13,23,1026,3),
    (14,12,451,2), (14,1,1201,3),
    (15,19,826,3), (15,20,851,20),
    (16,5,201,5), (16,6,207,7), (16,7,226,5),
    (17,13,601,3), (17,15,626,10),
    (18,1,1,9), (18,2,6,4), (18,3,26,15),
    (19,21,1001,4), (19,22,1006,4), (19,24,1051,2),
    (20,11,426,9), (20,9,401,4),
    (21,17,801,4), (21,18,816,5),
    (22,1,1,7), (22,2,6,3),
    (23,13,601,4), (23,14,607,5), (23,15,626,14),
    (24,5,201,8), (24,8,251,5),
    (25,12,451,3), (25,10,411,2),
    (26,21,1001,5), (26,23,1026,5), (26,1,1201,6),
    (27,18,816,4), (27,19,826,2);

  -- Consolida uma vez a movimentação da carga. A partir daqui a API controla o saldo.
  UPDATE estoque e
     SET e.saldo = (SELECT SUM(t.quantidade_e) FROM entrada t
                     WHERE t.iditem = e.iditem AND t.idlocalizacao = e.idlocalizacao)
                  - COALESCE((SELECT SUM(s.quantidade_s) FROM requisicao_item s
                               WHERE s.iditem = e.iditem AND s.idlocalizacao = e.idlocalizacao), 0)
   WHERE e.iditem BETWEEN 1 AND 24;

  -- Inventário encerrado da estante 27. O capacete não teve outras movimentações.
  INSERT INTO inventario (idinventario, idlocalizacao, idfuncionario, datahora_inicio, datahora_fim, status_i)
  VALUES (1, 651, 2, TIMESTAMP(hoje - INTERVAL 3 DAY, '08:00'), TIMESTAMP(hoje - INTERVAL 3 DAY, '09:15'), 'F');
  INSERT INTO inventario_localizacao (idinventario, idlocalizacao)
  SELECT 1, idlocalizacao FROM localizacao WHERE id_estante = 27;
  INSERT INTO inventario_contagem (idinventario, idlocalizacao, iditem, saldo_sistema, saldo_total, saldo_fisico, observacao)
  VALUES (1, 651, 16, 18, 18, 17, 'Uma unidade a menos na conferência.');
  INSERT INTO divergencia (id_divergencia, iditem, idlocalizacao, saldo_fisico, saldo_sistema, descricao)
  VALUES (1, 16, 651, 17, 18, 'Uma unidade a menos na conferência.');
  INSERT INTO inventario_divergencia (idinventario, id_divergencia) VALUES (1, 1);

  INSERT INTO alerta (id, chave, tipo, gravidade, estado, detectado_em, resolvido_em,
    motivo_encerramento, titulo, descricao, id_item, id_localizacao, endereco, unidade,
    id_inventario, id_divergencia, saldo_sistema, quantidade_contada, diferenca, observacao_inventario)
  SELECT 1, 'inventario:1:1', 'divergencia_inventario', 'critico', 'resolvido',
         TIMESTAMP(hoje - INTERVAL 3 DAY, '09:00'), TIMESTAMP(hoje - INTERVAL 3 DAY, '09:15'),
         'Saldo reconciliado pelas contramedidas do inventário.', 'Falta identificada no inventário',
         'Capacete de segurança · Inventário #1', 16, 651, descricao_l, 'UN',
         1, 1, 18, 17, -1, 'Uma unidade a menos na conferência.'
    FROM localizacao WHERE idlocalizacao = 651;
  INSERT INTO contramedida (id, id_alerta, descricao, responsavel, tipo, registrada_em)
  VALUES (1, 1, 'Contagem confirmada e saldo ajustado.', 'Caio Nunes', 'saida',
          TIMESTAMP(hoje - INTERVAL 3 DAY, '09:15'));
  INSERT INTO contramedida_movimento (id_contramedida, chave_operacao, quantidade)
  VALUES (1, UUID(), 1);
  UPDATE estoque SET saldo = saldo - 1 WHERE iditem = 16 AND idlocalizacao = 651;

  -- Mesmas chaves da Central de alertas (F8). A sincronização não deve duplicá-las.
  INSERT INTO alerta (chave, tipo, gravidade, estado, detectado_em, titulo, descricao,
                      id_item, id_localizacao, endereco, unidade, saldo, minimo, maximo)
  SELECT CONCAT('min:',e.iditem,':',e.idlocalizacao), 'estoque_minimo',
         IF(e.saldo = 0,'critico','atencao'), 'aberto', NOW(),
         IF(e.saldo = 0,'Estoque zerado','Estoque abaixo do mínimo'),
         CONCAT(i.descricao_item, ': saldo ',e.saldo,' ',i.unidade,' abaixo do mínimo ',e.e_minimo,'.'),
         e.iditem, e.idlocalizacao, l.descricao_l, i.unidade, e.saldo, e.e_minimo, e.e_maximo
    FROM estoque e JOIN item i USING (iditem) JOIN localizacao l USING (idlocalizacao)
   WHERE e.saldo < e.e_minimo AND i.status_it = 'A' AND l.status_l = 'A';

  IF (SELECT COUNT(*) FROM item) <> 25
    OR (SELECT COUNT(*) FROM entrada) <> 36
    OR (SELECT COUNT(*) FROM requisicao) <> 27
    OR (SELECT COUNT(*) FROM localizacao) <> 1600
    OR NOT EXISTS (
      SELECT 1 FROM planta_config WHERE id = 1
        AND JSON_TYPE(JSON_EXTRACT(dados, '$.groups[0].slots')) = 'ARRAY'
        AND JSON_LENGTH(dados, '$.groups[0].slots') = 64
        AND JSON_TYPE(JSON_EXTRACT(dados, '$.groups[0].slots[0].blocked')) = 'BOOLEAN'
        AND JSON_TYPE(JSON_EXTRACT(dados, '$.groups[0].slots[0].idlocalizacao')) = 'INTEGER'
        AND JSON_TYPE(JSON_EXTRACT(dados, '$.groups[0].slots[0].r')) = 'INTEGER'
        AND JSON_TYPE(JSON_EXTRACT(dados, '$.groups[0].slots[0].c')) = 'INTEGER'
    )
    OR EXISTS (SELECT 1 FROM estoque WHERE e_maximo > 0 AND saldo > e_maximo)
    OR EXISTS (SELECT 1 FROM inventario WHERE datahora_fim IS NULL)
  THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Dados inconsistentes. Carga cancelada.';
  END IF;

  COMMIT;
  SELECT 'Carga concluída' AS resultado, (SELECT COUNT(*) FROM item) AS materiais,
         (SELECT COUNT(*) FROM localizacao) AS posicoes, (SELECT COUNT(*) FROM entrada) AS entradas,
         (SELECT COUNT(*) FROM requisicao) AS requisicoes,
         (SELECT COUNT(*) FROM alerta WHERE estado = 'aberto') AS alertas_abertos;
END$$
DELIMITER ;

CALL sp_carga_teste_almoxarifado_01();
DROP PROCEDURE sp_carga_teste_almoxarifado_01;
