namespace Api_Almoxarifado.Models;

// Uma única configuração geométrica; o estoque permanece nas tabelas originais.
public class PlantaConfig
{
    public int Id { get; set; }
    public int Revisao { get; set; }
    public string Dados { get; set; } = "";
}
