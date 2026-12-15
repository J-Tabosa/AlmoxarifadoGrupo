import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, firstValueFrom, map, of, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/app-error';
import { BancoLocalService } from '../../core/banco-local.service';
import { MODO_API } from '../../core/modo-api';
import { Dados, Lancamentos, Periodo, dadosLocais, dataBR, dataLocal, deslocar, duracao, lancamentosLocais, ultimos } from './dados';
import { Barra, Filtros, Ranking, analisar, classificar, medidaRanking, numero, preparar, rankingPorMaterial, rankings, semFiltros } from './analise';
import { Aba, Selecao, abas, coberturaCurta, detalhar, exibir, gerarCsv, ordenar, semConsumo, tabelaMovimentos, tabelaRanking } from './detalhes';
import { Distribuicao } from './distribuicao';
import { Evolucao } from './evolucao';

const intervalo = 5 * 60_000;
const porPagina = 15;
const ordemInicial: Record<Aba, number> = {
  materiais: 1, reposicao: 6, posicoes: 7, entradas: 5, saidas: 0, lotes: 0,
  inventarios: 0, fornecedores: 1, movimentos: 0, ranking: 0
};
const ordemDesc = new Set<Aba>(['posicoes', 'entradas', 'inventarios', 'movimentos']);
const semMovimentos: Lancamentos = { entradas: [], saidas: [] };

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
  private consultaMovimentos?: Subscription;
  private digitacao?: ReturnType<typeof setTimeout>;
  private proximaLeitura = 0;
  private timer?: ReturnType<typeof setTimeout>;

  readonly numero = numero;
  readonly dataBR = dataBR;
  readonly exibir = exibir;
  readonly abas = (Object.entries(abas) as [Aba, string][]).filter(([aba]) => aba !== 'movimentos');
  readonly tiposRanking = Object.entries(rankings) as [Ranking, string][];
  readonly coberturaCurta = coberturaCurta;
  readonly semConsumo = semConsumo;
  readonly carregando = signal(false);
  readonly erro = signal('');
  readonly erroMovimentos = signal('');
  readonly carregandoMovimentos = signal(false);
  readonly exportando = signal(false);
  readonly erroExportacao = signal('');
  readonly movimentos = signal<Lancamentos>(semMovimentos);
  readonly diaDetalhe = signal('');
  readonly hora = signal('');
  readonly base = signal<ReturnType<typeof preparar> | null>(null);
  readonly filtros = signal<Filtros>({ ...semFiltros });
  readonly resumo = computed(() => {
    const base = this.base();
    return base ? analisar(base, this.filtros()) : null;
  });
  readonly ranking = signal<Ranking>('categorias');
  readonly limiteRanking = signal(5);
  readonly medidaRanking = computed(() => medidaRanking(this.ranking(), this.filtros().unidade));
  readonly contextoDetalhes = computed(() => {
    const { filtro, grupo, material, ponto } = this.selecao();
    return [filtro, grupo?.nome, material?.nome, ponto ? this.intervaloDetalhe(ponto) : ''].filter(Boolean).join(' · ');
  });
  readonly contextoImpressao = computed(() => {
    const { categoria, unidade, busca } = this.filtros();
    return [categoria, unidade, busca, this.contextoDetalhes()].filter(Boolean).join(' · ');
  });
  readonly barras = computed(() => {
    const resumo = this.resumo();
    return resumo ? classificar(resumo, this.ranking()).slice(0, this.limiteRanking()) : [];
  });
  readonly setoresConsumo = computed(() => {
    const r = this.resumo();
    return r ? classificar(r, 'setores').sort((a,b) => a.nome.localeCompare(b.nome, 'pt-BR')) : [];
  });
  readonly selecao = signal<Selecao>({ aba: 'materiais' });
  readonly horizonte = signal(7);
  readonly ordem = signal({ coluna: 1, desc: false });
  readonly pagina = signal(1);
  readonly tabela = computed(() => {
    const resumo = this.resumo();
    if (!resumo) return null;
    const selecao = this.selecao();
    if (selecao.aba === 'movimentos') {
      const dia = this.diaDetalhe();
      const lista = this.movimentos();
      const aceita = (m: { data: string }) => m.data.slice(0, 10) === dia;
      return tabelaMovimentos(resumo, dia ? { entradas: lista.entradas.filter(aceita),
        saidas: lista.saidas.filter(aceita) } : lista);
    }
    if (selecao.aba === 'ranking')
      return tabelaRanking(resumo, this.ranking(), this.barras(), this.medidaRanking());
    return detalhar(resumo, selecao, this.horizonte());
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
      this.consultaMovimentos?.unsubscribe();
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
    if (this.base()?.periodo.inicio !== p.inicio || this.base()?.periodo.fim !== p.fim) {
      if (this.selecao().ponto) this.abrir('materiais');
      this.base.set(null);
    }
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
        const ponto = this.selecao().ponto;
        if (ponto) this.carregarMovimentos(ponto);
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

  private consultarMovimentos(p: Periodo, itens?: Set<number>) {
    if (itens?.size === 0) return of(semMovimentos);
    if (!this.api) return this.banco!.ler(b => lancamentosLocais(b, p, itens));
    const parametros = new URLSearchParams({ inicio: p.inicio, fim: p.fim });
    for (const id of itens ?? []) parametros.append('itens', String(id));
    return this.api.get<Lancamentos>('Relatorios/Movimentos?' + parametros).pipe(timeout(45_000));
  }

  carregarMovimentos(p: Periodo) {
    this.consultaMovimentos?.unsubscribe();
    this.pagina.set(1);
    this.erroMovimentos.set('');
    this.carregandoMovimentos.set(true);
    this.consultaMovimentos = this.consultarMovimentos(p).subscribe({
      next: dados => {
        this.movimentos.set(dados);
        this.carregandoMovimentos.set(false);
      },
      error: erro => {
        this.erroMovimentos.set(mensagemErro(erro));
        this.carregandoMovimentos.set(false);
      }
    });
  }

  selecionarPonto(p: Periodo) {
    if (p.inicio === this.selecao().ponto?.inicio && p.fim === this.selecao().ponto?.fim) {
      this.abrir('materiais');
      return;
    }
    this.abrir('movimentos', '', true, { ponto: p });
    this.carregarMovimentos(p);
  }

  intervaloDetalhe(p: Periodo) {
    const dia = this.diaDetalhe();
    if (dia) return dataBR(dia);
    return p.inicio === p.fim ? dataBR(p.inicio) : dataBR(p.inicio) + ' a ' + dataBR(p.fim);
  }

  escolherDiaDetalhe(dia: string, ponto: Periodo) {
    this.diaDetalhe.set(dia >= ponto.inicio && dia <= ponto.fim ? dia : '');
    this.pagina.set(1);
  }

  pesquisar(texto: string) {
    this.busca = texto;
    clearTimeout(this.digitacao);
    this.digitacao = setTimeout(() => this.filtrar({ busca: texto }), 180);
  }

  filtrar(alteracao: Partial<Filtros>) {
    this.filtros.update(f => ({ ...f, ...alteracao }));
    this.pagina.set(1);
  }

  limpar() {
    clearTimeout(this.digitacao);
    this.busca = '';
    this.filtros.set({ ...semFiltros });
    this.ranking.set('categorias');
    this.limiteRanking.set(5);
    this.horizonte.set(7);
    this.abrir('materiais');
    if (this.dias !== 30 || !this.base()) this.escolher(30);
  }

  abrir(aba: Aba, filtro = '', rolar = false, detalhe: Omit<Selecao, 'aba' | 'filtro'> = {}) {
    this.consultaMovimentos?.unsubscribe();
    this.movimentos.set(semMovimentos);
    this.carregandoMovimentos.set(false);
    this.erroMovimentos.set('');
    this.diaDetalhe.set('');
    this.selecao.set({ aba, filtro, ...detalhe });
    this.ordem.set({ coluna: ordemInicial[aba], desc: ordemDesc.has(aba) });
    this.pagina.set(1);
    if (rolar) {
      const detalhes = document.getElementById('detalhes-relatorio');
      detalhes?.focus({ preventScroll: true });
      detalhes?.scrollIntoView?.({ block: 'start' });
    }
  }

  explorar(barra: Barra) {
    const tipo = this.ranking();
    switch (tipo) {
      case 'entradas':
      case 'saidas':
        this.abrir(tipo, '', true, { material: barra });
        break;
      case 'categorias':
        this.filtrar({ categoria: barra.chave === this.filtros().categoria ? '' : barra.chave });
        this.abrir('materiais', 'Com saldo');
        break;
      case 'setores': this.abrir('saidas', '', true, { grupo: barra }); break;
      case 'recebimentos': this.abrir('entradas', '', true, { grupo: barra }); break;
      case 'estados': this.abrir('fornecedores', '', true, { grupo: barra }); break;
    }
  }

  alterarRanking(tipo: Ranking, limite: number) {
    this.ranking.set(tipo);
    this.limiteRanking.set(limite);
    if (this.selecao().aba === 'ranking') this.abrir('ranking');
  }

  setorConsumo(chave: string) {
    this.abrir('saidas', '', false, { grupo: this.setoresConsumo().find(s => s.chave === chave),
      material: this.selecao().material });
  }

  planejar(dias: number) {
    this.horizonte.set(dias);
    this.pagina.set(1);
  }

  ordenarPor(coluna: number) {
    this.ordem.update(o => ({ coluna, desc: o.coluna === coluna && !o.desc }));
    this.pagina.set(1);
  }

  exportarCsv() {
    const tabela = this.tabela();
    if (!tabela || !tabela.linhas.length) return;
    const csv = gerarCsv(tabela.colunas, this.linhas());
    this.baixar(new Blob([csv], { type: 'text/csv;charset=utf-8' }), this.selecao().aba, this.periodo, 'csv');
  }

  async exportarExcel(top = false) {
    const resumo = this.resumo();
    if (!resumo || this.exportando()) return;
    const selecao = this.selecao();
    const ranking = top || selecao.aba === 'ranking';
    const tipo = this.ranking();
    const limite = this.limiteRanking();
    const medidas = this.medidaRanking();
    const barras = this.barras();
    const tabela = this.tabela();
    const linhas = this.linhas();
    const periodo = resumo.base.periodo;
    const contexto = this.contextoDetalhes();
    if (ranking ? !barras.length : !tabela || !linhas.length) return;
    this.exportando.set(true);
    this.erroExportacao.set('');
    try {
      const excel = await import('./exportacao');
      const arquivo = ranking
        ? await excel.exportarRanking(resumo, tipo, limite, medidas, barras,
          () => firstValueFrom(this.consultarMovimentos(periodo,
            rankingPorMaterial(tipo) ? new Set(barras.map(b => Number(b.chave))) : undefined)))
        : await excel.exportarTabela(resumo, abas[selecao.aba], tabela!, linhas, contexto);
      this.baixar(arquivo, ranking ? 'top-' + limite + '-' + tipo : selecao.aba, periodo, 'xlsx');
    } catch (erro) {
      this.erroExportacao.set('Falha ao gerar Excel. ' + mensagemErro(erro));
    } finally {
      this.exportando.set(false);
    }
  }

  private baixar(blob: Blob, nome: string, periodo: Periodo, extensao: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = (this.modoApi ? 'almoxarifado-' : 'demo-') + nome +
      '-' + periodo.inicio + '-' + periodo.fim + '.' + extensao;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  imprimir() { window.print(); }
}
