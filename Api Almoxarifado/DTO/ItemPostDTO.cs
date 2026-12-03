using Api_Almoxarifado.Models;

namespace Api_Almoxarifado.DTO
{
    public class ItemPostDTO
    {
        public int idItem { get; set; }

        public int idCategoria { get; set; }

        public string descricaoItem { get; set; }

        public string Unidade { get; set; }

        public string statusIt { get; set; }
        public int? IMinimo { get; set; }
        public int? IMaximo { get; set; }
        public List<ItemEstoqueConfigDTO>? Estoques { get; set; }
    }
    public class ItemEstoqueConfigDTO
    {
        public int IdLocalizacao { get; set; }
        public int EMinimo { get; set; }
        public int EMaximo { get; set; }
    }
}
