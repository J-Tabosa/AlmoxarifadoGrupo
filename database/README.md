# Banco de dados do almoxarifado (MySQL)

## Instalação nova
- Use MySQL **8.0.16 ou superior**. Abra e execute **00_bd_almoxarifado_completo.sql** inteiro no MySQL Workbench, em um servidor sem o banco do projeto. Pelo terminal: `mysql -u SEU_USUARIO -p < database/00_bd_almoxarifado_completo.sql`.
- O arquivo contém todas as tabelas do MWB v2, as extensões usadas pela API, índices, chaves, a chave única das coordenadas e a consulta `CALL sp_localizar_item(ID_DO_ITEM);`. Não há dados fictícios nem usuários iniciais.
- Não execute os scripts 01 a 08 sobre essa instalação nova. Não use `--force`, nem rode o arquivo 00 sobre um banco em uso.
- Configure `ConnectionStrings:connection` para seu MySQL (de preferência em segredo de usuário ou na variável `ConnectionStrings__connection`), e reinicie backend e frontend. Em desenvolvimento, consulte `/api/diagnostico/esquema`.
- Cadastre categoria, item, fornecedor, setor e funcionário conforme necessário para movimentar. Para criar as localizações, abra **Painel → Gerar Layout**, defina linhas, colunas, andares por estante e posições por andar, e salve. Por exemplo, 8×8 com 6 andares e 5 posições por andar produz **1.920 IDs** antes de registrar a primeira entrada, se não houver corredores.

## Atualização de banco existente
1. Faça backup e pare o backend. Se ainda precisar aplicar a 05 ou a 06, encerre os inventários abertos na versão antiga; a 07, sozinha, preserva uma contagem antiga em andamento.
2. Confira se as alterações de **01**, **02**, **03** e **04** já existem. Execute somente o que estiver faltando; não repita esses scripts cegamente em caso de migração parcial. A **05** também cria `planta_config` se faltar.
3. Se o banco ainda não recebeu a **05_localizacoes_numericas.sql**, aplique-a antes da 06. Ela traduz os códigos antigos de planta com @ para os números já esperados pelo editor. Se a tabela já tem grupo_numero, id_estante, andar_numero e posicao_numero, siga para a 06.
4. Execute **06_localizacoes_sem_duplicatas.sql**. Ela mantém idlocalizacao, estoque e histórico; usa sala, andar e posicao como campos oficiais e substitui o índice antes de descartar as três colunas redundantes. Não use --force. O mapa já gerado não precisa ser recriado; se for um mapa ainda sem todas as posições materializadas, abra **Gerar Layout** e salve uma vez.
5. Execute **07_inventario_fisico.sql**. Se seu banco já está na 06, não a repita. A 07 mantém IDs, estoque, dados de contagens e registros de contramedidas; não converte prazos/situações antigos em movimentos nem gera ajustes retroativos. Esses dois campos deixam de existir (faça backup antes). Contramedidas legadas aparecem sem tipo confirmado. Depois suba a API e o front da mesma versão.
6. Aplique `08_catalogo_unidades.sql` uma única vez (após backup e com a API parada). Ela cria o catálogo e preserva as siglas existentes; se a base legada usar collation diferente, confira a compatibilidade da FK antes do ALTER. Em instalação nova, o catálogo já existe no script 00. As cinco unidades iniciais são dados de referência, não materiais fictícios.
7. Confira um item de teste com uma entrada e uma saída na mesma posição. Para teste HTTP automatizado (somente em base descartável), veja `testar_fluxo_localizacoes.py`.

## Identidade e saldo
- `idlocalizacao` identifica **uma combinação**: `sala` (grupo), `id_estante`, `andar` e `posicao`. Os endereços da planta gravam apenas dígitos nesses três campos; o tipo CHAR existente preserva códigos manuais legados (sem id_estante). A estante tem seu identificador próprio e não é a chave usada pela movimentação. Novos grupos recebem números em sequência, começando de 1, sem reutilizar números removidos.
- A chave única impede duplicar coordenadas. Alterações de dimensões não renumeram endereços criados; posições vazias inativadas podem recuperar o mesmo ID ao reabrir.
- Não há triggers de saldo no MWB v2. A API já grava a entrada/saída e o saldo em uma transação; adicionar triggers de movimentação duplicaria a operação. Nenhum trigger desse tipo foi criado no SQL completo.
- O sistema local ainda não tem autenticação integrada. Não exponha a API na internet.

## Inventário físico
- Selecione uma ou mais estantes no mapa e confirme o responsável. Cada posição física ativa do escopo fica bloqueada; o restante do depósito pode continuar movimentando.
- A contagem guarda o saldo de referência da posição e o saldo total do material no início, inclusive para uma estante sem estoque (sem linhas a contar). Uma contagem aberta legada continua com a posição original, sem ampliar o alcance para toda a estante.
- A conclusão da contagem gera alertas para diferenças. Havendo diferenças, o inventário fica **aguardando contramedidas**, com as posições bloqueadas. A liberação só ocorre após tratar todas as diferenças; a correção é registrada como entrada ou saída de ajuste no Histórico, sem lançar um fornecedor fictício.
- Os campos **Estoque total mínimo/máximo** do cadastro F2 são distintos dos limites da posição. Zero representa limite não configurado. No Painel, amarelo de auditoria tem prioridade; vermelho é mínimo total e laranja é mínimo da posição.
