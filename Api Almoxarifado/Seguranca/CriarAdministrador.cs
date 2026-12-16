using System.Data;
using Api_Almoxarifado.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Seguranca;

public static class CriarAdministrador
{
    public static async Task<int> Executar(IServiceProvider servicos)
    {
        var usuario = Acesso.NormalizarUsuario(Environment.GetEnvironmentVariable("ALMOX_ADMIN_USUARIO"));
        var senha = Environment.GetEnvironmentVariable("ALMOX_ADMIN_SENHA");
        var nome = Environment.GetEnvironmentVariable("ALMOX_ADMIN_NOME")?.Trim() ?? "Administração do almoxarifado";
        if (usuario == Acesso.UsuarioMaster)
        {
            Console.Error.WriteLine("PQSUP está reservado para o acesso Master. Use --ativar-master.");
            return 1;
        }
        if (!Acesso.UsuarioValido(usuario) || !Acesso.SenhaValida(senha) || nome.Length is < 1 or > 50)
        {
            Console.Error.WriteLine("Informe ALMOX_ADMIN_USUARIO (3–40 caracteres), ALMOX_ADMIN_SENHA (12–128) e, opcionalmente, ALMOX_ADMIN_NOME (até 50).");
            return 1;
        }

        await using var escopo = servicos.CreateAsyncScope();
        var db = escopo.ServiceProvider.GetRequiredService<BdAlmoxarifadoContext>();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var contas = db.Set<AcessoFuncionario>();
        if (await contas.AnyAsync(a => a.Perfil == Acesso.Administrador && a.Funcionario.StatusFu == "A") ||
            await contas.AnyAsync(a => a.Usuario == usuario))
        {
            Console.Error.WriteLine("Já existe um administrador ativo ou o usuário está em uso. Gerencie o acesso em Cadastros.");
            return 1;
        }
        var setor = await db.Setors.OrderBy(s => s.Idsetor).FirstOrDefaultAsync(s => s.NomeSetor == "Almoxarifado")
            ?? new Setor { NomeSetor = "Almoxarifado" };
        var funcionario = new Funcionario { NomeFu = nome, Cargo = "Administrador", StatusFu = "A", Setor = setor };
        var hasher = escopo.ServiceProvider.GetRequiredService<IPasswordHasher<Funcionario>>();
        funcionario.Senha = hasher.HashPassword(funcionario, senha!);
        funcionario.Acesso = new AcessoFuncionario { Usuario = usuario, Perfil = Acesso.Administrador };
        db.Funcionarios.Add(funcionario);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        Console.WriteLine("Administrador criado. Inicie a API e entre pelo sistema.");
        return 0;
    }
}
