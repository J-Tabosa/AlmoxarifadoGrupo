import { Observable, map } from 'rxjs';
import { MODO_API } from '../core/modo-api';
import { ApiService } from '../core/api.service';
import { Injectable, inject } from '@angular/core';
import { BancoLocalService, proximoId } from '../core/banco-local.service';
import { SetorModel, SetorPayload } from '../models/setor.model';

@Injectable({ providedIn: 'root' })
export class SetoresService {
  private readonly remoto = inject(MODO_API) ? inject(ApiService) : null;
  private readonly banco = this.remoto ? null : inject(BancoLocalService);

  listar(): Observable<SetorModel[]> {
    if (this.remoto) return this.remoto.get<SetorModel[]>('Setor');
    return this.banco!.ler(d => d.setores);
  }

  criar(payload: SetorPayload): Observable<SetorModel> {
    if (this.remoto) return this.remoto.post<SetorModel>('Setor', { ...payload, idSetor: 0 });
    return this.banco!.alterar(d => {
      const nome = payload.nomeSetor.trim();
      if (d.setores.some(s => s.nomeSetor.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um setor com este nome.');
      const registro: SetorModel = { idSetor: proximoId(d.setores.map(x => x.idSetor)), nomeSetor: nome };
      d.setores.push(registro);
      return registro;
    });
  }

  atualizar(id: number, payload: SetorPayload): Observable<SetorModel> {
    if (this.remoto) return this.remoto.put<void>('Setor/' + id, { ...payload, idSetor: id }).pipe(map(() => ({ ...payload, idSetor: id })));
    return this.banco!.alterar(d => {
      const registro = d.setores.find(x => x.idSetor === id);
      if (!registro) throw new Error('Setor não encontrado.');
      const nome = payload.nomeSetor.trim();
      if (d.setores.some(x => x.idSetor !== id && x.nomeSetor.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um setor com este nome.');
      registro.nomeSetor = nome;
      return registro;
    });
  }

  excluir(id: number): Observable<void> {
    if (this.remoto) return this.remoto.delete<void>('Setor/' + id);
    return this.banco!.alterar(d => {
      if (d.funcionarios.some(f => f.idSetor === id)) throw new Error('Não é possível excluir: há funcionários vinculados a este setor.');
      const antes = d.setores.length;
      d.setores = d.setores.filter(x => x.idSetor !== id);
      if (d.setores.length === antes) throw new Error('Setor não encontrado.');
    });
  }

}
