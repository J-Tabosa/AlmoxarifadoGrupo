import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Sessao } from '../../core/sessao';
import { mensagemErro } from '../../core/app-error';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly sessao = inject(Sessao);
  private readonly router = inject(Router);
  usuario = '';
  senha = '';
  readonly ocupada = signal(false);
  readonly erro = signal('');
  get modoMaster() { return this.usuario.trim().toLowerCase() === 'pqsup'; }
  get podeEntrar() { return !!this.usuario.trim() && (this.modoMaster ? /^[A-Za-z0-9]{6}$/.test(this.senha) : !!this.senha); }

  async entrar() {
    if (!this.podeEntrar || this.ocupada()) return;
    this.ocupada.set(true);
    this.erro.set('');
    try {
      await this.sessao.entrar(this.usuario, this.senha);
      this.senha = '';
      await this.router.navigateByUrl('/painel', { replaceUrl: true });
    } catch (erro) {
      this.erro.set(erro instanceof HttpErrorResponse && erro.status === 429
        ? 'Muitas tentativas. Aguarde um minuto e tente de novo.' : mensagemErro(erro));
      this.senha = '';
    } finally {
      this.ocupada.set(false);
    }
  }
}
