import { ChangeDetectorRef } from '@angular/core';
import { finalize, of, switchMap } from 'rxjs';
import { MODO_API } from '../../core/modo-api';
import { ApiService } from '../../core/api.service';
import { FuncionariosService } from '../../services/funcionarios.service';
import { FuncionarioModel } from '../../models/funcionario.model';
import { LocalizacaoModel } from '../../models/localizacao.model';
import { Component, HostListener, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { EntradaModel, EntradaPayload } from '../../models/entrada.model';
import { ItemModel } from '../../models/item.model';
import { FornecedorModel } from '../../models/fornecedor.model';
import { ItensService } from '../../services/itens.service';
import { FornecedoresService } from '../../services/fornecedores.service';
import { EntradasService } from '../../services/entradas.service';
import { PlantaService, Posicao } from '../../services/planta';

@Component({
  selector: 'app-entradas',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './entradas.html',
  styleUrl: './entradas.css'
})
export class Entradas implements OnInit {
  readonly modoApi = inject(MODO_API);
  readonly planta = inject(PlantaService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly api = this.modoApi ? null : inject(EntradasService);
  private readonly remoto = this.modoApi ? inject(ApiService) : null;
  private readonly funcionariosApi = this.modoApi ? inject(FuncionariosService) : null;
  funcionarios: FuncionarioModel[] = [];
  locaisBanco: LocalizacaoModel[] = [];
  idFuncionario: number | null = null;
  idLocalizacaoBanco: number | null = null;
  tipoE = 'recebimento';
  private readonly itensApi = inject(ItensService);
  private readonly fornecedoresApi = inject(FornecedoresService);
  private readonly dialogo = inject(DialogoService);
  private readonly route = inject(ActivatedRoute);

  itens: ItemModel[] = [];
  carregandoItens = false;
  erroItens = '';
  fornecedores: FornecedorModel[] = [];
  entradas: EntradaModel[] = [];
  idItem: number | null = null;
  idFornecedor: number | null = null;
  quantidade: number | null = null;
  eMinimo: number | null = 0;
  eMaximo: number | null = 0;
  dataHoraE = this.agora();
  lote = '';
  validade = '';
  grupoKey = '';
  idEstante: number | null = null;
  prateleira: number | null = null;
  posicao: number | null = null;
  mapaAberto = false;
  salvando = false;
  erro = '';

  // Seleção de item e fornecedor em modais com pesquisa, no mesmo padrão da saída.
  modalSelecao: 'item' | 'fornecedor' | null = null;
  pesquisaItemModal = '';
  pesquisaFornecedorModal = '';

  ngOnInit(): void {
    if (this.modoApi) {
      const params = this.route.snapshot.queryParamMap;
      const grupo = params.get('grupo');
      if (grupo && this.planta.groups.some(g => g.key === grupo)) {
        this.grupoKey = grupo;
        const rack = this.grupo?.slots.find(s => !s.blocked && s.idlocalizacao === Number(params.get('estante')));
        const nivel = Number(params.get('prateleira')), pos = Number(params.get('posicao'));
        if (rack) {
          this.idEstante = rack.idlocalizacao;
          if (nivel >= 1 && Number.isInteger(nivel) && nivel <= this.planta.shelfCount(rack)) {
            this.prateleira = nivel;
            if (Number.isSafeInteger(pos) && pos >= 1 && pos <= 1295) this.posicao = pos;
          }
        } else if (this.planta.plantaGerada && !this.planta.erroBanco) this.abrirMapa();
      }
      this.carregar(true);
      return;
    }
    this.planta.refreshStock();
    this.carregar();
    const params = this.route.snapshot.queryParamMap;
    const id = Number(params.get('item'));
    if (this.itens.some(i => i.idItem === id)) this.idItem = id;
    const grupo = params.get('grupo');
    if (grupo && this.planta.groups.some(g => g.key === grupo)) {
      this.grupoKey = grupo;
      const rack = this.grupo?.slots.find(s => !s.blocked && s.idlocalizacao === Number(params.get('estante')));
      const level = Number(params.get('prateleira'));
      const position = Number(params.get('posicao'));
      if (rack) {
        this.idEstante = rack.idlocalizacao;
        if (Number.isInteger(level) && level >= 1 && level <= this.planta.shelfCount(rack)) {
          this.prateleira = level;
          if (Number.isSafeInteger(position) && position >= 1) this.posicao = position;
        }
      } else {
        this.abrirMapa();
      }
    }
  }

  carregarItens(aplicarParametros = false): void {
    if (this.carregandoItens) return;
    this.carregandoItens = true; this.erroItens = '';
    this.itensApi.listar().pipe(finalize(() => { this.carregandoItens = false; this.cdr.markForCheck(); })).subscribe({ next: d => {
      this.itens = d.filter(i => i.statusIt === 'A');
      if (this.modoApi && aplicarParametros && this.idItem === null) {
        const id = Number(this.route.snapshot.queryParamMap.get('item'));
        if (this.itens.some(i => i.idItem === id)) this.idItem = id;
      }
    },
      error: e => { this.itens = []; this.erroItens = mensagemErro(e); } });
  }

  carregar(aplicarParametros = false): void {
    this.carregarItens(aplicarParametros);
    this.fornecedoresApi.listar().pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: d => this.fornecedores = d.filter(f => f.statusFo === 'A'),
      error: e => this.erro = mensagemErro(e) });
    if (this.remoto) {
      this.itensApi.listarLocalizacoes().pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: d => {
        this.locaisBanco = d.filter(l => l.statusL === 'A');
        if (aplicarParametros && this.idLocalizacaoBanco === null) {
          const id = Number(this.route.snapshot.queryParamMap.get('localizacao'));
          const l = this.locaisBanco.find(l => l.idLocalizacao === id);
          if (l) {
            const g = this.planta.groups.find(g => g.key === l.grupoKey);
            const s = g?.slots.find(s => !s.blocked && s.idlocalizacao === l.idEstante);
            if (this.planta.plantaGerada && g && s && l.prateleira && l.posicaoInterna && l.prateleira <= this.planta.shelfCount(s)) {
              this.grupoKey = g.key; this.idEstante = s.idlocalizacao;
              this.prateleira = l.prateleira; this.posicao = l.posicaoInterna; this.fecharMapa();
            } else if (!l.grupoKey) this.idLocalizacaoBanco = id;
          }
        }
      }, error: e => this.erro = mensagemErro(e) });
      this.funcionariosApi!.listar().pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: d => this.funcionarios = d.filter(f => f.statusFu === 'A'), error: e => this.erro = mensagemErro(e) });
      this.remoto.get<EntradaModel[]>('Movimentacoes/entradas').pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: d => this.entradas = d, error: e => this.erro = mensagemErro(e) });
    } else this.api!.listar().pipe(finalize(() => this.cdr.markForCheck())).subscribe({ next: d => this.entradas = d, error: e => this.erro = mensagemErro(e) });
  }

  private agora(): string {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  get item() { return this.itens.find(i => i.idItem === this.idItem); }
  get fornecedor() { return this.fornecedores.find(f => f.idFornecedor === this.idFornecedor); }
  get grupo() { return this.planta?.groups.find(g => g.key === this.grupoKey); }
  get estante() { return this.grupo?.slots.find(s => s.idlocalizacao === this.idEstante && !s.blocked); }
  get niveis(): number[] {
    return this.estante ? Array.from({ length: this.planta.shelfCount(this.estante) }, (_, i) => i + 1) : [];
  }
  get conteudoNivel() {
    return (this.estante?.contents ?? []).filter(p => p.level === this.prateleira && p.qty > 0);
  }
  get ocupante() {
    return this.conteudoNivel.find(p => p.position === this.posicao);
  }
  get conflito(): boolean {
    return !!this.ocupante && this.ocupante.itemCode !== 'ITEM-' + this.idItem;
  }
  // Um estoque zerado continua sendo um vínculo existente, com seus limites originais.
  get locaisLegados() { return this.locaisBanco.filter(l => !l.grupoKey); }
  get localBanco() {
    if (this.idLocalizacaoBanco !== null) return this.locaisLegados.find(l => l.idLocalizacao === this.idLocalizacaoBanco);
    return this.locaisBanco.find(l => l.grupoKey === this.grupoKey && l.idEstante === this.idEstante &&
      l.prateleira === this.prateleira && l.posicaoInterna === this.posicao);
  }
  get enderecoValidoBanco(): boolean {
    if (this.idLocalizacaoBanco !== null) return !!this.localBanco;
    return this.planta.prontoBanco && this.planta.plantaGerada && !!this.estante &&
      this.prateleira !== null && this.niveis.includes(this.prateleira) && this.posicao !== null &&
      Number.isSafeInteger(this.posicao) && this.posicao >= 1 && this.posicao <= 1295 && !this.conflito;
  }
  labelLocal(l: LocalizacaoModel): string { return (l.descricaoL || [l.sala, l.andar, l.posicao].filter(Boolean).join(' / ')) + ' · #' + l.idLocalizacao; }
  trocarLocalBanco(id: number | null): void {
    this.idLocalizacaoBanco = id;
    if (id !== null) { this.grupoKey = ''; this.idEstante = this.prateleira = this.posicao = null; this.fecharMapa(); }
    this.limparLimites();
  }
  get estoqueDestino() {
    if (this.modoApi) return this.item?.estoques?.find(e => {
      if (this.idLocalizacaoBanco !== null) return e.idLocalizacao === this.idLocalizacaoBanco;
      const l = e.localizacao;
      return !!l && l.grupoKey === this.grupoKey && l.idEstante === this.idEstante &&
        l.prateleira === this.prateleira && l.posicaoInterna === this.posicao;
    });
    return this.item?.estoques?.find(e => {
      const l = e.localizacao;
      return l?.grupoKey === this.grupoKey && l.idEstante === this.idEstante &&
        l.prateleira === this.prateleira && l.posicaoInterna === this.posicao;
    });
  }

  get novaConfiguracao(): boolean {
    if (this.modoApi) return !!this.item && this.enderecoValidoBanco && !this.estoqueDestino;
    return !!this.item && !!this.estante && this.prateleira !== null &&
      this.niveis.includes(this.prateleira) && this.posicao !== null &&
      Number.isSafeInteger(this.posicao) && this.posicao > 0 && !this.conflito && !this.estoqueDestino;
  }

  get limitesValidos(): boolean {
    return this.eMinimo !== null && this.eMaximo !== null &&
      Number.isSafeInteger(this.eMinimo) && Number.isSafeInteger(this.eMaximo) &&
      this.eMinimo >= 0 && this.eMaximo >= this.eMinimo;
  }

  get saldoPrevisto(): number {
    return (this.estoqueDestino?.saldo ?? 0) + (this.quantidade ?? 0);
  }

  get ultrapassaMaximo(): boolean {
    const maximo = this.estoqueDestino?.eMaximo ?? (this.novaConfiguracao ? this.eMaximo : null);
    return maximo !== null && maximo !== undefined && maximo > 0 && this.saldoPrevisto > maximo;
  }

  private limparLimites(): void { this.eMinimo = this.eMaximo = 0; }

  trocarItem(id: number | null): void {
    if (this.idItem !== id) this.limparLimites();
    this.idItem = id;
  }

  abrirModalSelecao(tipo: 'item' | 'fornecedor'): void {
    this.modalSelecao = tipo;
    if (tipo === 'item' && this.modoApi) this.carregarItens();
    this.pesquisaItemModal = '';
    this.pesquisaFornecedorModal = '';
  }

  fecharModalSelecao(): void {
    this.modalSelecao = null;
    this.pesquisaItemModal = '';
    this.pesquisaFornecedorModal = '';
  }

  selecionarFornecedor(fornecedor: FornecedorModel | null): void {
    this.idFornecedor = fornecedor?.idFornecedor ?? null;
    this.fecharModalSelecao();
  }

  itensFiltradosModal(): ItemModel[] {
    const termo = this.normalizarPesquisa(this.pesquisaItemModal);
    return this.itens.filter(item => {
      if (!termo) return true;
      return [
        String(item.idItem),
        item.descricaoItem,
        item.categoria?.tipo ?? '',
        item.unidade,
        this.localizacaoItem(item),
        String(item.saldoTotal ?? ''),
      ].some(valor => this.normalizarPesquisa(valor).includes(termo));
    });
  }

  localizacaoItem(item: ItemModel): string {
    const locais = (item.estoques ?? []).map(estoque => {
      const local = estoque.localizacao;
      return [
        local?.descricaoL,
        local?.sala,
        local?.andar,
        local?.posicao,
        local?.grupoKey,
        local?.idEstante != null ? 'estante ' + local.idEstante : '',
        local?.prateleira != null ? 'prateleira ' + local.prateleira : '',
        local?.posicaoInterna != null ? 'posição ' + local.posicaoInterna : '',
        'localização ' + estoque.idLocalizacao,
      ].filter(Boolean).join(' / ');
    }).filter(Boolean);
    return locais.length ? [...new Set(locais)].join(' · ') : 'Sem localização';
  }

  fornecedoresFiltradosModal(): FornecedorModel[] {
    const termo = this.normalizarPesquisa(this.pesquisaFornecedorModal);
    const termoNumerico = termo.replace(/\D/g, '');
    return this.fornecedores.filter(fornecedor => {
      if (!termo) return true;
      const texto = [
        String(fornecedor.idFornecedor),
        fornecedor.nomeFo,
        fornecedor.razaoSocial ?? '',
        fornecedor.cnpj ?? '',
        fornecedor.contato ?? '',
      ];
      const correspondeTexto = texto.some(valor => this.normalizarPesquisa(valor).includes(termo));
      const cnpjNumerico = (fornecedor.cnpj ?? '').replace(/\D/g, '');
      return correspondeTexto || (!!termoNumerico && cnpjNumerico.includes(termoNumerico));
    });
  }

  private normalizarPesquisa(valor: string): string {
    return (valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }

  escolherPosicao(n: number | null): void {
    if (this.posicao !== n) this.limparLimites();
    this.posicao = n;
  }

  get endereco(): string {
    if (this.modoApi && this.idLocalizacaoBanco !== null) return this.localBanco ? this.labelLocal(this.localBanco) : '';
    return this.grupo && this.estante && this.prateleira && this.posicao
      ? this.grupo.name + ' / ' + this.nomeEstante(this.estante) + ' / P' + this.prateleira + ' / Pos. ' + this.posicao
      : '';
  }
  nomeEstante(s: Posicao): string {
    return s.descricao?.trim() || String(s.r).padStart(2, '0') + '-' + String(s.c).padStart(2, '0');
  }
  trocarGrupo(key: string): void {
    this.grupoKey = key;
    this.idLocalizacaoBanco = null;
    this.idEstante = this.prateleira = this.posicao = null;
    this.limparLimites();
    if (this.grupo) this.abrirMapa();
  }
  abrirMapa(): void { if (this.grupo) this.mapaAberto = true; }
  fecharMapa(): void { this.mapaAberto = false; }
  @HostListener('document:keydown.escape')
  escape(): void {
    if (this.modalSelecao) {
      this.fecharModalSelecao();
      return;
    }
    this.fecharMapa();
  }
  escolherEstante(slot: Posicao): void {
    if (slot.blocked) return;
    this.idEstante = slot.idlocalizacao;
    this.prateleira = this.posicao = null;
    this.limparLimites();
    this.fecharMapa();
  }
  escolherPrateleira(n: number | null): void {
    this.prateleira = n;
    this.posicao = null;
    this.limparLimites();
  }
  get podeSalvar(): boolean {
    if (this.modoApi) return !!this.item && this.enderecoValidoBanco && !!this.fornecedor &&
      this.funcionarios.some(f => f.idFuncionario === this.idFuncionario) && !!this.lote.trim() &&
      !!this.tipoE.trim() && !!this.dataHoraE && this.quantidade !== null && Number.isSafeInteger(this.quantidade) &&
      this.quantidade > 0 && !this.salvando && !this.carregandoItens && !this.erroItens && (!this.novaConfiguracao || this.limitesValidos) && !this.ultrapassaMaximo;
    return !!this.item && !!this.estante && this.prateleira !== null && this.niveis.includes(this.prateleira) &&
      this.posicao !== null && Number.isSafeInteger(this.posicao) && this.posicao > 0 &&
      this.quantidade !== null && Number.isSafeInteger(this.quantidade) && this.quantidade > 0 &&
      !!this.dataHoraE && !this.conflito && !this.salvando &&
      (!this.novaConfiguracao || this.limitesValidos) && !this.ultrapassaMaximo;
  }
  salvar(): void {
    if (this.remoto) { this.salvarBanco(); return; }
    if (!this.podeSalvar || !this.estante || !this.grupo) return;
    const payload: EntradaPayload = {
      idItem: this.idItem!, idFornecedor: this.idFornecedor, quantidade: this.quantidade!,
      dataHoraE: this.dataHoraE, lote: this.lote, validade: this.validade || null,
      grupoKey: this.grupo.key, idEstante: this.estante.idlocalizacao,
      prateleira: this.prateleira!, posicao: this.posicao!,
      ...(this.novaConfiguracao ? { eMinimo: this.eMinimo!, eMaximo: this.eMaximo! } : {})
    };
    this.salvando = true;
    this.erro = '';
    this.api!.registrar(payload).subscribe({
      next: entrada => {
        this.salvando = false;
        this.limpar();
        this.carregar();
        this.dialogo.sucesso('Entrada #' + entrada.idEntrada + ' registrada. O saldo e o mapa foram atualizados.', 'Entrada registrada');
      },
      error: e => { this.salvando = false; this.erro = mensagemErro(e); }
    });
  }
  private salvarBanco(): void {
    if (!this.podeSalvar || !this.remoto) return;
    this.salvando = true; this.erro = '';
    const payload = {
      idItem: this.idItem, idFuncionario: this.idFuncionario, idFornecedor: this.idFornecedor,
      quantidade: this.quantidade, dataHoraE: this.dataHoraE, lote: this.lote.trim(),
      tipoE: this.tipoE.trim(), validade: this.validade || null,
      ...(this.novaConfiguracao ? { eMinimo: this.eMinimo, eMaximo: this.eMaximo } : {})
    };
    const destino = this.idLocalizacaoBanco !== null
      ? of({ idLocalizacao: this.idLocalizacaoBanco })
      : this.planta.garantirLocal(this.grupoKey, this.idEstante!, this.prateleira!, this.posicao!);
    destino.pipe(switchMap(l => this.remoto!.post<{idEntrada: number}>('Movimentacoes/entradas',
      { ...payload, idLocalizacao: l.idLocalizacao }))).subscribe({
      next: e => {
        this.salvando = false; this.limpar(); this.carregar();
        this.dialogo.sucesso('Entrada #' + e.idEntrada + ' registrada no banco.');
        // Atualiza as quantidades e a geometria antes da próxima seleção.
        this.planta.carregarBanco().subscribe(() => this.cdr.markForCheck());
        this.cdr.markForCheck();
      },
      error: e => { this.salvando = false; this.erro = mensagemErro(e); this.cdr.markForCheck(); }
    });
  }
  limpar(): void {
    this.idLocalizacaoBanco = null;
    this.tipoE = 'recebimento';
    this.idItem = this.idFornecedor = this.quantidade = null;
    this.limparLimites();
    this.idEstante = this.prateleira = this.posicao = null;
    this.grupoKey = this.lote = this.validade = this.erro = '';
    this.dataHoraE = this.agora();
    this.fecharMapa();
    this.fecharModalSelecao();
  }
}
