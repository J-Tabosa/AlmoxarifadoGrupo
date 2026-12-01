-- A coluna de 20 caracteres não comporta hash PBKDF2 do ASP.NET Identity.
-- Executar após backup, antes de cadastrar/editar funcionários pela nova API.
USE bd_almoxarifado;
ALTER TABLE funcionario MODIFY COLUMN senha VARCHAR(255) NOT NULL;
-- Senhas antigas não são convertidas silenciosamente; devem ser redefinidas.
-- Nenhuma autenticação ou controle de acesso é instalado por este script.
