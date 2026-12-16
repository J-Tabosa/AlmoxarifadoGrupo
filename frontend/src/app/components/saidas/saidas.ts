import { Sessao } from '../../core/sessao';
import { rotuloLocal } from '../../core/endereco-planta';
import { MODO_API } from '../../core/modo-api';
import { ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, map, switchMap } from 'rxjs';
import { EstoqueModel } from '../../models/estoque.model';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { FuncionarioModel } from '../../models/funcionario.model';
import { ItemModel } from '../../models/item.model';
import { RequisicaoModel, RequisicaoPayload } from '../../models/requisicao.model';
import { FuncionariosService } from '../../services/funcionarios.service';
import { ItensService } from '../../services/itens.service';
import { RequisicoesService } from '../../services/requisicoes.service';

interface LinhaRequisicaoForm {
  idItem: number | null;
  quantidadeS: number;
  idLocalizacao?: number;
}

import { AjustesEstoque } from '../ajustes-estoque/ajustes-estoque';

@Component({
  selector: 'app-saidas',
  standalone: true,
  imports: [FormsModule, AjustesEstoque],
  templateUrl: './saidas.html',
  styleUrl: './saidas.css',
})
export class Saidas implements OnInit {
  private readonly sessao = inject(Sessao);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  funcionarios: FuncionarioModel[] = [];
  itensCatalogo: ItemModel[] = [];
  requisicoes: RequisicaoModel[] = [];

  idSolicitanteForm: number | null = null;
  idAlmoxarifeForm: number | null = null;
  idEditando: number | null = null;
  idSolicitanteEditando: number | null = null;
  private requisicaoOriginal: RequisicaoModel | null = null;
  get edicaoSemBaixa(): boolean { return !!this.requisicaoOriginal && !this.requisicaoOriginal.baixaAplicada; }

  dataHoraS = this.dataHoraLocalAtual();
  justificativa = 'Consumo interno';
  tipoS = 'consumo';
  linhas: LinhaRequisicaoForm[] = [{ idItem: null, quantidadeS: 1 }];

  // Modal de pesquisa e seleção do catálogo de materiais.
  modalItensAberto = false;
  pesquisaItemModal = '';
  indiceLinhaModal: number | null = null;

  carregando = false;
  salvando = false;

