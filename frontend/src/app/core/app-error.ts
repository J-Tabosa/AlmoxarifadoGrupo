import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

export function mensagemErro(erro: unknown): string {
  if (erro instanceof TimeoutError) return 'A consulta à API excedeu o tempo limite. Confira o back-end e tente atualizar.';
  if (erro instanceof HttpErrorResponse) {
    const rota = erro.url?.split('?')[0] ?? 'API';
    if (erro.status === 0) return 'API inacessível. Confira se o back-end está rodando. (' + rota + ')';
    const dados = erro.error;
    if (dados?.errors && typeof dados.errors === 'object') {
      const msgs = Object.values(dados.errors).flat().filter(x => typeof x === 'string');
      if (msgs.length) return msgs.join(' ');
    }
    if (typeof dados?.detail === 'string' && dados.detail.trim()) return dados.detail + ' (' + rota + ' · HTTP ' + erro.status + ')';
    // Não exibe stack traces retornados pela página de desenvolvimento do servidor.
    if (erro.status < 500 && typeof dados === 'string' && dados.trim() && !dados.trim().startsWith('<')) return dados;
    return 'A API não concluiu a operação (HTTP ' + erro.status + ', ' + rota + '). Confira o terminal do back-end.';
  }
  return erro instanceof Error && erro.message ? erro.message : 'Não foi possível concluir a operação.';
}
