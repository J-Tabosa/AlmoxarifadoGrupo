using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers;

[Route("api/[controller]")]
[ApiController]
public class SetorController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public SetorController(BdAlmoxarifadoContext context) => db = context;
    private static object Dto(Setor s) => new { idSetor = s.Idsetor, nomeSetor = s.NomeSetor };

    [HttpGet]
    public async Task<IActionResult> GetSetores() => Ok((await db.Setors.AsNoTracking().ToListAsync()).Select(Dto));

    [HttpGet("{id}")]
    public async Task<IActionResult> GetSetor(int id)
    {
        var s = await db.Setors.FindAsync(id);
        return s == null ? NotFound() : Ok(Dto(s));
    }

    [HttpPost]
    public async Task<IActionResult> PostSetor(SetorPostDTO dto) => await Salvar(null, dto);
    [HttpPut("{id}")]
    public async Task<IActionResult> PutSetor(int id, SetorPostDTO dto) => await Salvar(id, dto);
    private async Task<IActionResult> Salvar(int? id, SetorPostDTO dto)
    {
        var nome = dto.NomeSetor?.Trim();
        if (string.IsNullOrEmpty(nome) || nome.Length > 45) return BadRequest("Informe um nome de até 45 caracteres.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Setors.AnyAsync(s => s.NomeSetor == nome && (!id.HasValue || s.Idsetor != id.Value))) return Conflict("Setor já cadastrado.");
        var setor = id.HasValue ? await db.Setors.FindAsync(id.Value) : new Setor();
        if (setor == null) return NotFound();
        setor.NomeSetor = nome;
        if (!id.HasValue) db.Setors.Add(setor);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); } catch (DbUpdateException) { return Conflict("Setor não gravado."); }
        return id.HasValue ? NoContent() : CreatedAtAction(nameof(GetSetor), new { id = setor.Idsetor }, Dto(setor));
    }
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteSetor(int id)
    {
        var s = await db.Setors.FindAsync(id);
        if (s == null) return NotFound();
        if (await db.Funcionarios.AnyAsync(f => f.Idsetor == id)) return Conflict("Há funcionários vinculados ao setor.");
        db.Setors.Remove(s);
        try { await db.SaveChangesAsync(); } catch (DbUpdateException) { return Conflict("Setor em uso."); }
        return NoContent();
    }
}
