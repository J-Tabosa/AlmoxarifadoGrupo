export interface LocalizacaoModel {
  idLocalizacao: number;
  sala: string;
  andar: string;
  statusL: string;
  posicao: string;
  descricaoL?: string | null;
  // Endereçamento físico do editor da planta (opcional para registros antigos).
  grupoKey?: string;
  idEstante?: number | null;
  prateleira?: number;
  posicaoInterna?: number;
}
