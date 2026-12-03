export interface LocalizacaoModel {
  idLocalizacao: number;
  sala: string;
  andar: string;
  statusL: string;
  posicao: string;
  descricaoL?: string | null;
  // Endereçamento físico do editor da planta (opcional para registros antigos).
  grupoNumero?: number | null;
  andarNumero?: number | null;
  posicaoNumero?: number | null;
  grupoKey?: string;
  idEstante?: number;
  prateleira?: number;
  posicaoInterna?: number;
}
