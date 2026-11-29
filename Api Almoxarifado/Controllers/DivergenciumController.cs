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
            var divergencia = new Divergencium
            {
                IdDivergencia = dto.idDivergencia,
                Iditem = dto.idItem,
                Idlocalizacao = dto.idLocalizacao,
                SaldoFisico = dto.saldoFisico,
                Descricao = dto.Descricao
            };

            if (dto.idItem == 0 || dto.idLocalizacao == 0 || dto.Descricao == null)
            {
                return BadRequest($"Preencha todos os atributos.");
            }

            _context.Divergencia.Add(divergencia);

            await _context.SaveChangesAsync();

            var response = new DivergenciumDTO
            {
                idDivergencia = dto.idDivergencia,
                idItem = dto.idItem,
                idLocalizacao = dto.idLocalizacao,
                saldoFisico = dto.saldoFisico,
                Descricao = dto.Descricao
            };

            return CreatedAtAction(
                nameof(GetDivergencias),
                new { id = dto.idDivergencia },
                response);
        } // Fim do método PostDivergencia

        [HttpPut("{id}")]
        public async Task<ActionResult<DivergenciumDTO>> PutDivergencia(int id, DivergenciumDTO dto)
        {
            var divergencia = await _context.Divergencia
                .FirstOrDefaultAsync(d => d.IdDivergencia == id);

            if (divergencia == null)
            {
                return NotFound($"Divergência não encontrada.");
            }

            divergencia.IdDivergencia = dto.idDivergencia;
            divergencia.Iditem = dto.idItem;
            divergencia.Idlocalizacao = dto.idLocalizacao;
            divergencia.SaldoFisico = dto.saldoFisico;
            divergencia.Descricao = dto.Descricao;

            if (dto.idItem == 0 || dto.idLocalizacao == 0 || dto.Descricao == null)
            {
                return BadRequest($"Preencha todos os atributos.");
            }

            await _context.SaveChangesAsync();

            return NoContent();
        } // Fim do método PutDivergencia

        [HttpDelete("{id}")]
        public async Task<ActionResult<DivergenciumDTO>> DeleteDivergencia(int id)
        {
            var divergencia = await _context.Divergencia
                .FirstOrDefaultAsync(d => d.IdDivergencia == id);

            if (divergencia == null)
            {
                return NotFound();
            }

            _context.Divergencia.Remove(divergencia);

            await _context.SaveChangesAsync();

            return NoContent();
        } // Fim do método DeleteDivergencia
    }
}