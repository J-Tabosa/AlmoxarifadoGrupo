using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using System.Data;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/Movimentacoes")]
public class MovimentacoesController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public MovimentacoesController(BdAlmoxarifadoContext context) => db = context;

    // Nunca acumula duas rotinas de movimentação (triggers instalados e API).
    private async Task<bool> HaTriggersDeEstoque() =>
        await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE IN ('entrada','requisicao','requisicao_item','estoque')").SingleAsync() > 0;
    private Task<bool> LocalBloqueado(int id) => db.LocalizacoesBloqueadas().AnyAsync(l => l == id);
    private Task<bool> AlgumLocalBloqueado(IEnumerable<int> ids)
    {
        var locais = ids.Distinct().ToArray();
        return db.LocalizacoesBloqueadas().AnyAsync(l => locais.Contains(l));
    }
    private const string ErroLocalBloqueado = "Esta posição está em inventário e não pode receber entradas ou saídas até a liberação.";
    private async Task<bool> FuncionarioAtivo(int id) => await db.Funcionarios.CountAsync(f => f.Idfuncionario == id) == 1 && await db.Funcionarios.AnyAsync(f => f.Idfuncionario == id && f.StatusFu == "A");
    private static object? Coordenadas(Localizacao? l) => l == null ? null : new {
        idLocalizacao = l.Idlocalizacao, l.Sala, l.IdEstante, l.Andar, l.Posicao
    };
    private static string Endereco(Localizacao? l) => l == null ? "Origem/destino não registrado" :
        l.IdEstante.HasValue ? $"ID {l.Idlocalizacao} · Grupo {l.Sala} / Estante {l.IdEstante} / Andar {l.Andar} / Posição {l.Posicao}" :
        l.DescricaoL ?? $"{l.Sala} / {l.Andar} / {l.Posicao}";

    [HttpGet("entradas")]
    public async Task<IActionResult> Entradas()
    {
        var rows = await db.Entrada.AsNoTracking().Include(e => e.Item).Include(e => e.Fornecedor).OrderByDescending(e => e.Identrada).ToListAsync();
        var locais = await db.Localizacaos.AsNoTracking().ToDictionaryAsync(l => l.Idlocalizacao);
        return Ok(rows.Select(e => new {
            idEntrada = e.Identrada, idItem = e.Iditem, idFuncionario = e.Idfuncionario, idFornecedor = e.Idfornecedor,
            idLocalizacao = e.Idlocalizacao, quantidade = e.QuantidadeE, dataHoraE = e.DatahoraE, lote = e.NumLote,
            validade = e.DataValidade, tipoE = e.TipoE, descricaoItem = e.Item.DescricaoItem, unidade = e.Item.Unidade,
            nomeFornecedor = e.Fornecedor.NomeFo, endereco = Endereco(e.Idlocalizacao.HasValue ? locais.GetValueOrDefault(e.Idlocalizacao.Value) : null),
            localizacao = Coordenadas(e.Idlocalizacao.HasValue ? locais.GetValueOrDefault(e.Idlocalizacao.Value) : null)
        }));
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("entradas")]
    public async Task<IActionResult> Entrada(EntradaIntegrada dto)
    {
        if (dto.Quantidade <= 0 || dto.IdLocalizacao <= 0 || dto.DataHoraE == default ||
            string.IsNullOrWhiteSpace(dto.Lote) || dto.Lote.Length > 45 || string.IsNullOrWhiteSpace(dto.TipoE) || dto.TipoE.Length > 45 ||
            (dto.Validade.HasValue && dto.Validade.Value < DateOnly.FromDateTime(dto.DataHoraE)))
            return BadRequest("Informe quantidade, lote, tipo, endereço e datas válidos.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await HaTriggersDeEstoque()) return Conflict("Há triggers nas tabelas de movimentação. Alinhe o cálculo de saldo com o responsável pelo banco antes de movimentar.");
        if (await LocalBloqueado(dto.IdLocalizacao)) return Conflict(ErroLocalBloqueado);
        if (!await FuncionarioAtivo(dto.IdFuncionario) || !await db.Fornecedors.AnyAsync(f => f.Idfornecedor == dto.IdFornecedor && f.StatusFo == "A"))
            return BadRequest("Selecione funcionário e fornecedor ativos.");
        if (!await db.Items.AnyAsync(i => i.Iditem == dto.IdItem && i.StatusIt == "A") ||
            !await db.Localizacaos.AnyAsync(l => l.Idlocalizacao == dto.IdLocalizacao && l.StatusL == "A"))
            return BadRequest("Material ou localização indisponível.");
        if (await db.Estoques.AnyAsync(e => e.Idlocalizacao == dto.IdLocalizacao && e.Iditem != dto.IdItem && e.Saldo > 0))
            return Conflict("Esta posição já contém outro material.");
        var estoque = await db.Estoques.FindAsync(dto.IdItem, dto.IdLocalizacao);
        if (estoque == null)
        {
            if (!dto.EMinimo.HasValue || !dto.EMaximo.HasValue || dto.EMinimo < 0 || dto.EMaximo < dto.EMinimo)
                return BadRequest("Configure os limites mínimo e máximo na primeira entrada.");
            estoque = new Estoque { Iditem = dto.IdItem, Idlocalizacao = dto.IdLocalizacao, EMinimo = dto.EMinimo.Value, EMaximo = dto.EMaximo.Value };
            db.Estoques.Add(estoque);
        }
        var saldo = (long)estoque.Saldo + dto.Quantidade;
        if (saldo > uint.MaxValue || (estoque.EMaximo > 0 && saldo > estoque.EMaximo))
            return BadRequest("A entrada ultrapassa o saldo máximo permitido.");
        estoque.Saldo = (uint)saldo;
        var entrada = new Entradum { Iditem = dto.IdItem, Idlocalizacao = dto.IdLocalizacao, Idfuncionario = dto.IdFuncionario,
            Idfornecedor = dto.IdFornecedor, QuantidadeE = dto.Quantidade, NumLote = dto.Lote.Trim(), TipoE = dto.TipoE.Trim(),
            DatahoraE = dto.DataHoraE, DataValidade = dto.Validade };
        db.Entrada.Add(entrada);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Entrada não gravada. Confira vínculos e concorrência."); }
        return Ok(new { idEntrada = entrada.Identrada });
    }

    [HttpGet("saidas")]
    public async Task<IActionResult> Saidas()
    {
        var rows = await db.Requisicaos.AsNoTracking().Include(r => r.RequisicaoItems).ThenInclude(i => i.Item)
            .OrderByDescending(r => r.Idrequisicao).ToListAsync();
        var locais = await db.Localizacaos.AsNoTracking().ToDictionaryAsync(l => l.Idlocalizacao);
        var funcionarios = await db.Funcionarios.AsNoTracking().Select(f => new {
            idFuncionario = f.Idfuncionario, nomeFu = f.NomeFu, cargo = f.Cargo, idSetor = f.Idsetor,
            setor = new { idSetor = f.Idsetor, nomeSetor = f.Setor.NomeSetor }
        }).ToListAsync();
        return Ok(rows.Select(r => new {
            idRequisicao = r.Idrequisicao, idFuncionario = r.Idfuncionario, idAlmoxarife = r.Idalmoxarife ?? 0,
            dataHoraS = r.DatahoraS, justificativa = r.Justificativa, tipoS = r.TipoS,
            funcionario = funcionarios.FirstOrDefault(f => f.idFuncionario == r.Idfuncionario),
            almoxarife = funcionarios.FirstOrDefault(f => f.idFuncionario == r.Idalmoxarife),
            baixaAplicada = r.Idalmoxarife.HasValue && r.RequisicaoItems.Count > 0 && r.RequisicaoItems.All(i => i.Idlocalizacao.HasValue),
            itens = r.RequisicaoItems.Select(i => new { idItem = i.Iditem, idLocalizacao = i.Idlocalizacao,
                quantidadeS = i.QuantidadeS, descricaoItem = i.Item.DescricaoItem, unidade = i.Item.Unidade,
                endereco = Endereco(i.Idlocalizacao.HasValue ? locais.GetValueOrDefault(i.Idlocalizacao.Value) : null),
                localizacao = Coordenadas(i.Idlocalizacao.HasValue ? locais.GetValueOrDefault(i.Idlocalizacao.Value) : null) })
        }));
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("saidas")]
    public async Task<IActionResult> CriarSaida(SaidaIntegrada dto) => await SalvarSaida(null, dto);
    [HttpPut("saidas/{id}")]
    public async Task<IActionResult> AtualizarSaida(int id, SaidaIntegrada dto) => await SalvarSaida(id, dto);

    private async Task<IActionResult> SalvarSaida(int? id, SaidaIntegrada dto)
    {
        if (dto.Itens == null || dto.Itens.Count == 0 || dto.Itens.Any(i => i.IdLocalizacao <= 0 || i.QuantidadeS <= 0) ||
            dto.Itens.Select(i => i.IdItem).Distinct().Count() != dto.Itens.Count || dto.DataHoraS == default ||
            string.IsNullOrWhiteSpace(dto.Justificativa) || dto.Justificativa.Length > 100 ||
            dto.TipoS is not ("consumo" or "perda" or "avaria")) return BadRequest("Confira os dados e as quantidades da requisição.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await HaTriggersDeEstoque()) return Conflict("Há triggers nas tabelas de movimentação. Alinhe o cálculo de saldo com o responsável pelo banco antes de movimentar.");
        if (!await FuncionarioAtivo(dto.IdFuncionario) || !await FuncionarioAtivo(dto.IdAlmoxarife)) return BadRequest("Funcionários ativos obrigatórios.");
        var req = id.HasValue ? await db.Requisicaos.Include(r => r.RequisicaoItems).FirstOrDefaultAsync(r => r.Idrequisicao == id.Value) : new Requisicao();
        if (req == null) return NotFound();
        if (id.HasValue && (!req.Idalmoxarife.HasValue || req.RequisicaoItems.Count == 0 || req.RequisicaoItems.Any(i => !i.Idlocalizacao.HasValue)))
            return Conflict("Requisição antiga sem origem comprovada: somente consulta.");
        if (id.HasValue && req.Idfuncionario != dto.IdFuncionario) return BadRequest("Não altere o solicitante desta requisição.");
        if (await AlgumLocalBloqueado(req.RequisicaoItems.Select(i => i.Idlocalizacao!.Value).Concat(dto.Itens.Select(i => i.IdLocalizacao))))
            return Conflict(ErroLocalBloqueado);
        var deltas = new Dictionary<(int Item, int Local), long>();
        foreach (var i in req.RequisicaoItems)
        {
            var key = (i.Iditem, i.Idlocalizacao!.Value);
            deltas[key] = deltas.GetValueOrDefault(key) + i.QuantidadeS;
        }
        foreach (var i in dto.Itens)
        {
            if (!await db.Items.AnyAsync(x => x.Iditem == i.IdItem && x.StatusIt == "A")) return BadRequest("Item inativo ou inexistente.");
            var key = (i.IdItem, i.IdLocalizacao);
            deltas[key] = deltas.GetValueOrDefault(key) - i.QuantidadeS;
        }
        var erro = await AplicarDeltas(deltas);
        if (erro != null) return Conflict(erro);
        req.Idfuncionario = dto.IdFuncionario; req.Idalmoxarife = dto.IdAlmoxarife;
        req.DatahoraS = dto.DataHoraS; req.TipoS = dto.TipoS; req.Justificativa = dto.Justificativa.Trim();
        // Atualiza linhas existentes sem recriar sua chave primária.
        var novos = dto.Itens.ToDictionary(i => i.IdItem);
        foreach (var antigo in req.RequisicaoItems.ToList())
        {
            if (novos.TryGetValue(antigo.Iditem, out var novo))
            { antigo.Idlocalizacao = novo.IdLocalizacao; antigo.QuantidadeS = novo.QuantidadeS; novos.Remove(antigo.Iditem); }
            else db.RequisicaoItems.Remove(antigo);
        }
        foreach (var i in novos.Values) req.RequisicaoItems.Add(new RequisicaoItem { Iditem = i.IdItem, Idlocalizacao = i.IdLocalizacao, QuantidadeS = i.QuantidadeS });
        if (!id.HasValue) db.Requisicaos.Add(req);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Requisição não gravada; o saldo não foi alterado."); }
        return Ok(new { idRequisicao = req.Idrequisicao });
    }

    private async Task<string?> AplicarDeltas(Dictionary<(int Item, int Local), long> deltas)
    {
        foreach (var (key, delta) in deltas.OrderBy(x => x.Key.Item).ThenBy(x => x.Key.Local))
        {
            if (!await db.Localizacaos.AnyAsync(l => l.Idlocalizacao == key.Local && l.StatusL == "A")) return "Localização inativa ou inexistente.";
            var estoque = await db.Estoques.FindAsync(key.Item, key.Local);
            if (estoque == null) return "Vínculo de estoque não encontrado.";
            var novo = (long)estoque.Saldo + delta;
            if (novo < 0 || novo > uint.MaxValue || (delta > 0 && estoque.EMaximo > 0 && novo > estoque.EMaximo))
                return "Saldo insuficiente ou estorno acima do máximo na localização #" + key.Local;
            if (delta > 0 && await db.Estoques.AnyAsync(e => e.Idlocalizacao == key.Local && e.Iditem != key.Item && e.Saldo > 0))
                return "Não é possível estornar: posição ocupada por outro material.";
            estoque.Saldo = (uint)novo;
        }
        return null;
    }

    [HttpDelete("saidas/{id}")]
    public async Task<IActionResult> ExcluirSaida(int id)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await HaTriggersDeEstoque()) return Conflict("Há triggers nas tabelas de movimentação. Alinhe o cálculo de saldo com o responsável pelo banco antes de movimentar.");
        var req = await db.Requisicaos.Include(r => r.RequisicaoItems).FirstOrDefaultAsync(r => r.Idrequisicao == id);
        if (req == null) return NotFound();
        if (!req.Idalmoxarife.HasValue || req.RequisicaoItems.Count == 0 || req.RequisicaoItems.Any(i => !i.Idlocalizacao.HasValue))
            return Conflict("Registro antigo sem origem comprovada: não é possível estornar.");
        if (await AlgumLocalBloqueado(req.RequisicaoItems.Select(i => i.Idlocalizacao!.Value))) return Conflict(ErroLocalBloqueado);
        var erro = await AplicarDeltas(req.RequisicaoItems.ToDictionary(i => (i.Iditem, i.Idlocalizacao!.Value), i => (long)i.QuantidadeS));
        if (erro != null) return Conflict(erro);
        db.RequisicaoItems.RemoveRange(req.RequisicaoItems);
        db.Requisicaos.Remove(req);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Estorno não realizado."); }
        return NoContent();
    }
}

public record EntradaIntegrada(int IdItem, int IdFuncionario, int IdFornecedor, int IdLocalizacao, int Quantidade,
    DateTime DataHoraE, string Lote, string TipoE, DateOnly? Validade, int? EMinimo, int? EMaximo);
public record SaidaLinhaIntegrada(int IdItem, int IdLocalizacao, int QuantidadeS);
public record SaidaIntegrada(int IdFuncionario, int IdAlmoxarife, DateTime DataHoraS, string Justificativa, string TipoS, List<SaidaLinhaIntegrada> Itens);
