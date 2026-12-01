import { HttpErrorResponse } from '@angular/common/http';
export function mensagemErro(erro: unknown): string {
  if (erro instanceof HttpErrorResponse) {
    if (erro.status === 0) return 'API inacessível. Confira se o back-end está rodando.';
    if (typeof erro.error === 'string' && erro.error.trim() && !erro.error.trim().startsWith('<')) return erro.error;
    if (erro.error?.errors) {
      const msgs = Object.values(erro.error.errors).flat().filter(x => typeof x === 'string');
      if (msgs.length) return msgs.join(' ');
    }
    return 'A API não concluiu a operação (HTTP ' + erro.status + '). Confira o terminal do back-end.';
  }
  return erro instanceof Error && erro.message ? erro.message : 'Não foi possível concluir a operação.';
}
