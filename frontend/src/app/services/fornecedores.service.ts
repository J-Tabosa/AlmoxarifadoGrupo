import { Observable } from 'rxjs';
import { MODO_API } from '../core/modo-api';
import { ApiService } from '../core/api.service';
import { Injectable, inject } from '@angular/core';
import { BancoLocalService } from '../core/banco-local.service';
import { FornecedorModel, FornecedorPayload } from '../models/fornecedor.model';

@Injectable({ providedIn: 'root' })
export class FornecedoresService {
  private readonly remoto = inject(MODO_API) ? inject(ApiService) : null;
  private readonly banco = this.remoto ? null : inject(BancoLocalService);
  listar(): Observable<FornecedorModel[]> { return this.remoto ? this.remoto.get<FornecedorModel[]>('Fornecedor') : this.banco!.ler(d => d.fornecedores); }

  criar(payload: FornecedorPayload): Observable<FornecedorModel> {
    if (this.remoto) return this.remoto.post<FornecedorModel>('Fornecedor', payload);
    return this.banco!.alterar(d => {
      if (d.fornecedores.some(f => f.cnpj === payload.cnpj)) throw new Error('Já existe fornecedor com este CNPJ.');
      const enderecoId = this.proximoId(d.fornecedores.map(f => f.endereco?.idEndereco ?? f.idEndereco));
      const idFornecedor = this.proximoId(d.fornecedores.map(f => f.idFornecedor));
      const registro: FornecedorModel = {
        idFornecedor, idEndereco: enderecoId, nomeFo: payload.nomeFo.trim(), razaoSocial: payload.razaoSocial?.trim() || '', cnpj: payload.cnpj,
        contato: payload.contato.trim(), statusFo: payload.statusFo,
        endereco: { ...payload.endereco, idEndereco: enderecoId },
      };
      d.fornecedores.push(registro);
      return registro;
    });
  }

  atualizar(id: number, payload: FornecedorPayload): Observable<FornecedorModel> {
    if (this.remoto) return this.remoto.put<FornecedorModel>('Fornecedor/' + id, payload);
    return this.banco!.alterar(d => {
      const registro = d.fornecedores.find(f => f.idFornecedor === id);
      if (!registro) throw new Error('Fornecedor não encontrado.');
      if (d.fornecedores.some(f => f.idFornecedor !== id && f.cnpj === payload.cnpj)) throw new Error('Já existe fornecedor com este CNPJ.');
      registro.nomeFo = payload.nomeFo.trim();
      registro.razaoSocial = payload.razaoSocial?.trim() || '';
      registro.cnpj = payload.cnpj;
      registro.contato = payload.contato.trim();
      registro.statusFo = payload.statusFo;
      registro.endereco = { ...payload.endereco, idEndereco: registro.idEndereco };
      return registro;
    });
  }

  excluir(id: number): Observable<void> {
    if (this.remoto) return this.remoto.delete<void>('Fornecedor/' + id);
    return this.banco!.alterar(d => {
      const antes = d.fornecedores.length;
      d.fornecedores = d.fornecedores.filter(f => f.idFornecedor !== id);
      if (d.fornecedores.length === antes) throw new Error('Fornecedor não encontrado.');
    });
  }

  private proximoId(ids: number[]): number { return ids.length ? Math.max(...ids) + 1 : 1; }
}