  constructor(
    private readonly api: RequisicoesService,
    private readonly funcionariosApi: FuncionariosService,
    private readonly itensApi: ItensService,
    private readonly dialogo: DialogoService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.carregarFuncionarios();
    // O atalho da ficha e o seletor em modal usam o mesmo catálogo.
    // Aguarda ambos os dados para não perder a seleção caso a API seja assíncrona.
    this.route.queryParamMap.pipe(
      switchMap(params => this.itensApi.listar().pipe(map(dados => [params, dados] as const), finalize(() => this.cdr.markForCheck()))),
      takeUntilDestroyed(this.destroyRef)
    )
      .subscribe({
        next: ([params, dados]) => {
          this.itensCatalogo = dados;
          this.cdr.markForCheck();
          const idEdicao = Number(params.get('editar'));
          if (idEdicao && this.sessao.administrar()) {
            this.api.listar().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
              next: requisicoes => {
                if (Number(this.route.snapshot.queryParamMap.get('editar')) !== idEdicao) return;
                const requisicao = requisicoes.find(r => r.idRequisicao === idEdicao);
                if (requisicao) this.editar(requisicao);
                else this.dialogo.erro('A requisição #' + idEdicao + ' não foi encontrada.', 'Requisição não encontrada');
              },
              error: e => this.dialogo.erro(mensagemErro(e), 'Erro ao carregar requisição'),
            });
            return;
          }
          const idItem = Number(params.get('item'));
          if (!Number.isSafeInteger(idItem) || idItem < 1) return;
          const item = dados.find(i => i.idItem === idItem && i.statusIt === 'A');
          if (!item) {
            this.dialogo.erro('O item informado não existe ou está inativo.', 'Item indisponível');
            return;
          }
          this.iniciarNova();
          this.atribuirItem(0, item);
          const origem = Number(params.get('localizacao'));
          if (params.has('localizacao')) {
            const estoque = this.locaisDisponiveis(this.linhas[0]).find(e => e.idLocalizacao === origem);
            if (estoque) this.linhas[0].idLocalizacao = origem;
            else {
              this.linhas[0].idLocalizacao = undefined;
              this.dialogo.erro('O endereço da ficha não está disponível. Selecione uma origem válida.', 'Localização indisponível');
            }
          }
        },
        error: e => this.dialogo.erro(mensagemErro(e), 'Erro ao carregar itens'),
      });
  }

  private dataHoraLocalAtual(): string {
    const agora = new Date();
    const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  private carregarFuncionarios(): void {
    this.funcionariosApi.listar().pipe(finalize(() => this.cdr.markForCheck())).subscribe({
      next: dados => {
        this.funcionarios = dados.filter(x => x.statusFu === 'A');
        // Os dois campos são seleções independentes. Não há perfil, permissão
        // ou filtragem por cargo nesta etapa local.
        const funcionarioPadrao = this.funcionarios[0]?.idFuncionario ?? null;
        this.idSolicitanteForm ??= funcionarioPadrao;
        this.idAlmoxarifeForm ??= funcionarioPadrao;
        this.cdr.markForCheck();
      },
      error: e => {this.dialogo.erro(mensagemErro(e), 'Erro ao carregar funcionários');
      this.cdr.markForCheck();},
    });
  }

  iniciarNova(): void {
    this.limparFormulario();
    const funcionarioPadrao = this.funcionarios[0]?.idFuncionario ?? null;
    this.idSolicitanteForm = funcionarioPadrao;
    this.idAlmoxarifeForm = funcionarioPadrao;
  }

  adicionarLinha(): void {
    this.linhas.push({ idItem: null, quantidadeS: 1 });
    this.abrirModalSelecaoItem(this.linhas.length - 1);
  }

  removerLinha(index: number): void {
    if (this.linhas.length > 1) this.linhas.splice(index, 1);
    if (this.indiceLinhaModal === index) {
      this.fecharModalSelecaoItem();
    } else if (this.indiceLinhaModal !== null && this.indiceLinhaModal > index) {
      this.indiceLinhaModal--;
    }
  }

  abrirModalSelecaoItem(indice: number): void {
    if (indice < 0 || indice >= this.linhas.length) return;
    this.indiceLinhaModal = indice;
    this.pesquisaItemModal = '';
    this.modalItensAberto = true;
  }

  fecharModalSelecaoItem(): void {
    this.modalItensAberto = false;
    this.indiceLinhaModal = null;
    this.pesquisaItemModal = '';
  }

  @HostListener('document:keydown.escape')
  pressionarEscape(): void {
    if (this.modalItensAberto) this.fecharModalSelecaoItem();
  }

  itensFiltradosModal(): ItemModel[] {
    const termo = this.normalizarPesquisa(this.pesquisaItemModal);
    return this.itensCatalogo
      .filter(item => item.statusIt === 'A')
      .filter(item => {
        if (!termo) return true;
        const atributos = [
          String(item.idItem),
          item.descricaoItem,
          item.categoria?.tipo ?? '',
          item.unidade,
          this.localizacaoItem(item),
          String(item.saldoTotal ?? ''),
          item.statusIt,
        ];
        return atributos.some(valor => this.normalizarPesquisa(valor).includes(termo));
      });
  }

  localizacaoItem(item: ItemModel): string {
    const locais = (item.estoques ?? []).map(estoque => {
      const local = estoque.localizacao;
      return local ? rotuloLocal(local) : 'Localização #' + estoque.idLocalizacao;
    }).filter(Boolean);
    return locais.length ? [...new Set(locais)].join(' · ') : 'Sem localização';
  }

  itemJaAdicionado(idItem: number): boolean {
    return this.linhas.some((linha, indice) =>
      indice !== this.indiceLinhaModal && linha.idItem === idItem,
    );
  }

  selecionarItem(item: ItemModel): void {
    if (this.indiceLinhaModal === null) return;
    if (this.atribuirItem(this.indiceLinhaModal, item)) this.fecharModalSelecaoItem();
  }

  // Seleção única para o modal de busca e para o atalho vindo da ficha.
  private atribuirItem(indice: number, item: ItemModel): boolean {
    if (!this.linhas[indice] || item.statusIt !== 'A') return false;
    if (this.linhas.some((linha, i) => i !== indice && linha.idItem === item.idItem)) {
      this.dialogo.erro(
        'Este item já foi incluído na requisição. Altere a quantidade na linha existente.',
        'Item já selecionado',
      );
      return false;
    }
    this.linhas[indice].idItem = item.idItem;
    const linha = this.linhas[indice];
    linha.idLocalizacao = undefined;
    const locais = this.locaisDisponiveis(linha).filter(e => this.saldoLocal(linha, e) > 0);
    if (locais.length === 1) linha.idLocalizacao = locais[0].idLocalizacao;
    return true;
  }

  private normalizarPesquisa(valor: string): string {
    return (valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }

  itemSelecionado(idItem: number | null): ItemModel | undefined {
    return this.itensCatalogo.find(item => item.idItem === idItem);
  }

  locaisDisponiveis(linha: LinhaRequisicaoForm): EstoqueModel[] {
    return (this.itemSelecionado(linha.idItem)?.estoques ?? []).filter(e => e.localizacao?.statusL === 'A');
  }

  saldoLocal(linha: LinhaRequisicaoForm, estoque: EstoqueModel): number {
    const anterior = this.requisicaoOriginal?.baixaAplicada
      ? this.requisicaoOriginal.itens.find(i => i.idItem === linha.idItem && i.idLocalizacao === estoque.idLocalizacao)
      : undefined;
    return estoque.saldo + (anterior?.quantidadeS ?? 0);
  }

  saldoDisponivel(linha: LinhaRequisicaoForm): number | string {
    const estoque = this.locaisDisponiveis(linha).find(e => e.idLocalizacao === linha.idLocalizacao);
    return estoque ? this.saldoLocal(linha, estoque) : '—';
  }

  enderecoOrigem(estoque: EstoqueModel): string {
    const l = estoque.localizacao;
    return l ? rotuloLocal(l) : 'Localização #' + estoque.idLocalizacao;
  }

  nomeFuncionario(idFuncionario: number | null | undefined): string {
    if (idFuncionario == null) return 'Não informado';
    return this.funcionarios.find(x => x.idFuncionario === idFuncionario)?.nomeFu
      || 'Funcionário #' + idFuncionario;
  }

  nomeSetorFuncionario(idFuncionario: number | null): string {
    const funcionario = this.funcionarios.find(x => x.idFuncionario === idFuncionario);
    return funcionario?.setor?.nomeSetor || (funcionario ? 'Setor #' + funcionario.idSetor : 'Não informado');
  }

  private readonly modoApi = inject(MODO_API);
  editar(requisicao: RequisicaoModel): void {
    if (this.modoApi && !requisicao.baixaAplicada) { this.dialogo.erro('Requisição antiga sem origem comprovada. Somente consulta.'); return; }
    this.requisicaoOriginal = requisicao;
    this.idEditando = requisicao.idRequisicao;
    this.idSolicitanteEditando = requisicao.idFuncionario;
    this.idSolicitanteForm = requisicao.idFuncionario;
    this.idAlmoxarifeForm = requisicao.idAlmoxarife;
    this.dataHoraS = this.paraDateTimeLocal(requisicao.dataHoraS);
    this.tipoS = requisicao.tipoS || 'consumo';
    this.justificativa = requisicao.justificativa || '';
    this.linhas = (requisicao.itens || []).map(item => ({
      idItem: item.idItem,
      quantidadeS: item.quantidadeS,
      idLocalizacao: item.idLocalizacao,
    }));
    for (const linha of this.linhas) {
      if (linha.idLocalizacao != null) continue;
      const locais = this.locaisDisponiveis(linha).filter(e => this.saldoLocal(linha, e) > 0);
      if (locais.length === 1) linha.idLocalizacao = locais[0].idLocalizacao;
    }
    if (this.linhas.length === 0) this.linhas = [{ idItem: null, quantidadeS: 1 }];
  }

  private paraDateTimeLocal(valor: string): string {
    if (!valor) return this.dataHoraLocalAtual();
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return valor.slice(0, 16);
    const local = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  salvar(): void {
    if (this.salvando) return;
    if (this.idAlmoxarifeForm === null) {
      this.dialogo.erro('Selecione o almoxarife responsável pelo registro da requisição.', 'Almoxarife obrigatório');
      return;
    }
    if (this.idSolicitanteForm === null) {
      this.dialogo.erro('Selecione o funcionário solicitante.', 'Solicitante obrigatório');
      return;
    }
    const validas = this.linhas.filter(x => x.idItem !== null && Number(x.quantidadeS) > 0);
    if (validas.length === 0) {
      this.dialogo.erro('Adicione pelo menos um item com quantidade maior que zero.', 'Itens da requisição');
      return;
    }
    if (validas.length !== this.linhas.length) {
      this.dialogo.erro('Preencha o item e a quantidade de todas as linhas ou remova as linhas vazias.', 'Linhas incompletas');
      return;
    }
    if (new Set(validas.map(x => x.idItem)).size !== validas.length) {
      this.dialogo.erro('O mesmo item não pode aparecer duas vezes na requisição. Ajuste a quantidade em uma única linha.', 'Item duplicado');
      return;
    }
    if (this.tipoS !== 'consumo' && !this.justificativa.trim()) {
      this.dialogo.erro('Informe a justificativa para perda ou avaria.', 'Justificativa obrigatória');
      return;
    }

    for (const linha of validas) {
      const saldo = this.saldoDisponivel(linha);
      if (typeof saldo !== 'number' || !Number.isSafeInteger(Number(linha.quantidadeS)) || Number(linha.quantidadeS) > saldo) {
        this.dialogo.erro('Selecione a localização de origem e informe uma quantidade inteira que não ultrapasse o saldo disponível.', 'Saldo ou origem inválidos');
        return;
      }
    }

    const payload: RequisicaoPayload = {
      idAlmoxarife: Number(this.idAlmoxarifeForm),
      idFuncionario: Number(this.idSolicitanteForm),
      dataHoraS: this.dataHoraS,
      justificativa: this.justificativa.trim() || 'Consumo interno',
      tipoS: this.tipoS,
      itens: validas.map(x => ({ idItem: Number(x.idItem), quantidadeS: Number(x.quantidadeS), idLocalizacao: x.idLocalizacao })),
    };

    this.salvando = true;
    const chamada = this.idEditando === null
      ? this.api.criar(payload)
      : this.api.atualizar(this.idEditando, this.idSolicitanteEditando ?? Number(this.idSolicitanteForm), payload);

    chamada.subscribe({
      next: () => {
        const estavaEditando = this.idEditando !== null;
        this.dialogo.sucesso(
          estavaEditando ? 'Requisição e saldo atualizados.' : 'Requisição cadastrada e saldo descontado.',
          estavaEditando ? 'Requisição atualizada' : 'Requisição cadastrada',
        );
        this.salvando = false;
        this.limparFormulario();
        this.itensApi.listar().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({ next: dados => this.itensCatalogo = dados, error: e => this.dialogo.erro(mensagemErro(e), 'Erro ao atualizar catálogo') });
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { editar: null, item: null, localizacao: null },
          queryParamsHandling: 'merge',
        });
        this.cdr.markForCheck();
      },
      error: e => {
        this.dialogo.erro(mensagemErro(e), 'Erro ao salvar requisição');
        this.salvando = false;
        this.cdr.markForCheck();
      },
    });
  }

  limparFormulario(): void {
    this.fecharModalSelecaoItem();
    this.idEditando = null;
    this.idSolicitanteEditando = null;
    this.requisicaoOriginal = null;
    this.dataHoraS = this.dataHoraLocalAtual();
    this.justificativa = 'Consumo interno';
    this.tipoS = 'consumo';
    this.linhas = [{ idItem: null, quantidadeS: 1 }];
  }
}
