import { decodificarLocal } from '../core/endereco-planta';
import { Injectable, inject } from '@angular/core';
import { forkJoin, map } from 'rxjs';
import { ApiService } from '../core/api.service';
import { ItemModel, ItemPayload } from '../models/item.model';
import { LocalizacaoModel } from '../models/localizacao.model';
interface EstoqueApi { iditem: number; idlocalizacao: number; saldo: number; eMinimo: number; eMaximo: number; }
interface ItemApi { idItem: number; idCategoria: number; descricaoItem: string; unidade: string; statusIt: string; categoria: string | null; estoque: EstoqueApi[]; }
@Injectable({ providedIn: 'root' })
export class ItensApiService {
  private readonly api = inject(ApiService);
  listarLocalizacoes() { return this.api.get<LocalizacaoModel[]>('Localizacao').pipe(map(locais => locais.map(decodificarLocal))); }
  listar() {
    return forkJoin({ itens: this.api.get<ItemApi[]>('Item'), locais: this.listarLocalizacoes() }).pipe(map(({ itens, locais }): ItemModel[] => itens.map(i => {
      const estoques = (i.estoque ?? []).map(e => ({
        idItem: e.iditem, idLocalizacao: e.idlocalizacao, saldo: e.saldo, eMinimo: e.eMinimo, eMaximo: e.eMaximo,
        localizacao: locais.find(l => l.idLocalizacao === e.idlocalizacao) ?? null
      }));
      return { idItem: i.idItem, idCategoria: i.idCategoria, descricaoItem: i.descricaoItem, unidade: i.unidade, statusIt: i.statusIt,
        categoria: i.categoria ? { idCategoria: i.idCategoria, tipo: i.categoria } : null, estoques, saldoTotal: estoques.reduce((n,e) => n + e.saldo, 0) };
    })));
  }
  criar(payload: ItemPayload) {
    return this.api.post<{ idItem: number }>('Item', { ...payload, idItem: 0 }).pipe(map(r => {
      if (!Number.isSafeInteger(r?.idItem) || r.idItem <= 0)
        throw new Error('Resposta inesperada da API. Atualize a lista antes de repetir o cadastro.');
      return { idItem: r.idItem, idCategoria: payload.idCategoria, descricaoItem: payload.descricaoItem,
        unidade: payload.unidade, statusIt: payload.statusIt } as ItemModel;
    }));
  }
  atualizar(id: number, payload: ItemPayload) { return this.api.put<void>('Item/' + id, { ...payload, idItem: id }).pipe(map((): ItemModel => ({ ...payload, idItem: id, estoques: undefined }))); }
  excluir(id: number) { return this.api.delete<void>('Item/' + id); }
}
