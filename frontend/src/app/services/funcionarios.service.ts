import { Observable, map } from 'rxjs';
import { MODO_API } from '../core/modo-api';
import { ApiService } from '../core/api.service';
import { Injectable, inject } from '@angular/core';
import { BancoLocalService, proximoId } from '../core/banco-local.service';
import { FuncionarioModel, FuncionarioPayload } from '../models/funcionario.model';

@Injectable({ providedIn: 'root' })
export class FuncionariosService {
  private readonly remoto = inject(MODO_API) ? inject(ApiService) : null;
  private readonly banco = this.remoto ? null : inject(BancoLocalService);

  listar(): Observable<FuncionarioModel[]> {
    if (this.remoto) return this.remoto.get<(FuncionarioModel & { nomeSetor?: string })[]>('Funcionario').pipe(map(lista => lista.map(f => ({ idFuncionario: f.idFuncionario, idSetor: f.idSetor, nomeFu: f.nomeFu, cargo: f.cargo, statusFu: f.statusFu, setor: f.nomeSetor ? { idSetor: f.idSetor, nomeSetor: f.nomeSetor } : null }))));
    return this.banco!.ler(d => d.funcionarios.map(f => ({
      ...f,
      setor: d.setores.find(s => s.idSetor === f.idSetor) ?? null,
    })));
  }

  consultarChave(idFuncionario: number, idSetor: number): Observable<FuncionarioModel> {
    return this.listar().pipe(map(lista => {
      const funcionario = lista.find(f => f.idFuncionario === idFuncionario && f.idSetor === idSetor);
      if (!funcionario) throw new Error('Funcionário não encontrado.');
      return funcionario;
    }));
  }

  criar(payload: FuncionarioPayload): Observable<FuncionarioModel> {
    if (this.remoto) return this.remoto.post<FuncionarioModel>('Funcionario', payload);
    return this.banco!.alterar(d => {
      if (!d.setores.some(s => s.idSetor === payload.idSetor)) throw new Error('Selecione um setor válido.');
      const registro: FuncionarioModel = {
        idFuncionario: proximoId(d.funcionarios.map(f => f.idFuncionario)),
        idSetor: payload.idSetor, nomeFu: payload.nomeFu.trim(), cargo: payload.cargo.trim(), statusFu: payload.statusFu,
      };
      d.funcionarios.push(registro);
      return registro;
    });
  }

  atualizarChave(idFuncionario: number, idSetorOriginal: number, payload: FuncionarioPayload): Observable<FuncionarioModel> {
    if (this.remoto) return this.remoto.put<FuncionarioModel>('Funcionario/' + idFuncionario + '/' + idSetorOriginal, payload);
    return this.banco!.alterar(d => {
      const registro = d.funcionarios.find(f => f.idFuncionario === idFuncionario && f.idSetor === idSetorOriginal);
      if (!registro) throw new Error('Funcionário não encontrado.');
      if (!d.setores.some(s => s.idSetor === payload.idSetor)) throw new Error('Selecione um setor válido.');
      registro.idSetor = payload.idSetor;
      registro.nomeFu = payload.nomeFu.trim();
      registro.cargo = payload.cargo.trim();
      registro.statusFu = payload.statusFu;
      return registro;
    });
  }

  excluirChave(idFuncionario: number, idSetor: number): Observable<void> {
    if (this.remoto) return this.remoto.delete<void>('Funcionario/' + idFuncionario + '/' + idSetor);
    return this.banco!.alterar(d => {
      if (d.requisicoes.some(r => r.idFuncionario === idFuncionario || r.idAlmoxarife === idFuncionario)) throw new Error('Não é possível excluir: o funcionário está vinculado a requisições como solicitante ou almoxarife responsável.');
      const antes = d.funcionarios.length;
      d.funcionarios = d.funcionarios.filter(f => !(f.idFuncionario === idFuncionario && f.idSetor === idSetor));
      if (d.funcionarios.length === antes) throw new Error('Funcionário não encontrado.');
    });
  }

}
