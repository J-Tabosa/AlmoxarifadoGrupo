using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class CategoriumController : ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public CategoriumController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<CategoriumDTO>> GetCategorias()
        {
            var categoria = await _context.Categoria.ToListAsync();

            return Ok(categoria);
        } // Fim do método GetAll

        [HttpGet("{id}")]
        public async Task<ActionResult<CategoriumDTO>> GetCategoria(int id)
        {
            var categoria = await _context.Categoria
                .Where(c => c.Idcategoria == id)
                .Select(c => new CategoriumDTO
                {
                    idCategoria = c.Idcategoria,
                    Tipo = c.Tipo
                }).ToListAsync();

            return Ok(categoria);
        } // Fim do método GetCategoria

        [HttpPost]
        public async Task<ActionResult<CategoriumDTO>> PostCategoria(CategoriumDTO dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Tipo) || dto.Tipo.Trim().Length > 45) return BadRequest("Informe uma categoria válida.");
            if (await _context.Categoria.AnyAsync(c => c.Tipo == dto.Tipo.Trim())) return Conflict("Já existe uma categoria com este nome.");
            var categoria = new Categorium
            {
                Tipo = dto.Tipo.Trim()
            };

            if (dto.Tipo == null)
            {
                return BadRequest($"Os atributos devem ser preenchidos.");
            }

            _context.Categoria.Add(categoria);

            await _context.SaveChangesAsync();

            var response = new CategoriumDTO
            {
                idCategoria = categoria.Idcategoria,
                Tipo = categoria.Tipo
            };

            return CreatedAtAction(
                nameof(GetCategorias),
                new {id = categoria.Idcategoria}, response);
        } // Fim do método PostCategoria

        [HttpPut("{id}")]
        public async Task<ActionResult<CategoriumDTO>> PutCategoria(CategoriumDTO dto, int id)
        {
            var categoria = await _context.Categoria
                .FirstOrDefaultAsync(c => c.Idcategoria == id);

            if (categoria == null)
            {
                return NotFound($"Categoria não encontrada.");
            }

            if (dto.idCategoria != 0 && dto.idCategoria != id) return BadRequest("O ID não pode ser alterado.");
            if (string.IsNullOrWhiteSpace(dto.Tipo) || dto.Tipo.Trim().Length > 45) return BadRequest("Informe uma categoria válida.");
            if (await _context.Categoria.AnyAsync(c => c.Idcategoria != id && c.Tipo == dto.Tipo.Trim())) return Conflict("Já existe uma categoria com este nome.");
            categoria.Tipo = dto.Tipo.Trim();

            if(dto.Tipo == null)
            {
                return BadRequest($"Os atributos devem ser preenchindos.");
            }

            await _context.SaveChangesAsync();

            return NoContent();
        } // Fim do método PostCategoria

        [HttpDelete("{id}")]
        public async Task<ActionResult<CategoriumDTO>> DeleteCategoria(int id)
        {
            var categoria = await _context.Categoria
                .FirstOrDefaultAsync(c => c.Idcategoria == id);

            if (categoria == null)
            {
                return NotFound($"Categoria não encontrada.");
            }

            if (await _context.Items.AnyAsync(i => i.Idcategoria == id)) return Conflict("Há itens vinculados a esta categoria.");
            _context.Categoria.Remove(categoria);

            await _context.SaveChangesAsync();

            return NoContent();
        } // Fim do método Delete
    }
}