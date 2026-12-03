# Banco de dados do almoxarifado (MySQL)

## Instalação nova
- Use MySQL **8.0.16 ou superior**. Abra e execute **00_bd_almoxarifado_completo.sql** inteiro no MySQL Workbench, em um servidor sem o banco do projeto. Pelo terminal: `mysql -u SEU_USUARIO -p < database/00_bd_almoxarifado_completo.sql`.
- O arquivo contém todas as tabelas do MWB v2, as extensões usadas pela API, índices, chaves, a chave única das coordenadas e a consulta `CALL sp_localizar_item(ID_DO_ITEM);`. Não há dados fictícios nem usuários iniciais.
- Não execute os scripts 01 a 06 sobre essa instalação nova. Não use `--force`, nem rode o arquivo 00 sobre um banco em uso.
- Configure `ConnectionStrings:connection` para seu MySQL (de preferência em segredo de usuário ou na variável `ConnectionStrings__connection`), e reinicie backend e frontend. Em desenvolvimento, consulte `/api/diagnostico/esquema`.
- Cadastre categoria, item, fornecedor, setor e funcionário conforme necessário para movimentar. Para criar as localizações, abra **Painel → Gerar Layout**, defina linhas, colunas, andares por estante e posições por andar, e salve. Por exemplo, 8×8 com 6 andares e 5 posições por andar produz **1.920 IDs** antes de registrar a primeira entrada, se não houver corredores.

## Atualização de banco existente
1. Faça backup e pare o backend. Termine ou cancele inventários abertos antes de migrar.
2. Confira se as alterações de **01**, **02**, **03** e **04** já existem. Execute somente o que estiver faltando; não repita esses scripts cegamente em caso de migração parcial. A **05** também cria `planta_config` se faltar.
3. Se o banco ainda não recebeu a **05_localizacoes_numericas.sql**, aplique-a antes da 06. Ela traduz os códigos antigos de planta com @ para os números já esperados pelo editor. Se a tabela já tem grupo_numero, id_estante, andar_numero e posicao_numero, siga para a 06.
4. Execute **06_localizacoes_sem_duplicatas.sql**. Ela mantém idlocalizacao, estoque e histórico; usa sala, andar e posicao como campos oficiais e substitui o índice antes de descartar as três colunas redundantes. Não use --force. Reinicie com a API e o front-end atualizados. O mapa já gerado não precisa ser recriado; se for um mapa ainda sem todas as posições materializadas, abra **Gerar Layout** e salve uma vez.
5. Confira um item de teste com uma entrada e uma saída na mesma posição. Para teste HTTP automatizado (somente em base descartável), veja `testar_fluxo_localizacoes.py`.

## Identidade e saldo
- `idlocalizacao` identifica **uma combinação**: `sala` (grupo), `id_estante`, `andar` e `posicao`. Os endereços da planta gravam apenas dígitos nesses três campos; o tipo CHAR existente preserva códigos manuais legados (sem id_estante). A estante tem seu identificador próprio e não é a chave usada pela movimentação. Novos grupos recebem números em sequência, começando de 1, sem reutilizar números removidos.
- A chave única impede duplicar coordenadas. Alterações de dimensões não renumeram endereços criados; posições vazias inativadas podem recuperar o mesmo ID ao reabrir.
- Não há triggers de saldo no MWB v2. A API já grava a entrada/saída e o saldo em uma transação; adicionar triggers de movimentação duplicaria a operação. Nenhum trigger desse tipo foi criado no SQL completo.
- O sistema local ainda não tem autenticação integrada. Não exponha a API na internet.
