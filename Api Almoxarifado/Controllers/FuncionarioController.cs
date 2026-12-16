using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.Seguranca;
using System.Data;
using System.Security.Claims;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/[controller]")]
public class FuncionarioController(BdAlmoxarifadoContext db, IPasswordHasher<Funcionario> hasher) : ControllerBase
{
    private object Dto(Funcionario f) => new {
        idFuncionario = f.Idfuncionario, idSetor = f.Idsetor, nomeFu = f.NomeFu, cargo = f.Cargo, statusFu = f.StatusFu,
        nomeSetor = f.Setor?.NomeSetor, setor = f.Setor == null ? null : new { idSetor = f.Idsetor, nomeSetor = f.Setor.NomeSetor },
        usuario = Acesso.PodeAdministrar(User) ? f.Acesso?.Usuario : null,
        perfil = Acesso.PodeAdministrar(User) ? f.Acesso?.Perfil : null
    };

    private IQueryable<Funcionario> Consulta()
    {
        var consulta = db.Funcionarios.AsNoTracking().Include(f => f.Setor);
        return Acesso.PodeAdministrar(User) ? consulta.Include(f => f.Acesso) : consulta;
    }

    [HttpGet]
    public async Task<IActionResult> GetFuncionarios() =>
        Ok((await Consulta().ToListAsync()).Select(Dto));

    [HttpGet("{id}")]
    public async Task<IActionResult> GetFuncionario(int id)
    {
        var rows = await Consulta().Where(f => f.Idfuncionario == id).Take(2).ToListAsync();
        if (rows.Count > 1) return Conflict("ID de funcionário ambíguo. Consulte a lista por setor.");
        return rows.Count == 0 ? NotFound() : Ok(Dto(rows[0]));
    }

    [HttpPost]
    public async Task<IActionResult> PostFuncionario(FuncionarioCadastro dto) => await Salvar(null, dto.IdSetor, dto);

    [HttpPut("{id}/{idSetor}")]
    public async Task<IActionResult> PutFuncionario(int id, int idSetor, FuncionarioCadastro dto) => await Salvar(id, idSetor, dto);

