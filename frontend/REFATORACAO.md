# Refatoração do Almoxarifado

Referência de organização: [PitangaBIKE — master](https://github.com/jonathanasantos10-coder/PitangaBIKE/tree/master). A interface e as regras do Almoxarifado são mantidas; não copiamos a lógica de cadastro de atletas.

## Organização
- Cada componente possui seu arquivo TypeScript, HTML e CSS. O styles.css mantém a paleta, layout da aplicação, formulários, botões, tabelas e modais comuns.
- As regras de mapa, menu, ficha, configurações e outras telas ficam nos respectivos componentes; filtros de item e fornecedor ficam nos CSS de suas telas.
- O catálogo continua usando a API e o MySQL. O modo local inicia vazio, sem materiais, categorias, funcionários ou setores de exemplo. Dados de testes ficam em core/banco-local.fixture.ts, usado apenas pelos specs.
- A planta é reconstruída a partir do estoque consultado. Seus parâmetros padrão continuam existindo (dimensões, prateleiras e posições), mas não há estoque de exemplo. Dados já gravados não são apagados por nome ou ID.
- A rota cadastros-banco conserva apenas a administração de funcionários, setores e endereços anteriores, sem versões antigas de Painel, Inventário e Relatórios.
- O protótipo HTML obsoleto foi retirado desta branch; permanece no histórico Git.
- A configuração de orçamento CSS foi ajustada para acomodar regras antes globais que passaram aos componentes. Nenhuma dependência adicional.

## Validação antes de integrar
Execute na pasta frontend:

    npm ci
    npm run build -- --configuration development
    npm run build
    npm test -- --watch=false

Reinicie a API e verifique Painel (zoom, seleção, busca e cores de estoque), Item/Fornecedor (filtros e ficha), Entrada/Saída (atalhos, endereço e saldo), Inventário, Alertas e Configurações, em tema claro e escuro. Confira a interface em janela estreita. Teste também o modo local em uma janela sem dados anteriores: deve iniciar com catálogo vazio. Não apague o armazenamento de quem já utiliza o sistema. A estrutura SQL e o back-end não foram alterados.

## Segunda etapa: TypeScript e serviços
- Removidos os três componentes antigos de categorias, setores e funcionários, sem rota ou importação e sem uso nos templates. Os serviços correspondentes e as telas atuais continuam disponíveis.
- Os serviços CRUD compartilham a função simples de próximo ID do banco local. IDs do MySQL continuam gerados pelo servidor. Cadastro e edição de fornecedor reaproveitam os mesmos campos; a consulta por chave de funcionário usa a listagem existente.
- A camada HTTP continua responsável pelo estado da conexão. A conversão do catálogo fica em um método explícito, sem alterar a rota, os campos ou as validações do estoque.
- Item, Fornecedor, Entrada e Saída reutilizam a pesquisa sem acentos. Entrada e Saída reutilizam a conversão de data/hora local. Painel e Configurações usam a mesma função de reposicionamento de zoom.
- Histórico e cartões de ajuste usam a mesma interface de movimento de inventário. Administração usa construtor explícito e callbacks formatados em múltiplas linhas.
- Mantidos os fluxos de banco local e API, as validações de estoque, os atalhos e as regras de inventário. Não foram criadas classes CRUD genéricas, novas dependências ou alterações SQL. As rotinas transacionais mais extensas foram mantidas para não mudar seu comportamento sem testes de integração.
- Adicionados testes de pesquisa e data. Revisão estática dos arquivos alterados e referências das telas removidas realizada; compilação e testes Angular não executados (ambiente sem acesso direto ao GitHub/dependências). Execute o roteiro acima antes de mesclar.
