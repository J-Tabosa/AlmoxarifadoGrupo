using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class RequisicaoController: ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public RequisicaoController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<RequisicaoDTO>> GetRequisicoes()
        {
            var requisicao = await _context.Requisicaos
                .Include(r => r.RequisicaoItems)
                .Select(r => new RequisicaoDTO
                {
                    idRequisicao = r.Idrequisicao,
                    idFuncionario = r.Idfuncionario,
                    datahoraS = r.DatahoraS,
                    Justificativa = r.Justificativa,
                    tipoS = r.TipoS,

                    RequisicaoItems = r.RequisicaoItems.Select(ri => new RequisicaoItemDTO
                    {
                        idItem = ri.Iditem,
                        idRequisicao = ri.Idrequisicao,
                        quantidadeS = ri.QuantidadeS,

                        Item = new ItemPostDTO {
                            idItem = ri.Iditem,
                            idCategoria = ri.Item.Idcategoria,
                            descricaoItem = ri.Item.DescricaoItem,
                            Unidade = ri.Item.Unidade,
                            statusIt = ri.Item.StatusIt,
                        }
                    }).ToList()
                }).ToListAsync();

            if (requisicao == null)
            {
                return BadRequest($"Nenhuma requisição feita.");
            }

            return Ok(requisicao);
        } // Fim do método GetRequisicoes

        [HttpGet("{id}")]
        public async Task<ActionResult<RequisicaoDTO>> GetRequisicao(int id)
        {
            var requisicao = await _context.Requisicaos
                .Where(r => r.Idrequisicao == id)
                .Include(r => r.RequisicaoItems)
                .Select(r => new RequisicaoDTO
                {
                    idRequisicao = r.Idrequisicao,
                    idFuncionario = r.Idfuncionario,
                    datahoraS = r.DatahoraS,
                    Justificativa = r.Justificativa,
                    tipoS = r.TipoS,

                    RequisicaoItems = r.RequisicaoItems.Select(ri => new RequisicaoItemDTO
                    {
                        idItem = ri.Iditem,
                        idRequisicao = ri.Idrequisicao,
                        quantidadeS = ri.QuantidadeS,

                        Item = new ItemPostDTO
                        {
                            idItem = ri.Iditem,
                            idCategoria = ri.Item.Idcategoria,
                            descricaoItem = ri.Item.DescricaoItem,
                            Unidade = ri.Item.Unidade,
                            statusIt = ri.Item.StatusIt,
                        }
                    }).ToList()
                }).ToListAsync();

            if (requisicao == null)
            {
                return BadRequest($"Requisição não encontrada.");
            }

            return Ok(requisicao);
        } // Fim do método GetRequisicao

        [HttpPost]
        public async Task<ActionResult<RequisicaoPostDTO>> PostRequisicao(RequisicaoPostDTO dto)
        {
            return Conflict("Use a API de movimentações integradas para preservar o saldo e o histórico.");
        } // Fim do método PostRequisicao

        [HttpPut("{id}")]
        public async Task<ActionResult<RequisicaoPostDTO>> PutRequisicao(int id, RequisicaoPostDTO dto)
        {
            return Conflict("Use a API de movimentações integradas para preservar o saldo e o histórico.");
        } // Fim do método PutRequisicao

        [HttpDelete("{id}")]
        public async Task<ActionResult<RequisicaoPostDTO>> DeleteRequisicao(int id)
        {
            return Conflict("Use a API de movimentações integradas para preservar o saldo e o histórico.");
        } // Fim do método DeleteRequisicao
    }
}