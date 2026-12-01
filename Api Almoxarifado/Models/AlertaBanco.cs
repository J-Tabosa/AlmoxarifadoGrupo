namespace Api_Almoxarifado.Models;

public class AlertaBanco
{
    public int Id { get; set; }
    public string Chave { get; set; } = "";
    public string Tipo { get; set; } = "";
    public string Gravidade { get; set; } = "";
    public string Estado { get; set; } = "";
    public DateTime DetectadoEm { get; set; }
    public DateTime? ResolvidoEm { get; set; }
    public string? MotivoEncerramento { get; set; }
    public string Titulo { get; set; } = "";
    public string Descricao { get; set; } = "";
    public int IdItem { get; set; }
    public int IdLocalizacao { get; set; }
    public string Endereco { get; set; } = "";
    public string Unidade { get; set; } = "";
    public uint? Saldo { get; set; }
    public int? Minimo { get; set; }
    public int? Maximo { get; set; }
    public int? IdInventario { get; set; }
    public int? IdDivergencia { get; set; }
    public uint? SaldoSistema { get; set; }
    public int? QuantidadeContada { get; set; }
    public long? Diferenca { get; set; }
    public string? ObservacaoInventario { get; set; }
    public ICollection<ContramedidaBanco> Contramedidas { get; set; } = new List<ContramedidaBanco>();
}

public class ContramedidaBanco
{
    public int Id { get; set; }
    public int IdAlerta { get; set; }
    public string Descricao { get; set; } = "";
    public string Responsavel { get; set; } = "";
    public DateOnly? Prazo { get; set; }
    public string Situacao { get; set; } = "";
    public DateTime RegistradaEm { get; set; }
}
