using System.Data;
using Api_Almoxarifado.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/Relatorios")]
public class RelatoriosController(BdAlmoxarifadoContext db) : ControllerBase
{
    private IQueryable<Requisicao> RequisicoesComBaixa(DateTime de, DateTime ate) =>
        db.Requisicaos.Where(r => r.DatahoraS >= de && r.DatahoraS < ate && r.Idalmoxarife != null
            && !r.RequisicaoItems.Any(i => i.Idlocalizacao == null));

    private static bool PeriodoValido(DateOnly inicio, DateOnly fim) =>
        fim.DayNumber - inicio.DayNumber is >= 0 and < 366 &&
        fim <= DateOnly.FromDateTime(DateTime.Today) && inicio.Year >= 1002;

    [HttpGet("Movimentos")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Movimentos(DateOnly inicio, DateOnly fim, [FromQuery] int[] itens,
        CancellationToken ct)
    {
        if (!PeriodoValido(inicio, fim))
            return BadRequest("Escolha de 1 a 366 dias, terminando até hoje.");
        if (itens.Length > 100 || itens.Any(i => i <= 0))
            return BadRequest("Informe até 100 identificadores de material válidos.");

        var de = inicio.ToDateTime(TimeOnly.MinValue);
        var ate = fim.AddDays(1).ToDateTime(TimeOnly.MinValue);
        await using var leitura = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var recebimentos = db.Entrada.Where(e => e.DatahoraE >= de && e.DatahoraE < ate);
        var baixas = from r in RequisicoesComBaixa(de, ate)
                     join f in db.Funcionarios on r.Idfuncionario equals f.Idfuncionario
                     join i in db.RequisicaoItems on r.Idrequisicao equals i.Idrequisicao
                     select new { r, f.Idsetor, i };
        if (itens.Length > 0)
        {
            recebimentos = recebimentos.Where(e => itens.Contains(e.Iditem));
            baixas = baixas.Where(s => itens.Contains(s.i.Iditem));
        }
        var entradas = await recebimentos.Select(e => new {
            id = e.Identrada, data = e.DatahoraE, item = e.Iditem, local = e.Idlocalizacao,
            origem = e.Idfornecedor, quantidade = e.QuantidadeE, lote = e.NumLote
        }).ToListAsync(ct);
        var saidas = await baixas.Select(s => new {
            id = s.r.Idrequisicao, data = s.r.DatahoraS, item = s.i.Iditem, local = s.i.Idlocalizacao,
            origem = s.Idsetor, quantidade = s.i.QuantidadeS
        }).ToListAsync(ct);
        await leitura.CommitAsync(ct);
        return Ok(new { entradas, saidas });
    }

    // A mesma leitura atende os filtros locais. O histórico anterior só precisa
    // de totais por material, sem datas, fornecedores ou setores individuais.
    [HttpGet]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Resumo(DateOnly inicio, DateOnly fim, CancellationToken ct)
    {
        var hoje = DateOnly.FromDateTime(DateTime.Today);
        int dias = fim.DayNumber - inicio.DayNumber + 1;
        if (!PeriodoValido(inicio, fim))
            return BadRequest("Escolha de 1 a 366 dias, terminando até hoje.");

        var de = inicio.ToDateTime(TimeOnly.MinValue);
        var ate = fim.AddDays(1).ToDateTime(TimeOnly.MinValue);
        var anterior = de.AddDays(-dias);
        var validadeMaxima = hoje.AddDays(30);
        var amanha = DateTime.Today.AddDays(1);

        // Garante que o saldo e os movimentos sejam da mesma versão do banco.
        await using var leitura = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var itens = await db.Items.Select(i => new {
            id = i.Iditem, nome = i.DescricaoItem, categoria = i.Categoria.Tipo, i.Unidade,
            ativo = i.StatusIt == "A", minimo = i.IMinimo, maximo = i.IMaximo
        }).ToListAsync(ct);

        var estoques = await db.Estoques.Select(e => new {
            item = e.Iditem, local = e.Idlocalizacao, e.Saldo, minimo = e.EMinimo, maximo = e.EMaximo
        }).ToListAsync(ct);
        var locais = await db.Localizacaos.Where(l => l.Estoques.Any() || l.Inventarios.Any())
            .Select(l => new { id = l.Idlocalizacao, l.Sala, l.IdEstante, l.Andar, l.Posicao,
                l.DescricaoL, ativo = l.StatusL == "A" }).ToListAsync(ct);

        var entradas = await db.Entrada
            .Where(e => e.DatahoraE >= anterior && e.DatahoraE < ate)
            .GroupBy(e => new { item = e.Iditem, dia = e.DatahoraE < de ? anterior : e.DatahoraE.Date,
                origem = e.DatahoraE < de ? 0 : e.Idfornecedor })
            .Select(g => new { g.Key.item, g.Key.dia, g.Key.origem, linhas = g.Count(),
                quantidade = g.Sum(e => (long)e.QuantidadeE) }).ToListAsync(ct);

        // Mesma regra de baixaAplicada de MovimentacoesController. Uma única
        // origem ausente invalida a requisição inteira, inclusive as demais linhas.
        var baixas = from r in RequisicoesComBaixa(anterior, ate)
                     join f in db.Funcionarios on r.Idfuncionario equals f.Idfuncionario
                     join i in db.RequisicaoItems on r.Idrequisicao equals i.Idrequisicao
                     select new { i.Iditem, r.DatahoraS, f.Idsetor, i.QuantidadeS };
        var saidas = await baixas
            .GroupBy(s => new { item = s.Iditem, dia = s.DatahoraS < de ? anterior : s.DatahoraS.Date,
                origem = s.DatahoraS < de ? 0 : s.Idsetor })
            .Select(g => new { g.Key.item, g.Key.dia, g.Key.origem, linhas = g.Count(),
                quantidade = g.Sum(s => (long)s.QuantidadeS) }).ToListAsync(ct);

        var setores = await db.Setors.Select(s => new { id = s.Idsetor, nome = s.NomeSetor }).ToListAsync(ct);
        var fornecedores = await db.Fornecedors.Select(f => new {
            id = f.Idfornecedor, nome = f.NomeFo, ativo = f.StatusFo == "A",
            uf = f.Endereco.OrderBy(e => e.Idendereco).Select(e => e.Estado).FirstOrDefault()
        }).ToListAsync(ct);

        // As saídas não registram lote. Esta lista orienta a conferência física.
        var lotes = await db.Entrada.Where(e => e.DatahoraE < amanha &&
                e.DataValidade >= hoje && e.DataValidade <= validadeMaxima)
            .Select(e => new { item = e.Iditem, local = e.Idlocalizacao, fornecedor = e.Idfornecedor,
                lote = e.NumLote, validade = e.DataValidade }).Distinct().ToListAsync(ct);

        var inventarios = await db.Inventarios.AsNoTracking()
            .Where(i => i.StatusI != "C" && (i.DatahoraFim == null ||
                (i.DatahoraInicio >= de && i.DatahoraInicio < ate)))
            .Select(i => new { id = i.Idinventario, inicio = i.DatahoraInicio, fim = i.DatahoraFim,
                status = i.StatusI, local = i.Idlocalizacao,
                divergencias = i.Divergencia.Select(d => new { item = d.Iditem, local = d.Idlocalizacao,
                    sistema = d.SaldoSistema, fisico = d.SaldoFisico }).ToList()
            }).ToListAsync(ct);
        await leitura.CommitAsync(ct);
        return Ok(new { hoje, itens, estoques, locais, entradas, saidas, setores, fornecedores, lotes, inventarios });
    }
}
