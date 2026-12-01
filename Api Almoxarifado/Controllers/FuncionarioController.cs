using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Api_Almoxarifado.Models;
using System.Data;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/[controller]")]
public class FuncionarioController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    private readonly PasswordHasher<Funcionario> hasher = new();
    public FuncionarioController(BdAlmoxarifadoContext context) => db = context;

    private static object Dto(Funcionario f) => new {
        idFuncionario = f.Idfuncionario, idSetor = f.Idsetor, nomeFu = f.NomeFu, cargo = f.Cargo, statusFu = f.StatusFu,
        nomeSetor = f.Setor?.NomeSetor, setor = f.Setor == null ? null : new { idSetor = f.Idsetor, nomeSetor = f.Setor.NomeSetor }
    };

    [HttpGet]
    public async Task<IActionResult> GetFuncionarios() =>
        Ok((await db.Funcionarios.AsNoTracking().Include(f => f.Setor).ToListAsync()).Select(Dto));

    [HttpGet("{id}")]
    public async Task<IActionResult> GetFuncionario(int id)
    {
        var rows = await db.Funcionarios.AsNoTracking().Include(f => f.Setor).Where(f => f.Idfuncionario == id).Take(2).ToListAsync();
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
        if ((!id.HasValue || !string.IsNullOrEmpty(dto.Senha)) && (dto.Senha == null || dto.Senha.Length < 8 || dto.Senha.Length > 128))
            return BadRequest("Informe senha entre 8 e 128 caracteres.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Conclua ou cancele o inventário antes de editar funcionários.");
        if (!await db.Setors.AnyAsync(s => s.Idsetor == dto.IdSetor)) return BadRequest("Setor inexistente.");
        var f = id.HasValue ? await db.Funcionarios.Include(x => x.Setor).FirstOrDefaultAsync(x => x.Idfuncionario == id.Value && x.Idsetor == idSetor) : new Funcionario { Idsetor = dto.IdSetor };
        if (f == null) return NotFound();
        f.NomeFu = dto.NomeFu.Trim(); f.Cargo = dto.Cargo.Trim(); f.StatusFu = dto.StatusFu;
        if (!string.IsNullOrEmpty(dto.Senha)) f.Senha = hasher.HashPassword(f, dto.Senha);
        if (!id.HasValue) db.Funcionarios.Add(f);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Funcionário não gravado. Confira o setor e a migração da senha."); }
        return id.HasValue ? Ok(Dto(f)) : CreatedAtAction(nameof(GetFuncionario), new { id = f.Idfuncionario }, Dto(f));
    }

    [HttpDelete("{id}/{idSetor}")]
    public async Task<IActionResult> DeleteFuncionario(int id, int idSetor)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var f = await db.Funcionarios.FindAsync(id, idSetor);
        if (f == null) return NotFound();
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
public record FuncionarioCadastro(int IdSetor, string NomeFu, string Cargo, string StatusFu, string? Senha);
