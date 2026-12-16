import { decodificarLocal, rotuloLocal } from '../../core/endereco-planta';
import { finalize, of, switchMap } from 'rxjs';
import { ChangeDetectorRef, Component, DestroyRef, ElementRef, HostListener, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { Sessao } from '../../core/sessao';
import { CategoriaModel } from '../../models/categoria.model';
import { EstoqueModel, EstoqueConfiguracaoPayload } from '../../models/estoque.model';
import { ItemModel, ItemPayload } from '../../models/item.model';
import { LocalizacaoModel } from '../../models/localizacao.model';
import { UnidadesService } from '../../services/unidades.service';
import { CategoriasService } from '../../services/categorias.service';
import { ItensService } from '../../services/itens.service';
import { Grupo, PlantaService, Posicao } from '../../services/planta';

type CampoPesquisaItem = 'todos' | 'categoria' | 'descricao' | 'unidade';

type OrdemItens = 'id' | 'descricao' | 'categoria' | 'localizacao';
const colacao = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const chaveEstante = (grupo: Grupo, estante: number) => grupo.key + ':' + estante;

interface EstoqueLinhaForm {
  idLocalizacao: number | null;
  eMinimo: number;
  eMaximo: number;
  saldo?: number;
}

@Component({
  selector: 'app-item',
  standalone: true,
  imports: [FormsModule],
  styleUrls: ['./item.css', './item-list.css', '../consultation-filters.css'],
  templateUrl: './item.html',
})
export class Item implements OnInit {
  readonly sessao = inject(Sessao);
  private readonly cdr = inject(ChangeDetectorRef);
  itens: ItemModel[] = [];
  categorias: CategoriaModel[] = [];
  localizacoes: LocalizacaoModel[] = [];
  pesquisaItens = '';
  campoPesquisa: CampoPesquisaItem = 'todos';
  filtroSituacao: '' | 'A' | 'I' = '';
  readonly placeholderPesquisa: Record<CampoPesquisaItem, string> = {
    todos: 'ID, descrição, categoria, unidade ou localização…',
    categoria: 'Digite o nome da categoria…',
    descricao: 'Digite a descrição do item…',
    unidade: 'Digite a unidade (ex.: UN, CX, KG)…',
  };
  ordemItens: OrdemItens = 'id';
  ordemAscendente = true;
  estantesFiltradas = new Set<string>();
  selecaoMapa = new Set<string>();
  grupoMapaKey = '';
  carregandoMapa = false;
  vinculandoLocal = false;
  private linhaVinculo?: EstoqueLinhaForm;
  estanteVinculo: Posicao | null = null;
  andarVinculo: number | null = null;
  localVinculo: LocalizacaoModel | null = null;
  private locaisPorEstante = new Map<string, LocalizacaoModel[]>();
  locaisSemMapa: LocalizacaoModel[] = [];
  private readonly destroyRef = inject(DestroyRef);
  readonly planta = inject(PlantaService);
  @ViewChild('mapaFiltro', { static: true }) private mapaFiltro!: ElementRef<HTMLDialogElement>;
  @ViewChild('listaItens', { static: true }) private listaItens!: ElementRef<HTMLDivElement>;
  categoriaDigitada = '';
  unidade = 'UN';
  private readonly unidadesApi = inject(UnidadesService);
  private unidadesCatalogo: string[] = [];
  acaoCatalogo = false;
  estoqueLimitado = false;

  get categoriaSelecionada(): CategoriaModel | undefined {
    const nome = this.normalizar(this.categoriaDigitada);
    return nome ? this.categorias.find(c => this.normalizar(c.tipo) === nome) : undefined;
  }

  get categoriaNova(): boolean {
    const nome = this.categoriaDigitada.trim();
    return !!nome && nome.length <= 45 && !this.categoriaSelecionada;
  }

  get codigoUnidade(): string {
    return this.unidade.trim().toUpperCase();
  }

  get unidades(): string[] {
    return [...new Set(this.unidadesCatalogo)].sort(colacao.compare);
  }

  get unidadeNova(): boolean {
    return /^[A-Z][A-Z0-9]?$/.test(this.codigoUnidade) && !this.unidades.includes(this.codigoUnidade);
  }

  get podeSalvar(): boolean {
    return !this.salvando && !this.acaoCatalogo && !!this.descricaoItem.trim() &&
      !!this.categoriaSelecionada && this.unidades.includes(this.codigoUnidade);
  }

  async criarCategoria(): Promise<void> {
    if (!this.sessao.administrar() || !this.categoriaNova || this.acaoCatalogo || this.salvando) return;
    const tipo = this.categoriaDigitada.trim();
    this.acaoCatalogo = true;
    if (!await this.dialogo.confirmar(`Cadastrar a categoria “${tipo}”?`, 'Nova categoria', 'Adicionar')) {
      this.acaoCatalogo = false;
      this.cdr.markForCheck();
      return;
    }
    this.categoriasApi.criar({ tipo }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.acaoCatalogo = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: categoria => {
        this.categorias = [...this.categorias.filter(c => c.idCategoria !== categoria.idCategoria), categoria];
        this.categoriaDigitada = categoria.tipo;
      },
      error: e => this.dialogo.erro(mensagemErro(e), 'Erro ao cadastrar categoria'),
    });
  }

  async adicionarUnidade(): Promise<void> {
    if (!this.sessao.administrar() || !this.unidadeNova || this.acaoCatalogo || this.salvando) return;
    const codigo = this.codigoUnidade;
    this.acaoCatalogo = true;
    if (!await this.dialogo.confirmar(`Cadastrar “${codigo}” no catálogo de unidades?`, 'Nova unidade', 'Adicionar')) {
      this.acaoCatalogo = false;
      this.cdr.markForCheck();
      return;
    }
    this.unidadesApi.criar({ codigo, descricao: 'Unidade ' + codigo }).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.acaoCatalogo = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: u => { this.unidadesCatalogo = [...this.unidadesCatalogo, u.codigo]; this.unidade = u.codigo; },
      error: e => this.dialogo.erro(mensagemErro(e), 'Erro ao cadastrar unidade'),
    });
  }

  modalAberto = false;
  idEditando: number | null = null;
  descricaoItem = '';
  statusIt = 'A';
  iMinimo: number | null = 0;
  iMaximo: number | null = 0;
  estoques: EstoqueLinhaForm[] = [];
  carregando = false;
  salvando = false;


  constructor(
    private readonly api: ItensService,
    private readonly categoriasApi: CategoriasService,
    private readonly dialogo: DialogoService,
  ) {}

  ngOnInit(): void {
    this.carregarCategorias();
    this.carregarUnidades();
    this.carregarLocalizacoes();
    this.carregar();
  }

  @HostListener('document:keydown.escape')
  fecharComEscape(): void {
    if (this.modalAberto && !this.mapaFiltro?.nativeElement.open && !this.salvando && !this.acaoCatalogo && !this.dialogo.estado())
      this.fecharModal();
  }

  carregarUnidades(): void {
    this.unidadesApi.listar().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: dados => this.unidadesCatalogo = dados.map(u => u.codigo),
      error: e => this.dialogo.erro(mensagemErro(e), 'Erro ao carregar unidades'),
    });
  }

  carregarCategorias(): void {
    this.categoriasApi.listar().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (dados) => (this.categorias = dados),
      error: (e) => this.dialogo.erro(mensagemErro(e), 'Erro ao carregar categorias'),
    });
  }

  carregarLocalizacoes(): void {
    this.api.listarLocalizacoes().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (dados) => (this.localizacoes = dados.filter((x) => x.statusL === 'A')),
      error: (e) => this.dialogo.erro(mensagemErro(e), 'Erro ao carregar localizações'),
    });
  }

  carregar(): void {
    this.carregando = true;
    this.api.listar().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: (dados) => {
        this.itens = dados;
        this.carregando = false;
      },
      error: (e) => {
        this.dialogo.erro(mensagemErro(e), 'Erro ao carregar itens');
        this.carregando = false;
      },
    });
  }

  get categoriasOrdenadas(): CategoriaModel[] {
    return [...this.categorias].sort((a, b) => colacao.compare(a.tipo, b.tipo));
  }

  get temFiltros(): boolean {
    return !!(this.pesquisaItens.trim() || this.filtroSituacao || this.campoPesquisa !== 'todos' || this.estantesFiltradas.size);
  }

  get itensFiltrados(): ItemModel[] {
    const termo = this.normalizar(this.pesquisaItens);
    const locaisPorId = new Map(this.localizacoes.map(l => [l.idLocalizacao, l]));
    const candidatos = this.itens.filter(item => !this.filtroSituacao || item.statusIt === this.filtroSituacao);
    const linhas = candidatos.map(item => {
      const locais = (item.estoques ?? []).map(e => {
        const local = e.localizacao ?? locaisPorId.get(e.idLocalizacao);
        return local ? decodificarLocal(local) : null;
      });
      return { item, locais };
    }).filter(({ item, locais }) => {
      if (this.estantesFiltradas.size && !locais.some(local => {
        if (local?.idEstante == null) return false;
        const grupo = this.planta.grupoDoLocal(local);
        return grupo !== undefined && this.estantesFiltradas.has(chaveEstante(grupo, local.idEstante));
      })) return false;
      if (!termo) return true;

      const campos = this.campoPesquisa === 'categoria' ? [this.categoriaItem(item)]
        : this.campoPesquisa === 'descricao' ? [item.descricaoItem]
        : this.campoPesquisa === 'unidade' ? [item.unidade] : [
        item.idItem, item.descricaoItem, this.categoriaItem(item), item.unidade, item.statusIt,
        ...(item.estoques ?? []).map(e => e.idLocalizacao),
        ...locais.flatMap(l => l ? [l.sala, l.andar, l.posicao, l.idEstante, rotuloLocal(l)] : []),
      ];
      return campos.some(valor => this.normalizar(String(valor ?? '')).includes(termo));
    });

    const direcao = this.ordemAscendente ? 1 : -1;
    const chaveLocal = (locais: (LocalizacaoModel | null)[]) =>
      locais.flatMap(l => l ? [[l.sala, l.idEstante ?? '', l.prateleira ?? l.andar,
        l.posicaoInterna ?? l.posicao].join(' / ')] : []).sort(colacao.compare)[0];
    return linhas.map(linha => ({
      item: linha.item,
      local: this.ordemItens === 'localizacao' ? chaveLocal(linha.locais) : undefined,
    })).sort((a, b) => {
      let ordem = a.item.idItem - b.item.idItem;
      if (this.ordemItens === 'descricao') ordem = colacao.compare(a.item.descricaoItem, b.item.descricaoItem);
      if (this.ordemItens === 'categoria') ordem = colacao.compare(this.categoriaItem(a.item), this.categoriaItem(b.item));
      if (this.ordemItens === 'localizacao') {
        // Itens sem endereço ficam no fim, mesmo na ordem decrescente.
        if (!a.local || !b.local) return Number(!a.local) - Number(!b.local) || a.item.idItem - b.item.idItem;
        ordem = colacao.compare(a.local, b.local);
      }
      return direcao * ordem || a.item.idItem - b.item.idItem;
    }).map(linha => linha.item);
  }

  categoriaItem(item: ItemModel): string {
    return item.categoria?.tipo || this.categorias.find(c => c.idCategoria === item.idCategoria)?.tipo ||
      'Categoria #' + item.idCategoria;
  }

  selecionarOrdem(ordem: OrdemItens): void {
    this.ordemAscendente = this.ordemItens === ordem ? !this.ordemAscendente : true;
    this.ordemItens = ordem;
    this.voltarInicioLista();
  }

  estadoOrdem(ordem: OrdemItens): 'ascending' | 'descending' | null {
    return this.ordemItens === ordem ? (this.ordemAscendente ? 'ascending' : 'descending') : null;
  }

  indicadorOrdem(ordem: OrdemItens): string {
    return this.ordemItens === ordem ? (this.ordemAscendente ? '↑' : '↓') : '↕';
  }

  voltarInicioLista(): void {
    if (this.listaItens) this.listaItens.nativeElement.scrollTop = 0;
  }

  limparFiltros(): void {
    this.pesquisaItens = '';
    this.campoPesquisa = 'todos';
    this.filtroSituacao = '';
    this.estantesFiltradas = new Set();
    this.voltarInicioLista();
  }

  get grupoMapa(): Grupo | undefined {
    return this.planta.groups.find(g => g.key === this.grupoMapaKey) ?? this.planta.groups[0];
  }

  abrirFiltroEstantes(): void {
    this.abrirMapa();
  }

  abrirMapaLocal(linha?: EstoqueLinhaForm): void {
    if (this.sessao.operar() && !this.salvando && !this.acaoCatalogo) this.abrirMapa(true, linha);
  }

  private abrirMapa(vincular = false, linha?: EstoqueLinhaForm): void {
    const dialog = this.mapaFiltro.nativeElement;
    if (dialog.open || this.carregandoMapa) return;
    this.vinculandoLocal = vincular;
    this.linhaVinculo = linha;
    this.limparLocalMapa();
    this.selecaoMapa = new Set(this.estantesFiltradas);
    this.carregandoMapa = true;
    dialog.showModal();
    this.planta.carregarBanco().pipe(switchMap(() => !vincular || this.planta.modoApi
      ? of(this.planta.locaisBanco) : this.api.listarLocalizacoes()),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.carregandoMapa = false;
      this.cdr.markForCheck();
    })).subscribe({ next: locais => {
      if (!dialog.open) return;
      this.grupoMapaKey = this.grupoMapa?.key ?? '';
      if (vincular) this.indexarMapa(locais, linha?.idLocalizacao);
      // Não manter um filtro para estantes que sumiram ou viraram corredores.
      if (this.planta.plantaGerada) {
        const disponiveis = new Set(this.planta.groups.flatMap(g =>
          g.slots.filter(e => !e.blocked).map(e => chaveEstante(g, e.idlocalizacao))));
        this.selecaoMapa = new Set([...this.selecaoMapa].filter(k => disponiveis.has(k)));
      }
    }, error: erro => this.dialogo.erro(mensagemErro(erro), 'Erro ao carregar localizações') });
  }

  nomeEstante(g: Grupo, e: Posicao): string {
    return e.descricao?.trim() || String(this.planta.numeroVisual(g, e));
  }

  estanteSelecionada(g: Grupo, e: Posicao): boolean {
    return this.vinculandoLocal ? this.estanteVinculo === e : this.selecaoMapa.has(chaveEstante(g, e.idlocalizacao));
  }

  alternarEstante(g: Grupo, e: Posicao): void {
    if (e.blocked) return;
    if (this.vinculandoLocal) {
      this.limparLocalMapa();
      this.estanteVinculo = e;
      const andares = this.andaresMapa;
      if (andares.length === 1) this.andarVinculo = andares[0];
      return;
    }
    const chave = chaveEstante(g, e.idlocalizacao);
    if (!this.selecaoMapa.delete(chave)) this.selecaoMapa.add(chave);
  }

  fecharFiltroEstantes(aplicar: boolean): void {
    if (aplicar) {
      if (this.vinculandoLocal) {
        const local = this.localVinculo;
        if (!local || this.localJaSelecionado(local)) return;
        if (this.linhaVinculo) this.linhaVinculo.idLocalizacao = local.idLocalizacao;
        else this.estoques.push({ idLocalizacao: local.idLocalizacao, eMinimo: 0, eMaximo: 0 });
      } else {
        this.estantesFiltradas = new Set(this.selecaoMapa);
        this.voltarInicioLista();
      }
    }
    this.mapaFiltro.nativeElement.close();
  }

  private indexarMapa(locais: LocalizacaoModel[], alvo?: number | null): void {
    this.localizacoes = locais.map(decodificarLocal);
    const estantes = new Map<string, LocalizacaoModel[]>();
    this.locaisSemMapa = [];
    for (const local of this.localizacoes.filter(l => l.statusL === 'A')) {
      const grupo = this.planta.grupoDoLocal(local);
      if (!grupo || !local.idEstante || !local.prateleira || !local.posicaoInterna) {
        this.locaisSemMapa.push(local);
        continue;
      }
      const chave = chaveEstante(grupo, local.idEstante);
      const lista = estantes.get(chave) ?? [];
      lista.push(local);
      estantes.set(chave, lista);
      if (local.idLocalizacao === alvo) {
        this.grupoMapaKey = grupo.key;
        this.estanteVinculo = grupo.slots.find(s => !s.blocked && s.idlocalizacao === local.idEstante) ?? null;
        if (this.estanteVinculo) {
          this.andarVinculo = local.prateleira;
          this.localVinculo = local;
        }
      }
    }
    this.locaisPorEstante = estantes;
  }

  limparLocalMapa(): void {
    this.estanteVinculo = null;
    this.andarVinculo = null;
    this.localVinculo = null;
  }

  locaisDaEstante(g: Grupo, e: Posicao): LocalizacaoModel[] {
    return this.locaisPorEstante.get(chaveEstante(g, e.idlocalizacao)) ?? [];
  }

  private get locaisDoMapa(): LocalizacaoModel[] {
    return this.grupoMapa && this.estanteVinculo ? this.locaisDaEstante(this.grupoMapa, this.estanteVinculo) : [];
  }

  get andaresMapa(): number[] {
    return [...new Set(this.locaisDoMapa.flatMap(l => l.prateleira == null ? [] : [l.prateleira]))].sort((a, b) => a - b);
  }

  get posicoesMapa(): LocalizacaoModel[] {
    return this.locaisDoMapa.filter(l => l.prateleira === this.andarVinculo)
      .sort((a, b) => (a.posicaoInterna ?? 0) - (b.posicaoInterna ?? 0));
  }

  localJaSelecionado(local: LocalizacaoModel): boolean {
    return this.estoques.some(l => l !== this.linhaVinculo && l.idLocalizacao === local.idLocalizacao);
  }

  private normalizar(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }

  localizacoesItem(item: ItemModel): string[] {
    const locais = (item.estoques || []).map((estoque) => {
      const local = estoque.localizacao;
      if (!local) return `Localização #${estoque.idLocalizacao}`;
      return rotuloLocal(local);
    });
    return [...new Set(locais)];
  }

  abrirModalNovo(): void {
    if (!this.sessao.operar()) return;
    this.limpar();
    this.modalAberto = true;
  }

  abrirModalEdicao(item: ItemModel): void {
    if (!this.sessao.operar()) return;
    this.idEditando = item.idItem;
    const categoria = this.categorias.find(c => c.idCategoria === item.idCategoria) ?? item.categoria;
    if (categoria && !this.categorias.some(c => c.idCategoria === categoria.idCategoria)) {
      this.categorias = [...this.categorias, categoria];
    }
    this.categoriaDigitada = categoria?.tipo ?? '';
    this.descricaoItem = item.descricaoItem;
    this.unidade = item.unidade.trim().toUpperCase();

    this.statusIt = item.statusIt;
    this.iMinimo = item.iMinimo ?? 0;
    this.iMaximo = item.iMaximo ?? 0;
    this.estoqueLimitado = this.iMinimo > 0 || this.iMaximo > 0;
    this.estoques = (item.estoques || []).map((estoque: EstoqueModel) => ({
      idLocalizacao: estoque.idLocalizacao,
      eMinimo: estoque.eMinimo,
      eMaximo: estoque.eMaximo,
      saldo: estoque.saldo,
    }));
    this.modalAberto = true;
  }

  fecharModal(): void {
    if (this.salvando || this.acaoCatalogo) return;
    this.modalAberto = false;
    this.limpar();
  }

  removerLocalizacao(index: number): void {
    this.estoques.splice(index, 1);
  }

  localizacaoLabel(localizacao: LocalizacaoModel): string {
    return rotuloLocal(localizacao);
  }

  enderecoDaLinha(id: number | null): string {
    const local = this.localizacoes.find(l => l.idLocalizacao === id);
    return local ? rotuloLocal(local) : id == null ? 'Escolher no mapa' : 'Localização #' + id;
  }

  salvar(): void {
    const categoria = this.categoriaSelecionada;
    if (!this.sessao.operar() || !categoria || !this.podeSalvar) return;

    const iMinimo = this.estoqueLimitado ? (this.iMinimo ?? 0) : 0;
    const iMaximo = this.estoqueLimitado ? (this.iMaximo ?? 0) : 0;
    if (![iMinimo, iMaximo].every(x => Number.isInteger(x) && x >= 0 && x <= 2147483647) ||
        (iMaximo > 0 && iMaximo < iMinimo)) {
      this.dialogo.erro('Informe limites totais inteiros e não negativos. Se definido, o máximo deve ser pelo menos o mínimo.', 'Limites totais inválidos');
      return;
    }
    const usados = this.estoques.filter((x) => x.idLocalizacao !== null);
    const ids = usados.map((x) => Number(x.idLocalizacao));
    if (new Set(ids).size !== ids.length) {
      this.dialogo.erro(
        'Selecione cada localização apenas uma vez para este item.',
        'Localização duplicada',
      );
      return;
    }
    if (usados.some((x) => !Number.isSafeInteger(x.eMinimo) || !Number.isSafeInteger(x.eMaximo) || x.eMinimo < 0 || x.eMaximo < x.eMinimo)) {
      this.dialogo.erro(
        'Confira os limites: o máximo deve ser maior ou igual ao mínimo.',
        'Limites de estoque inválidos',
      );
      return;
    }

    const configuracoes: EstoqueConfiguracaoPayload[] = usados.map((x) => ({
      idLocalizacao: Number(x.idLocalizacao),
      eMinimo: Number(x.eMinimo),
      eMaximo: Number(x.eMaximo),
    }));

    const payload: ItemPayload = {
      idCategoria: categoria.idCategoria,
      descricaoItem: this.descricaoItem.trim(),
      unidade: this.codigoUnidade,
      statusIt: this.statusIt,
      iMinimo,
      iMaximo,
      estoques: configuracoes,
    };

    const estavaEditando = this.idEditando !== null;
    const id = this.idEditando;
    this.salvando = true;

    const chamada =
      estavaEditando && id !== null ? this.api.atualizar(id, payload) : this.api.criar(payload);

    chamada.pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.salvando = false;
        this.modalAberto = false;
        this.limpar();
        this.dialogo.sucesso(
          estavaEditando ? 'Item atualizado com sucesso.' : 'Item cadastrado com sucesso.',
          estavaEditando ? 'Item atualizado' : 'Item cadastrado',
        );
        this.carregar();
      },
      error: (e) => {
        this.dialogo.erro(mensagemErro(e), 'Erro ao salvar item');
        this.salvando = false;
      },
    });
  }

  async excluir(item: ItemModel): Promise<void> {
    if (!this.sessao.administrar()) return;
    const confirmado = await this.dialogo.confirmar(
      `Deseja realmente excluir o item "${item.descricaoItem}"?`,
      'Excluir item',
    );
    if (!confirmado) return;

    this.api.excluir(item.idItem).pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.dialogo.sucesso('Item excluído com sucesso.', 'Item excluído');
        if (this.idEditando === item.idItem) this.fecharModal();
        this.carregar();
      },
      error: (e) => this.dialogo.erro(mensagemErro(e), 'Erro ao excluir item'),
    });
  }

  saldoItem(item: ItemModel): number {
    return (
      item.saldoTotal ?? (item.estoques || []).reduce((soma, estoque) => soma + estoque.saldo, 0)
    );
  }

  limpar(): void {
    this.idEditando = null;
    this.categoriaDigitada = '';

    this.estoqueLimitado = false;
    this.descricaoItem = '';
    this.unidade = 'UN';
    this.statusIt = 'A';
    this.iMinimo = 0;
    this.iMaximo = 0;
    this.estoques = [];
  }
}
