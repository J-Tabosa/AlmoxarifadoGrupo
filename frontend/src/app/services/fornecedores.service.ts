import { Observable } from 'rxjs';
import { MODO_API } from '../core/modo-api';
import { ApiService } from '../core/api.service';
import { Injectable, inject } from '@angular/core';
import { BancoLocalService, proximoId } from '../core/banco-local.service';
import { FornecedorModel, FornecedorPayload } from '../models/fornecedor.model';

@Injectable({ providedIn: 'root' })
export class FornecedoresService {
  private readonly remoto = inject(MODO_API) ? inject(ApiService) : null;
  private readonly banco = this.remoto ? null : inject(BancoLocalService);
  listar(): Observable<FornecedorModel[]> {
    if (this.remoto) return this.remoto.get<FornecedorModel[]>('Fornecedor');
    return this.banco!.ler(d => d.fornecedores);
  }

  criar(payload: FornecedorPayload): Observable<FornecedorModel> {
    if (this.remoto) return this.remoto.post<FornecedorModel>('Fornecedor', payload);
    return this.banco!.alterar(d => {
      if (d.fornecedores.some(f => f.cnpj === payload.cnpj)) throw new Error('Já existe fornecedor com este CNPJ.');
      const enderecoId = proximoId(d.fornecedores.map(f => f.endereco?.idEndereco ?? f.idEndereco));
      const idFornecedor = proximoId(d.fornecedores.map(f => f.idFornecedor));
      const registro: FornecedorModel = {
        idFornecedor, ...this.dadosFornecedor(payload, enderecoId),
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
      Object.assign(registro, this.dadosFornecedor(payload, registro.idEndereco));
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

  private dadosFornecedor(payload: FornecedorPayload, idEndereco: number) {
    return {
      idEndereco,
      nomeFo: payload.nomeFo.trim(),
      razaoSocial: payload.razaoSocial?.trim() || '',
      cnpj: payload.cnpj,
      contato: payload.contato.trim(),
      statusFo: payload.statusFo,
      endereco: { ...payload.endereco, idEndereco }
    };
  }
}
