import { MODO_API } from '../core/modo-api';
import { ApiService } from '../core/api.service';
import { map, Observable } from 'rxjs';
import { Injectable, inject } from '@angular/core';
import { BancoLocalService, proximoId } from '../core/banco-local.service';
import { CategoriaModel, CategoriaPayload } from '../models/categoria.model';

@Injectable({ providedIn: 'root' })
export class CategoriasService {
  private readonly remoto = inject(MODO_API) ? inject(ApiService) : null;
  private readonly banco = this.remoto ? null : inject(BancoLocalService);
  listar(): Observable<CategoriaModel[]> {
    if (this.remoto) return this.remoto.get<{idcategoria: number; tipo: string}[]>('Categorium').pipe(map(cs => cs.map(c => ({ idCategoria: c.idcategoria, tipo: c.tipo }))));
    return this.banco!.ler(d => d.categorias);
  }

  criar(payload: CategoriaPayload): Observable<CategoriaModel> {
    const tipo = payload.tipo.trim();
    if (this.remoto) return this.remoto.post<CategoriaModel>('Categorium', { idCategoria: 0, tipo });
    return this.banco!.alterar(d => {
      if (d.categorias.some(c => c.tipo.toLowerCase() === tipo.toLowerCase())) throw new Error('Já existe uma categoria com este nome.');
      const registro: CategoriaModel = { idCategoria: proximoId(d.categorias.map(x => x.idCategoria)), tipo };
      d.categorias.push(registro);
      return registro;
    });
  }

  atualizar(id: number, payload: CategoriaPayload): Observable<CategoriaModel> {
    const tipo = payload.tipo.trim();
    const categoria = { idCategoria: id, tipo };
    if (this.remoto) {
      return this.remoto.put<void>('Categorium/' + id, categoria).pipe(map(() => categoria));
    }
    return this.banco!.alterar(d => {
      const registro = d.categorias.find(x => x.idCategoria === id);
      if (!registro) throw new Error('Categoria não encontrada.');
      if (d.categorias.some(x => x.idCategoria !== id && x.tipo.toLowerCase() === tipo.toLowerCase())) throw new Error('Já existe uma categoria com este nome.');
      registro.tipo = tipo;
      return registro;
    });
  }

  excluir(id: number): Observable<void> {
    if (this.remoto) return this.remoto.delete<void>('Categorium/' + id);
    return this.banco!.alterar(d => {
      if (d.itens.some(i => i.idCategoria === id)) throw new Error('Não é possível excluir: há itens vinculados a esta categoria.');
      const antes = d.categorias.length;
      d.categorias = d.categorias.filter(x => x.idCategoria !== id);
      if (d.categorias.length === antes) throw new Error('Categoria não encontrada.');
    });
  }

}
