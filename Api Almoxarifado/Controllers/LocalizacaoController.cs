using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.DTO;

namespace Api_Almoxarifado.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class LocalizacaoController: ControllerBase
    {
        private readonly BdAlmoxarifadoContext _context;

        public LocalizacaoController(BdAlmoxarifadoContext context)
        {
            _context = context;
        }

        private static bool CoordenadasInformadas(LocalizacaoDTO dto) =>
            dto.GrupoNumero.HasValue || dto.IdEstante.HasValue || dto.AndarNumero.HasValue || dto.PosicaoNumero.HasValue;

        [HttpGet]
        public async Task<ActionResult<LocalizacaoDTO>> GetLocalizacoes()
        {
            var localizacao = await _context.Localizacaos
                .Select(l => new LocalizacaoDTO
                {
                    idLocalizacao = l.Idlocalizacao,
                    Andar = l.Andar,
                    Sala = l.Sala,
                    Posicao = l.Posicao,
                    GrupoNumero = l.GrupoNumero, IdEstante = l.IdEstante,
                    AndarNumero = l.AndarNumero, PosicaoNumero = l.PosicaoNumero,
                    statusL = l.StatusL,
                    descricaoL = l.DescricaoL,
                }).ToListAsync();

            if (localizacao == null)
            {
                return NotFound($"Localizações não encontradas.");
            }

            return Ok(localizacao);
        } // Fim do método GetLocalizacoes

        [HttpGet("{id}")]
        public async Task<ActionResult<LocalizacaoDTO>> GetLocalizacao(int id)
        {
            var localizacao = await _context.Localizacaos
                .FirstOrDefaultAsync(l => l.Idlocalizacao == id);

            if (localizacao == null)
            {
                return NotFound($"Localização não encontrada.");
            }

            return Ok(new LocalizacaoDTO
            {
                idLocalizacao = localizacao.Idlocalizacao, Sala = localizacao.Sala,
                Andar = localizacao.Andar, Posicao = localizacao.Posicao,
                GrupoNumero = localizacao.GrupoNumero, IdEstante = localizacao.IdEstante,
                AndarNumero = localizacao.AndarNumero, PosicaoNumero = localizacao.PosicaoNumero,
                statusL = localizacao.StatusL, descricaoL = localizacao.DescricaoL
            });
        } // Fim do método GetLocalizacao

        [HttpPost]
        public async Task<ActionResult<LocalizacaoDTO>> PostLocalizacao(LocalizacaoDTO dto)
        {
            await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            if (dto.Sala?.StartsWith("@") == true || CoordenadasInformadas(dto))
                return BadRequest("Cadastre endereços físicos pelo editor da planta.");
            var localizacao = new Localizacao
            {
                
                Andar = dto.Andar,
                Sala = dto.Sala,
                Posicao = dto.Posicao,
                StatusL = dto.statusL,
                DescricaoL = dto.descricaoL,
            };

            if (string.IsNullOrWhiteSpace(dto.Andar) || dto.Andar.Length > 4 || string.IsNullOrWhiteSpace(dto.Sala) || dto.Sala.Length > 4 || string.IsNullOrWhiteSpace(dto.Posicao) || dto.Posicao.Length > 4 || dto.statusL is not ("A" or "I") || (dto.descricaoL?.Length ?? 0) > 45)
            {
                return BadRequest($"Preencha todos os campos ");
            }

            if (await _context.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Há inventário aberto.");
            if (await _context.Localizacaos.AnyAsync(l => l.GrupoNumero == null && l.Sala == dto.Sala && l.Andar == dto.Andar && l.Posicao == dto.Posicao)) return Conflict("Endereço já cadastrado.");
            _context.Localizacaos.Add(localizacao);

            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            var response = new LocalizacaoDTO
            {
                idLocalizacao = localizacao.Idlocalizacao,
                Andar = dto.Andar,
                Sala= dto.Sala,
                Posicao = dto.Posicao,
                statusL = dto.statusL,
                descricaoL = dto.descricaoL,
            };

            return CreatedAtAction(
                nameof(GetLocalizacao),
                new {id = localizacao.Idlocalizacao},
                response);
        } // Fim do método PostLocalizacao

        [HttpPut("{id}")]
        public async Task<ActionResult<LocalizacaoDTO>> PutLocalizacao(int id, LocalizacaoDTO dto)
        {
            await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var localizacao = await _context.Localizacaos
                .FirstOrDefaultAsync(l => l.Idlocalizacao == id);

            if (localizacao == null)
            {
                return NotFound($"Localização não encontrada.");
            }

            if (localizacao.GrupoNumero.HasValue || localizacao.Sala.StartsWith("@") || dto.Sala?.StartsWith("@") == true || CoordenadasInformadas(dto)) return Conflict("Altere endereços gerados pelo editor de planta.");
            if (dto.idLocalizacao != 0 && dto.idLocalizacao != id) return BadRequest("Não altere o ID da localização.");
            if (await _context.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Há inventário aberto.");
            if (dto.statusL != "A" && await _context.Estoques.AnyAsync(e => e.Idlocalizacao == id && e.Saldo > 0))
                return Conflict("Endereço com saldo não pode ser inativado.");
            if ((dto.Sala != localizacao.Sala || dto.Andar != localizacao.Andar || dto.Posicao != localizacao.Posicao) &&
                (await _context.Estoques.AnyAsync(e => e.Idlocalizacao == id) ||
                 await _context.Entrada.AnyAsync(e => e.Idlocalizacao == id) ||
                 await _context.RequisicaoItems.AnyAsync(e => e.Idlocalizacao == id) ||
                 await _context.Inventarios.AnyAsync(i => i.Idlocalizacao == id)))
                return Conflict("Endereço com estoque ou histórico não pode mudar seus códigos físicos.");
            if (await _context.Localizacaos.AnyAsync(l => l.GrupoNumero == null && l.Idlocalizacao != id && l.Sala == dto.Sala && l.Andar == dto.Andar && l.Posicao == dto.Posicao)) return Conflict("Endereço já cadastrado.");
            localizacao.Andar = dto.Andar;
            localizacao.Sala = dto.Sala;
            localizacao.Posicao = dto.Posicao;
            localizacao.StatusL = dto.statusL;
            localizacao.DescricaoL = dto.descricaoL;


            if (string.IsNullOrWhiteSpace(dto.Andar) || dto.Andar.Length > 4 || string.IsNullOrWhiteSpace(dto.Sala) || dto.Sala.Length > 4 || string.IsNullOrWhiteSpace(dto.Posicao) || dto.Posicao.Length > 4 || dto.statusL is not ("A" or "I") || (dto.descricaoL?.Length ?? 0) > 45)
            {
                return BadRequest($"Preencha todos os campos ");
            }

            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            return NoContent();
        } // Fim do método PutLocalizacao

        [HttpDelete("{id}")]
        public async Task<ActionResult<LocalizacaoDTO>> DeleteLocalizacao(int id)
        {
            await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var localizacao = await _context.Localizacaos
                .FirstOrDefaultAsync(l => l.Idlocalizacao == id);

            if (localizacao == null)
            {
                return NotFound($"Localização não encontrada.");
            }

            if (await _context.Inventarios.AnyAsync(i => i.DatahoraFim == null) || await _context.Estoques.AnyAsync(e => e.Idlocalizacao == id) || await _context.Inventarios.AnyAsync(i => i.Idlocalizacao == id)) return Conflict("Endereço em uso ou inventário aberto.");
            if (localizacao.GrupoNumero.HasValue || localizacao.Sala.StartsWith("@")) return Conflict("Altere endereços gerados pelo editor de planta.");
            _context.Localizacaos.Remove(localizacao);

            try { await _context.SaveChangesAsync(); await tx.CommitAsync(); } catch (DbUpdateException) { return Conflict("Endereço vinculado ao histórico."); }

            return NoContent();
        } // Fim do método DeleteLocalizacao
    }
}