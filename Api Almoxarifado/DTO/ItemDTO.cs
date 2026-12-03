using Api_Almoxarifado.Models;

namespace Api_Almoxarifado.DTO
{
    public class ItemDTO
    {
        public int idItem { get; set; }

        public int idCategoria { get; set; }

        public string descricaoItem { get; set; }

        public string Unidade { get; set; }

        public string statusIt { get; set; }

        public int IMinimo { get; set; }

        public int IMaximo { get; set; }

        public long SaldoTotal => Estoque.Sum(e => (long)e.Saldo);

        public List<ItemEstoqueLeituraDTO> Estoque { get; set; } = new();

        public string? Categoria { get; set; }
    }

    // DTO de leitura sem navegações EF ou referências circulares.
    public class ItemEstoqueLeituraDTO
    {
        public int IdItem { get; set; }
        public int IdLocalizacao { get; set; }
        public uint Saldo { get; set; }
        public int EMinimo { get; set; }
        public int EMaximo { get; set; }
        public LocalizacaoDTO? Localizacao { get; set; }
    }
}