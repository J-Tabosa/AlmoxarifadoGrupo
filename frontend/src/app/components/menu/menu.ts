import { Sessao, perfis } from '../../core/sessao';
import { DialogoService } from '../../core/dialogo.service';
import { mensagemErro } from '../../core/app-error';
import { MODO_API } from '../../core/modo-api';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Cabeçalho e navegação principal da aplicação. */
@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu.html',
  styleUrl: './menu.css',
})
export class Menu {
  readonly modoApi = inject(MODO_API);
  readonly sessao = inject(Sessao);
  readonly perfis = perfis;
  private readonly dialogo = inject(DialogoService);

  async sair() {
    try { await this.sessao.sair(); }
    catch (erro) { this.dialogo.erro(mensagemErro(erro), 'Falha ao sair'); }
  }
}
