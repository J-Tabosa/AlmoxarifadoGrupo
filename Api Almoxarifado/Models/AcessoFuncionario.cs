namespace Api_Almoxarifado.Models;

public sealed class AcessoFuncionario
{
    public int Idfuncionario { get; set; }
    public int Idsetor { get; set; }
    public string Usuario { get; set; } = null!;
    public string Perfil { get; set; } = null!;
    public string Versao { get; set; } = Guid.NewGuid().ToString("N");
    public DateTime? CodigoMasterExpiraEm { get; set; }
    public int TentativasMaster { get; set; }
    public Funcionario Funcionario { get; set; } = null!;
}
