using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class EntradaController: ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public EntradaController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<EntradaDTO>>> GetEntradas()
        {
            var entrada = await _context.Entrada
                .Select(e => new EntradaDTO
                {
                    idEntrada = e.Identrada,
                    idFornecedor = e.Idfornecedor,
                    idFuncionario = e.Idfuncionario,
                    NumLote = e.NumLote,
                    quantidadeE = e.QuantidadeE,
                    dataHoraE = e.DatahoraE,
                    tipoE = e.TipoE,
                    dataValidade = e.DataValidade,

                    nomeFornecedor = e.Fornecedor.NomeFo,
                    descricaoItem = e.Item.DescricaoItem,
                }).ToListAsync();

            if (entrada == null)
            {
                return BadRequest($"Entradas não encontradas.");
            }

            return Ok(entrada);
        } // Fim do método GetEntradas

        [HttpGet("{id}")]
        public async Task<ActionResult<EntradaDTO>> GetEntrada(int id)
        {
            var entrada = await _context.Entrada
                .Where(e => e.Identrada == id)
                .Select(e => new EntradaDTO
                {
                    idEntrada = e.Identrada,
                    idFornecedor = e.Idfornecedor,
                    idFuncionario = e.Idfuncionario,
                    idItem = e.Iditem,
                    NumLote = e.NumLote,
                    quantidadeE = e.QuantidadeE,
                    dataHoraE = e.DatahoraE,
                    tipoE = e.TipoE,
                    dataValidade = e.DataValidade,

                    nomeFornecedor = e.Fornecedor.NomeFo,
                    descricaoItem = e.Item.DescricaoItem,
                }).ToListAsync();

            if (entrada == null)
            {
                return BadRequest($"Entrada não encontrada.");
            }

            return Ok(entrada);
        } // Fim do método GetEntrada

        [HttpPost]
        public async Task<ActionResult<EntradaPostDTO>> PostEntrada(EntradaPostDTO dto)
        {
            return Conflict("Use a API de movimentações integradas para preservar o saldo e o histórico.");
        } // Fim do método PostEntrada

        [HttpPut("{id}")]
        public async Task<ActionResult<EntradaPostDTO>> PutEntrada(int id, EntradaPostDTO dto)
        {
            return Conflict("Use a API de movimentações integradas para preservar o saldo e o histórico.");
        } // Fim do método PutEntrada

        [HttpDelete("{id}")]
        public async Task<ActionResult<EntradaPostDTO>> DeleteEntrada(int id)
        {
            return Conflict("Use a API de movimentações integradas para preservar o saldo e o histórico.");
        } // Fim do método DeleteEntrada
    }
}