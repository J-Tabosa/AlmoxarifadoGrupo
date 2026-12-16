using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Api_Almoxarifado.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Api_Almoxarifado.Seguranca;

public static class Acesso
{
    public const string Administrador = "administrador";
    public const string Master = "master";
    public const string UsuarioMaster = "pqsup";
    public const string Operador = "operador";
    public const string Consulta = "consulta";
    public const string Operacao = "operacao";
    public const string LimiteLogin = "login";
    public const string Cookie = "PQN.Sessao";
    public const string Xsrf = "XSRF-TOKEN";
    public const string XsrfHeader = "X-XSRF-TOKEN";
    public const string VersaoClaim = "pqn:versao";

    public static bool PerfilValido(string perfil) => perfil is Administrador or Operador or Consulta;
    public static bool PerfilAutenticavel(string usuario, string perfil) =>
        PerfilValido(perfil) || (perfil == Master && usuario == UsuarioMaster);
    public static bool PodeAdministrar(ClaimsPrincipal usuario) =>
        usuario.IsInRole(Administrador) || usuario.IsInRole(Master);
    public static string NormalizarUsuario(string? usuario) => usuario?.Trim().ToLowerInvariant() ?? "";
    public static bool UsuarioValido(string usuario) => Regex.IsMatch(usuario, @"\A[a-z0-9][a-z0-9._-]{2,39}\z");
    public static bool SenhaValida(string? senha) => senha is { Length: >= 12 and <= 128 } && !string.IsNullOrWhiteSpace(senha);
    public static string SemSenha() => "!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

    public static void Configurar(WebApplicationBuilder builder)
    {
        var services = builder.Services;
        services.Configure<PasswordHasherOptions>(options => options.IterationCount = 210_000);
        services.AddScoped<IPasswordHasher<Funcionario>, PasswordHasher<Funcionario>>();
        services.AddSingleton<SenhaDeComparacao>();
        services.AddAntiforgery(options =>
        {
            options.HeaderName = XsrfHeader;
            options.Cookie.Name = "PQN.Antiforgery";
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        });
        services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
        {
            options.Cookie.Name = Cookie;
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            options.ExpireTimeSpan = TimeSpan.FromHours(8);
            options.SlidingExpiration = false;
            options.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = 401; return Task.CompletedTask; };
            options.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = 403; return Task.CompletedTask; };
            options.Events.OnValidatePrincipal = ValidarSessao;
        });
        services.AddAuthorization(options =>
        {
            options.AddPolicy(Administrador, p => p.RequireRole(Administrador, Master));
            options.AddPolicy(Operacao, p => p.RequireRole(Administrador, Master, Operador));
            // Leituras exigem sessão. Qualquer escrita nova fica restrita à administração
            // até receber explicitamente a política Operacao.
            options.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser()
                .RequireAssertion(ctx => PodeAdministrar(ctx.User) ||
                    ctx.Resource is HttpContext http && (HttpMethods.IsGet(http.Request.Method) || HttpMethods.IsHead(http.Request.Method)))
                .Build();
        });
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = 429;
            options.AddPolicy(LimiteLogin, http => RateLimitPartition.GetFixedWindowLimiter(
                http.Connection.RemoteIpAddress?.ToString() ?? "local", _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0
                }));
        });
    }

    private static async Task ValidarSessao(CookieValidatePrincipalContext ctx)
    {
        var usuario = ctx.Principal?.Identity?.Name;
        var versao = ctx.Principal?.FindFirstValue(VersaoClaim);
        var db = ctx.HttpContext.RequestServices.GetRequiredService<BdAlmoxarifadoContext>();
        var conta = await db.Set<AcessoFuncionario>().AsNoTracking()
            .Where(a => a.Usuario == usuario && a.Versao == versao && a.Funcionario.StatusFu == "A")
            .Select(a => new { a.Idfuncionario, a.Perfil, a.Funcionario.NomeFu })
            .FirstOrDefaultAsync(ctx.HttpContext.RequestAborted);
        if (conta == null || !PerfilAutenticavel(usuario!, conta.Perfil) ||
            ctx.Principal?.FindFirstValue(ClaimTypes.NameIdentifier) != conta.Idfuncionario.ToString() ||
            !ctx.Principal.IsInRole(conta.Perfil))
        {
            ctx.RejectPrincipal();
            await ctx.HttpContext.SignOutAsync();
            return;
        }
        ctx.ReplacePrincipal(Principal(usuario!, conta.Idfuncionario, conta.NomeFu, conta.Perfil, versao!));
    }

    public static ClaimsPrincipal Principal(string usuario, int id, string nome, string perfil, string versao) =>
        new(new ClaimsIdentity(new Claim[]
        {
            new(ClaimTypes.Name, usuario), new(ClaimTypes.NameIdentifier, id.ToString()),
            new(ClaimTypes.GivenName, nome), new(ClaimTypes.Role, perfil), new(VersaoClaim, versao)
        }, CookieAuthenticationDefaults.AuthenticationScheme));

    // Mantém o custo de verificação semelhante para um usuário inexistente.
    public sealed class SenhaDeComparacao
    {
        public readonly string Hash = new PasswordHasher<Funcionario>(
            Microsoft.Extensions.Options.Options.Create(new PasswordHasherOptions { IterationCount = 210_000 }))
            .HashPassword(new Funcionario(), SemSenha());
    }
}
