using System.Security.Claims;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Controllers;

[ApiController]
[Route("api/Auth")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AuthController(BdAlmoxarifadoContext db, IPasswordHasher<Funcionario> hasher,
    Acesso.SenhaDeComparacao comparacao, IAntiforgery csrf, IWebHostEnvironment ambiente) : ControllerBase
{
    [HttpGet("sessao")]
    [AllowAnonymous]
    public IActionResult Sessao()
    {
        var token = csrf.GetAndStoreTokens(HttpContext).RequestToken!;
        Response.Cookies.Append(Acesso.Xsrf, token, new CookieOptions
        {
            Path = "/", SameSite = SameSiteMode.Strict, Secure = Request.IsHttps || !ambiente.IsDevelopment()
        });
        return Ok(new
        {
            conta = User.Identity?.IsAuthenticated == true
                ? new { usuario = User.Identity.Name, nome = User.FindFirstValue(ClaimTypes.GivenName),
                    perfil = User.FindFirstValue(ClaimTypes.Role), idFuncionario = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!) }
                : null
        });
    }

    [HttpPost("entrar")]
    [AllowAnonymous]
    [EnableRateLimiting(Acesso.LimiteLogin)]
    public async Task<IActionResult> Entrar(Credenciais dto, CancellationToken ct)
    {
        var usuario = Acesso.NormalizarUsuario(dto.Usuario);
        if (!Acesso.UsuarioValido(usuario) || dto.Senha is not { Length: >= 1 and <= 128 })
            return Unauthorized("Usuário ou senha inválidos.");

        var conta = await db.Set<AcessoFuncionario>().AsNoTracking().Include(a => a.Funcionario)
            .SingleOrDefaultAsync(a => a.Usuario == usuario && a.Funcionario.StatusFu == "A", ct);
        if (conta?.Perfil == Acesso.Master)
        {
            // O limite vale para o código, mesmo que a tentativa venha de outro IP.
            var tentativa = await CodigoAtivo(conta).Where(a => a.TentativasMaster > 0)
                .ExecuteUpdateAsync(set => set.SetProperty(a => a.TentativasMaster, a => a.TentativasMaster - 1), ct);
            if (tentativa != 1) conta = null;
        }
        var funcionario = conta?.Funcionario ?? new Funcionario();
        var hash = conta?.Funcionario.Senha ?? comparacao.Hash;
        if (string.IsNullOrEmpty(hash) || hash[0] == '!') { conta = null; hash = comparacao.Hash; }

        PasswordVerificationResult verificacao;
        try { verificacao = hasher.VerifyHashedPassword(funcionario, hash, dto.Senha); }
        catch (FormatException) { verificacao = PasswordVerificationResult.Failed; }
        if (conta == null || !Acesso.PerfilAutenticavel(usuario, conta.Perfil) || verificacao == PasswordVerificationResult.Failed)
            return Unauthorized("Usuário ou senha inválidos.");

        AuthenticationProperties? propriedades = null;
        if (conta.Perfil == Acesso.Master)
        {
            // Apenas a primeira validação bem-sucedida consome este código.
            var consumido = await CodigoAtivo(conta).ExecuteUpdateAsync(set => set
                .SetProperty(a => a.CodigoMasterExpiraEm, (DateTime?)null)
                .SetProperty(a => a.TentativasMaster, 0), ct);
            if (consumido != 1) return Unauthorized("Usuário ou senha inválidos.");
            propriedades = new AuthenticationProperties { ExpiresUtc = DateTimeOffset.UtcNow.AddMinutes(30) };
        }
        await HttpContext.SignInAsync(Acesso.Principal(usuario, conta.Idfuncionario, funcionario.NomeFu, conta.Perfil, conta.Versao),
            propriedades);
        return NoContent();
    }

    private IQueryable<AcessoFuncionario> CodigoAtivo(AcessoFuncionario conta)
    {
        var agora = DateTime.UtcNow;
        return db.Set<AcessoFuncionario>().Where(a => a.Usuario == Acesso.UsuarioMaster && a.Perfil == Acesso.Master &&
            a.Versao == conta.Versao && a.CodigoMasterExpiraEm > agora);
    }

    [HttpPost("sair")]
    [Authorize]
    public async Task<IActionResult> Sair()
    {
        await HttpContext.SignOutAsync();
        Response.Cookies.Delete(Acesso.Xsrf, new CookieOptions { Path = "/" });
        return NoContent();
    }

    public record Credenciais(string? Usuario, string? Senha);
}
