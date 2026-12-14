import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { numero, Resumo } from './analise';

const cores = [
  ['Regular', 'var(--ok)'], ['Abaixo do mínimo', 'var(--red)'], ['Acima do máximo', 'var(--gold)'],
  ['Sem saldo', 'var(--violet)'], ['Sem limites', 'var(--blue)'], ['Inativo', 'var(--muted)']
];

@Component({
  selector: 'app-distribuicao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './distribuicao.html',
  styleUrl: './distribuicao.css'
})
export class Distribuicao {
  posicoes = input.required<Resumo['posicoes']>();
  selecionar = output<string>();
  numero = numero;

  readonly grupos = computed(() => {
    const n = this.posicoes().length;
    const contagens = new Map<string, number>();
    for (const e of this.posicoes())
      contagens.set(e.situacao, (contagens.get(e.situacao) ?? 0) + 1);
    let inicio = 0;
    const segmentos: string[] = [];
    const legenda = cores.map(([nome, cor]) => {
      const valor = contagens.get(nome) ?? 0;
      const percentual = n ? 100 * valor / n : 0;
      if (valor) segmentos.push(cor + ' ' + inicio + '% ' + (inicio + percentual) + '%');
      inicio += percentual;
      return { nome, cor, valor, percentual };
    });
    return { legenda, fundo: n ? 'conic-gradient(' + segmentos.join(',') + ')' : 'var(--line2)' };
  });
}
