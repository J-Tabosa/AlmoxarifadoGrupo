export interface UnidadeModel {
  codigo: string;
  descricao: string;
}
export const UNIDADES_INICIAIS: UnidadeModel[] = [
  { codigo: 'UN', descricao: 'Unidade' }, { codigo: 'CX', descricao: 'Caixa' },
  { codigo: 'PC', descricao: 'Peça' }, { codigo: 'L', descricao: 'Litro' },
  { codigo: 'KG', descricao: 'Quilograma' },
];
