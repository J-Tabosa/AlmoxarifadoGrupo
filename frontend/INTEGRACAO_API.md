# Integração com bd_almoxarifado_v2.mwb

## Banco como referência
Modelo fornecido em 01/12/2026: 14 tabelas; localização com sala, andar e posicao CHAR(4), descricao_l VARCHAR(45); estoque PK (iditem,idlocalizacao); entrada exige item, funcionário, fornecedor, lote, tipo, quantidade e data. Requisição PK (idrequisicao,idfuncionario); funcionário PK (idfuncionario,idsetor). Inventário contém uma localização e um funcionário e uma relação N:N inventario_divergencia.

O front-end real usa as localizações originais, não reutiliza IDs do protótipo. Mantém o modo demonstração separado no rodapé. Nenhuma migração ou importação de dados locais é automática.

## Migrações necessárias
Faça backup, confirme que a estrutura MySQL instalada corresponde ao MWB v2 e execute, uma única vez, os scripts em `database/` na ordem 01, 02, 03. Os ALTER não são idempotentes; se parte já foi aplicada, confira INFORMATION_SCHEMA antes de executar os demais. O arquivo MWB original não foi modificado.

- 01: entrada.idlocalizacao (destino), requisicao_item.idlocalizacao (origem), requisicao.idalmoxarife (quem registrou), divergencia.saldo_sistema (saldo congelado necessário ao histórico). Todos opcionais para registros antigos, obrigatórios em novos lançamentos correspondentes. Não inventa dados antigos.
- 02: alerta e contramedida, pois não existem tabelas que armazenem o ciclo de alerta, suas ações, datas e encerramento.
- 03: funcionario.senha VARCHAR(255), pois VARCHAR(20) não comporta hash seguro. Redefinir senhas antigas; autenticação/autorização ainda não foi implementada.

O MWB não contém triggers de saldo. Antes de ativar, execute SHOW TRIGGERS FROM bd_almoxarifado. Se o banco instalado tiver triggers de entrada ou saída, NÃO execute o novo fluxo até alinhar com o responsável pelo banco: a API já movimenta o saldo em transação. A API também bloqueia preventivamente movimentações ao detectar triggers nessas tabelas, desde que a conta tenha visibilidade no information_schema. Não execute DROP nem limpe a base. A FK de idalmoxarife não foi criada para evitar FK a prefixo não único de chave composta; a API valida o ID único e impede exclusões vinculadas.

## Executar
1. Configure ConnectionStrings:connection no appsettings local ou variável de ambiente ConnectionStrings__connection. Não há senha MySQL fixa no contexto.
2. Na pasta Api Almoxarifado, execute `dotnet run --launch-profile http` (5253).
3. Na pasta frontend, execute `ng serve -o`. Proxy /api/** encaminha para 5253.
4. No modo conectado, cadastre setor, funcionário e localização nas Configurações; categoria/item em Item; fornecedor/endereço em Fornecedor.
5. Faça uma entrada com lote, tipo e endereço real, confirme o saldo; faça saída e consulte Histórico. Edite ou exclua apenas requisições novas com origem conhecida.
6. Inicie inventário por localização, salve ocorrências e conclua. O saldo não é ajustado pela contagem; as divergências aparecem na central de Alertas. Registre contramedida e confira relatório.

## Decisões e limitações
- Painel por sala, andar e posição; a geometria do editor 8×8, corredores, estantes e grupos independentes, preferências de aparência e seleção de múltiplos contadores não cabem no esquema v2 sem novos dados. O editor original permanece no modo demonstração. Não há conversão automática da planta.
- Inventário real: uma localização e responsável por registro. O bloqueio global de movimentações dura até conclusão/cancelamento. Contagens divergentes salvas ficam persistidas; contagens iguais devem ser confirmadas novamente ao reabrir. O modelo divergencia exige vínculo existente com estoque; não registra material desconhecido ou posição sem material cadastrado, sem inventar IDs.
- Fornecedor usa nome_fo; não há coluna razão social. Endereço principal é o primeiro por ID; outros endereços existentes não são apagados.
- As APIs antigas de escrita direta em entrada, requisicao, requisicao_item, estoque e divergencia retornam conflito: devem usar Movimentacoes ou Inventario para evitar perda de rastreabilidade e baixa duplicada. Consultas antigas continuam disponíveis.
- Identificadores auto incrementados são gerados pelo MySQL. A API trata idrequisicao como identificador gerado único (a relação requisicao_item do MWB usa somente esse ID); registros legados com IDs manualmente repetidos precisam de revisão antes de uso.
- Requisições anteriores sem origem são somente leitura; não afirmar que não deram baixa.
- Não há sistema de autenticação/autorização nem importação de LocalStorage; uso em ambiente de desenvolvimento, não expor a API publicamente.
- Compilação .NET/Angular e validação contra MySQL real precisam ser executadas no ambiente da equipe.

## Diagnóstico de HTTP 500

Com o back-end atualizado e em execução no perfil http (desenvolvimento), abra http://localhost:5253/api/diagnostico/esquema. A consulta é somente leitura: informa o banco conectado, tabelas e colunas ausentes e comprimento da senha. Não altera a base nem valida todas as restrições. `localizacao.descricao_l` faz parte do MWB v2, enquanto `divergencia.saldo_sistema` exige o script 01. Se faltarem colunas originais do MWB, confirme primeiro se o MySQL está usando o esquema v2 correto. Se faltar apenas parte de uma migração, não reaplique o script inteiro sem conferir as colunas e as FKs já existentes. Consulte o terminal do .NET para o erro completo. O painel encerra o carregamento em caso de falha ou timeout; não substitui o resultado por dados locais.
