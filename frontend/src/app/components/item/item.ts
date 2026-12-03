import { rotuloLocal } from '../../core/endereco-planta';
import { finalize } from 'rxjs';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { CategoriaModel } from '../../models/categoria.model';
import { EstoqueModel, EstoqueConfiguracaoPayload } from '../../models/estoque.model';
import { ItemModel, ItemPayload, UnidadeItem } from '../../models/item.model';
import { LocalizacaoModel } from '../../models/localizacao.model';
import { CategoriasService } from '../../services/categorias.service';
import { ItensService } from '../../services/itens.service';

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
  styleUrl: './item.css',
  templateUrl: './item.html',
})
export class Item implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  itens: ItemModel[] = [];
  categorias: CategoriaModel[] = [];
  localizacoes: LocalizacaoModel[] = [];
  pesquisaItens = '';
  novaCategoria = '';
  criandoCategoria = false;
  criarCategoria(): void {
    const tipo = this.novaCategoria.trim();
    if (!tipo || this.criandoCategoria) return;
    this.criandoCategoria = true;
    this.categoriasApi.criar({ tipo }).pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: c => { this.criandoCategoria = false; this.idCategoria = c.idCategoria; this.novaCategoria = ''; this.carregarCategorias(); }, error: e => { this.criandoCategoria = false; this.dialogo.erro(mensagemErro(e)); } });
  }

  modalAberto = false;
  idEditando: number | null = null;
  idCategoria: number | null = null;
  descricaoItem = '';
  unidade: UnidadeItem = 'UN';
  statusIt = 'A';
  iMinimo: number | null = 0;
  iMaximo: number | null = 0;
  estoques: EstoqueLinhaForm[] = [];
  carregando = false;
  salvando = false;

  readonly unidades: UnidadeItem[] = ['UN', 'CX', 'PC', 'L', 'KG'];

  constructor(
    private readonly api: ItensService,
    private readonly categoriasApi: CategoriasService,
    private readonly dialogo: DialogoService,
  ) {}

  ngOnInit(): void {
    this.carregarCategorias();
    this.carregarLocalizacoes();
    this.carregar();
  }

  @HostListener('document:keydown.escape')
  fecharComEscape(): void {
    if (this.modalAberto && !this.salvando) this.fecharModal();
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

  get itensFiltrados(): ItemModel[] {
    const termo = this.normalizar(this.pesquisaItens);
    if (!termo) return this.itens;

    return this.itens.filter((item) => {
      const localizacoes = (item.estoques || [])
        .map((estoque) => {
          const local = estoque.localizacao;
          return [
            estoque.idLocalizacao,
            local?.idLocalizacao,
            local?.sala,
            local?.andar,
            local?.posicao,
          ].join(' ');
        })
        .join(' ');

      const atributos = [
        item.idItem,
        item.descricaoItem,
        item.categoria?.tipo,
        item.unidade,
        item.statusIt,
        localizacoes,
      ];
      return atributos.some((valor) => this.normalizar(String(valor ?? '')).includes(termo));
    });
  }

  private normalizar(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }

  localizacaoItem(item: ItemModel): string {
    const locais = (item.estoques || []).map((estoque) => {
      const local = estoque.localizacao;
      if (!local) return `Localização #${estoque.idLocalizacao}`;
      return rotuloLocal(local);
    });
    return locais.length ? [...new Set(locais)].join(' / ') : 'Não configurada';
  }

  abrirModalNovo(): void {
    this.limpar();
    this.modalAberto = true;
  }

  abrirModalEdicao(item: ItemModel): void {
    this.idEditando = item.idItem;
    this.idCategoria = item.idCategoria;
    this.descricaoItem = item.descricaoItem;
    this.unidade = this.unidades.includes(item.unidade as UnidadeItem)
      ? (item.unidade as UnidadeItem)
      : 'UN';
    this.statusIt = item.statusIt;
    this.iMinimo = item.iMinimo ?? 0;
    this.iMaximo = item.iMaximo ?? 0;
    this.estoques = (item.estoques || []).map((estoque: EstoqueModel) => ({
      idLocalizacao: estoque.idLocalizacao,
      eMinimo: estoque.eMinimo,
      eMaximo: estoque.eMaximo,
      saldo: estoque.saldo,
    }));
    this.modalAberto = true;
  }

  fecharModal(): void {
    if (this.salvando) return;
    this.modalAberto = false;
    this.limpar();
  }

  adicionarLocalizacao(): void {
    this.estoques.push({ idLocalizacao: null, eMinimo: 0, eMaximo: 0 });
  }

  removerLocalizacao(index: number): void {
    this.estoques.splice(index, 1);
  }

  localizacaoLabel(localizacao: LocalizacaoModel): string {
    return rotuloLocal(localizacao);
  }

  salvar(): void {
    if (this.salvando || this.criandoCategoria || this.idCategoria === null) return;

    const iMinimo = this.iMinimo ?? 0;
    const iMaximo = this.iMaximo ?? 0;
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
      idCategoria: Number(this.idCategoria),
      descricaoItem: this.descricaoItem.trim(),
      unidade: this.unidade,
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
    this.novaCategoria = '';
    this.idCategoria = null;
    this.descricaoItem = '';
    this.unidade = 'UN';
    this.statusIt = 'A';
    this.iMinimo = 0;
    this.iMaximo = 0;
    this.estoques = [];
  }
}
