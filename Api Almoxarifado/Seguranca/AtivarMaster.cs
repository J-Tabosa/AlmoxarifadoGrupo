using System.Data;
using System.Security.Cryptography;
using Api_Almoxarifado.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Seguranca;

// Comando local. Disponível somente a quem opera o servidor com acesso ao banco.
public static class AtivarMaster
{
    private const string Alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

    public static async Task<int> Executar(IServiceProvider servicos)
    {
        await using var escopo = servicos.CreateAsyncScope();
        var db = escopo.ServiceProvider.GetRequiredService<BdAlmoxarifadoContext>();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var conta = await db.Set<AcessoFuncionario>().Include(a => a.Funcionario)
            .SingleOrDefaultAsync(a => a.Usuario == Acesso.UsuarioMaster);
        if (conta != null && conta.Perfil != Acesso.Master)
        {
            Console.Error.WriteLine("O usuário PQSUP já pertence a outra conta. Altere o usuário dela no cadastro.");
            return 1;
        }

        if (conta == null)
        {
            var setor = await db.Setors.OrderBy(s => s.Idsetor).FirstOrDefaultAsync(s => s.NomeSetor == "Almoxarifado")
                ?? new Setor { NomeSetor = "Almoxarifado" };
            var funcionario = new Funcionario
            {
                NomeFu = "Suporte PQN", Cargo = "Proprietário", StatusFu = "A", Setor = setor
            };
            conta = new AcessoFuncionario { Usuario = Acesso.UsuarioMaster, Perfil = Acesso.Master, Funcionario = funcionario };
            funcionario.Acesso = conta;
            db.Funcionarios.Add(funcionario);
        }

        var codigo = string.Create(6, Alfabeto, (destino, caracteres) =>
        {
            for (var i = 0; i < destino.Length; i++)
                destino[i] = caracteres[RandomNumberGenerator.GetInt32(caracteres.Length)];
        });
        var hasher = escopo.ServiceProvider.GetRequiredService<IPasswordHasher<Funcionario>>();
        conta.Funcionario.StatusFu = "A";
        conta.Funcionario.Senha = hasher.HashPassword(conta.Funcionario, codigo);
        conta.Versao = Guid.NewGuid().ToString("N");
        conta.CodigoMasterExpiraEm = DateTime.UtcNow.AddMinutes(10);
        conta.TentativasMaster = 5;
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        Console.WriteLine("Usuário: PQSUP");
        Console.WriteLine("Código de acesso: " + codigo);
        Console.WriteLine("O código pode ser usado uma vez, em até 10 minutos, com limite de 5 tentativas.");
        return 0;
    }
}
