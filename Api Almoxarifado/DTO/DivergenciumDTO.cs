namespace Api_Almoxarifado.DTO
{
    public class DivergenciumDTO
    {
        public int idDivergencia { get; set; }

        public int idItem { get; set; }

        public int idLocalizacao { get; set; }

        public int saldoFisico { get; set; }

        public string Descricao { get; set; } = null!;
    }
}
