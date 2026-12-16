# Banco do Almoxarifado

## Instalar em um computador novo

Use **MySQL Server 8.0.16 ou superior** ou **MariaDB** com uma conta que possa criar o banco, as tabelas e os procedimentos e executar e remover o procedimento de carga. Os dois passos foram testados em **MySQL 8.4.13, MariaDB 10.4.32 e MariaDB 10.11.18**. Para identificar o servidor da sua conexão, execute `SELECT VERSION();`.

A carga inclui dados fictícios. Para transferir registros de outra máquina, faça uma exportação da base de origem.

No MySQL Workbench, abra a conexão do servidor local e use **File → Open SQL Script**. Execute cada arquivo inteiro com **Ctrl+Shift+Enter**, sem selecionar trechos. Aguarde o primeiro terminar sem erros antes de abrir o segundo. Os dois já selecionam `bd_almoxarifado`.

| Ordem | Arquivo | Resultado esperado |
| --- | --- | --- |
| 1 | [00_bd_almoxarifado_completo.sql](00_bd_almoxarifado_completo.sql) | Cria o banco, 22 tabelas, índices, chaves, consulta de localização e 5 unidades de medida. |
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

### Primeiro administrador

Se o banco veio da versão anterior, execute [09_acesso_funcionarios.sql](migracoes/09_acesso_funcionarios.sql) com a API parada. Essa migração adiciona a tabela de contas e preserva os cadastros e o estoque. O script 00 atualizado já inclui essa tabela.

Crie o primeiro administrador depois de preparar o banco e carregar os dados de demonstração, caso queira usá-los. No PowerShell, na raiz do repositório, configure a conexão e execute:

```powershell
$env:ConnectionStrings__connection = 'Server=127.0.0.1;Port=3306;Database=bd_almoxarifado;User=SEU_USUARIO;Password=SUA_SENHA'
$env:ALMOX_ADMIN_USUARIO = Read-Host 'Usuário do administrador'
$senhaAdmin = Read-Host 'Senha do administrador (12 a 128 caracteres)' -AsSecureString
$env:ALMOX_ADMIN_SENHA = [System.Net.NetworkCredential]::new('', $senhaAdmin).Password
try {
    dotnet run --project 'Api Almoxarifado/Api Almoxarifado.csproj' --launch-profile http -- --criar-admin
} finally {
    Remove-Item Env:\ALMOX_ADMIN_SENHA, Env:\ALMOX_ADMIN_USUARIO
    $senhaAdmin.Dispose()
}
```

O comando usa a conexão configurada e só cria a conta se ainda não houver administrador ativo. A senha entra por leitura mascarada e é gravada como hash. Você pode definir `ALMOX_ADMIN_NOME` para usar seu nome no cadastro.

### Iniciar e entrar

Na mesma sessão da API, com `ConnectionStrings__connection` configurada, rode:

```powershell
dotnet run --project 'Api Almoxarifado/Api Almoxarifado.csproj' --launch-profile http
```

Em outro terminal, na raiz do projeto e com Node.js 24.15 ou superior da série 24:

```powershell
Set-Location frontend
npm ci
npm start
```

