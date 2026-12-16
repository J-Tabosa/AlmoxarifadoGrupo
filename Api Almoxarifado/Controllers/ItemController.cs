using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Authorization;
using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ItemController : ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public ItemController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<ItemDTO>>> GetItens()
        {
            var item = await _context.Items
                .Select(i => new ItemDTO
                {
                    idItem = i.Iditem,
                    idCategoria = i.Idcategoria,
                    descricaoItem = i.DescricaoItem,
                    Unidade = i.Unidade,
                    statusIt = i.StatusIt,
                    IMinimo = i.IMinimo,
                    IMaximo = i.IMaximo,

                    Categoria = i.Categoria != null ? i.Categoria.Tipo : null,

                    Estoque = i.Estoques.Select(e => new ItemEstoqueLeituraDTO
                    {
                        IdItem = e.Iditem,
                        IdLocalizacao = e.Idlocalizacao,
                        Saldo = e.Saldo,
                        EMaximo = e.EMaximo,
                        EMinimo = e.EMinimo,
                        Localizacao = e.Localizacao == null ? null : new LocalizacaoDTO
                        {
                            idLocalizacao = e.Idlocalizacao, Sala = e.Localizacao.Sala, Andar = e.Localizacao.Andar,
                            Posicao = e.Localizacao.Posicao, IdEstante = e.Localizacao.IdEstante, statusL = e.Localizacao.StatusL, descricaoL = e.Localizacao.DescricaoL
                        }
                    }).ToList()

                }).ToListAsync();

            return Ok(item);
        } // Fim do método GetItens

        [HttpGet("{id}")]
        public async Task<ActionResult<ItemDTO>> GetItem(int id)
        {
            var item = await _context.Items
                .Where(i => i.Iditem == id)
                .Select(i => new ItemDTO
                {
                    idItem = i.Iditem,
                    idCategoria = i.Idcategoria,
                    descricaoItem = i.DescricaoItem,
                    Unidade = i.Unidade,
                    statusIt = i.StatusIt,
                    IMinimo = i.IMinimo,
                    IMaximo = i.IMaximo,
                    Categoria = i.Categoria != null ? i.Categoria.Tipo : null,
                    Estoque = i.Estoques.Select(e => new ItemEstoqueLeituraDTO
                    {
                        IdItem = e.Iditem,
                        IdLocalizacao = e.Idlocalizacao,
                        Saldo = e.Saldo,
                        EMaximo = e.EMaximo,
                        EMinimo = e.EMinimo,
                        Localizacao = e.Localizacao == null ? null : new LocalizacaoDTO
                        {
                            idLocalizacao = e.Idlocalizacao, Sala = e.Localizacao.Sala, Andar = e.Localizacao.Andar,
                            Posicao = e.Localizacao.Posicao, IdEstante = e.Localizacao.IdEstante, statusL = e.Localizacao.StatusL, descricaoL = e.Localizacao.DescricaoL
                        }
                    }).ToList()
                })
                .FirstOrDefaultAsync();

                if (item == null)
                {
                    return NotFound("Item não encontrado.");
                }
                

            return Ok(item);
        }

        // Item e seus limites são salvos em uma única operação; saldo não vem do formulário.
        [Authorize(Policy = Acesso.Operacao)]
        [HttpPost]
        public async Task<ActionResult<ItemPostDTO>> ItemPost(ItemPostDTO dto)
        {
            await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            if (await _context.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Há inventário aberto.");
            var erro = await ValidarCadastro(dto);
            if (erro != null) return BadRequest(erro);
            var item = new Item
            {
                Idcategoria = dto.idCategoria,
                DescricaoItem = dto.descricaoItem.Trim(),
                Unidade = dto.Unidade,
                StatusIt = dto.statusIt,
                IMinimo = dto.IMinimo ?? 0,
                IMaximo = dto.IMaximo ?? 0
            };
            foreach (var config in dto.Estoques ?? new List<ItemEstoqueConfigDTO>())
                item.Estoques.Add(new Estoque { Idlocalizacao = config.IdLocalizacao, Saldo = 0,
                    EMinimo = config.EMinimo, EMaximo = config.EMaximo });
            _context.Items.Add(item);
            try { await _context.SaveChangesAsync(); await tx.CommitAsync(); }
            catch (DbUpdateException) { return Conflict("Não foi possível gravar o item. Confira os vínculos e restrições do banco."); }
            dto.idItem = item.Iditem;
            return CreatedAtAction(nameof(GetItem), new { id = item.Iditem }, dto);
        }

        [Authorize(Policy = Acesso.Operacao)]
        [HttpPut("{id}")]
        public async Task<IActionResult> PutItem(int id, ItemPostDTO dto)
        {
            await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            if (await _context.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Há inventário aberto.");
            var item = await _context.Items.Include(i => i.Estoques).ThenInclude(e => e.Divergencia)
                .FirstOrDefaultAsync(i => i.Iditem == id);
            if (item == null) return NotFound("Item não encontrado.");
            if (dto.idItem != 0 && dto.idItem != id) return BadRequest("O ID não pode ser alterado.");
            dto.IMinimo ??= item.IMinimo;
            dto.IMaximo ??= item.IMaximo;
            var erro = await ValidarCadastro(dto);
            if (erro != null) return BadRequest(erro);
            if (dto.Estoques != null)
            {
                var desejados = dto.Estoques.ToDictionary(e => e.IdLocalizacao);
                var removidos = item.Estoques.Where(e => !desejados.ContainsKey(e.Idlocalizacao)).ToList();
                if (removidos.Any(e => e.Saldo > 0 || e.Divergencia.Any()) || removidos.Count > 0 && (await _context.Entrada.AnyAsync(e => e.Iditem == id) || await _context.RequisicaoItems.AnyAsync(e => e.Iditem == id)))
                    return Conflict("Não é possível remover localização com saldo ou divergências registradas.");
                foreach (var existente in item.Estoques.Where(e => desejados.ContainsKey(e.Idlocalizacao)))
                {
                    var config = desejados[existente.Idlocalizacao];
                    if (config.EMaximo > 0 && existente.Saldo > (uint)config.EMaximo)
                        return BadRequest("O máximo não pode ser inferior ao saldo atual.");
                    existente.EMinimo = config.EMinimo;
                    existente.EMaximo = config.EMaximo;
                    desejados.Remove(existente.Idlocalizacao);
                }
                _context.Estoques.RemoveRange(removidos);
                foreach (var config in desejados.Values)
                    item.Estoques.Add(new Estoque { Idlocalizacao = config.IdLocalizacao, Saldo = 0,
                        EMinimo = config.EMinimo, EMaximo = config.EMaximo });
            }
            item.Idcategoria = dto.idCategoria;
            item.DescricaoItem = dto.descricaoItem.Trim();
            item.Unidade = dto.Unidade;
            item.StatusIt = dto.statusIt;
            item.IMinimo = dto.IMinimo.Value;
            item.IMaximo = dto.IMaximo.Value;
            try { await _context.SaveChangesAsync(); await tx.CommitAsync(); }
            catch (DbUpdateException) { return Conflict("Não foi possível atualizar o item. Confira os vínculos do banco."); }
            return NoContent();
        }

        private async Task<string?> ValidarCadastro(ItemPostDTO dto)
        {
            if (string.IsNullOrWhiteSpace(dto.descricaoItem) || dto.descricaoItem.Trim().Length > 100 ||
                !System.Text.RegularExpressions.Regex.IsMatch(dto.Unidade ?? "", @"\A[A-Z][A-Z0-9]?\z") ||
                !new[] { "A", "I" }.Contains(dto.statusIt))
                return "Informe descrição, unidade e situação válidas.";
            if (!await _context.Categoria.AnyAsync(c => c.Idcategoria == dto.idCategoria))
                return "Selecione uma categoria existente no banco.";
            if (!await _context.Unidades.AnyAsync(u => u.Codigo == dto.Unidade))
                return "Selecione uma unidade existente no catálogo.";

            var minimoTotal = dto.IMinimo ?? 0;
            var maximoTotal = dto.IMaximo ?? 0;
            if (minimoTotal < 0 || maximoTotal < 0 || (maximoTotal != 0 && maximoTotal < minimoTotal))
                return "Informe limites totais não negativos. Se definido, o máximo deve ser pelo menos o mínimo.";
            if (dto.Estoques == null) return null;
            if (dto.Estoques.Any(e => e.IdLocalizacao <= 0 || e.EMinimo < 0 || e.EMaximo < e.EMinimo) ||
                dto.Estoques.Select(e => e.IdLocalizacao).Distinct().Count() != dto.Estoques.Count)
                return "Informe localizações únicas e limites inteiros válidos.";
            var ids = dto.Estoques.Select(e => e.IdLocalizacao).ToList();
            if (await _context.Localizacaos.CountAsync(l => ids.Contains(l.Idlocalizacao)) != ids.Count)
                return "Uma das localizações não existe no banco.";
            return null;
        }

        [HttpDelete("{id}")]
        public async Task<ActionResult<ItemDTO>> DeleteItem(int id)
        {
            await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            if (await _context.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Há inventário aberto.");
            var item = await _context.Items
                .FirstOrDefaultAsync(i => i.Iditem == id);

            if (item == null)
            {
                return NotFound($"Item não encontrado.");
            }

            if (await _context.Entrada.AnyAsync(e => e.Iditem == id) ||
                await _context.Set<RequisicaoItem>().AnyAsync(e => e.Iditem == id) ||
                await _context.Estoques.AnyAsync(e => e.Iditem == id))
                return Conflict("O item possui estoque ou movimentações vinculadas.");
            _context.Items.Remove(item);
            try { await _context.SaveChangesAsync(); await tx.CommitAsync(); }
            catch (DbUpdateException) { return Conflict("O item está vinculado a outros registros."); }

            return NoContent();
        } // Fim do método DeleteItem

    } // Fim do da controller ItemController

} // Fim do NameSpace