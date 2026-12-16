# Roteiro de validação em banco de teste

Use um banco descartável. Para testar o sistema com exemplos prontos, siga [os dois passos de instalação](README.md#instalar-em-um-computador-novo).

Os testes automatizados em Python têm pré-requisitos próprios. Defina `ALMOX_ADMIN_USUARIO` e `ALMOX_ADMIN_SENHA` para o administrador da base descartável. Prepare uma base separada com `00_bd_almoxarifado_completo.sql` sem carregar `01_insert_teste.sql`. Para os testes de localização e inventário, crie somente a categoria, o setor, o funcionário e o fornecedor ativos com ID 1, conforme o [fluxo de validação](../.github/workflows/validacao.yml).

## Conferência manual

1. Cadastre categoria, item sem estoque, setor, funcionário, fornecedor com endereço e localização. Confira IDs e registros no MySQL; recarregue a página.
2. Entrada de 10 UN, mínimo 5, máximo 20, com lote e tipo. Confira `entrada.idlocalizacao` e `estoque.saldo=10`.
3. Tente entrada de 11 (deve falhar, saldo 10); tente saída de 11 (deve falhar, saldo 10).
4. Requisição com 3 UN: saldo 7; edite para 4: saldo 6; exclua a requisição: saldo 10. Uma requisição com duas linhas, sendo uma inválida, não deve baixar nenhuma.
5. Inicie inventário na localização; tente entrada/saída (bloqueadas); registre contagem 8, salve ocorrência; reabra (divergência 8/10); conclua. Saldo permanece 10 e a divergência armazena saldo_sistema=10. Abra Alertas duas vezes: uma única ocorrência para a divergência.
6. Registre contramedida executada e encerre a divergência; confirme persistência após recarregar. Baixe saldo abaixo do mínimo; consulte Alertas; reponha; consulte de novo e confirme fechamento. Uma nova baixa deve gerar novo alerta.
7. Valide que registros antigos de requisição com origem NULL não podem ser editados ou excluídos pelo novo fluxo.
8. Tente excluir material/localização com histórico ou saldo. Deve rejeitar. Abra o modo demonstração e cadastre um item fictício: não deve aparecer no banco real.
9. Em duas sessões simultâneas, tente saídas que juntas excedam o saldo. Uma delas deve falhar (conflito ou deadlock), saldo nunca negativo. Confira que não ficou lançamento parcial.
10. Confira que o GET de funcionários exige uma sessão e não retorna senha nem hash. Para testar os três perfis, execute `testar_acesso.py` em uma base descartável com o primeiro administrador configurado.

## Validação da planta visual
1. Instale com o 00 (novo) ou aplique as migrações faltantes conforme o README. Abra Configurações, gere 8×8, seis andares e cinco posições por andar, sem corredores. Confirme 64 estantes no Painel e 1.920 endereços ativos no grupo numérico 1 do MySQL. Recarregue e confirme que os mesmos IDs permanecem.
2. Crie entrada pelo seletor de mapa, andar 1, posição 2: deve usar a localização que já foi gerada, sem inserir uma nova. Confirme saldo, ficha, atalho I/O e retorno ao Painel. Tente entrada de outro material na mesma posição com saldo: deve ser bloqueada.
3. Tente bloquear estante com estoque ou histórico; não deve ser permitido. Bloqueie estante vazia e confirme inativação das localizações; reative e confira IDs preservados. Redimensione e confira corredores, nomes e zoom.
4. Abra inventário de uma localização gerada; estante deve ficar amarela. Após concluir, cor depende do saldo real.
5. Abra a aplicação em outro navegador; mapa salvo deve ser o mesmo. Endereços legados não devem ser deslocados silenciosamente.

## Regressão: catálogo e entrada pelo Painel
Cadastre um item ativo sem localização. Confirme que GET /api/Item inclui o registro com estoque vazio e que Item e o modal de entrada o exibem sem clicar para forçar atualização. Clique Nova entrada, depois teste Adicionar entrada da estante e da prateleira: os campos devem ser preenchidos de acordo com o atalho. Complete funcionário, fornecedor, lote, quantidade e posição. Confira a gravação no MySQL. Após registrar, o formulário não deve reintroduzir o item/posição do atalho anterior. Confirme o saldo e a ficha da estante ao retornar ao Painel. Nenhuma alteração SQL é necessária para esta correção além das migrações já previstas.

## Inventário físico (07)

- Instalação nova e atualização a partir do esquema 06 validada em MySQL 8.4.13. A migração foi reaplicada sobre a base de teste; conservou saldo, ID, rascunho de inventário aberto e o registro antigo de contramedida.
- Para validar o fluxo de API e banco juntos, use a base **descartável** da sua máquina (não a base de trabalho). O script `python database/testar_inventario_fisico.py --help` descreve os argumentos. Cobre bloqueio de endereços, movimentações fora da auditoria, ajustes parciais, idempotência e liberação.

## Cadastros administrativos (08)

- Em uma base descartável com a migração 08 aplicada (ou instalação 00 atualizada), execute `python database/testar_cadastros.py http://127.0.0.1:13380 --base-descartavel`. O teste cobre criação, edição, consulta, exclusão, duplicidade e vínculos entre funcionários/setores e itens/categorias/unidades.
- No frontend, execute `npm ci`, `npm run build` e `npm test -- --watch=false` em `frontend`. Confira os quatro cadastros, busca e filtro de situação, cancelamento de modal, confirmação de exclusão, erros do banco e o autocomplete de unidade no F2. A sigla da unidade e o setor de um funcionário são chaves imutáveis; cadastre uma nova unidade quando necessário.
