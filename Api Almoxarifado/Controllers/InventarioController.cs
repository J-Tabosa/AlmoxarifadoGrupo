using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using System.Data;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/[controller]")]
public class InventarioController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public InventarioController(BdAlmoxarifadoContext context) => db = context;

    private static object Dto(Inventario i) => new {
        idInventario = i.Idinventario, idLocalizacao = i.Idlocalizacao, idFuncionario = i.Idfuncionario,
        dataInicio = i.DatahoraInicio, dataFim = i.DatahoraFim, status = i.StatusI,
        divergencias = i.Divergencia.Select(d => new {
            id = d.IdDivergencia, idItem = d.Iditem, idLocalizacao = d.Idlocalizacao,
            saldoFisico = d.SaldoFisico, saldoSistema = d.SaldoSistema, observacao = d.Descricao
        })
    };

    [HttpGet]
    public async Task<IActionResult> GetInventarios() => Ok((await db.Inventarios.AsNoTracking().Include(i => i.Divergencia)
        .OrderByDescending(i => i.Idinventario).ToListAsync()).Select(Dto));

    [HttpGet("{id}")]
    public async Task<IActionResult> GetInventario(int id)
    {
        var i = await db.Inventarios.AsNoTracking().Include(i => i.Divergencia).FirstOrDefaultAsync(i => i.Idinventario == id);
        return i == null ? NotFound() : Ok(Dto(i));
    }

    [HttpPost]
    public async Task<IActionResult> PostInventario(IniciarInventario dto)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Já existe uma contagem em andamento.");
        if (!await db.Localizacaos.AnyAsync(l => l.Idlocalizacao == dto.IdLocalizacao && l.StatusL == "A") ||
            (await db.Funcionarios.CountAsync(f => f.Idfuncionario == dto.IdFuncionario) != 1 || !await db.Funcionarios.AnyAsync(f => f.Idfuncionario == dto.IdFuncionario && f.StatusFu == "A")))
            return BadRequest("Selecione localização e funcionário ativos.");
        var i = new Inventario { Idlocalizacao = dto.IdLocalizacao, Idfuncionario = dto.IdFuncionario,
            DatahoraInicio = DateTime.Now, StatusI = "A" };
        db.Inventarios.Add(i);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Inventário não iniciado."); }
        return CreatedAtAction(nameof(GetInventario), new { id = i.Idinventario }, Dto(i));
    }

    [HttpPost("{id}/ocorrencias")]
    public async Task<IActionResult> Ocorrencias(int id, ResultadoInventario dto)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var i = await db.Inventarios.Include(x => x.Divergencia).FirstOrDefaultAsync(x => x.Idinventario == id);
        if (i == null) return NotFound();
        if (i.DatahoraFim != null || i.StatusI != "A") return Conflict("Inventário não está aberto.");
        var contagens = dto.Contagens;
        if (contagens == null || contagens.Any(c => c.SaldoFisico < 0 || (c.Observacao?.Length ?? 0) > 500) ||
            contagens.Select(c => c.IdItem).Distinct().Count() != contagens.Count)
            return BadRequest("Contagens inválidas ou materiais duplicados.");
        var estoques = await db.Estoques.Where(e => e.Idlocalizacao == i.Idlocalizacao).ToListAsync();
        if (contagens.Any(c => !estoques.Any(e => e.Iditem == c.IdItem))) return BadRequest("Material não vinculado à localização.");
        if (dto.Concluir && (contagens.Count != estoques.Count || estoques.Any(e => !contagens.Any(c => c.IdItem == e.Iditem))))
            return BadRequest("Confira todos os materiais antes de concluir.");
        // Os lançamentos anteriores são substituídos somente dentro da contagem aberta.
        foreach (var antigo in i.Divergencia.ToList())
        {
            i.Divergencia.Remove(antigo);
            if (!await db.Inventarios.AnyAsync(x => x.Idinventario != id && x.Divergencia.Any(d => d.IdDivergencia == antigo.IdDivergencia)))
                db.Divergencia.Remove(antigo);
        }
        foreach (var c in contagens)
        {
            var estoque = estoques.Single(e => e.Iditem == c.IdItem);
            if ((long)c.SaldoFisico == estoque.Saldo) continue;
            i.Divergencia.Add(new Divergencium { Iditem = c.IdItem, Idlocalizacao = i.Idlocalizacao,
                SaldoFisico = c.SaldoFisico, SaldoSistema = estoque.Saldo, Descricao = c.Observacao?.Trim() ?? "" });
        }
        if (dto.Concluir) { i.DatahoraFim = DateTime.Now; i.StatusI = "F"; }
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Não foi possível gravar as ocorrências."); }
        return Ok(Dto(i));
    }

    [HttpPost("{id}/cancelar")]
    public async Task<IActionResult> Cancelar(int id)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var i = await db.Inventarios.FindAsync(id);
        if (i == null) return NotFound();
        if (i.DatahoraFim != null) return Conflict("Inventário já encerrado.");
        i.StatusI = "C"; i.DatahoraFim = DateTime.Now;
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return NoContent();
    }
}
public record IniciarInventario(int IdLocalizacao, int IdFuncionario);
public record ContagemInventario(int IdItem, int SaldoFisico, string? Observacao);
public record ResultadoInventario(List<ContagemInventario> Contagens, bool Concluir);
