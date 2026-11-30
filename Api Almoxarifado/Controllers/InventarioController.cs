using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class InventarioController: ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public InventarioController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<Inventario>> GetInventarios()
        {
            var inventario = await _context.Inventarios
                .Select(i => new Inventario
                {
                    Idinventario = i.Idinventario,
                    Idfuncionario = i.Idfuncionario,
                    Idlocalizacao = i.Idlocalizacao,
                    DatahoraInicio = i.DatahoraInicio,
                    DatahoraFim = i.DatahoraFim,
                    StatusI = i.StatusI,

                    Localizacao = new Localizacao
                    {
                        Idlocalizacao = i.Idlocalizacao,
                        Andar = i.Localizacao.Andar,
                        Sala = i.Localizacao.Sala,
                        Posicao = i.Localizacao.Posicao,
                        StatusL = i.Localizacao.StatusL,
                        DescricaoL = i.Localizacao.DescricaoL,
                    },

                    Divergencia = i.Divergencia.Select(d => new Divergencium
                    {
                        IdDivergencia = d.IdDivergencia,
                        Iditem = d.Iditem,
                        Idlocalizacao = d.Idlocalizacao,
                        SaldoFisico = d.SaldoFisico,
                        Descricao = d.Descricao,
                    }).ToList()
                }).ToListAsync();
            if ( inventario == null)
            {
                return NotFound($"Nenhum inventário encontrado.");
            }

            return Ok(inventario);
        } // Fim do método GetInventarios

        [HttpGet("{id}")]
        public async Task<ActionResult<Inventario>> GetInventario(int id)
        {
            var inventario = await _context.Inventarios
                .Select(i => new Inventario
                {
                    Idinventario = i.Idinventario,
                    Idfuncionario = i.Idfuncionario,
                    Idlocalizacao = i.Idlocalizacao,
                    DatahoraInicio = i.DatahoraInicio,
                    DatahoraFim = i.DatahoraFim,
                    StatusI = i.StatusI,

                    Localizacao = new Localizacao
                    {
                        Idlocalizacao = i.Idlocalizacao,
                        Andar = i.Localizacao.Andar,
                        Sala = i.Localizacao.Sala,
                        Posicao = i.Localizacao.Posicao,
                        StatusL = i.Localizacao.StatusL,
                        DescricaoL = i.Localizacao.DescricaoL,
                    },

                    Divergencia = i.Divergencia.Select(d => new Divergencium
                    {
                        IdDivergencia = d.IdDivergencia,
                        Iditem = d.Iditem,
                        Idlocalizacao = d.Idlocalizacao,
                        SaldoFisico = d.SaldoFisico,
                        Descricao = d.Descricao,
                    }).ToList()
                }).FirstOrDefaultAsync(i => i.Idinventario == id);

            if (inventario == null)
            {
                return NotFound($"Inventário não encontrado.");
            }

            return Ok(inventario);
        } // Fim do método GetInventario

        [HttpPost]
        public async Task<ActionResult<InventarioDTO>> PostInventario(InventarioDTO dto)
        {
            var inventario = new Inventario
            {
                Idinventario = dto.idInventario,
                Idfuncionario = dto.idFuncionario,
                Idlocalizacao = dto.idLocalizacao,
                DatahoraInicio = dto.dataHorarioInicio,
                DatahoraFim = dto.dataHoraFim,
                StatusI = dto.statusI,
            };

            if (dto.idFuncionario == 0 || dto.idLocalizacao == 0 || dto.statusI == null)
            {
                return BadRequest($"Preencha todos os atributos.");
            }

            _context.Inventarios.Add(inventario);

            await _context.SaveChangesAsync();

            var response = new InventarioDTO
            {
                idInventario = dto.idInventario,
                idFuncionario = dto.idFuncionario,
                idLocalizacao = dto.idLocalizacao,
                statusI = dto.statusI,
                dataHorarioInicio = dto.dataHorarioInicio,
                dataHoraFim = dto.dataHoraFim,
            };

            return CreatedAtAction(
                nameof(GetInventarios),
                new {id = dto.idInventario},
                response);
        } // Fim do método PostInventario

        [HttpPut("{id}")]
        public async Task<ActionResult<InventarioDTO>> PutInventario(int id, InventarioDTO dto)
        {
            var inventario = await _context.Inventarios
                .FirstOrDefaultAsync(i => i.Idinventario == id);

            if (inventario == null)
            {
                return NotFound($"Inventário não encontrado.");
            }

            inventario.Idinventario = dto.idInventario;
            inventario.Idlocalizacao = dto.idLocalizacao;
            inventario.Idfuncionario = dto.idFuncionario;
            inventario.DatahoraInicio = dto.dataHorarioInicio;
            inventario.DatahoraFim = dto.dataHoraFim;
            inventario.StatusI = dto.statusI;

            if (dto.idFuncionario == 0 || dto.idLocalizacao == 0 || dto.statusI == null)
            {
                return BadRequest($"Preencha todos os atributos.");
            }

            await _context.SaveChangesAsync();

            return NoContent();
        } // Fim do método PutInventario

        [HttpDelete]
        public async Task<ActionResult<InventarioDTO>> DelteInventario(int id)
        {
            var inventario = await _context.Inventarios
                .FirstOrDefaultAsync(i => i.Idinventario == id);

            if (inventario == null)
            {
                return NotFound($"Inventário não encontrado.");
            }

            _context.Inventarios.Remove(inventario);

            await _context.SaveChangesAsync();  

            return NoContent(); 
        } // Fim do método DeleteInventarios
    }
}