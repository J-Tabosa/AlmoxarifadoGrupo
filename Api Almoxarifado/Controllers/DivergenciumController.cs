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
    }
}