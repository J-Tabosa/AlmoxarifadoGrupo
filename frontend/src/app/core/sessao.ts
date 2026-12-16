import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { firstValueFrom, tap, timeout } from 'rxjs';
import { MODO_API } from './modo-api';
import { DialogoService } from './dialogo.service';

export const perfis = { master: 'Master', administrador: 'Administrador', operador: 'Operador', consulta: 'Consulta' };
export type Perfil = keyof typeof perfis;
export type PerfilComum = Exclude<Perfil, 'master'>;

export interface Conta {
  idFuncionario: number;
  usuario: string;
  nome: string;
  perfil: Perfil;
}

@Injectable({ providedIn: 'root' })
export class Sessao {
  private readonly injector = inject(Injector);
  private get http() { return this.injector.get(HttpClient); }
  private readonly modoApi = inject(MODO_API);
  private estado = signal<Conta | null>(null);
  private consulta?: Promise<Conta | null>;
  readonly conta = this.estado.asReadonly();
  readonly master = computed(() => this.conta()?.perfil === 'master');
  readonly administrar = computed(() => !this.modoApi || this.master() || this.conta()?.perfil === 'administrador');
  readonly operar = computed(() => this.administrar() || this.conta()?.perfil === 'operador');

  private async consultar(): Promise<Conta | null> {
    const sessao = await firstValueFrom(this.http.get<{ conta: Conta | null }>('/api/Auth/sessao').pipe(timeout(12_000)));
    this.estado.set(sessao.conta);
    return sessao.conta;
  }

  verificar() {
    if (this.estado()) return Promise.resolve(this.estado());
    this.consulta ??= this.consultar().catch(() => null).finally(() => this.consulta = undefined);
    return this.consulta;
  }

  async entrar(usuario: string, senha: string) {
    await this.consultar();
    await firstValueFrom(this.http.post('/api/Auth/entrar', { usuario, senha }).pipe(timeout(15_000)));
    if (!await this.consultar()) throw new Error('Não foi possível abrir a sessão. Confira se o navegador aceita cookies.');
  }

  async sair() {
    await firstValueFrom(this.http.post('/api/Auth/sair', {}).pipe(timeout(12_000)));
    this.encerrar();
  }

  encerrar() {
    if (!this.estado()) return;
    this.estado.set(null);
    // A recarga limpa dados em memória, inclusive do mapa e dos formulários.
    window.location.assign('/login');
  }
}

export const sessaoExpirada: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/') || req.url.startsWith('/api/Auth/')) return next(req);
  const sessao = inject(Sessao);
  return next(req).pipe(tap({ error: erro => {
    if (erro instanceof HttpErrorResponse && erro.status === 401) sessao.encerrar();
  } }));
};

export const acessoNecessario: CanActivateChildFn = async (rota) => {
  if (!inject(MODO_API)) return true;
  const sessao = inject(Sessao);
  const router = inject(Router);
  const dialogo = inject(DialogoService);
  if (!await sessao.verificar()) return router.createUrlTree(['/login']);
  if ((rota.data['acesso'] === 'admin' && !sessao.administrar()) ||
      (rota.data['acesso'] === 'operacao' && !sessao.operar())) {
    dialogo.erro('Seu perfil não tem acesso a esta tela.', 'Acesso restrito');
    return router.createUrlTree(['/painel']);
  }
  return true;
};
