export interface AjusteInventario {
  idContramedida: number;
  idInventario: number;
  idItem: number;
  descricaoItem: string;
  idLocalizacao: number;
  endereco: string;
  tipo: 'entrada' | 'saida';
  quantidade: number;
  unidade?: string;
  dataRegistro: string;
  responsavel: string;
  descricao: string;
}
