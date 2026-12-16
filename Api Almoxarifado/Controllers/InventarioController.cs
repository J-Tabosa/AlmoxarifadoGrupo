using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using System.Data;
using System.Globalization;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/[controller]")]
public class InventarioController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public InventarioController(BdAlmoxarifadoContext context) => db = context;

    private static string Endereco(Localizacao l) => l.DescricaoL ?? $"{l.Sala} / {l.Andar} / {l.Posicao}";
    private static int Codigo(string v) => int.TryParse(v, out var n) ? n : int.MaxValue;
    private static InventarioLocalDto LocalDto(Localizacao l) =>
        new(l.Idlocalizacao, l.Sala, l.IdEstante, l.Andar, l.Posicao, Endereco(l));

    private record InventarioLocalDto(int IdLocalizacao, string Sala, int? IdEstante, string Andar, string Posicao, string Endereco);

    private static object Dto(Inventario i, IEnumerable<InventarioLocalDto> locais, IEnumerable<object>? contagens = null) => new {
        idInventario = i.Idinventario, idLocalizacao = i.Idlocalizacao, idFuncionario = i.Idfuncionario,
        dataInicio = i.DatahoraInicio, dataFim = i.DatahoraFim, status = i.StatusI,
        locais, contagens = contagens ?? Array.Empty<object>(),
        divergencias = i.Divergencia.Select(d => new {
            id = d.IdDivergencia, idItem = d.Iditem, idLocalizacao = d.Idlocalizacao,
            saldoFisico = d.SaldoFisico, saldoSistema = d.SaldoSistema, observacao = d.Descricao
        })
    };

    private IQueryable<Localizacao> QueryLocais(int id) =>
        from escopo in db.InventarioLocalizacoes
        where escopo.IdInventario == id
        join l in db.Localizacaos on escopo.IdLocalizacao equals l.Idlocalizacao
        select l;

    private async Task<object> Detalhe(Inventario i)
    {
        var locais = await QueryLocais(i.Idinventario).AsNoTracking().ToListAsync();
        if (locais.Count == 0) locais.Add(i.Localizacao);
        var rows = await (from c in db.InventarioContagens.AsNoTracking()
                          join item in db.Items.AsNoTracking() on c.IdItem equals item.Iditem
                          where c.IdInventario == i.Idinventario
                          select new { c.IdLocalizacao, c.IdItem, item.DescricaoItem, item.Unidade,
                              c.SaldoSistema, c.SaldoTotal, c.SaldoFisico, c.Observacao }).ToListAsync();
        if (rows.Count == 0 && i.StatusI == "A" && i.DatahoraFim == null &&
            !await db.InventarioLocalizacoes.AnyAsync(x => x.IdInventario == i.Idinventario))
        {
            // Contagem anterior à migração: o endereço está travado; sua fotografia será
            // gravada na primeira gravação após a atualização.
            var antigas = await Capturar(i.Idinventario, new[] { i.Idlocalizacao });
            var rascunhos = i.Divergencia.ToLookup(d => (d.Idlocalizacao, d.Iditem));
            foreach (var row in antigas)
                if (rascunhos[(row.IdLocalizacao, row.IdItem)].FirstOrDefault() is { } d)
                { row.SaldoFisico = d.SaldoFisico; row.Observacao = d.Descricao; }
            var itensIds = antigas.Select(c => c.IdItem).ToArray();
            var itens = await db.Items.AsNoTracking().Where(x => itensIds.Contains(x.Iditem)).ToDictionaryAsync(x => x.Iditem);
            rows.AddRange(antigas.Select(c => new { c.IdLocalizacao, c.IdItem,
                itens[c.IdItem].DescricaoItem, itens[c.IdItem].Unidade, c.SaldoSistema, c.SaldoTotal, c.SaldoFisico, c.Observacao }));
        }
        var ordenados = locais.OrderBy(l => Codigo(l.Sala)).ThenBy(l => l.IdEstante)
            .ThenBy(l => Codigo(l.Andar)).ThenBy(l => Codigo(l.Posicao)).ThenBy(l => l.Idlocalizacao);
        return Dto(i, ordenados.Select(LocalDto), rows);
    }

    [HttpGet]
    public async Task<IActionResult> GetInventarios()
    {
        var inventarios = await db.Inventarios.AsNoTracking().Include(i => i.Divergencia).Include(i => i.Localizacao)
            .OrderByDescending(i => i.Idinventario).ToListAsync();
        var escopos = (await (from e in db.InventarioLocalizacoes.AsNoTracking()
                              join l in db.Localizacaos.AsNoTracking() on e.IdLocalizacao equals l.Idlocalizacao
                              select new { e.IdInventario, Local = l }).ToListAsync())
            .ToLookup(x => x.IdInventario, x => LocalDto(x.Local));
        return Ok(inventarios.Select(i => Dto(i, escopos.Contains(i.Idinventario)
            ? escopos[i.Idinventario] : new[] { LocalDto(i.Localizacao) })));
    }

    [HttpGet("bloqueios")]
    public async Task<IActionResult> GetBloqueios() => Ok(await db.LocalizacoesBloqueadas().OrderBy(x => x).ToListAsync());

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetInventario(int id)
    {
        var i = await db.Inventarios.AsNoTracking().Include(i => i.Divergencia).Include(i => i.Localizacao)
            .FirstOrDefaultAsync(i => i.Idinventario == id);
        return i == null ? NotFound() : Ok(await Detalhe(i));
    }

    private async Task<List<InventarioContagem>> Capturar(int id, int[] locais)
    {
        var estoques = await db.Estoques.AsNoTracking().Where(e => locais.Contains(e.Idlocalizacao))
            .Select(e => new { e.Iditem, e.Idlocalizacao, e.Saldo }).ToListAsync();
        var itens = estoques.Select(e => e.Iditem).Distinct().ToArray();
        var totais = await db.Estoques.AsNoTracking().Where(e => itens.Contains(e.Iditem))
            .GroupBy(e => e.Iditem).Select(g => new { Id = g.Key, Saldo = g.Sum(e => (long)e.Saldo) })
            .ToDictionaryAsync(e => e.Id, e => e.Saldo);
        return estoques.Select(e => new InventarioContagem {
            IdInventario = id, IdLocalizacao = e.Idlocalizacao, IdItem = e.Iditem,
            SaldoSistema = e.Saldo, SaldoTotal = totais[e.Iditem]
        }).ToList();
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost]
    public async Task<IActionResult> PostInventario(IniciarInventario dto)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Funcionarios.CountAsync(f => f.Idfuncionario == dto.IdFuncionario) != 1 ||
            !await db.Funcionarios.AnyAsync(f => f.Idfuncionario == dto.IdFuncionario && f.StatusFu == "A"))
            return BadRequest("Selecione um funcionário ativo.");

        var locais = new List<Localizacao>();
        if (dto.Estantes is { Count: > 0 })
        {
            if (dto.IdLocalizacao.HasValue || dto.Estantes.Any(s => s == null || s.IdEstante <= 0 ||
                    !int.TryParse(s.Sala, NumberStyles.None, CultureInfo.InvariantCulture, out var n) || n <= 0 ||
                    n.ToString(CultureInfo.InvariantCulture) != s.Sala) ||
                dto.Estantes.Select(e => (e.Sala, e.IdEstante)).Distinct().Count() != dto.Estantes.Count)
                return BadRequest("Selecione estantes ativas e sem repetição.");
            var estantes = dto.Estantes.Select(e => (e.Sala, e.IdEstante)).ToHashSet();
            var ids = estantes.Select(e => e.IdEstante).Distinct().ToArray();
            var candidatos = await db.Localizacaos.AsNoTracking().Where(l => l.StatusL == "A" &&
                l.IdEstante.HasValue && ids.Contains(l.IdEstante.Value)).ToListAsync();
            locais.AddRange(candidatos.Where(l => estantes.Contains((l.Sala, l.IdEstante!.Value))));
            if (locais.Select(l => (l.Sala, l.IdEstante!.Value)).Distinct().Count() != estantes.Count)
                return BadRequest("Alguma estante está inativa ou não possui posições geradas.");
        }
        else if (dto.IdLocalizacao is > 0)
        {
            var alvo = await db.Localizacaos.AsNoTracking().SingleOrDefaultAsync(l => l.StatusL == "A" && l.Idlocalizacao == dto.IdLocalizacao);
            if (alvo == null) return BadRequest("Selecione uma localização ativa.");
            // Clientes antigos ainda enviam a posição; em endereços da planta o escopo é a estante inteira.
            locais = alvo.IdEstante.HasValue
                ? await db.Localizacaos.AsNoTracking().Where(l => l.StatusL == "A" && l.Sala == alvo.Sala && l.IdEstante == alvo.IdEstante).ToListAsync()
                : new() { alvo };
        }
        else return BadRequest("Selecione ao menos uma estante.");

        var idsLocais = locais.Select(l => l.Idlocalizacao).Order().ToArray();
        if (await db.LocalizacoesBloqueadas().AnyAsync(id => idsLocais.Contains(id)))
            return Conflict("Uma das estantes selecionadas já está em auditoria.");
        var i = new Inventario { Idlocalizacao = idsLocais[0], Idfuncionario = dto.IdFuncionario,
            DatahoraInicio = DateTime.Now, StatusI = "A" };
        try
        {
            db.Inventarios.Add(i);
            await db.SaveChangesAsync();
            db.InventarioLocalizacoes.AddRange(idsLocais.Select(id => new InventarioLocalizacao { IdInventario = i.Idinventario, IdLocalizacao = id }));
            db.InventarioContagens.AddRange(await Capturar(i.Idinventario, idsLocais));
            await db.SaveChangesAsync();
            var resposta = await Detalhe(i);
            await tx.CommitAsync();
            return CreatedAtAction(nameof(GetInventario), new { id = i.Idinventario }, resposta);
        }
        catch (DbUpdateException) { return Conflict("Inventário não iniciado. Atualize as localizações e tente novamente."); }
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("{id:int}/ocorrencias")]
    public async Task<IActionResult> Ocorrencias(int id, ResultadoInventario dto)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var i = await db.Inventarios.Include(x => x.Divergencia).Include(x => x.Localizacao).FirstOrDefaultAsync(x => x.Idinventario == id);
        if (i == null) return NotFound();
        if (i.DatahoraFim != null || i.StatusI != "A") return Conflict("Inventário não está em contagem.");
        if (dto.Contagens == null || dto.Contagens.Any(c => c == null || c.SaldoFisico < 0 || (c.Observacao?.Length ?? 0) > 500) ||
            dto.Contagens.Select(c => (c.IdLocalizacao ?? i.Idlocalizacao, c.IdItem)).Distinct().Count() != dto.Contagens.Count)
            return BadRequest("Contagens inválidas ou materiais duplicados.");

        var locais = await QueryLocais(id).AsNoTracking().ToDictionaryAsync(l => l.Idlocalizacao);
        if (locais.Count > 1 && dto.Contagens.Any(c => !c.IdLocalizacao.HasValue))
            return BadRequest("Informe a posição de cada material neste inventário.");
        var rows = await db.InventarioContagens.Where(c => c.IdInventario == id).ToListAsync();
        if (locais.Count == 0)
        {
            locais.Add(i.Idlocalizacao, i.Localizacao);
            db.InventarioLocalizacoes.Add(new() { IdInventario = id, IdLocalizacao = i.Idlocalizacao });
            rows = await Capturar(id, new[] { i.Idlocalizacao });
            var antigas = i.Divergencia.ToLookup(d => (d.Idlocalizacao, d.Iditem));
            foreach (var row in rows)
                if (antigas[(row.IdLocalizacao, row.IdItem)].FirstOrDefault() is { } d)
                { row.SaldoFisico = d.SaldoFisico; row.Observacao = d.Descricao; }
            db.InventarioContagens.AddRange(rows);
        }
        var porChave = rows.ToDictionary(c => (c.IdLocalizacao, c.IdItem));
        foreach (var c in dto.Contagens)
        {
            if (!porChave.TryGetValue((c.IdLocalizacao ?? i.Idlocalizacao, c.IdItem), out var row))
                return BadRequest("Material não faz parte da fotografia dessa localização.");
            row.SaldoFisico = c.SaldoFisico;
            row.Observacao = c.Observacao?.Trim();
        }
        if (dto.Concluir && rows.Any(c => !c.SaldoFisico.HasValue))
            return BadRequest("Confira todos os materiais antes de concluir.");

        try
        {
            if (dto.Concluir)
            {
                // Novos rascunhos usam a tabela de contagem; remove apenas divergências rascunhadas no fluxo antigo.
                foreach (var d in i.Divergencia.ToList())
                {
                    i.Divergencia.Remove(d);
                    if (!await db.Inventarios.AnyAsync(x => x.Idinventario != id && x.Divergencia.Any(o => o.IdDivergencia == d.IdDivergencia))
                        && !await db.Alertas.AnyAsync(a => a.IdDivergencia == d.IdDivergencia))
                        db.Divergencia.Remove(d);
                }
                foreach (var row in rows.Where(x => (long)x.SaldoFisico!.Value != x.SaldoSistema))
                    i.Divergencia.Add(new Divergencium { Iditem = row.IdItem, Idlocalizacao = row.IdLocalizacao,
                        SaldoFisico = row.SaldoFisico!.Value, SaldoSistema = checked((uint)row.SaldoSistema), Descricao = row.Observacao ?? "" });

                var agora = DateTime.Now;
                if (i.Divergencia.Count == 0) { i.StatusI = "F"; i.DatahoraFim = agora; }
                else i.StatusI = "P";

                await db.SaveChangesAsync();
                if (i.StatusI == "P")
                {
                    var ids = i.Divergencia.Select(d => d.Iditem).Distinct().ToArray();
                    var itens = await db.Items.AsNoTracking().Where(x => ids.Contains(x.Iditem)).ToDictionaryAsync(x => x.Iditem);
                    foreach (var d in i.Divergencia)
                    {
                        var item = itens[d.Iditem];
                        var diferenca = (long)d.SaldoFisico - d.SaldoSistema!.Value;
                        db.Alertas.Add(new AlertaBanco {
                            Chave = $"inventario:{id}:{d.IdDivergencia}", Tipo = "divergencia_inventario",
                            Estado = "aberto", DetectadoEm = agora, Gravidade = diferenca < 0 ? "critico" : "atencao",
                            Titulo = diferenca < 0 ? "Falta identificada no inventário" : "Sobra identificada no inventário",
                            Descricao = item.DescricaoItem + " · Inventário #" + id, IdItem = d.Iditem,
                            IdLocalizacao = d.Idlocalizacao, Endereco = Endereco(locais[d.Idlocalizacao]), Unidade = item.Unidade,
                            IdInventario = id, IdDivergencia = d.IdDivergencia, SaldoSistema = d.SaldoSistema,
                            QuantidadeContada = d.SaldoFisico, Diferenca = diferenca, ObservacaoInventario = d.Descricao
                        });
                    }
                }
            }
            await db.SaveChangesAsync();
            var resposta = await Detalhe(i);
            await tx.CommitAsync();
            return Ok(resposta);
        }
        catch (DbUpdateException) { return Conflict("Não foi possível gravar as ocorrências."); }
    }

    // Chamado após salvar a contramedida, antes de confirmar a transação que altera o estoque.
    public static async Task FinalizarSeRegularizado(BdAlmoxarifadoContext db, int id)
    {
        var i = await db.Inventarios.Include(x => x.Divergencia).SingleOrDefaultAsync(x => x.Idinventario == id && x.StatusI == "P");
        if (i == null || i.Divergencia.Count == 0) return;
        var tratadas = await db.Alertas.Where(a => a.Tipo == "divergencia_inventario" && a.IdInventario == id &&
                a.IdDivergencia.HasValue && a.Estado == "resolvido" && a.Contramedidas.Any(c => c.Movimento != null))
            .Select(a => a.IdDivergencia!.Value).Distinct().ToListAsync();
        if (i.Divergencia.All(d => tratadas.Contains(d.IdDivergencia)))
        {
            i.StatusI = "F";
            i.DatahoraFim = DateTime.Now;
            await db.SaveChangesAsync();
        }
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("{id:int}/cancelar")]
    public async Task<IActionResult> Cancelar(int id)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var i = await db.Inventarios.FindAsync(id);
        if (i == null) return NotFound();
        if (i.DatahoraFim != null || i.StatusI != "A")
            return Conflict("Só é possível cancelar um inventário ainda em contagem, antes de enviar as divergências.");
        i.StatusI = "C"; i.DatahoraFim = DateTime.Now;
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return NoContent();
    }
}
public record EstanteInventario(string Sala, int IdEstante);
public record IniciarInventario(int IdFuncionario, List<EstanteInventario>? Estantes = null, int? IdLocalizacao = null);
public record ContagemInventario(int IdItem, int? SaldoFisico, string? Observacao, int? IdLocalizacao = null);
public record ResultadoInventario(List<ContagemInventario> Contagens, bool Concluir);
