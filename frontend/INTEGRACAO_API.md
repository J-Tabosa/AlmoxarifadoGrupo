# Integração do catálogo com a API

1. Na pasta `Api Almoxarifado`, execute `dotnet run --launch-profile http` (porta 5253).
2. Na pasta `frontend`, execute `ng serve -o`. O proxy encaminha `/api/**` para o back-end.
3. A página inicial do modo API é Item. Cadastre uma categoria caso o banco esteja vazio e depois um item.
4. Confirme no Swagger com GET /api/Item ou no MySQL com SELECT * FROM item;

O modo API não usa LocalStorage para salvar o catálogo. O modo demonstração continua disponível no rodapé, em uma sessão separada, sem importar seus registros para MySQL. Não existe fallback automático de gravação local.

As demais telas continuam disponíveis na demonstração. A integração de fornecedores, funcionários, entradas, saídas, mapa e inventário exige adequação dos respectivos contratos: o modelo Localizacao atual não possui grupo, estante, prateleira e posição interna, e a entrada não tem localização física. Não misture IDs de demonstração com IDs do MySQL. Nenhuma migração de dados ou alteração de esquema é executada nesta etapa.
