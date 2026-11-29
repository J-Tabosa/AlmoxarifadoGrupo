namespace Api_Almoxarifado.Models
{
    public class Inventario
    {
        public int Idinventario { get; set; }

        public int Idlocalizacao { get; set; }

        public int Idfuncionario { get; set; }

        public DateTime DatahoraInicio { get; set; }

        public DateTime? DatahoraFim { get; set; }

        public string StatusI { get; set; } = null!;

        public virtual Localizacao Localizacao { get; set; } = null!;

        public virtual ICollection<Divergencium> IdDivergencia { get; set; } = new List<Divergencium>();
    }
}
