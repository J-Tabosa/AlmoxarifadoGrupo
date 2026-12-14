# Power BI no almoxarifado

A página Relatórios (F9) aceita o link de incorporação **segura** do relatório publicado no Power BI Service. O arquivo original é [pbi_almoxarifado.pbix](pbi_almoxarifado.pbix). Não é possível renderizar diretamente um PBIX em HTML; o arquivo permanece no repositório, sem cópias automáticas no build do Angular.

## Configuração

1. Abra o PBIX no Power BI Desktop. Em Transformar dados → Configurações da fonte de dados, confira servidor, porta, banco `bd_almoxarifado` e credenciais. Por exemplo, porta 3307 se essa for a instância local. Não grave senhas no Git. Use uma conta MySQL somente leitura, limitada às tabelas ou views necessárias para análise; não importe hashes de senha ou dados pessoais desnecessários.
2. Atualize os dados e confira se o relatório abre corretamente. Publique no workspace autorizado do Power BI Service.
3. Abra o relatório publicado e use Arquivo → Inserir relatório → Site ou portal. Copie apenas a URL segura `https://app.powerbi.com/reportEmbed?reportId=...`, não o HTML do iframe.
4. No Almoxarifado, acesse Relatórios → Configurar Power BI, cole a URL e salve. A configuração fica no localStorage deste navegador; não é compartilhada com outros dispositivos nem com o banco.
5. Entre no Power BI com uma conta autorizada. Se houver bloqueio de login, use Abrir em nova aba e autorize pop-ups quando necessário.

## Atualização e segurança

- Power BI controla autenticação e acesso; o sistema não gera tokens nem armazena credenciais Microsoft.
- Cada usuário deve ter a licença/permissão apropriada. Não use Publicar na Web, que expõe dados à internet.
- Se o MySQL estiver em localhost ou rede interna, configure o gateway de dados local no Power BI Service, com as credenciais corretas, para atualização agendada (modo Import) ou consultas conforme o modo do modelo. Recarregar o iframe não força a atualização do conjunto de dados.
- O PBIX não foi modificado. É necessário abrir no Desktop para confirmar a fonte, as consultas, as medidas e a atualização. Nenhum relatório foi publicado automaticamente.
- Referência: https://learn.microsoft.com/pt-br/power-bi/collaborate-share/service-embed-secure
