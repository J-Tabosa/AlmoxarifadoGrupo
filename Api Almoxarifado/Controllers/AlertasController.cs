using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using MySqlConnector;
using Api_Almoxarifado.Models;
using System.Data;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/Alertas")]
public class AlertasController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public AlertasController(BdAlmoxarifadoContext context) => db = context;
    private static string Endereco(Localizacao l) => l.DescricaoL ?? $"{l.Sala} / {l.Andar} / {l.Posicao}";

    private IQueryable<AlertaBanco> ConsultarAlertas() =>
        db.Alertas.Include(a => a.Contramedidas).ThenInclude(c => c.Movimento);

    private async Task<List<AlertaBanco>> Sincronizar()
    {
        var alertas = await ConsultarAlertas().ToListAsync();
        var estoques = await db.Estoques.AsNoTracking().Include(e => e.Item).Include(e => e.Localizacao).ToListAsync();
        var baixos = estoques.Where(e => e.Item.StatusIt == "A" && e.Localizacao.StatusL == "A" && e.EMinimo > 0 && e.Saldo < e.EMinimo).ToList();
        var chaves = new HashSet<string>();
        foreach (var e in baixos)
        {
            var chave = $"min:{e.Iditem}:{e.Idlocalizacao}";
            chaves.Add(chave);
            var a = alertas.FirstOrDefault(x => x.Chave == chave && x.Estado == "aberto");
            if (a == null)
            {
                a = new AlertaBanco { Chave = chave, Tipo = "estoque_minimo", Estado = "aberto", DetectadoEm = DateTime.Now, IdItem = e.Iditem, IdLocalizacao = e.Idlocalizacao };
                alertas.Add(a); db.Alertas.Add(a);
            }
            a.Gravidade = e.Saldo == 0 ? "critico" : "atencao";
            a.Titulo = e.Saldo == 0 ? "Estoque zerado" : "Estoque abaixo do mínimo";
            a.Descricao = $"{e.Item.DescricaoItem}: saldo {e.Saldo} {e.Item.Unidade} abaixo do mínimo {e.EMinimo}.";
            a.Endereco = Endereco(e.Localizacao); a.Unidade = e.Item.Unidade;
            a.Saldo = e.Saldo; a.Minimo = e.EMinimo; a.Maximo = e.EMaximo;
        }
        foreach (var a in alertas.Where(x => x.Tipo == "estoque_minimo" && x.Estado == "aberto" && !chaves.Contains(x.Chave)))
        {
            var e = estoques.FirstOrDefault(x => x.Iditem == a.IdItem && x.Idlocalizacao == a.IdLocalizacao);
            a.Estado = "resolvido"; a.ResolvidoEm = DateTime.Now;
            if (e != null && e.Item.StatusIt == "A" && e.Localizacao.StatusL == "A" && e.EMinimo > 0 && e.Saldo >= e.EMinimo)
            { a.Saldo = e.Saldo; a.Minimo = e.EMinimo; a.Maximo = e.EMaximo; a.MotivoEncerramento = "Saldo igual ou superior ao mínimo."; }
            else a.MotivoEncerramento = "Vínculo inativo, removido ou sem mínimo configurado.";
        }
        // Só importa divergências históricas que ainda não possuem alerta.
        // Inventários recém-encerrados já foram gravados pela rotina de contagem.
        var pendenciasLegadas = await (from i in db.Inventarios.AsNoTracking()
            where i.StatusI == "F" && i.DatahoraFim != null
            from d in i.Divergencia
            where !db.Alertas.Any(a => a.IdInventario == i.Idinventario &&
                a.IdDivergencia == d.IdDivergencia && a.Tipo == "divergencia_inventario")
            select new { i.Idinventario, i.DatahoraFim, d.IdDivergencia, d.Iditem,
                d.Idlocalizacao, d.SaldoFisico, d.SaldoSistema, d.Descricao }).ToListAsync();
        var chavesExistentes = alertas.Select(a => a.Chave).ToHashSet();
        foreach (var d in pendenciasLegadas)
        {
            var chave = $"inventario:{d.Idinventario}:{d.IdDivergencia}";
            if (!chavesExistentes.Add(chave)) continue;
            var e = estoques.FirstOrDefault(e => e.Iditem == d.Iditem && e.Idlocalizacao == d.Idlocalizacao);
            if (e == null) continue;
            // Registros antigos sem saldo de referência não recebem diferença inventada.
            long? diferenca = d.SaldoSistema.HasValue ? (long)d.SaldoFisico - d.SaldoSistema.Value : null;
            var a = new AlertaBanco { Chave = chave, Tipo = "divergencia_inventario", Estado = "aberto", DetectadoEm = d.DatahoraFim!.Value,
                Gravidade = diferenca < 0 ? "critico" : "atencao",
                Titulo = diferenca == null ? "Divergência histórica" : diferenca < 0 ? "Falta identificada no inventário" : "Sobra identificada no inventário",
                Descricao = e.Item.DescricaoItem + " · Inventário #" + d.Idinventario, IdItem = d.Iditem, IdLocalizacao = d.Idlocalizacao,
                Endereco = Endereco(e.Localizacao), Unidade = e.Item.Unidade, IdInventario = d.Idinventario, IdDivergencia = d.IdDivergencia,
                SaldoSistema = d.SaldoSistema, QuantidadeContada = d.SaldoFisico, Diferenca = diferenca, ObservacaoInventario = d.Descricao };
            alertas.Add(a); db.Alertas.Add(a);
        }
        return alertas;
    }
    private async Task<IActionResult> Resposta(List<AlertaBanco> alertas)
    {
        var ids = alertas.Where(a => a.IdInventario.HasValue).Select(a => a.IdInventario!.Value).Distinct().ToArray();
        var inventarios = ids.Length == 0 ? new Dictionary<int, Inventario>()
            : await db.Inventarios.AsNoTracking().Where(i => ids.Contains(i.Idinventario))
                .ToDictionaryAsync(i => i.Idinventario);
        var idsFuncionarios = inventarios.Values.Select(i => i.Idfuncionario).Distinct().ToArray();
        var funcionarios = idsFuncionarios.Length == 0 ? new Dictionary<int, string>()
            : (await db.Funcionarios.AsNoTracking().Where(f => idsFuncionarios.Contains(f.Idfuncionario))
                .Select(f => new { f.Idfuncionario, f.NomeFu }).ToListAsync()).GroupBy(f => f.Idfuncionario)
                .ToDictionary(g => g.Key, g => g.First().NomeFu);
        return Ok(alertas.OrderByDescending(x => x.Estado == "aberto").ThenByDescending(x => x.Gravidade == "critico")
            .ThenByDescending(x => x.Id).Select(a =>
            {
                var inv = a.IdInventario.HasValue ? inventarios.GetValueOrDefault(a.IdInventario.Value) : null;
                var ajusteDisponivel = a.Estado == "aberto" && inv?.StatusI == "P" && inv.DatahoraFim == null
                    && a.Diferenca.HasValue && a.Diferenca.Value != 0;
                long? quantidadePendente = ajusteDisponivel
                    ? Math.Abs(a.Diferenca!.Value) - a.Contramedidas.Sum(c => (long)(c.Movimento?.Quantidade ?? 0))
                    : null;
                return new {
                    a.Id, a.Chave, a.Tipo, a.Gravidade, a.Estado, a.DetectadoEm, a.ResolvidoEm, a.MotivoEncerramento,
                    a.Titulo, a.Descricao, a.IdItem, a.IdLocalizacao, a.Endereco, a.Unidade, a.Saldo, a.Minimo, a.Maximo,
                    a.IdInventario, a.IdDivergencia, a.SaldoSistema, a.QuantidadeContada, a.Diferenca, a.ObservacaoInventario,
                    ajusteDisponivel, quantidadePendente,
                    responsavelSugerido = inv == null ? null : funcionarios.GetValueOrDefault(inv.Idfuncionario),
                    estanteBloqueada = inv?.StatusI == "P" && inv.DatahoraFim == null,
                    contramedidas = a.Contramedidas.OrderByDescending(c => c.Id).Select(c => new {
                       c.Id, c.IdAlerta, c.Descricao, c.Responsavel, c.Tipo, dataRegistro = c.RegistradaEm,
                       quantidade = c.Movimento?.Quantidade
                    }).ToList()
                };
            }).ToList());
    }

    [HttpGet("movimentos-inventario")]
    public async Task<IActionResult> MovimentosInventario()
    {
        var rows = await (from m in db.Set<ContramedidaMovimento>().AsNoTracking()
            join c in db.Contramedidas.AsNoTracking() on m.IdContramedida equals c.Id
            join a in db.Alertas.AsNoTracking() on c.IdAlerta equals a.Id
            join i in db.Items.AsNoTracking() on a.IdItem equals i.Iditem
            orderby c.RegistradaEm descending, c.Id descending
            select new {
                idContramedida = c.Id, idAlerta = a.Id, idInventario = a.IdInventario, a.IdItem,
                descricaoItem = i.DescricaoItem, a.IdLocalizacao, a.Endereco, c.Tipo, m.Quantidade, a.Unidade,
                dataRegistro = c.RegistradaEm, c.Responsavel, c.Descricao
            }).ToListAsync();
        return Ok(rows);
    }

    // Consulta somente leitura: a tela ainda consegue mostrar ocorrências e
    // contramedidas persistidas mesmo quando uma sincronização não termina.
    [HttpGet]
    public Task<IActionResult> ListarSalvos() => LerAlertasSalvos();

    private async Task<IActionResult> LerAlertasSalvos() =>
        await Resposta(await ConsultarAlertas().AsNoTracking().ToListAsync());

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("sincronizar")]
    public async Task<IActionResult> Listar()
    {
        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var alertas = await Sincronizar();
            await db.SaveChangesAsync();
            var resposta = await Resposta(alertas);
            await tx.CommitAsync();
            return resposta;
        }
        catch (Exception erro) when (CodigoMySql(erro) is 1205 or 1213)
        {
            return Conflict("O estoque está sendo atualizado por outra operação. Tente atualizar os alertas novamente.");
        }
    }
    // Prepara também o retorno antes do commit. Se a consulta que monta a
    // resposta falhar, o ajuste e a liberação não ficam confirmados sem recibo.
    private async Task<IActionResult> ConfirmarRegistro(IDbContextTransaction tx)
    {
        var resposta = await Resposta(await ConsultarAlertas().AsNoTracking().ToListAsync());
        await tx.CommitAsync();
        return resposta;
    }

    private static int? CodigoMySql(Exception erro)
    {
        for (Exception? causa = erro; causa != null; causa = causa.InnerException)
            if (causa is MySqlException mysql) return mysql.Number;
        return null;
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("{id}/contramedidas")]
    public async Task<IActionResult> Contramedida(int id, AcaoAlerta dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Descricao) || dto.Descricao.Length > 600 ||
            string.IsNullOrWhiteSpace(dto.Responsavel) || dto.Responsavel.Length > 100 ||
            dto.Tipo is not ("entrada" or "saida"))
            return BadRequest("Informe a descrição, o responsável e o tipo da contramedida.");

        try
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            // Consultar/regularizar o alerta corrente é independente de sincronizar
            // todos os alertas e estoques do depósito.
            var alerta = await ConsultarAlertas().SingleOrDefaultAsync(a => a.Id == id);
            if (alerta == null) return NotFound("Alerta não encontrado.");
            var descricao = dto.Descricao.Trim();
            var responsavel = dto.Responsavel.Trim();
            var chave = dto.ChaveOperacao == Guid.Empty ? null : dto.ChaveOperacao;

            if (chave != null)
            {
                var anterior = await db.Set<ContramedidaMovimento>().AsNoTracking().Include(m => m.Contramedida)
                    .SingleOrDefaultAsync(m => m.ChaveOperacao == chave.Value);
                if (anterior != null)
                {
                    var medida = anterior.Contramedida;
                    if (medida.IdAlerta != id || medida.Tipo != dto.Tipo || medida.Responsavel != responsavel ||
                        medida.Descricao != descricao || anterior.Quantidade != dto.Quantidade)
                        return Conflict("Este código já foi usado com outros dados. Atualize o alerta.");
                    return await ConfirmarRegistro(tx);
                }
            }

            if (alerta.Estado != "aberto") return Conflict("Alerta não está mais aberto.");
            var inventario = alerta.IdInventario.HasValue ? await db.Inventarios.FindAsync(alerta.IdInventario.Value) : null;
            var pendente = alerta.Tipo == "divergencia_inventario" && inventario?.StatusI == "P" && inventario.DatahoraFim == null;
            var contramedida = new ContramedidaBanco { Descricao = descricao, Responsavel = responsavel,
                Tipo = dto.Tipo, RegistradaEm = DateTime.Now };
            if (pendente)
            {
                if (await db.Database.SqlQueryRaw<long>(
                    "SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = 'estoque'").SingleAsync() > 0)
                    return Conflict("Há triggers no estoque. Alinhe a atualização do saldo antes de registrar o ajuste.");
                if (chave == null)
                    return BadRequest("Não foi possível identificar esta tentativa de ajuste. Reabra a contramedida e tente novamente.");
                if (!dto.Quantidade.HasValue || dto.Quantidade.Value <= 0)
                    return BadRequest("Informe uma quantidade inteira positiva para o ajuste.");
                if (!alerta.Diferenca.HasValue || alerta.Diferenca.Value == 0 || !alerta.SaldoSistema.HasValue ||
                    !alerta.QuantidadeContada.HasValue)
                    return Conflict("A divergência não tem referência de estoque suficiente para ajuste.");
                var tipoEsperado = alerta.Diferenca.Value > 0 ? "entrada" : "saida";
                if (dto.Tipo != tipoEsperado) return BadRequest("O tipo da correção deve acompanhar a diferença apurada.");
                var estoque = await db.Estoques.SingleOrDefaultAsync(e => e.Iditem == alerta.IdItem && e.Idlocalizacao == alerta.IdLocalizacao);
                if (estoque == null) return Conflict("O vínculo de estoque auditado não foi encontrado.");
                var aplicado = alerta.Contramedidas.Sum(c => (long)(c.Movimento?.Quantidade ?? 0));
                var sinal = tipoEsperado == "entrada" ? 1 : -1;
                var alvo = (long)alerta.QuantidadeContada.Value;
                var saldo = (long)estoque.Saldo;
                if (saldo != (long)alerta.SaldoSistema.Value + sinal * aplicado)
                    return Conflict("O saldo mudou fora deste inventário. Não foi aplicado outro ajuste.");
                var restante = sinal * (alvo - saldo);
                if (restante <= 0 || dto.Quantidade.Value > restante)
                    return BadRequest("A quantidade ultrapassa a diferença pendente.");
                estoque.Saldo = checked((uint)(saldo + sinal * (long)dto.Quantidade.Value));
                contramedida.Movimento = new ContramedidaMovimento { ChaveOperacao = chave.Value, Quantidade = dto.Quantidade.Value };
                if (estoque.Saldo == alvo)
                {
                    alerta.Estado = "resolvido"; alerta.ResolvidoEm = DateTime.Now;
                    alerta.MotivoEncerramento = "Saldo reconciliado pelas contramedidas do inventário.";
                }
            }
            else if (dto.Quantidade != null || chave != null)
                return Conflict("Este alerta não autoriza movimentar saldo pelo inventário.");

            alerta.Contramedidas.Add(contramedida);
            await db.SaveChangesAsync();
            if (pendente && alerta.Estado == "resolvido")
                await InventarioController.FinalizarSeRegularizado(db, inventario!.Idinventario);
            return await ConfirmarRegistro(tx);
        }
        catch (Exception erro) when (CodigoMySql(erro) is 1205 or 1213)
        {
            return Conflict("Outra operação está tratando este estoque. Tente novamente sem alterar os dados do ajuste.");
        }
        catch (DbUpdateException erro) when (CodigoMySql(erro) is not (1054 or 1146))
        {
            return Conflict("O ajuste não foi gravado. Confira os vínculos do estoque e tente novamente.");
        }
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("{id}/encerrar")]
    public async Task<IActionResult> Encerrar(int id, EncerrarAlerta dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Motivo) || dto.Motivo.Length > 600) return BadRequest("Informe o resultado da conferência.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var alertas = await Sincronizar();
        var alerta = alertas.FirstOrDefault(x => x.Id == id && x.Estado == "aberto" && x.Tipo == "divergencia_inventario");
        if (alerta == null || !alerta.Contramedidas.Any(c => c.Tipo is "entrada" or "saida"))
            return Conflict("Registre uma contramedida antes de encerrar.");
        if (alerta.IdInventario.HasValue && await db.Inventarios.AnyAsync(i => i.Idinventario == alerta.IdInventario.Value && i.DatahoraFim == null))
            return Conflict("Uma divergência de inventário em andamento precisa ser regularizada pelo ajuste de estoque.");
        alerta.Estado = "resolvido"; alerta.ResolvidoEm = DateTime.Now; alerta.MotivoEncerramento = dto.Motivo.Trim();
        await db.SaveChangesAsync();
        var resposta = await Resposta(alertas);
        await tx.CommitAsync();
        return resposta;
    }
}
public record AcaoAlerta(string Descricao, string Responsavel, string Tipo, int? Quantidade, Guid? ChaveOperacao);
public record EncerrarAlerta(string Motivo);
