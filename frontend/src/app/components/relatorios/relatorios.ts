import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, map, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/app-error';
import { BancoLocalService } from '../../core/banco-local.service';
import { MODO_API } from '../../core/modo-api';
import { Dados, Periodo, dadosLocais, dataBR, dataLocal, deslocar, duracao, ultimos } from './dados';
import { Barra, Filtros, Ranking, analisar, classificar, numero, preparar, semFiltros } from './analise';
import { Aba, Selecao, abas, coberturaCurta, detalhar, exibir, gerarCsv, ordenar, semConsumo } from './detalhes';
import { Distribuicao } from './distribuicao';
import { Evolucao } from './evolucao';

const intervalo = 5 * 60_000;
const porPagina = 15;
const ordemInicial: Record<Aba, number> = {
  materiais: 1, reposicao: 6, posicoes: 7, entradas: 5, saidas: 5, lotes: 0, inventarios: 0, fornecedores: 1
};

@Component({
  selector: 'app-relatorios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Evolucao, Distribuicao],
  styleUrl: './relatorios.css',
  templateUrl: './relatorios.html',
})
export class Relatorios {
  readonly modoApi = inject(MODO_API);
  private readonly api = this.modoApi ? inject(ApiService) : null;
  private readonly banco = this.modoApi ? null : inject(BancoLocalService);
  private consulta?: Subscription;
  private digitacao?: ReturnType<typeof setTimeout>;
  private proximaLeitura = 0;
  private timer?: ReturnType<typeof setTimeout>;

