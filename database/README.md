# Banco do Almoxarifado

## Instalar em um computador novo

Use **MySQL Server 8.0.16 ou superior** ou **MariaDB** com uma conta que possa criar o banco, as tabelas e os procedimentos e executar e remover o procedimento de carga. Os dois passos foram testados em **MySQL 8.4.13, MariaDB 10.4.32 e MariaDB 10.11.18**. Para identificar o servidor da sua conexão, execute `SELECT VERSION();`.

A carga inclui dados fictícios. Para transferir registros de outra máquina, faça uma exportação da base de origem.

No MySQL Workbench, abra a conexão do servidor local e use **File → Open SQL Script**. Execute cada arquivo inteiro com **Ctrl+Shift+Enter**, sem selecionar trechos. Aguarde o primeiro terminar sem erros antes de abrir o segundo. Os dois já selecionam `bd_almoxarifado`.

| Ordem | Arquivo | Resultado esperado |
| --- | --- | --- |
| 1 | [00_bd_almoxarifado_completo.sql](00_bd_almoxarifado_completo.sql) | Cria o banco, 21 tabelas, índices, chaves, consulta de localização e 5 unidades de medida. |
| 2 | [01_insert_teste.sql](01_insert_teste.sql) | Carrega a planta, os cadastros, o histórico e os saldos. A última consulta mostra “Carga concluída”. |

**Se o passo 1 terminou e o passo 2 falhou com o erro 1064 perto de `JSON)` no MariaDB**, atualize o repositório, feche a aba antiga e abra a versão atual de `01_insert_teste.sql`. Execute somente esse arquivo inteiro. O erro ocorreu na criação do procedimento, antes dos inserts. Não apague o banco nem repita o passo 1.

Atualize **Schemas** no Workbench. Para uma base vazia, execute somente o passo 1 e gere o layout pelo sistema. **Não execute as migrações em uma instalação nova.** Em uma base já utilizada, siga a seção de atualização abaixo.

Se preferir o terminal, abra-o na raiz do projeto e entre com `mysql -u SEU_USUARIO -p` ou `mariadb -u SEU_USUARIO -p`. No prompt do banco, execute um comando por vez.

```sql
SOURCE database/00_bd_almoxarifado_completo.sql
SOURCE database/01_insert_teste.sql
```

## O que conferir depois da carga

- O Painel F1 abre com **64 estantes** em uma planta 8 × 8. Cada estante tem 5 andares e 5 posições por andar, totalizando **1.600 posições**.
- São 6 categorias, 6 setores, 8 funcionários, 5 fornecedores com endereço e 25 materiais. Há 36 entradas, 27 requisições e um inventário encerrado com uma divergência já corrigida.
- A Central F8 começa com **8 alertas abertos**. Os movimentos usam datas relativas ao dia da importação para preencher o comparativo dos últimos 30 dias em F9. Três lotes vencem nos próximos 30 dias.
- Para conferir o saldo inicial do papel A4, execute `CALL bd_almoxarifado.sp_localizar_item(1);`. São 7 unidades na estante 1 e 21 na estante 49.
- Para testar uma entrada, use o material **Bloco de anotações** (ID 25), a estante 1, andar 1, posição 2. Registre 10 UN, mínimo 2 e máximo 20. Ao retirar 3 UN em Saídas, o saldo deve ficar em 7 UN.

O passo 2 grava os dados em uma transação. Se já houver cadastros, planta ou movimentos, ele exibe “Carga ignorada” e preserva os registros. Os funcionários são exemplos para os formulários e não fornecem logins. O script não cria contas no servidor de banco de dados.

## Conectar o sistema

Na máquina nova, confira o servidor, a porta, o usuário e a senha da conexão que funcionou no Workbench. Configure `ConnectionStrings__connection` na sessão em que iniciar a API. Troque os valores de exemplo e ajuste a porta se usar outra instância, como a 3307. Não grave a senha no Git.

No PowerShell, a partir da raiz do repositório, com o SDK .NET 8 instalado, execute os comandos abaixo.

```powershell
$env:ConnectionStrings__connection = 'Server=127.0.0.1;Port=3306;Database=bd_almoxarifado;User=SEU_USUARIO;Password=SUA_SENHA'
dotnet run --project "Api Almoxarifado/Api Almoxarifado.csproj" --launch-profile http
```

Abra [o diagnóstico da API](http://localhost:5253/api/diagnostico/esquema) e confira se `verificacaoBasicaOk` está como `true`. Em outro terminal, com Node.js 24 instalado, execute na raiz do projeto os comandos abaixo.

```powershell
Set-Location frontend
npm ci
npm start
```

Acesse [http://localhost:4200](http://localhost:4200) e confira **Banco real** no rodapé. O modo demonstração usa o armazenamento do navegador e não exibe os dados do servidor.

## Atualização de banco existente

Os scripts históricos de 01 a 08 estão em [migracoes/](migracoes/). Os números desta seção se referem apenas aos arquivos dessa subpasta. O arquivo `01_insert_teste.sql` da pasta principal é exclusivo de uma base de teste nova.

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
