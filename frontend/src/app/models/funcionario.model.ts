import type { Perfil, PerfilComum } from '../core/sessao';

export interface FuncionarioModel {
  idFuncionario: number;
  idSetor: number;
  nomeFu: string;
  cargo: string;
  statusFu: string;
  usuario?: string | null;
  perfil?: Perfil | null;
  setor?: { idSetor: number; nomeSetor: string } | null;
}

export interface FuncionarioPayload {
  idSetor: number;
  nomeFu: string;
  cargo: string;
  statusFu: string;
  usuario?: string;
  perfil?: PerfilComum;
  senha?: string;
}
