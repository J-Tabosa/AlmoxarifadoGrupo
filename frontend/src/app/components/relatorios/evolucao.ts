import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { numero, Ponto } from './analise';
import { dataBR, Periodo } from './dados';

@Component({
  selector: 'app-evolucao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './evolucao.html',
  styleUrl: './evolucao.css'
})
export class Evolucao {
  pontos = input.required<Ponto[]>();
  unidade = input.required<string>();
  passo = input.required<number>();
  selecionado = input<Periodo | undefined>();
  recorte = output<Periodo>();
  indice = signal<number | null>(null);
  numero = numero;
  readonly grafico = computed(() => {
    const pontos = this.pontos();
    const max = Math.max(0, ...pontos.map(p => Math.max(p.entradas, p.saidas)));
    const ordem = 10 ** Math.floor(Math.log10(Math.max(1, max / 4)));
    const intervalo = Math.max(1, Math.ceil(max / 4 / ordem) * ordem);
    const teto = intervalo * 4;
    const passo = Math.ceil((pontos.length - 1) / 6);
    const serie = pontos.map((p, i) => ({
      ...p, x: pontos.length === 1 ? 50 : i * 100 / (pontos.length - 1),
      entrada: 100 - p.entradas / teto * 100, saida: 100 - p.saidas / teto * 100,
      rotulo: dataBR(p.inicio).slice(0, 5),
      intervalo: dataBR(p.inicio).slice(0, 5) + (p.inicio === p.fim ? '' : ' – ' + dataBR(p.fim).slice(0, 5)),
      mostrar: i === 0 || i === pontos.length - 1 || (i % passo === 0 && pontos.length - 1 - i >= passo * 0.7)
    }));
    const caminho = (tipo: 'entrada' | 'saida') => serie.map(p => p.x + ',' + p[tipo]).join(' ');
    return { serie, max, entradas: caminho('entrada'), saidas: caminho('saida'),
      niveis: [4, 3, 2, 1, 0].map(n => numero(n * intervalo)) };
  });
  readonly destaque = computed(() => {
    const i = this.indice();
    return i == null ? null : this.grafico().serie[i];
  });
}
