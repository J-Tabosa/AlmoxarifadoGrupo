using MySqlConnector;
using Api_Almoxarifado.Models;
using Api_Almoxarifado.Seguranca;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

var criarAdmin = args.Contains("--criar-admin");
var ativarMaster = args.Contains("--ativar-master");
if (criarAdmin && ativarMaster)
{
    Console.Error.WriteLine("Execute apenas um comando de acesso por vez.");
    Environment.ExitCode = 1;
    return;
}
var builder = WebApplication.CreateBuilder(args.Where(a => a is not ("--criar-admin" or "--ativar-master")).ToArray());

// Add services to the container.

builder.Services.AddControllersWithViews(options => options.Filters.Add(new AutoValidateAntiforgeryTokenAttribute()));
Acesso.Configurar(builder);
builder.Services.AddCors();
// Learn more about configuring Swagger/OpenAPI at https://aka.ms/aspnetcore/swashbuckle
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddDbContext<BdAlmoxarifadoContext>(options =>
    options.UseMySql(
        builder.Configuration.GetConnectionString("connection"),
        ServerVersion.AutoDetect(builder.Configuration.GetConnectionString("connection"))
    )
);

var app = builder.Build();
if (criarAdmin || ativarMaster)
{
    Environment.ExitCode = criarAdmin ? await CriarAdministrador.Executar(app.Services)
        : await AtivarMaster.Executar(app.Services);
    return;
}