    private async Task<IActionResult> Salvar(int? id, int idSetor, FuncionarioCadastro dto)
    {
        if (dto.IdSetor != idSetor || string.IsNullOrWhiteSpace(dto.NomeFu) || dto.NomeFu.Trim().Length > 50 ||
            string.IsNullOrWhiteSpace(dto.Cargo) || dto.Cargo.Trim().Length > 45 || dto.StatusFu is not ("A" or "I"))
            return BadRequest("Informe nome, cargo, setor e situação válidos; não altere a chave do setor.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Conclua ou cancele o inventário antes de editar funcionários.");
        if (!await db.Setors.AnyAsync(s => s.Idsetor == dto.IdSetor)) return BadRequest("Setor inexistente.");
        var f = id.HasValue ? await db.Funcionarios.Include(x => x.Setor).Include(x => x.Acesso)
            .FirstOrDefaultAsync(x => x.Idfuncionario == id.Value && x.Idsetor == idSetor)
            : new Funcionario { Idsetor = dto.IdSetor, Senha = Acesso.SemSenha() };
        if (f == null) return NotFound();
        var conta = f.Acesso;
        var usuario = Acesso.NormalizarUsuario(dto.Usuario ?? conta?.Usuario);
        var perfil = dto.Perfil ?? conta?.Perfil ?? Acesso.Consulta;
        var trocaSenha = !string.IsNullOrEmpty(dto.Senha);
        if (conta?.Perfil == Acesso.Master || usuario == Acesso.UsuarioMaster || perfil == Acesso.Master)
            return Forbid();
        if ((usuario.Length == 0 || perfil != Acesso.Administrador || dto.StatusFu != "A") && await UltimoAdministrador(f))
            return Conflict("Mantenha pelo menos um administrador ativo com acesso.");
        if (!User.IsInRole(Acesso.Master) && (perfil == Acesso.Administrador || conta?.Perfil == Acesso.Administrador))
        {
            // O administrador pode atualizar a própria conta ativa, sem mudar o perfil.
            if (conta?.Perfil != Acesso.Administrador || perfil != Acesso.Administrador || dto.StatusFu != "A" ||
                usuario.Length == 0 || User.FindFirstValue(ClaimTypes.NameIdentifier) != f.Idfuncionario.ToString())
                return Forbid();
        }
        if (usuario.Length > 0)
        {
            if (!Acesso.UsuarioValido(usuario) || !Acesso.PerfilValido(perfil))
                return BadRequest("Use um usuário de 3 a 40 caracteres e selecione um perfil válido.");
            if ((conta == null || trocaSenha) && !Acesso.SenhaValida(dto.Senha))
                return BadRequest("Informe uma senha entre 12 e 128 caracteres.");
            if (await db.Set<AcessoFuncionario>().AnyAsync(a => a.Usuario == usuario &&
                (a.Idfuncionario != f.Idfuncionario || a.Idsetor != f.Idsetor)))
                return Conflict("Esse usuário já está em uso.");
        }
        var statusAnterior = f.StatusFu;
        f.NomeFu = dto.NomeFu.Trim(); f.Cargo = dto.Cargo.Trim(); f.StatusFu = dto.StatusFu;
        if (usuario.Length > 0)
        {
            if (conta == null) f.Acesso = new AcessoFuncionario { Usuario = usuario, Perfil = perfil };
            else if (conta.Usuario != usuario || conta.Perfil != perfil || statusAnterior != f.StatusFu || trocaSenha)
            {
                conta.Usuario = usuario; conta.Perfil = perfil; conta.Versao = Guid.NewGuid().ToString("N");
            }
            if (trocaSenha) f.Senha = hasher.HashPassword(f, dto.Senha!);
        }
        else if (conta != null)
        {
            db.Remove(conta);
            f.Acesso = null;
            f.Senha = Acesso.SemSenha();
        }
        if (!id.HasValue) db.Funcionarios.Add(f);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Funcionário não gravado. Confira o setor e a migração da senha."); }
        return id.HasValue ? Ok(Dto(f)) : CreatedAtAction(nameof(GetFuncionario), new { id = f.Idfuncionario }, Dto(f));
    }

    private async Task<bool> UltimoAdministrador(Funcionario f) =>
        f.StatusFu == "A" && f.Acesso?.Perfil == Acesso.Administrador &&
        !await db.Set<AcessoFuncionario>().AnyAsync(a => a.Perfil == Acesso.Administrador &&
            a.Funcionario.StatusFu == "A" && (a.Idfuncionario != f.Idfuncionario || a.Idsetor != f.Idsetor));

    [HttpDelete("{id}/{idSetor}")]
    public async Task<IActionResult> DeleteFuncionario(int id, int idSetor)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var f = await db.Funcionarios.Include(x => x.Acesso).FirstOrDefaultAsync(x => x.Idfuncionario == id && x.Idsetor == idSetor);
        if (f == null) return NotFound();
        if (f.Acesso?.Perfil == Acesso.Master || (f.Acesso?.Perfil == Acesso.Administrador && !User.IsInRole(Acesso.Master)))
            return Forbid();
        if (await UltimoAdministrador(f)) return Conflict("Mantenha pelo menos um administrador ativo com acesso.");
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null || i.Idfuncionario == id) ||
            await db.Entrada.AnyAsync(e => e.Idfuncionario == id) ||
            await db.Requisicaos.AnyAsync(r => r.Idfuncionario == id || r.Idalmoxarife == id))
            return Conflict("Funcionário vinculado ao histórico. Inative-o.");
        db.Funcionarios.Remove(f);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Funcionário em uso."); }
        return NoContent();
    }
}
public record FuncionarioCadastro(int IdSetor, string NomeFu, string Cargo, string StatusFu, string? Senha,
    string? Usuario = null, string? Perfil = null);
