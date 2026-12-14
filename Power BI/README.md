# Relatórios do almoxarifado (F9)

O painel funciona dentro do Angular, com a API .NET e a base MySQL do sistema. O [arquivo PBIX](pbi_almoxarifado.pbix) continua aqui como referência. A tela não usa o arquivo, um link de incorporação ou uma conta Microsoft.

## Como usar

Atualize o front-end e a API juntos e reinicie ambos. Não há dependências novas nem migração SQL. A rota `/relatorios` abre pelo menu de Controle ou pela tecla F9. No modo demonstração, a fonte é a base local do navegador.

- Selecione 7, 30, 90 ou 365 dias ou informe um período de até 366 dias, incluindo as datas inicial e final. A comparação é com o intervalo de mesma duração imediatamente anterior.
- Use a busca por nome ou código em conjunto com categoria e unidade. Clique na data de um gráfico para ampliar o período, numa categoria para filtrar o painel ou num indicador para consultar os registros correspondentes.
- No ranking, selecione saídas por setor ou entradas por fornecedor e clique na barra desejada para abrir o detalhamento. Fornecedores por UF considera o cadastro geral de ativos e o primeiro endereço cadastrado.
- Selecione **Reposição** e escolha uma previsão de 7, 15 ou 30 dias. Confira os pedidos em trânsito e a distribuição entre posições antes de decidir uma compra.
- Ordene a tabela pelos títulos das colunas. **Exportar CSV** inclui todas as linhas da aba filtrada. **Imprimir** inclui o resumo e a página visível, com opção de salvar em PDF no navegador.

## Critérios dos indicadores

| Indicador | Critério |
| --- | --- |
| Estoque | Saldo atual em todas as posições, mesmo em uma análise de período passado. Com todas as unidades, conta materiais distintos com saldo positivo. Ao selecionar uma unidade, soma o saldo. |
| Movimentações | Conta registros de material ou soma quantidades se uma unidade estiver selecionada. Uma requisição com três itens conta três registros. As saídas exigem baixa comprovada e usam o setor atual do solicitante. Ajustes físicos afetam o saldo e ficam fora das séries de recebimentos e consumo. |
| Mínimo e máximo | A tabela de materiais usa os limites totais. A de posições compara cada vínculo ativo com seus limites locais, como a Central de alertas. Zero significa limite não configurado. Saldo zero com mínimo positivo entra em “Abaixo do mínimo”. |
| Cobertura | Saldo atual dividido pelas saídas médias por dia corrido no período. Sem saída, a estimativa fica em branco. A lista de cobertura curta considera materiais ativos com saldo positivo e até sete dias de cobertura. |
| Reposição | Demanda prevista pela média diária, arredondada para cima. Do maior valor entre demanda e mínimo total, limitado pelo máximo configurado, subtrai o saldo atual, sem sugerir quantidades negativas. Se a demanda superar a capacidade, indica entregas parciais. |
| Validades | Lotes com vencimento entre hoje e daqui a 30 dias, inclusive, agrupados por material, fornecedor, lote, posição e validade. As saídas não registram lote, então a lista serve para conferência física. |
| Inventários | Inclui os abertos e os iniciados no período, exceto cancelados. Com filtro de material, categoria ou unidade, mostra inventários com divergências correspondentes. A diferença é a quantidade física menos o saldo da contagem, sem presumir zero para referências ausentes. |

## Desempenho e validação

`GET /api/Relatorios?inicio=AAAA-MM-DD&fim=AAAA-MM-DD` lê uma visão consistente do banco, agrupa movimentos no MySQL e resume o período anterior por item. Não grava dados nem sincroniza alertas. Os filtros locais reaproveitam a resposta. O painel é carregado sob demanda, mostra até 45 pontos no gráfico e 15 linhas de cada vez. A atualização automática ocorre após cinco minutos com a aba visível. Ao retornar a uma aba desatualizada, o painel consulta a API novamente.

Na pasta `frontend`, execute `npm test -- --watch=false --include='**/relatorios.spec.ts'`. O teste HTTP em `database/testar_inventario_fisico.py` também valida o relatório após movimentações e acertos em uma base descartável.
