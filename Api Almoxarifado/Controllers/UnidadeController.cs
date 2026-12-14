using System.Data;
using System.Text.RegularExpressions;
using Api_Almoxarifado.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/[controller]")]
public class UnidadeController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public UnidadeController(BdAlmoxarifadoContext context) => db = context;

    [HttpGet]
    public async Task<IActionResult> Listar() =>
        Ok(await db.Unidades.AsNoTracking().OrderBy(u => u.Codigo).ToListAsync());

    [HttpGet("{codigo}")]
    public async Task<IActionResult> Consultar(string codigo)
    {
        var unidade = await db.Unidades.FindAsync(codigo.ToUpperInvariant());
        return unidade == null ? NotFound() : Ok(unidade);
    }

    [HttpPost]
    public async Task<IActionResult> Criar(UnidadePayload dto)
    {
        var codigo = (dto.Codigo ?? "").Trim().ToUpperInvariant();
        var descricao = (dto.Descricao ?? "").Trim();
        if (!Regex.IsMatch(codigo, @"\A[A-Z][A-Z0-9]?\z") || descricao.Length == 0 || descricao.Length > 60)
            return BadRequest("Informe uma sigla de até dois caracteres e uma descrição de até 60.");
        if (await db.Unidades.AnyAsync(u => u.Codigo == codigo)) return Conflict("Unidade já cadastrada.");
        var unidade = new UnidadeMedida { Codigo = codigo, Descricao = descricao };
        db.Unidades.Add(unidade);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { return Conflict("Não foi possível cadastrar a unidade."); }
        return CreatedAtAction(nameof(Consultar), new { codigo }, unidade);
    }

    [HttpPut("{codigo}")]
    public async Task<IActionResult> Atualizar(string codigo, UnidadePayload dto)
    {
        codigo = codigo.ToUpperInvariant();
        var descricao = (dto.Descricao ?? "").Trim();
        if (!string.Equals(codigo, dto.Codigo?.Trim().ToUpperInvariant(), StringComparison.Ordinal) ||
            descricao.Length == 0 || descricao.Length > 60)
            return BadRequest("A sigla não pode ser alterada. Informe uma descrição válida.");
        var unidade = await db.Unidades.FindAsync(codigo);
        if (unidade == null) return NotFound();
        unidade.Descricao = descricao;
        await db.SaveChangesAsync();
        return Ok(unidade);
    }

    [HttpDelete("{codigo}")]
    public async Task<IActionResult> Excluir(string codigo)
    {
        codigo = codigo.ToUpperInvariant();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var unidade = await db.Unidades.FindAsync(codigo);
        if (unidade == null) return NotFound();
        if (await db.Items.AnyAsync(i => i.Unidade == codigo))
            return Conflict("Há itens vinculados a esta unidade.");
        db.Unidades.Remove(unidade);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Unidade em uso."); }
        return NoContent();
    }
}
public record UnidadePayload(string Codigo, string Descricao);