Acesse [http://localhost:4200](http://localhost:4200) e entre com o usuário e a senha que você definiu. Em **Configurações → Segurança → Gerenciar acessos**, edite um funcionário ativo para atribuir usuário, perfil e senha ou clique em **Novo funcionário**. Funcionários sem usuário continuam aparecendo nos seletores operacionais.

| Perfil | Acesso |
| --- | --- |
| Consulta | Consulta mapa, itens, fornecedores, histórico, inventários, alertas gravados e relatórios. |
| Operador | Também cadastra e edita itens e fornecedores, registra entradas e saídas, opera inventários e trata alertas. |
| Administrador | Também gerencia contas de Operador e Consulta, catálogos, layout, exclusões e correções de lançamentos no Histórico. |
| Master | Tem as permissões do Administrador e também pode criar contas de Administrador, redefinir suas senhas e alterar ou revogar seus perfis. |

Use o front e a API com o mesmo host, passando pelo proxy configurado no Angular. O modo demonstração continua separado, com dados do navegador. Em desenvolvimento o [diagnóstico da API](http://localhost:5253/api/diagnostico/esquema) requer a sessão de administrador. Para testar escritas no Swagger, use o mesmo host da sessão do sistema e consulte `GET /api/Auth/sessao` antes dos demais comandos. Em produção use HTTPS.

### Acesso Master (PQSUP)

Para uma base que já tinha login, pare a API e execute [10_acesso_master.sql](migracoes/10_acesso_master.sql) uma vez. O script 00 atualizado já inclui essa estrutura. As contas existentes continuam cadastradas.

No computador que executa a API, abra o PowerShell com a conexão do banco configurada e execute na raiz do projeto:

```powershell
dotnet run --project 'Api Almoxarifado/Api Almoxarifado.csproj' --launch-profile http -- --ativar-master
```

O comando cria a conta **PQSUP** na primeira execução e mostra um código aleatório de 6 letras ou números. Digite o código no campo de senha da tela de login. Ele vale por 10 minutos, funciona uma vez e permite até 5 tentativas. A sessão Master dura 30 minutos. Gere o código com a API já acessível ou inicie a API logo depois para aproveitar a validade.

Cada execução gera um acesso novo, invalidando o código e a sessão Master anteriores. O banco guarda apenas o hash do código. A emissão é feita no terminal da API usando a conexão configurada. Para criar ou redefinir um Administrador, entre como PQSUP e use **Configurações → Segurança → Gerenciar acessos**.

## Atualização de banco existente

Os scripts de 01 a 10 estão em [migracoes/](migracoes/). Os números desta seção se referem apenas aos arquivos dessa subpasta. O arquivo `01_insert_teste.sql` da pasta principal é exclusivo de uma base de teste nova.

1. Faça backup e pare o backend. Se ainda precisar aplicar a 05 ou a 06, encerre os inventários abertos na versão antiga; a 07, sozinha, preserva uma contagem antiga em andamento.
2. Confira se as alterações de **01**, **02**, **03** e **04** já existem. Execute somente o que estiver faltando; não repita esses scripts cegamente em caso de migração parcial. A **05** também cria `planta_config` se faltar.
3. Se o banco ainda não recebeu a **05_localizacoes_numericas.sql**, aplique-a antes da 06. Ela traduz os códigos antigos de planta com @ para os números já esperados pelo editor. Se a tabela já tem grupo_numero, id_estante, andar_numero e posicao_numero, siga para a 06.
4. Execute **06_localizacoes_sem_duplicatas.sql**. Ela mantém idlocalizacao, estoque e histórico; usa sala, andar e posicao como campos oficiais e substitui o índice antes de descartar as três colunas redundantes. Não use --force. O mapa já gerado não precisa ser recriado; se for um mapa ainda sem todas as posições materializadas, abra **Gerar Layout** e salve uma vez.
5. Execute **07_inventario_fisico.sql**. Se seu banco já está na 06, não a repita. A 07 mantém IDs, estoque, dados de contagens e registros de contramedidas; não converte prazos/situações antigos em movimentos nem gera ajustes retroativos. Esses dois campos deixam de existir (faça backup antes). Contramedidas legadas aparecem sem tipo confirmado. Depois suba a API e o front da mesma versão.
6. Aplique `08_catalogo_unidades.sql` uma única vez (após backup e com a API parada). Ela cria o catálogo e preserva as siglas existentes; se a base legada usar collation diferente, confira a compatibilidade da FK antes do ALTER. Em instalação nova, o catálogo já existe no script 00. As cinco unidades iniciais são dados de referência, não materiais fictícios.
7. Aplique [09_acesso_funcionarios.sql](migracoes/09_acesso_funcionarios.sql) e configure o primeiro administrador conforme a seção acima.
8. Aplique [10_acesso_master.sql](migracoes/10_acesso_master.sql) para habilitar a estrutura do perfil Master.
9. Confira um item de teste com uma entrada e uma saída na mesma posição. Para teste HTTP automatizado (somente em base descartável), veja `testar_fluxo_localizacoes.py`.

## Identidade e saldo
- `idlocalizacao` identifica **uma combinação**: `sala` (grupo), `id_estante`, `andar` e `posicao`. Os endereços da planta gravam apenas dígitos nesses três campos; o tipo CHAR existente preserva códigos manuais legados (sem id_estante). A estante tem seu identificador próprio e não é a chave usada pela movimentação. Novos grupos recebem números em sequência, começando de 1, sem reutilizar números removidos.
- A chave única impede duplicar coordenadas. Alterações de dimensões não renumeram endereços criados; posições vazias inativadas podem recuperar o mesmo ID ao reabrir.
- Não há triggers de saldo no MWB v2. A API já grava a entrada/saída e o saldo em uma transação; adicionar triggers de movimentação duplicaria a operação. Nenhum trigger desse tipo foi criado no SQL completo.
- As contas de acesso ficam vinculadas aos funcionários. O cadastro do responsável por uma operação continua sendo registrado nas tabelas de movimentação e inventário.

## Inventário físico
- Selecione uma ou mais estantes no mapa e confirme o responsável. Cada posição física ativa do escopo fica bloqueada; o restante do depósito pode continuar movimentando.
- A contagem guarda o saldo de referência da posição e o saldo total do material no início, inclusive para uma estante sem estoque (sem linhas a contar). Uma contagem aberta legada continua com a posição original, sem ampliar o alcance para toda a estante.
- A conclusão da contagem gera alertas para diferenças. Havendo diferenças, o inventário fica **aguardando contramedidas**, com as posições bloqueadas. A liberação só ocorre após tratar todas as diferenças; a correção é registrada como entrada ou saída de ajuste no Histórico, sem lançar um fornecedor fictício.
- Os campos **Estoque total mínimo/máximo** do cadastro F2 são distintos dos limites da posição. Zero representa limite não configurado. No Painel, amarelo de auditoria tem prioridade; vermelho é mínimo total e laranja é mínimo da posição.
