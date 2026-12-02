using System.Data;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Api_Almoxarifado.Models;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/Planta")]
public class PlantaController : ControllerBase
{
    private readonly BdAlmoxarifadoContext db;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public PlantaController(BdAlmoxarifadoContext context) => db = context;
    private const int LimiteId = 46655;
    private static string Codigo(int n, int tamanho)
    {
        const string digitos = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        var s = "";
        do { s = digitos[n % 36] + s; n /= 36; } while (n > 0);
        return s.PadLeft(tamanho, '0');
    }
    private static int NumeroGrupo(string key) => key == "central" ? 0 :
        key.StartsWith("grupo-") && int.TryParse(key[6..], out var n) && n > 0 && n <= LimiteId && key == "grupo-" + n ? n : -1;
    private static string Sala(GrupoPlanta g) => "@" + Codigo(NumeroGrupo(g.Key), 3);
    private static string Andar(EstantePlanta s) => Codigo(s.Idlocalizacao, 4);
    private static string Posicao(int nivel, int posicao) => nivel.ToString("D2") + Codigo(posicao, 2);
    private static string Chave(string sala, string andar, string posicao) => sala + "|" + andar + "|" + posicao;
    private static int Nivel(Localizacao l) => l.Posicao.Length == 4 && int.TryParse(l.Posicao[..2], out var n) ? n : -1;
    private static int PosicaoInterna(Localizacao l)
    {
        if (l.Posicao.Length != 4) return -1;
        var a = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".IndexOf(l.Posicao[2]);
        var b = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".IndexOf(l.Posicao[3]);
        return a < 0 || b < 0 ? -1 : 36 * a + b;
    }
    private static PlantaDados? Ler(PlantaConfig? config) => config == null ? null : JsonSerializer.Deserialize<PlantaDados>(config.Dados, Json);
    private static int Niveis(PlantaDados p, EstantePlanta s) => s.ShelfCount ?? p.DefaultShelfCount;
    private static IEnumerable<(GrupoPlanta G, EstantePlanta S)> Estantes(PlantaDados p) =>
        p.Groups.SelectMany(g => g.Slots.Select(s => (g,s)));
    private static string? Validar(PlantaDados p)
    {
        if (p.Groups == null || p.Groups.Count < 1 || p.Groups.Count > 12 || p.DefaultShelfCount < 1 || p.DefaultShelfCount > 30 ||
            p.NextId < 1 || p.NextId > LimiteId + 1 || !p.Groups.Any(g => g.Key == p.ActiveKey))
            return "Configuração de planta inválida.";
        var ids = new HashSet<int>();
        var grupos = new HashSet<int>();
        var nomes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var g in p.Groups)
        {
            if (g.Key == null || NumeroGrupo(g.Key) < 0 || !grupos.Add(NumeroGrupo(g.Key)) ||
                string.IsNullOrWhiteSpace(g.Name) || g.Name.Length > 45 || !nomes.Add(g.Name.Trim()) ||
                g.Rows < 1 || g.Rows > 15 || g.Cols < 1 || g.Cols > 16 ||
                g.Slots == null || g.Archived == null || g.Slots.Count != g.Rows * g.Cols)
                return "Grupo inválido ou repetido.";
            var coords = new HashSet<(int,int)>();
            foreach (var s in g.Slots.Concat(g.Archived))
            {
                if (s.Idlocalizacao < 1 || s.Idlocalizacao >= p.NextId || s.Idlocalizacao > LimiteId || !ids.Add(s.Idlocalizacao) ||
                    s.R < 1 || s.R > 15 || s.C < 1 || s.C > 16 || !coords.Add((s.R,s.C)) ||
                    Niveis(p,s) < 1 || Niveis(p,s) > 30 || (s.Descricao?.Length ?? 0) > 60)
                    return "Estante inválida ou ID repetido.";
            }
            if (g.Slots.Any(s => s.R > g.Rows || s.C > g.Cols) ||
                g.Archived.Any(s => s.R <= g.Rows && s.C <= g.Cols))
                return "Coordenadas da planta inválidas.";
        }
        return null;
    }
    private static string? ValidarIds(PlantaDados anterior, PlantaDados nova)
    {
        if (nova.NextId < anterior.NextId) return "O contador de estantes não pode retroceder.";
        var antigos = anterior.Groups.SelectMany(g => g.Slots.Concat(g.Archived).Select(s => (g,s)))
            .ToDictionary(x => x.s.Idlocalizacao);
        foreach (var g in nova.Groups)
        foreach (var s in g.Slots.Concat(g.Archived))
        {
            if (antigos.TryGetValue(s.Idlocalizacao, out var x))
            {
                if (x.g.Key != g.Key || x.s.R != s.R || x.s.C != s.C) return "Não reutilize IDs de estantes em outros endereços.";
            }
            else if (s.Idlocalizacao < anterior.NextId) return "ID antigo não pode ser reutilizado.";
        }
        return null;
    }
    private static Dictionary<string,(GrupoPlanta G,EstantePlanta S)> Ativas(PlantaDados p) =>
        Estantes(p).Where(x => !x.S.Blocked).ToDictionary(x => Sala(x.G) + "|" + Andar(x.S));
    private static string Descricao(GrupoPlanta g, EstantePlanta s, int nivel, int posicao)
    {
        var texto = $"{g.Name} / {s.R:D2}-{s.C:D2} / P{nivel} / {posicao}";
        return texto.Length > 45 ? texto[..45] : texto;
    }
    private static bool Reservada(Localizacao l) => l.Sala.StartsWith("@");

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var config = await db.Plantas.AsNoTracking().SingleOrDefaultAsync(p => p.Id == 1);
        var inventarios = await db.Inventarios.AsNoTracking().Where(i => i.DatahoraFim == null).Select(i => i.Idlocalizacao).ToListAsync();
        return Ok(new { revisao = config?.Revisao ?? 0, planta = Ler(config), inventarios });
    }

    [HttpPut]
    public async Task<IActionResult> Salvar(PlantaSalvar dto)
    {
        var p = dto.Planta;
        if (p == null) return BadRequest("Informe a planta.");
        var erro = Validar(p);
        if (erro != null) return BadRequest(erro);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Conclua ou cancele o inventário antes de alterar a planta.");
        var config = await db.Plantas.SingleOrDefaultAsync(x => x.Id == 1);
        if ((config?.Revisao ?? 0) != dto.Revisao) return Conflict("A planta foi alterada em outra sessão. Reabra a tela antes de salvar.");
        var anterior = Ler(config);
        if (anterior != null && ValidarIds(anterior,p) is string idErro) return Conflict(idErro);
        var locais = (await db.Localizacaos.ToListAsync()).Where(Reservada).ToList();
        if (anterior == null && locais.Count > 0) return Conflict("Há endereços com prefixo reservado @ no banco sem planta vinculada. Não serão adotados automaticamente.");
        if (locais.GroupBy(l => Chave(l.Sala,l.Andar,l.Posicao),StringComparer.OrdinalIgnoreCase).Any(g => g.Count() > 1))
            return Conflict("Há endereços gerados duplicados. Confira o banco.");
        var ativas = Ativas(p);
        var porCodigo = locais.ToDictionary(l => Chave(l.Sala,l.Andar,l.Posicao), StringComparer.OrdinalIgnoreCase);
        var remover = locais.Where(l => !ativas.TryGetValue(l.Sala + "|" + l.Andar,out var s) ||
            Nivel(l) < 1 || Nivel(l) > Niveis(p,s.S) || PosicaoInterna(l) < 1).ToList();
        var idsRemover = remover.Where(l => l.StatusL == "A").Select(l => l.Idlocalizacao).ToList();
        if (idsRemover.Count > 0 && (await db.Estoques.AnyAsync(e => idsRemover.Contains(e.Idlocalizacao)) ||
            await db.Entrada.AnyAsync(e => e.Idlocalizacao.HasValue && idsRemover.Contains(e.Idlocalizacao.Value)) ||
            await db.RequisicaoItems.AnyAsync(e => e.Idlocalizacao.HasValue && idsRemover.Contains(e.Idlocalizacao.Value)) ||
            await db.Inventarios.AnyAsync(i => idsRemover.Contains(i.Idlocalizacao))))
            return Conflict("Uma estante ou prateleira removida tem estoque ou histórico vinculado. Realocação necessária.");
        foreach (var l in remover) l.StatusL = "I";
        foreach (var l in locais.Except(remover))
        {
            l.StatusL = "A";
            var s = ativas[l.Sala + "|" + l.Andar];
            l.DescricaoL = Descricao(s.G,s.S,Nivel(l),PosicaoInterna(l));
        }
        // Cria a primeira posição de cada prateleira, sem gerar milhares de posições vazias.
        foreach (var (g,s) in ativas.Values)
        for (int nivel = 1; nivel <= Niveis(p,s); nivel++)
        {
            var sala = Sala(g); var andar = Andar(s); var posicao = Posicao(nivel,1);
            if (porCodigo.ContainsKey(Chave(sala,andar,posicao))) continue;
            db.Localizacaos.Add(new Localizacao { Sala = sala, Andar = andar, Posicao = posicao, StatusL = "A",
                DescricaoL = Descricao(g,s,nivel,1) });
        }
        if (config == null) { config = new PlantaConfig { Id = 1 }; db.Plantas.Add(config); }
        config.Revisao++;
        config.Dados = JsonSerializer.Serialize(p,Json);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Não foi possível salvar a planta. Atualize e tente novamente."); }
        return Ok(new { revisao = config.Revisao });
    }

    [HttpPost("posicao")]
    public async Task<IActionResult> GarantirPosicao(PosicaoPlanta dto)
    {
        if (dto.Prateleira < 1 || dto.Posicao < 1 || dto.Posicao > 1295) return BadRequest("Posição inválida (1–1295).");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Há inventário aberto.");
        var p = Ler(await db.Plantas.AsNoTracking().SingleOrDefaultAsync(x => x.Id == 1));
        var g = p?.Groups.Find(g => g.Key == dto.GrupoKey);
        var s = g?.Slots.Find(s => s.Idlocalizacao == dto.IdEstante && !s.Blocked);
        if (p == null || g == null || s == null || dto.Prateleira > Niveis(p,s)) return Conflict("A estante ou prateleira não está ativa na planta salva.");
        var sala = Sala(g); var andar = Andar(s); var posicao = Posicao(dto.Prateleira,dto.Posicao);
        var encontrados = await db.Localizacaos.Where(l => l.Sala == sala && l.Andar == andar && l.Posicao == posicao).Take(2).ToListAsync();
        if (encontrados.Count > 1) return Conflict("Endereço duplicado.");
        var local = encontrados.SingleOrDefault();
        if (local == null)
        {
            local = new Localizacao { Sala = sala, Andar = andar, Posicao = posicao, StatusL = "A",
                DescricaoL = Descricao(g,s,dto.Prateleira,dto.Posicao) };
            db.Localizacaos.Add(local);
        }
        else if (local.StatusL != "A") return Conflict("Localização inativa.");
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Não foi possível gerar a localização."); }
        return Ok(new { idLocalizacao = local.Idlocalizacao });
    }
}

public record EstantePlanta(int Idlocalizacao,int R,int C,bool Blocked,int? ShelfCount,string? Descricao);
public record GrupoPlanta(string Key,string Name,int Rows,int Cols,List<EstantePlanta> Slots,List<EstantePlanta> Archived);
public record PlantaDados(List<GrupoPlanta> Groups,int NextId,int DefaultShelfCount,string ActiveKey,bool? ShowBlocked,JsonElement? CamposEstante);
public record PlantaSalvar(int Revisao,PlantaDados Planta);
public record PosicaoPlanta(string GrupoKey,int IdEstante,int Prateleira,int Posicao);