// Retorna um erro estruturado, sem despejar stack trace ou credenciais no navegador.
app.Use(async (context, next) =>
{
    try { await next(context); }
    catch (Exception ex) when (context.Request.Path.StartsWithSegments("/api") && !context.Response.HasStarted)
    {
        app.Logger.LogError(ex, "Falha na API {Path} ({TraceId})", context.Request.Path, context.TraceIdentifier);
        MySqlException? mysql = null;
        for (Exception? causa = ex; causa != null; causa = causa.InnerException)
        {
            if (causa is MySqlException m) { mysql = m; break; }
        }
        var esquema = mysql?.Number is 1054 or 1146;
        var detalhe = esquema
            ? "O esquema do MySQL não corresponde ao modelo da API. Confira database/00_bd_almoxarifado_completo.sql ou as migrações em database/. "
            : "Não foi possível concluir a consulta. Confira o terminal do back-end.";
        if (app.Environment.IsDevelopment() && mysql != null)
        {
            detalhe += " Código MySQL: " + mysql.Number + ".";
            // Nomes de colunas/tabelas ajudam a corrigir o esquema, sem expor a conexão.
            if (esquema) detalhe += " " + mysql.Message;
        }
        context.Response.Clear();
        await Results.Problem(title: esquema ? "Esquema do banco incompatível" : "Falha na API",
            detail: detalhe, statusCode: 500, instance: context.Request.Path.Value,
            extensions: new Dictionary<string, object?> { ["traceId"] = context.TraceIdentifier })
            .ExecuteAsync(context);
    }
});
// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    // O índice padrão do Swashbuckle 6.4 lê essa configuração com JSON.parse.
    // O texto da função deve chegar sem quebras de linha.
    app.UseSwaggerUI(options => options.UseRequestInterceptor(
        "(request) => { " +
        "if (new URL(request.url, window.location.href).origin !== window.location.origin) return request; " +
        $"const prefixo = '{Acesso.Xsrf}='; " +
        "const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith(prefixo)); " +
        $"if (csrf) request.headers['{Acesso.XsrfHeader}'] = decodeURIComponent(csrf.slice(prefixo.length)); " +
        "return request; }"));
    // Diagnóstico somente leitura, disponível apenas em desenvolvimento.
    app.MapGet("/api/diagnostico/esquema", async (IConfiguration config, CancellationToken ct) =>
    {
        var esperado = new Dictionary<string, string[]>
        {
            ["planta_config"] = new[] { "id", "revisao", "dados" },
            ["localizacao"] = new[] { "idlocalizacao", "sala", "andar", "posicao", "status_l", "descricao_l", "id_estante" },
            ["inventario"] = new[] { "idinventario", "idlocalizacao", "idfuncionario", "datahora_inicio", "datahora_fim", "status_i" },
            ["inventario_localizacao"] = new[] { "idinventario", "idlocalizacao" },
            ["inventario_contagem"] = new[] { "idinventario", "idlocalizacao", "iditem", "saldo_sistema", "saldo_total", "saldo_fisico", "observacao" },
            ["inventario_divergencia"] = new[] { "idinventario", "id_divergencia" },
            ["divergencia"] = new[] { "id_divergencia", "iditem", "idlocalizacao", "saldo_fisico", "descricao", "saldo_sistema" },
            ["entrada"] = new[] { "identrada", "iditem", "idlocalizacao", "idfuncionario", "idfornecedor" },
            ["requisicao"] = new[] { "idrequisicao", "idfuncionario", "idalmoxarife" },
            ["requisicao_item"] = new[] { "iditem", "idrequisicao", "idlocalizacao" },
            ["estoque"] = new[] { "iditem", "idlocalizacao", "saldo", "e_minimo", "e_maximo" },
            ["item"] = new[] { "iditem", "idcategoria", "descricao_item", "unidade", "status_it", "i_minimo", "i_maximo" },
            ["categoria"] = new[] { "idcategoria", "tipo" },
            ["unidade_medida"] = new[] { "codigo", "descricao" },
            ["funcionario"] = new[] { "idfuncionario", "idsetor", "nome_fu", "cargo", "status_fu", "senha" },
            ["acesso_funcionario"] = new[] { "idfuncionario", "idsetor", "usuario", "perfil", "versao",
                "codigo_master_expira_em", "tentativas_master" },
            ["setor"] = new[] { "idsetor", "nome_setor" },
            ["fornecedor"] = new[] { "idfornecedor", "nome_fo", "cnpj", "contato", "status_fo" },
            ["endereco"] = new[] { "idendereco", "idfornecedor", "cep", "logradouro", "numero", "complemento", "cidade", "bairro", "estado", "pais" },
            ["alerta"] = new[] { "id", "chave", "tipo", "estado", "id_item", "id_localizacao", "saldo_sistema" },
            ["contramedida"] = new[] { "id", "id_alerta", "descricao", "responsavel", "tipo", "registrada_em" },
            ["contramedida_movimento"] = new[] { "id_contramedida", "chave_operacao", "quantidade" }
        };
        await using var conn = new MySqlConnection(config.GetConnectionString("connection"));
        await conn.OpenAsync(ct);
        var encontrado = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        long? tamanhoSenha = null;
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT TABLE_NAME, COLUMN_NAME, CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()";
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var tabela = reader.GetString(0);
            var coluna = reader.GetString(1);
            if (!encontrado.TryGetValue(tabela, out var colunas))
                encontrado[tabela] = colunas = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            colunas.Add(coluna);
            if (tabela.Equals("funcionario", StringComparison.OrdinalIgnoreCase) &&
                coluna.Equals("senha", StringComparison.OrdinalIgnoreCase) && !reader.IsDBNull(2))
                tamanhoSenha = Convert.ToInt64(reader.GetValue(2));
        }
        var faltamTabelas = esperado.Keys.Where(t => !encontrado.ContainsKey(t)).ToArray();
        var faltamColunas = esperado.Where(t => encontrado.ContainsKey(t.Key))
            .SelectMany(t => t.Value.Where(c => !encontrado[t.Key].Contains(c)).Select(c => t.Key + "." + c)).ToArray();
        return Results.Ok(new {
            banco = conn.Database,
            verificacaoBasicaOk = faltamTabelas.Length == 0 && faltamColunas.Length == 0 && tamanhoSenha >= 255,
            faltamTabelas, faltamColunas, tamanhoSenha,
            observacao = "Verificação de presença de tabelas/colunas e tamanho da senha; não valida todos os tipos, chaves ou triggers."
        });
    }).RequireAuthorization(Acesso.Administrador);
}

// O proxy do Angular usa HTTP apenas no desenvolvimento local.
if (!app.Environment.IsDevelopment()) app.UseHttpsRedirection();

app.UseRouting();
if (app.Environment.IsDevelopment())
    app.UseCors(o => o.WithOrigins("http://localhost:4200", "http://127.0.0.1:4200").AllowAnyMethod().AllowAnyHeader());
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();

app.Run();
