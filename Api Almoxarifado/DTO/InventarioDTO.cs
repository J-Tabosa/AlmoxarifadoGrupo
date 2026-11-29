namespace Api_Almoxarifado.DTO
{
    public class InventarioDTO
    {
        public int idInventario { get; set; }

        public int idLocalizacao { get; set; }

        public int idFuncionario { get; set; }

        public DateTime dataHorarioInicio { get; set; }

        public DateTime? dataHoraFim { get; set; }

        public string statusI { get; set; } = null!;
    }
}
