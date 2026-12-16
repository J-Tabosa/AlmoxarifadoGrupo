using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Authorization;
using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using System.Text.RegularExpressions;

namespace Api_Almoxarifado.Controllers;

[Route("api/[controller]")]
[ApiController]
public class FornecedorController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    public FornecedorController(BdAlmoxarifadoContext context) => db = context;

    private static object Dto(Fornecedor f)
    {
        var e = f.Endereco.OrderBy(e => e.Idendereco).FirstOrDefault();
        return new { idFornecedor = f.Idfornecedor, idEndereco = e?.Idendereco ?? 0,
            nomeFo = f.NomeFo, cnpj = f.Cnpj, contato = f.Contato, statusFo = f.StatusFo,
            endereco = new { idEndereco = e?.Idendereco ?? 0, cep = e?.Cep ?? "",
                logradouro = e?.Logradouro ?? "", numero = e?.Numero ?? "", complemento = e?.Complemento,
                cidade = e?.Cidade ?? "", bairro = e?.Bairro ?? "", estado = e?.Estado ?? "", pais = e?.Pais ?? "" } };
    }

    [HttpGet]
    public async Task<IActionResult> GetFornecedores() =>
        Ok((await db.Fornecedors.AsNoTracking().Include(f => f.Endereco).ToListAsync()).Select(Dto));

    [HttpGet("{id}")]
    public async Task<IActionResult> GetFornecedor(int id)
    {
        var f = await db.Fornecedors.AsNoTracking().Include(f => f.Endereco).FirstOrDefaultAsync(f => f.Idfornecedor == id);
        return f == null ? NotFound("Fornecedor não encontrado.") : Ok(Dto(f));
    }

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost]
    public async Task<IActionResult> PostFornecedor(FornecedorCadastro dto) => await Salvar(null, dto);

    [Authorize(Policy = Acesso.Operacao)]
    [HttpPut("{id}")]
    public async Task<IActionResult> PutFornecedor(int id, FornecedorCadastro dto) => await Salvar(id, dto);

    private async Task<IActionResult> Salvar(int? id, FornecedorCadastro dto)
    {
        static bool Texto(string? s, int max) => !string.IsNullOrWhiteSpace(s) && s.Trim().Length <= max;
        var e = dto.Endereco;
        if (!Texto(dto.NomeFo, 45) || !Texto(dto.Contato, 60) ||
            !Regex.IsMatch(dto.Cnpj ?? "", "^[0-9]{14}$") || dto.StatusFo is not ("A" or "I") ||
            e == null || !Regex.IsMatch(e.Cep ?? "", "^[0-9]{8}$") ||
            !Texto(e.Logradouro,45) || !Texto(e.Numero,5) || !Texto(e.Cidade,45) ||
            !Texto(e.Bairro,45) || !Texto(e.Estado,45) || !Texto(e.Pais,45) || (e.Complemento?.Length ?? 0) > 60)
            return BadRequest("Confira os dados obrigatórios e os limites do endereço.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Fornecedors.AnyAsync(f => f.Cnpj == dto.Cnpj && (!id.HasValue || f.Idfornecedor != id.Value)))
            return Conflict("Já existe fornecedor com este CNPJ.");
        var fornecedor = id.HasValue
            ? await db.Fornecedors.Include(f => f.Endereco).FirstOrDefaultAsync(f => f.Idfornecedor == id.Value)
            : new Fornecedor();
        if (fornecedor == null) return NotFound("Fornecedor não encontrado.");
        fornecedor.NomeFo = dto.NomeFo.Trim();
        fornecedor.Contato = dto.Contato.Trim();
        fornecedor.Cnpj = dto.Cnpj;
        fornecedor.StatusFo = dto.StatusFo;
        var endereco = fornecedor.Endereco.OrderBy(x => x.Idendereco).FirstOrDefault();
        if (endereco == null) { endereco = new Endereco(); fornecedor.Endereco.Add(endereco); }
        endereco.Cep = e.Cep; endereco.Logradouro = e.Logradouro.Trim(); endereco.Numero = e.Numero.Trim();
        endereco.Complemento = e.Complemento?.Trim(); endereco.Cidade = e.Cidade.Trim(); endereco.Bairro = e.Bairro.Trim();
        endereco.Estado = e.Estado.Trim(); endereco.Pais = e.Pais.Trim();
        if (!id.HasValue) db.Fornecedors.Add(fornecedor);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Não foi possível salvar fornecedor e endereço no banco."); }
        return id.HasValue ? Ok(Dto(fornecedor)) : CreatedAtAction(nameof(GetFornecedor), new { id = fornecedor.Idfornecedor }, Dto(fornecedor));
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteFornecedor(int id)
    {
        var f = await db.Fornecedors.Include(f => f.Endereco).FirstOrDefaultAsync(f => f.Idfornecedor == id);
        if (f == null) return NotFound("Fornecedor não encontrado.");
        if (await db.Entrada.AnyAsync(e => e.Idfornecedor == id)) return Conflict("Fornecedor vinculado a entradas. Inative-o.");
        db.Enderecos.RemoveRange(f.Endereco);
        db.Fornecedors.Remove(f);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { return Conflict("Fornecedor vinculado a outros registros."); }
        return NoContent();
    }
}

public record FornecedorCadastro(string NomeFo, string Contato, string Cnpj, string StatusFo, EnderecoCadastro Endereco);
public record EnderecoCadastro(string Cep, string Logradouro, string Numero, string? Complemento, string Cidade, string Bairro, string Estado, string Pais);
