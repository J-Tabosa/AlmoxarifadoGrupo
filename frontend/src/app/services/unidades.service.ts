import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../core/api.service';
import { BancoLocal, BancoLocalService } from '../core/banco-local.service';
import { MODO_API } from '../core/modo-api';
import { UnidadeModel, UNIDADES_INICIAIS } from '../models/unidade.model';

function catalogo(d: BancoLocal): UnidadeModel[] {
  return d.unidades ?? [...UNIDADES_INICIAIS.map(u => ({ ...u })),
    ...[...new Set(d.itens.map(i => i.unidade.trim().toUpperCase()))]
      .filter(c => !UNIDADES_INICIAIS.some(u => u.codigo === c))
      .map(c => ({ codigo: c, descricao: 'Unidade ' + c }))];
}

@Injectable({ providedIn: 'root' })
export class UnidadesService {
  private readonly remoto = inject(MODO_API) ? inject(ApiService) : null;
  private readonly banco = this.remoto ? null : inject(BancoLocalService);
  listar(): Observable<UnidadeModel[]> {
    return this.remoto ? this.remoto.get<UnidadeModel[]>('Unidade') : this.banco!.ler(catalogo);
  }
  criar(dados: UnidadeModel): Observable<UnidadeModel> {
    const u = { codigo: dados.codigo.trim().toUpperCase(), descricao: dados.descricao.trim() };
    if (this.remoto) return this.remoto.post<UnidadeModel>('Unidade', u);
    return this.banco!.alterar(d => {
      if (!/^[A-Z][A-Z0-9]?$/.test(u.codigo) || !u.descricao || u.descricao.length > 60) throw new Error('Unidade inválida.');
      d.unidades = catalogo(d);
      if (d.unidades.some(x => x.codigo === u.codigo)) throw new Error('Unidade já cadastrada.');
      d.unidades.push(u); return u;
    });
  }
  atualizar(codigo: string, u: UnidadeModel): Observable<UnidadeModel> {
    if (this.remoto) return this.remoto.put<UnidadeModel>('Unidade/' + encodeURIComponent(codigo), u);
    return this.banco!.alterar(d => {
      d.unidades = catalogo(d);
      const registro = d.unidades.find(x => x.codigo === codigo);
      if (!registro || u.codigo !== codigo || !u.descricao.trim() || u.descricao.trim().length > 60) throw new Error('Unidade inválida.');
      registro.descricao = u.descricao.trim(); return registro;
    });
  }
  excluir(codigo: string): Observable<void> {
    if (this.remoto) return this.remoto.delete<void>('Unidade/' + encodeURIComponent(codigo));
    return this.banco!.alterar(d => {
      if (d.itens.some(i => i.unidade.toUpperCase() === codigo)) throw new Error('Há itens vinculados a esta unidade.');
      d.unidades = catalogo(d);
      if (!d.unidades.some(u => u.codigo === codigo)) throw new Error('Unidade não encontrada.');
      d.unidades = d.unidades.filter(u => u.codigo !== codigo);
    });
  }
}
