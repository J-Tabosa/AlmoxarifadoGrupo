# Integração com bd_almoxarifado_v2.mwb

## Banco como referência
Modelo fornecido em 01/12/2026: 14 tabelas; localização com sala, andar e posicao CHAR(4), descricao_l VARCHAR(45); estoque PK (iditem,idlocalizacao); entrada exige item, funcionário, fornecedor, lote, tipo, quantidade e data. Requisição PK (idrequisicao,idfuncionario); funcionário PK (idfuncionario,idsetor). Inventário contém uma localização e um funcionário e uma relação N:N inventario_divergencia.

O front-end real usa as localizações originais, não reutiliza IDs do protótipo. Mantém o modo demonstração separado no rodapé. Nenhuma migração ou importação de dados locais é automática.

## Instalação do banco

Para um computador novo, siga o [guia do banco](../database/README.md). Execute `database/00_bd_almoxarifado_completo.sql` e, para carregar exemplos, `database/01_insert_teste.sql`. Os arquivos em [database/migracoes/](../database/migracoes/) são exclusivos de bases antigas. Confira as alterações já aplicadas antes de atualizar.

O MWB não contém triggers de saldo. Antes de ativar, execute SHOW TRIGGERS FROM bd_almoxarifado. Se o banco instalado tiver triggers de entrada ou saída, NÃO execute o novo fluxo até alinhar com o responsável pelo banco: a API já movimenta o saldo em transação. A API também bloqueia preventivamente movimentações ao detectar triggers nessas tabelas, desde que a conta tenha visibilidade no information_schema. Não execute DROP nem limpe a base. A FK de idalmoxarife não foi criada para evitar FK a prefixo não único de chave composta; a API valida o ID único e impede exclusões vinculadas.

## Executar
1. Configure ConnectionStrings:connection no appsettings local ou variável de ambiente ConnectionStrings__connection. Não há senha MySQL fixa no contexto.
2. Configure o primeiro administrador conforme o [guia do banco](../database/README.md#primeiro-administrador). Na pasta Api Almoxarifado, execute `dotnet run --launch-profile http` (5253).
3. Na pasta frontend, execute `npm ci` e `npm start`. O proxy `/api/**` encaminha para 5253.
4. No modo conectado, confira o Painel. Se escolheu o banco vazio, gere a planta, prepare os cadastros e registre um fornecedor e um item antes da primeira entrada.
5. Faça uma entrada com lote, tipo e endereço real, confirme o saldo; faça saída e consulte Histórico. Edite ou exclua apenas requisições novas com origem conhecida.
6. Inicie inventário por localização, salve ocorrências e conclua. O saldo não é ajustado pela contagem; as divergências aparecem na central de Alertas. Registre contramedida e confira relatório.

## Relatórios (F9)

- Clique no gráfico de entradas e saídas para ver os lançamentos do ponto selecionado. Em períodos longos, cada ponto representa um intervalo e permite escolher um dia dentro dele. A consulta `GET /api/Relatorios/Movimentos` traz horário, material, quantidade e referência dos lançamentos.
- Clique em uma cor da situação das posições ou na legenda para filtrar a lista. A opção **Consumo por setor** começa agrupada por setor e permite escolher um setor específico.
- Selecione **Top 5**, **Top 10** ou **Top 100**, o critério e o período. **Excel do Top** exporta as linhas completas do ranking, com tabelas filtráveis, gráficos e os lançamentos do período para os grupos selecionados. Para comparar quantidades, aplique antes o filtro de unidade. Com todas as unidades, os rankings de movimentação usam o número de registros.
- **Exportar Excel** usa a aba aberta na tabela de detalhes. O botão **CSV** entrega os dados brutos da mesma seleção. A atualização dos relatórios requer frontend e API da mesma versão.

## Decisões e limitações
- A geometria do mapa vem de `planta_config`. Cada posição física ativa tem um registro em `localizacao` e os saldos vêm do banco.
- O inventário bloqueia as estantes selecionadas durante a contagem e o tratamento das divergências. Outras estantes continuam disponíveis.
- Fornecedor usa nome_fo; não há coluna razão social. Endereço principal é o primeiro por ID; outros endereços existentes não são apagados.
- As APIs antigas de escrita direta em entrada, requisicao, requisicao_item, estoque e divergencia retornam conflito: devem usar Movimentacoes ou Inventario para evitar perda de rastreabilidade e baixa duplicada. Consultas antigas continuam disponíveis.
- Identificadores auto incrementados são gerados pelo MySQL. A API trata idrequisicao como identificador gerado único (a relação requisicao_item do MWB usa somente esse ID); registros legados com IDs manualmente repetidos precisam de revisão antes de uso.
- Requisições anteriores sem origem são somente leitura; não afirmar que não deram baixa.
- O banco real exige login. O cookie de sessão tem duração de oito horas e as alterações na conta invalidam a sessão anterior. A demonstração usa dados locais separados.
- Compilação .NET/Angular e validação contra MySQL real precisam ser executadas no ambiente da equipe.

## Diagnóstico de HTTP 500

Com o back-end atualizado e em execução no perfil http (desenvolvimento), abra http://localhost:5253/api/diagnostico/esquema. A consulta é somente leitura: informa o banco conectado, tabelas e colunas ausentes e comprimento da senha. Não altera a base nem valida todas as restrições. `localizacao.descricao_l` faz parte do MWB v2, enquanto `divergencia.saldo_sistema` exige o script 01. Se faltarem colunas originais do MWB, confirme primeiro se o MySQL está usando o esquema v2 correto. Se faltar apenas parte de uma migração, não reaplique o script inteiro sem conferir as colunas e as FKs já existentes. Consulte o terminal do .NET para o erro completo. O painel encerra o carregamento em caso de falha ou timeout; não substitui o resultado por dados locais.

## Planta visual

A carga de teste inclui o mapa e os endereços. Na instalação vazia, gere o layout em Configurações. O grupo usa `sala`, a estante usa `id_estante` e os endereços usam `andar` e `posicao` com valores numéricos. Cada posição tem seu próprio `idlocalizacao`. A API valida a revisão da planta e os vínculos de estoque e histórico antes de salvar alterações.

## Catálogo e atalhos do Painel
O GET /api/Item retorna os dados do catálogo e os vínculos de estoque com seus endereços em um DTO de leitura, sem uma segunda consulta de localizações. Atualize e reinicie ambos os projetos juntos. Materiais cadastrados sem estoque aparecem em Item e no seletor da Entrada, mas não são associados a uma estante fictícia. Nova entrada (barra superior), Adicionar entrada (estante selecionada/prateleira) e Realizar entrada (ficha do material) levam o contexto ao formulário. O catálogo pode ser consultado mesmo quando a geração da planta está pendente. A gravação exige um destino válido e todos os dados obrigatórios do banco.
