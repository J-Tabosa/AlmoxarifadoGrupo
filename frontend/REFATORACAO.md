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