  readonly numero = numero;
  readonly dataBR = dataBR;
  readonly exibir = exibir;
  readonly abas = Object.entries(abas) as [Aba, string][];
  readonly coberturaCurta = coberturaCurta;
  readonly semConsumo = semConsumo;
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly hora = signal('');
  readonly base = signal<ReturnType<typeof preparar> | null>(null);
  readonly filtros = signal<Filtros>({ ...semFiltros });
  readonly resumo = computed(() => {
    const base = this.base();
    return base ? analisar(base, this.filtros()) : null;
  });
  readonly ranking = signal<Ranking>('categorias');
  readonly contextoImpressao = computed(() => {
    const { categoria, unidade, busca } = this.filtros();
    return [categoria, unidade, busca, this.selecao().filtro, this.selecao().grupo?.nome].filter(Boolean).join(' · ');
  });
  readonly barras = computed(() => {
    const resumo = this.resumo();
    return resumo ? classificar(resumo, this.ranking()).slice(0, 5) : [];
  });
  readonly selecao = signal<Selecao>({ aba: 'materiais' });
  readonly horizonte = signal(7);
  readonly ordem = signal({ coluna: 1, desc: false });
  readonly pagina = signal(1);
  readonly tabela = computed(() => {
    const resumo = this.resumo();
    return resumo ? detalhar(resumo, this.selecao(), this.horizonte()) : null;
  });
  readonly linhas = computed(() => {
    const tabela = this.tabela();
    const { coluna, desc } = this.ordem();
    return tabela ? ordenar(tabela, coluna, desc) : [];
  });
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.linhas().length / porPagina)));
  readonly visiveis = computed(() => {
    const inicio = (this.pagina() - 1) * porPagina;
    return this.linhas().slice(inicio, inicio + porPagina);
  });
  readonly comparacao = computed(() => {
    const p = this.base()?.periodo;
    return p ? dataBR(deslocar(p.inicio, -duracao(p))) + ' a ' + dataBR(deslocar(p.inicio, -1)) : '';
  });

  hoje = dataLocal();
  periodo = ultimos(30, this.hoje);
  dias = 30;
  rascunho = { ...this.periodo };
  retorno?: { periodo: Periodo; dias: number };
  busca = '';
  validacao = '';

  constructor() {
    this.atualizar();
    const conferir = () => {
      if (!document.hidden && !this.carregando() && Date.now() >= this.proximaLeitura)
        this.atualizar();
    };
    document.addEventListener('visibilitychange', conferir);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      clearTimeout(this.digitacao);
      this.consulta?.unsubscribe();
      document.removeEventListener('visibilitychange', conferir);
    });
  }

  private agendar() {
    this.proximaLeitura = Date.now() + intervalo;
    this.timer = setTimeout(() => {
      if (!document.hidden) this.atualizar();
    }, intervalo);
  }

  atualizar() {
    clearTimeout(this.timer);
    this.hoje = dataLocal();
    if (this.dias) this.periodo = ultimos(this.dias, this.hoje);
    const p = this.periodo;
    this.consulta?.unsubscribe();
    this.carregando.set(true);
    this.erro.set('');
    if (this.base()?.periodo.inicio !== p.inicio || this.base()?.periodo.fim !== p.fim)
      this.base.set(null);
    const fonte = this.api
      ? this.api.get<Dados>('Relatorios?inicio=' + p.inicio + '&fim=' + p.fim)
      : this.banco!.ler(b => dadosLocais(b, p, this.hoje));
    this.consulta = fonte.pipe(timeout(30_000), map(d => preparar(d, p))).subscribe({
      next: base => {
        this.base.set(base);
        this.pagina.set(Math.min(this.pagina(), this.paginas()));
        this.agendar();
        this.hora.set(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        this.carregando.set(false);
      },
      error: erro => {
        this.agendar();
        this.erro.set(mensagemErro(erro));
        this.carregando.set(false);
      }
    });
  }

  escolher(dias: number) {
    this.dias = dias;
    this.retorno = undefined;
    this.validacao = '';
    if (dias) this.aplicar(ultimos(dias));
    else this.rascunho = { ...this.periodo };
  }

  aplicar(p: Periodo) {
    const n = duracao(p);
    if (!Number.isInteger(n) || n < 1 || n > 366 || p.fim > dataLocal() || p.inicio < '1002-01-01') {
      this.validacao = 'Escolha de 1 a 366 dias, terminando até hoje.';
      return;
    }
    this.validacao = '';
    this.periodo = { ...p };
    this.rascunho = { ...p };
    this.pagina.set(1);
    this.atualizar();
  }

  ampliar(p: Periodo) {
    if (duracao(this.periodo) === 1) return;
    this.retorno ??= { periodo: this.periodo, dias: this.dias };
    this.dias = 0;
    this.aplicar(p);
  }

  voltar() {
    if (!this.retorno) return;
    const { periodo, dias } = this.retorno;
    this.retorno = undefined;
    this.dias = dias;
    this.aplicar(periodo);
  }

  pesquisar(texto: string) {
    this.busca = texto;
    clearTimeout(this.digitacao);
    this.digitacao = setTimeout(() => this.filtrar({ busca: texto }), 180);
  }

  filtrar(alteracao: Partial<Filtros>) {
    this.filtros.update(f => ({ ...f, ...alteracao }));
    this.pagina.set(1);
    if (this.selecao().grupo) this.abrir(this.selecao().aba);
  }

  limpar() {
    clearTimeout(this.digitacao);
    this.busca = '';
    this.filtros.set({ ...semFiltros });
    this.ranking.set('categorias');
    this.horizonte.set(7);
    this.abrir('materiais');
    if (this.dias !== 30 || !this.base()) this.escolher(30);
  }

  abrir(aba: Aba, filtro = '', rolar = false, grupo?: Barra) {
    this.selecao.set({ aba, filtro, grupo });
    this.ordem.set({ coluna: ordemInicial[aba], desc: ['posicoes', 'saidas', 'entradas', 'inventarios'].includes(aba) });
    this.pagina.set(1);
    if (rolar) {
      const detalhes = document.getElementById('detalhes-relatorio');
      detalhes?.focus({ preventScroll: true });
      detalhes?.scrollIntoView?.({ block: 'start' });
    }
  }

  explorar(barra: Barra) {
    switch (this.ranking()) {
      case 'categorias':
        this.filtrar({ categoria: barra.chave === this.filtros().categoria ? '' : barra.chave });
        this.abrir('materiais', 'Com saldo');
        break;
      case 'setores': this.abrir('saidas', '', true, barra); break;
      case 'recebimentos': this.abrir('entradas', '', true, barra); break;
      case 'estados': this.abrir('fornecedores', '', true, barra); break;
    }
  }

  planejar(dias: number) {
    this.horizonte.set(dias);
    this.pagina.set(1);
  }

  ordenarPor(coluna: number) {
    this.ordem.update(o => ({ coluna, desc: o.coluna === coluna && !o.desc }));
    this.pagina.set(1);
  }

  exportar() {
    const tabela = this.tabela();
    if (!tabela || !tabela.linhas.length) return;
    const csv = gerarCsv(tabela.colunas, this.linhas());
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = (this.modoApi ? 'almoxarifado-' : 'demo-') + this.selecao().aba +
      '-' + this.periodo.inicio + '-' + this.periodo.fim + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  imprimir() { window.print(); }
}
