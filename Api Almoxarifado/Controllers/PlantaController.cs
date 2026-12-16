using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Authorization;
using System.Data;
using System.Globalization;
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
    private const int LimiteEstante = 46655;
    private const int LimiteGrupo = 9999;
    private const int LimitePosicoes = 1295;
    private const int LimiteEnderecos = 100_000;
    public PlantaController(BdAlmoxarifadoContext context) => db = context;

    private static PlantaDados? Ler(PlantaConfig? config)
    {
        if (config == null) return null;
        var p = JsonSerializer.Deserialize<PlantaDados>(config.Dados, Json);
        if (p == null) return null;
        var grupos = p.Groups.Select((g, i) => g with { Numero = g.Numero ?? i + 1 }).ToList();
        return p with { Groups = grupos, NextGroupNumber = p.NextGroupNumber ?? grupos.Max(g => g.Numero!.Value) + 1 };
    }

    private static string Codigo(int numero) => numero.ToString(CultureInfo.InvariantCulture);
    private static int Niveis(PlantaDados p, EstantePlanta s) => s.ShelfCount ?? p.DefaultShelfCount;
    private static int Posicoes(PlantaDados p) => p.DefaultPositionCount ?? 5;
    private static IEnumerable<(GrupoPlanta G, EstantePlanta S)> Estantes(PlantaDados p) =>
        p.Groups.SelectMany(g => g.Slots.Select(s => (g, s)));

    private static string? Validar(PlantaDados p, PlantaDados? anterior)
    {
        if (p.Groups == null || p.Groups.Count < 1 || p.Groups.Count > 12 || p.DefaultShelfCount is < 1 or > 30 ||
            Posicoes(p) is < 1 or > LimitePosicoes || p.NextId is < 1 or > LimiteEstante + 1 ||
            p.NextGroupNumber is null or < 2 or > LimiteGrupo + 1 || !p.Groups.Any(g => g.Key == p.ActiveKey))
            return "Configuração de planta inválida.";
        var ids = new HashSet<int>();
        var grupos = new HashSet<int>();
        var chaves = new HashSet<string>(StringComparer.Ordinal);
        var nomes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var g in p.Groups)
        {
            if (string.IsNullOrWhiteSpace(g.Key) || g.Key.Length > 24 || !chaves.Add(g.Key) ||
                g.Numero is null or < 1 or > LimiteGrupo || g.Numero >= p.NextGroupNumber || !grupos.Add(g.Numero.Value) ||
                string.IsNullOrWhiteSpace(g.Name) || g.Name.Length > 45 || !nomes.Add(g.Name.Trim()) ||
                g.Rows is < 1 or > 15 || g.Cols is < 1 or > 16 ||
                g.Slots == null || g.Archived == null || g.Slots.Count != g.Rows * g.Cols)
                return "Grupo inválido ou repetido.";
            var coords = new HashSet<(int, int)>();
            foreach (var s in g.Slots.Concat(g.Archived))
                if (s.Idlocalizacao < 1 || s.Idlocalizacao >= p.NextId || s.Idlocalizacao > LimiteEstante || !ids.Add(s.Idlocalizacao) ||
                    s.R is < 1 or > 15 || s.C is < 1 or > 16 || !coords.Add((s.R, s.C)) ||
                    Niveis(p, s) is < 1 or > 30 || (s.Descricao?.Length ?? 0) > 60)
                    return "Estante inválida ou ID repetido.";
            if (g.Slots.Any(s => s.R > g.Rows || s.C > g.Cols) || g.Archived.Any(s => s.R <= g.Rows && s.C <= g.Cols))
                return "Coordenadas da planta inválidas.";
        }
        if (Estantes(p).Where(x => !x.S.Blocked).Sum(x => (long)Niveis(p, x.S) * Posicoes(p)) > LimiteEnderecos)
            return $"A planta pode ter até {LimiteEnderecos} localizações ativas. Reduza as dimensões ou posições.";
        if (anterior == null)
            return p.NextGroupNumber == p.Groups.Count + 1 && grupos.SetEquals(Enumerable.Range(1, p.Groups.Count))
                ? null : "Os grupos iniciais devem ser numerados a partir de 1.";

        if (p.NextId < anterior.NextId || p.NextGroupNumber < anterior.NextGroupNumber)
            return "Os contadores de estantes e grupos não podem retroceder.";
        var gruposAntigos = anterior.Groups.ToDictionary(g => g.Key);
        var novosGrupos = p.Groups.Where(g => !gruposAntigos.ContainsKey(g.Key)).Select(g => g.Numero!.Value).Order().ToList();
        if (p.NextGroupNumber != anterior.NextGroupNumber + novosGrupos.Count ||
            !novosGrupos.SequenceEqual(Enumerable.Range(anterior.NextGroupNumber!.Value, novosGrupos.Count)))
            return "Novos grupos devem receber os próximos números, sem reaproveitar números antigos.";
        var antigos = anterior.Groups.SelectMany(g => g.Slots.Concat(g.Archived).Select(s => (g, s)))
            .ToDictionary(x => x.s.Idlocalizacao);
        foreach (var g in p.Groups)
        {
            if (gruposAntigos.TryGetValue(g.Key, out var grupoAntigo) && g.Numero != grupoAntigo.Numero)
                return "O número de um grupo existente não pode mudar.";
            foreach (var s in g.Slots.Concat(g.Archived))
                if (antigos.TryGetValue(s.Idlocalizacao, out var x)
                    ? x.g.Key != g.Key || x.s.R != s.R || x.s.C != s.C
                    : s.Idlocalizacao < anterior.NextId)
                    return "Não reutilize IDs de estantes em outros endereços.";
        }
        return null;
    }

    private static string Descricao(GrupoPlanta g, EstantePlanta s, int nivel, int posicao)
    {
        var sufixo = $" / {s.R:D2}-{s.C:D2} / P{nivel} / {posicao}";
        return g.Name[..Math.Min(g.Name.Length, 45 - sufixo.Length)] + sufixo;
    }

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var config = await db.Plantas.AsNoTracking().SingleOrDefaultAsync(p => p.Id == 1);
        var inventarios = await db.LocalizacoesBloqueadas().OrderBy(id => id).ToListAsync();
        var planta = Ler(config);
        return Ok(new { revisao = config?.Revisao ?? 0, planta, inventarios });
    }

    [HttpPut]
    public async Task<IActionResult> Salvar(PlantaSalvar dto)
    {
        var p = dto.Planta;
        if (p == null) return BadRequest("Informe a planta.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (await db.Inventarios.AnyAsync(i => i.DatahoraFim == null)) return Conflict("Conclua ou cancele o inventário antes de alterar a planta.");
        var config = await db.Plantas.SingleOrDefaultAsync(x => x.Id == 1);
        if ((config?.Revisao ?? 0) != dto.Revisao) return Conflict("A planta foi alterada em outra sessão. Reabra a tela antes de salvar.");
        var anterior = Ler(config);
        if (Validar(p, anterior) is string erro) return BadRequest(erro);

        if (await db.Localizacaos.AnyAsync(l => l.IdEstante == null && l.StatusL == "A" && l.Sala.StartsWith("@")))
            return Conflict("Há endereços antigos de planta sem migração numérica. Confira as migrações 05 e 06 em database/README.md.");
        var locais = await db.Localizacaos.Where(l => l.IdEstante != null).ToListAsync();
        if (anterior == null && locais.Count > 0)
            return Conflict("Há endereços de planta no banco sem configuração vinculada. Eles não serão reaproveitados.");
        var ativas = Estantes(p).Where(x => !x.S.Blocked).OrderBy(x => x.G.Numero).ThenBy(x => x.S.R).ThenBy(x => x.S.C)
            .ToDictionary(x => (Codigo(x.G.Numero!.Value), x.S.Idlocalizacao));
        var porChave = locais.ToDictionary(l => (l.Sala, l.IdEstante!.Value, l.Andar, l.Posicao));
        var remover = locais.Where(l => !ativas.TryGetValue((l.Sala, l.IdEstante!.Value), out var s) ||
            !int.TryParse(l.Andar, NumberStyles.None, CultureInfo.InvariantCulture, out var andar) || andar < 1 || andar > Niveis(p, s.S) ||
            !int.TryParse(l.Posicao, NumberStyles.None, CultureInfo.InvariantCulture, out var posicao) || posicao < 1 || posicao > Posicoes(p)).ToList();
        var idsRemover = remover.Where(l => l.StatusL == "A").Select(l => l.Idlocalizacao).ToList();
        if (idsRemover.Count > 0 && (await db.Estoques.AnyAsync(e => idsRemover.Contains(e.Idlocalizacao)) ||
            await db.Entrada.AnyAsync(e => e.Idlocalizacao.HasValue && idsRemover.Contains(e.Idlocalizacao.Value)) ||
            await db.RequisicaoItems.AnyAsync(e => e.Idlocalizacao.HasValue && idsRemover.Contains(e.Idlocalizacao.Value)) ||
            await db.Inventarios.AnyAsync(i => idsRemover.Contains(i.Idlocalizacao)) ||
            await db.Alertas.AnyAsync(a => idsRemover.Contains(a.IdLocalizacao))))
            return Conflict("Uma localização removida tem estoque ou histórico vinculado. Realocação necessária.");
        foreach (var l in remover) l.StatusL = "I";

        foreach (var (g, s) in ativas.Values)
        for (int nivel = 1; nivel <= Niveis(p, s); nivel++)
        for (int posicao = 1; posicao <= Posicoes(p); posicao++)
        {
            var chave = (Sala: Codigo(g.Numero!.Value), IdEstante: s.Idlocalizacao, Andar: Codigo(nivel), Posicao: Codigo(posicao));
            if (!porChave.TryGetValue(chave, out var l))
            {
                l = new Localizacao { Sala = chave.Sala, IdEstante = chave.IdEstante,
                    Andar = chave.Andar, Posicao = chave.Posicao };
                db.Localizacaos.Add(l);
            }
            l.StatusL = "A";
            l.DescricaoL = Descricao(g, s, nivel, posicao);
        }
        if (config == null) { config = new PlantaConfig { Id = 1 }; db.Plantas.Add(config); }
        config.Revisao++;
        config.Dados = JsonSerializer.Serialize(p with { DefaultPositionCount = Posicoes(p) }, Json);
        try { await db.SaveChangesAsync(); await tx.CommitAsync(); }
        catch (DbUpdateException) { return Conflict("Não foi possível salvar a planta. Atualize e tente novamente."); }
        return Ok(new { revisao = config.Revisao });
    }

    // Compatibilidade com o endpoint anterior: só resolve um endereço já gerado; nunca cria posição.
    [Authorize(Policy = Acesso.Operacao)]
    [HttpPost("posicao")]
    public async Task<IActionResult> ResolverPosicao(PosicaoPlanta dto)
    {
        if (dto.Prateleira is < 1 or > 30 || dto.Posicao is < 1 or > LimitePosicoes)
            return BadRequest("Andar ou posição inválidos.");
        var p = Ler(await db.Plantas.AsNoTracking().SingleOrDefaultAsync(x => x.Id == 1));
        var g = p?.Groups.Find(g => g.Key == dto.GrupoKey);
        var s = g?.Slots.Find(s => s.Idlocalizacao == dto.IdEstante && !s.Blocked);
        if (p == null || g == null || s == null || dto.Prateleira > Niveis(p, s) || dto.Posicao > Posicoes(p))
            return Conflict("O endereço não faz parte da planta ativa.");
        var sala = Codigo(g.Numero!.Value);
        var andar = Codigo(dto.Prateleira);
        var posicao = Codigo(dto.Posicao);
        var l = await db.Localizacaos.AsNoTracking().SingleOrDefaultAsync(l => l.Sala == sala &&
            l.IdEstante == dto.IdEstante && l.Andar == andar && l.Posicao == posicao && l.StatusL == "A");
        return l == null ? Conflict("Localização não gerada. Salve a planta em Configurações.") : Ok(new { idLocalizacao = l.Idlocalizacao });
    }
}

public record EstantePlanta(int Idlocalizacao, int R, int C, bool Blocked, int? ShelfCount, string? Descricao);
public record GrupoPlanta(string Key, string Name, int Rows, int Cols, List<EstantePlanta> Slots, List<EstantePlanta> Archived, int? Numero);
public record PlantaDados(List<GrupoPlanta> Groups, int NextId, int DefaultShelfCount, string ActiveKey, bool? ShowBlocked,
    JsonElement? CamposEstante, int? DefaultPositionCount, int? NextGroupNumber);
public record PlantaSalvar(int Revisao, PlantaDados Planta);
public record PosicaoPlanta(string GrupoKey, int IdEstante, int Prateleira, int Posicao);
