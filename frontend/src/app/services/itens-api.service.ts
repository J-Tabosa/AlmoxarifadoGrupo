import { decodificarLocal } from '../core/endereco-planta';
import { Injectable } from '@angular/core';
import { map, timeout, Observable } from 'rxjs';
import { ApiService } from '../core/api.service';
import { ItemModel, ItemPayload } from '../models/item.model';
import { LocalizacaoModel } from '../models/localizacao.model';
interface EstoqueApi { idItem?: number; idLocalizacao?: number; iditem?: number; idlocalizacao?: number; saldo: number; eMinimo: number; eMaximo: number; localizacao?: LocalizacaoModel | null; }
interface ItemApi { idItem: number; idCategoria: number; descricaoItem: string; unidade: string; statusIt: string; iMinimo?: number; iMaximo?: number; saldoTotal?: number; categoria: string | null; estoque: EstoqueApi[]; }
@Injectable({ providedIn: 'root' })
export class ItensApiService {
  constructor(private api: ApiService) {}
  listarLocalizacoes() {
    return this.api.get<LocalizacaoModel[]>('Localizacao').pipe(
      timeout(15000),
      map(locais => locais.map(decodificarLocal))
    );
  }
  listar(): Observable<ItemModel[]> {
    // Cada item já vem com seus vínculos de estoque e endereços.
    return this.api.get<ItemApi[]>('Item').pipe(
      timeout(15000),
      map(itens => itens.map(item => this.converterItem(item)))
    );
  }

  private converterItem(i: ItemApi): ItemModel {
      const estoques = (i.estoque ?? []).map(e => {
        const idLocalizacao = e.idLocalizacao ?? e.idlocalizacao;
        if (idLocalizacao === undefined || !Number.isSafeInteger(idLocalizacao) || idLocalizacao <= 0) throw new Error('A API retornou um estoque sem ID de localização válido.');
        return { idItem: e.idItem ?? e.iditem ?? i.idItem, idLocalizacao,
          saldo: e.saldo, eMinimo: e.eMinimo, eMaximo: e.eMaximo,
          localizacao: e.localizacao ? decodificarLocal(e.localizacao) : null };
      });
      return { idItem: i.idItem, idCategoria: i.idCategoria, descricaoItem: i.descricaoItem,
        unidade: i.unidade, statusIt: i.statusIt.trim().toUpperCase(),
        categoria: i.categoria ? { idCategoria: i.idCategoria, tipo: i.categoria } : null,
        iMinimo: i.iMinimo ?? 0, iMaximo: i.iMaximo ?? 0,
        estoques, saldoTotal: i.saldoTotal ?? estoques.reduce((n,e) => n + e.saldo, 0) };

  }
  criar(payload: ItemPayload) {
    return this.api.post<{ idItem: number }>('Item', { ...payload, idItem: 0 }).pipe(map(r => {
      if (!Number.isSafeInteger(r?.idItem) || r.idItem <= 0)
        throw new Error('Resposta inesperada da API. Atualize a lista antes de repetir o cadastro.');
      return { idItem: r.idItem, idCategoria: payload.idCategoria, descricaoItem: payload.descricaoItem,
        unidade: payload.unidade, statusIt: payload.statusIt, iMinimo: payload.iMinimo ?? 0, iMaximo: payload.iMaximo ?? 0 };
    }));
  }
  atualizar(id: number, payload: ItemPayload) {
    return this.api.put<void>('Item/' + id, { ...payload, idItem: id }).pipe(
      map((): ItemModel => ({ ...payload, idItem: id, estoques: undefined }))
    );
  }
  excluir(id: number) {
    return this.api.delete<void>('Item/' + id);
  }
}
