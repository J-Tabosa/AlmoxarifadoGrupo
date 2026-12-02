using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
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

    private async Task<List<AlertaBanco>> Sincronizar()
    {
        var alertas = await db.Alertas.Include(a => a.Contramedidas).ToListAsync();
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
        var inventarios = await db.Inventarios.AsNoTracking().Where(i => i.StatusI == "F" && i.DatahoraFim != null)
            .Include(i => i.Divergencia).ToListAsync();
        foreach (var i in inventarios)
        foreach (var d in i.Divergencia)
        {
            var chave = $"inventario:{i.Idinventario}:{d.IdDivergencia}";
            if (alertas.Any(a => a.Chave == chave)) continue;
            var e = estoques.FirstOrDefault(e => e.Iditem == d.Iditem && e.Idlocalizacao == d.Idlocalizacao);
            if (e == null) continue;
            // Registros antigos sem saldo de referência não recebem diferença inventada.
            long? diferenca = d.SaldoSistema.HasValue ? (long)d.SaldoFisico - d.SaldoSistema.Value : null;
            var a = new AlertaBanco { Chave = chave, Tipo = "divergencia_inventario", Estado = "aberto", DetectadoEm = i.DatahoraFim!.Value,
                Gravidade = diferenca < 0 ? "critico" : "atencao",
                Titulo = diferenca == null ? "Divergência histórica" : diferenca < 0 ? "Falta identificada no inventário" : "Sobra identificada no inventário",
                Descricao = e.Item.DescricaoItem + " · Inventário #" + i.Idinventario, IdItem = d.Iditem, IdLocalizacao = d.Idlocalizacao,
                Endereco = Endereco(e.Localizacao), Unidade = e.Item.Unidade, IdInventario = i.Idinventario, IdDivergencia = d.IdDivergencia,
                SaldoSistema = d.SaldoSistema, QuantidadeContada = d.SaldoFisico, Diferenca = diferenca, ObservacaoInventario = d.Descricao };
            alertas.Add(a); db.Alertas.Add(a);
        }
        return alertas;
    }
    private static IEnumerable<AlertaBanco> Ordenar(List<AlertaBanco> a) =>
        a.OrderByDescending(x => x.Estado == "aberto").ThenByDescending(x => x.Gravidade == "critico").ThenByDescending(x => x.Id);

    [HttpPost("sincronizar")]
    public async Task<IActionResult> Listar()
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var a = await Sincronizar();
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Ok(Ordenar(a));
    }
    [HttpPost("{id}/contramedidas")]
    public async Task<IActionResult> Contramedida(int id, AcaoAlerta dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Descricao) || dto.Descricao.Length > 600 ||
            string.IsNullOrWhiteSpace(dto.Responsavel) || dto.Responsavel.Length > 100 || dto.Situacao is not ("planejada" or "executada"))
            return BadRequest("Informe ação, responsável e situação válidos.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var a = await Sincronizar();
        var alerta = a.FirstOrDefault(x => x.Id == id && x.Estado == "aberto");
        if (alerta == null) return Conflict("Alerta não está mais aberto.");
        alerta.Contramedidas.Add(new ContramedidaBanco { Descricao = dto.Descricao.Trim(), Responsavel = dto.Responsavel.Trim(),
            Prazo = dto.Prazo, Situacao = dto.Situacao, RegistradaEm = DateTime.Now });
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Ok(Ordenar(a));
    }
    [HttpPost("{id}/encerrar")]
    public async Task<IActionResult> Encerrar(int id, EncerrarAlerta dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Motivo) || dto.Motivo.Length > 600) return BadRequest("Informe o resultado da conferência.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var a = await Sincronizar();
        var alerta = a.FirstOrDefault(x => x.Id == id && x.Estado == "aberto" && x.Tipo == "divergencia_inventario");
        if (alerta == null || !alerta.Contramedidas.Any(c => c.Situacao == "executada")) return Conflict("Registre contramedida executada antes de encerrar.");
        alerta.Estado = "resolvido"; alerta.ResolvidoEm = DateTime.Now; alerta.MotivoEncerramento = dto.Motivo.Trim();
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Ok(Ordenar(a));
    }
}
public record AcaoAlerta(string Descricao, string Responsavel, DateOnly? Prazo, string Situacao);
public record EncerrarAlerta(string Motivo);
