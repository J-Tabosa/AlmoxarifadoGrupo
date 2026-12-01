namespace Api_Almoxarifado.Models
{
    public class Divergencium
    {
        public int IdDivergencia { get; set; }

        public int Iditem { get; set; }

        public int Idlocalizacao { get; set; }

        public int SaldoFisico { get; set; }
        public uint? SaldoSistema { get; set; }

        public string Descricao { get; set; } = null!;

        public virtual Estoque Estoque { get; set; } = null!;

        public virtual ICollection<Inventario> Inventarios { get; set; } = new List<Inventario>();
    }
}
