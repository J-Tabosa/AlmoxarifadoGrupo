import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, input, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { mensagemErro } from '../../core/app-error';
import { ApiService } from '../../core/api.service';
import { MODO_API } from '../../core/modo-api';

type TipoAjuste = 'entrada' | 'saida';
interface AjusteEstoque {
  idContramedida: number;
  idInventario: number;
  idItem: number;
  descricaoItem: string;
  idLocalizacao: number;
  endereco: string;
  tipo: TipoAjuste;
  quantidade: number;
  unidade?: string;
  dataRegistro: string;
  responsavel: string;
}

@Component({
  selector: 'app-ajustes-estoque',
  imports: [DatePipe, RouterLink],
  templateUrl: './ajustes-estoque.html',
  styles: ['.ajustes-panel { margin-block: 16px; } .ajustes-actions { display: flex; gap: 8px; flex-wrap: wrap; }'],
})
export class AjustesEstoque implements OnInit {
  readonly tipo = input.required<TipoAjuste>();
  readonly modoApi = inject(MODO_API);
  private readonly api = this.modoApi ? inject(ApiService) : null;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  ajustes: AjusteEstoque[] = [];
  carregando = false;
  erro = '';

  ngOnInit(): void { this.carregar(); }

  get registros(): AjusteEstoque[] {
    return this.ajustes.filter(a => a.tipo === this.tipo()).slice(0, 12);
  }

  carregar(): void {
    if (!this.api || this.carregando) return;
    this.carregando = true;
    this.erro = '';
    this.api.get<AjusteEstoque[]>('Alertas/movimentos-inventario').pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.carregando = false;
        this.cdr.markForCheck();
      }),
    ).subscribe({
      next: dados => { this.ajustes = dados; },
      error: e => { this.erro = mensagemErro(e); },
    });
  }
}
