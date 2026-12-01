using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class DivergenciumController : ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public DivergenciumController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<Divergencium>> GetDivergencias()
        {
            var divergencia = await _context.Divergencia
                .Select(d => new Divergencium
                {
                    IdDivergencia = d.IdDivergencia,
                    Iditem = d.Iditem,
                    Idlocalizacao = d.Idlocalizacao,
                    SaldoFisico = d.SaldoFisico,
                    Descricao = d.Descricao,

                    Estoque = new Estoque
                    {
                        Iditem = d.Iditem,
                        Idlocalizacao = d.Estoque.Idlocalizacao,
                        Saldo = d.Estoque.Saldo,
                        EMinimo = d.Estoque.EMinimo,
                        EMaximo = d.Estoque.EMaximo,
                    },

                    Inventarios = d.Inventarios.Select(d => new Inventario
                    {
                        Idinventario = d.Idinventario,
                        Idlocalizacao = d.Idlocalizacao,
                        Idfuncionario = d.Idfuncionario,
                        DatahoraInicio = d.DatahoraInicio,
                        DatahoraFim = d.DatahoraFim,
                        StatusI = d.StatusI,
                    }).ToList(),
                }).ToListAsync();

            if (divergencia == null)
            {
                return NotFound($"Nenhuma Divergência encontrada.");
            }

            return Ok(divergencia);
        } // Fim do método GetDivergencias

        [HttpGet("{id}")]
        public async Task<ActionResult<Divergencium>> GetDivergencia(int id)
        {
            var divergencia = await _context.Divergencia
                .Where(d => d.IdDivergencia == id)
                .Select(d => new Divergencium
                {
                    IdDivergencia = d.IdDivergencia,
                    Iditem = d.Iditem,
                    Idlocalizacao = d.Idlocalizacao,
                    SaldoFisico = d.SaldoFisico,
                    Descricao = d.Descricao,

                    Estoque = new Estoque
                    {
                        Iditem = d.Iditem,
                        Idlocalizacao = d.Estoque.Idlocalizacao,
                        Saldo = d.Estoque.Saldo,
                        EMinimo = d.Estoque.EMinimo,
                        EMaximo = d.Estoque.EMaximo,
                    },

                    Inventarios = d.Inventarios.Select(d => new Inventario
                    {
                        Idinventario = d.Idinventario,
                        Idlocalizacao = d.Idlocalizacao,
                        Idfuncionario = d.Idfuncionario,
                        DatahoraInicio = d.DatahoraInicio,
                        DatahoraFim = d.DatahoraFim,
                        StatusI = d.StatusI,
                    }).ToList(),
                }).FirstOrDefaultAsync();

            if (divergencia == null)
            {
                return NotFound($"Divergência não encontrada.");
            }

            return Ok(divergencia);
        } // Fim do método

        [HttpPost]  
        public async Task<ActionResult<DivergenciumDTO>> PostDivergencia(DivergenciumDTO dto)
        {
            return Conflict("Registre divergências por meio do inventário integrado.");
        } // Fim do método PostDivergencia

        [HttpPut("{id}")]
        public async Task<ActionResult<DivergenciumDTO>> PutDivergencia(int id, DivergenciumDTO dto)
        {
            return Conflict("Registre divergências por meio do inventário integrado.");
        } // Fim do método PutDivergencia

        [HttpDelete("{id}")]
        public async Task<ActionResult<DivergenciumDTO>> DeleteDivergencia(int id)
        {
            return Conflict("Registre divergências por meio do inventário integrado.");
        } // Fim do método DeleteDivergencia
    }
}