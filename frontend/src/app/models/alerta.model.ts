export type TipoAlerta = 'estoque_minimo' | 'divergencia_entrada' | 'divergencia_saida' | 'divergencia_inventario';
export type GravidadeAlerta = 'critico' | 'atencao';
export type EstadoAlerta = 'aberto' | 'resolvido';

export type TipoContramedida = 'entrada' | 'saida';

export interface ContramedidaAlerta {
  id: number;
  descricao: string;
  responsavel: string;
  idAlerta: number;
  tipo?: TipoContramedida | null;
  dataRegistro?: string;
  // Dados da demonstração gravados por versões anteriores.
  registradaEm?: string;
  quantidade?: number | null;
}

export interface AlertaModel {
  id: number;
  chave: string;
  tipo: TipoAlerta;
  gravidade: GravidadeAlerta;
  estado: EstadoAlerta;
  detectadoEm: string;
  resolvidoEm?: string;
  motivoEncerramento?: string;
  titulo: string;
  descricao: string;
  idItem?: number;
  idLocalizacao?: number;
  grupoKey?: string;
  idEstante?: number;
  prateleira?: number;
  posicao?: number;
  endereco: string;
  unidade?: string;
  saldo?: number;
  minimo?: number;
  maximo?: number;
  idInventario?: number;
  idDivergencia?: number;
  saldoSistema?: number;
  quantidadeContada?: number;
  diferenca?: number;
  observacaoInventario?: string;
  ajusteDisponivel?: boolean;
  quantidadePendente?: number | null;
  responsavelSugerido?: string | null;
  estanteBloqueada?: boolean;
  contramedidas: ContramedidaAlerta[];
}

export interface ContramedidaPayload {
  descricao: string;
  responsavel: string;
  tipo: TipoContramedida;
  quantidade?: number | null;
  chaveOperacao?: string;
}
