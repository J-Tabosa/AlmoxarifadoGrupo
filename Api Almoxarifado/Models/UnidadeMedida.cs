using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Api_Almoxarifado.Models;

[Table("unidade_medida")]
public class UnidadeMedida
{
    [Key, Column("codigo"), MaxLength(2)]
    public string Codigo { get; set; } = "";
    [Column("descricao"), MaxLength(60)]
    public string Descricao { get; set; } = "";
}

public partial class BdAlmoxarifadoContext
{
    public DbSet<UnidadeMedida> Unidades => Set<UnidadeMedida>();
}
