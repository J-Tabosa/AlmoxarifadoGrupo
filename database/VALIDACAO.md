# Roteiro de validação em banco de teste

Não use produção. Faça backup, aplique os scripts na ordem e confira a estrutura.

1. Cadastre categoria, item sem estoque, setor, funcionário, fornecedor com endereço e localização. Confira IDs e registros no MySQL; recarregue a página.
2. Entrada de 10 UN, mínimo 5, máximo 20, com lote e tipo. Confira `entrada.idlocalizacao` e `estoque.saldo=10`.
3. Tente entrada de 11 (deve falhar, saldo 10); tente saída de 11 (deve falhar, saldo 10).
4. Requisição com 3 UN: saldo 7; edite para 4: saldo 6; exclua a requisição: saldo 10. Uma requisição com duas linhas, sendo uma inválida, não deve baixar nenhuma.
5. Inicie inventário na localização; tente entrada/saída (bloqueadas); registre contagem 8, salve ocorrência; reabra (divergência 8/10); conclua. Saldo permanece 10 e a divergência armazena saldo_sistema=10. Abra Alertas duas vezes: uma única ocorrência para a divergência.
6. Registre contramedida executada e encerre a divergência; confirme persistência após recarregar. Baixe saldo abaixo do mínimo; consulte Alertas; reponha; consulte de novo e confirme fechamento. Uma nova baixa deve gerar novo alerta.
7. Valide que registros antigos de requisição com origem NULL não podem ser editados ou excluídos pelo novo fluxo.
8. Tente excluir material/localização com histórico ou saldo. Deve rejeitar. Abra o modo demonstração e cadastre um item fictício: não deve aparecer no banco real.
9. Em duas sessões simultâneas, tente saídas que juntas excedam o saldo. Uma delas deve falhar (conflito ou deadlock), saldo nunca negativo. Confira que não ficou lançamento parcial.
10. Confira que o GET de funcionários não contém senha nem hash. Não exponha a API publicamente: autenticação ainda não implementada.
