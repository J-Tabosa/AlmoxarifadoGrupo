import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, forkJoin, map, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { ItensService } from '../../services/itens.service';
import { FuncionariosService } from '../../services/funcionarios.service';
import { SetoresService } from '../../services/setores.service';
import { LocalizacaoModel } from '../../models/localizacao.model';
import { ItemModel } from '../../models/item.model';
import { FuncionarioModel, FuncionarioPayload } from '../../models/funcionario.model';
import { SetorModel } from '../../models/setor.model';

interface DivergenciaBanco { id: number; idItem: number; idLocalizacao: number; saldoFisico: number; saldoSistema: number | null; observacao: string }
interface InventarioBanco { idInventario: number; idLocalizacao: number; idFuncionario: number; dataInicio: string; dataFim: string | null; status: string; divergencias: DivergenciaBanco[] }
interface Contagem { idItem: number; nome: string; saldo: number; saldoFisico: number | null; observacao: string }

@Component({ selector: 'app-banco-operacional', imports: [FormsModule, DatePipe, RouterLink],
  templateUrl: './banco-operacional.html', styleUrl: './banco-operacional.css' })
export class BancoOperacional implements OnInit {
  private api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  falhaConsulta = false;
  private itensApi = inject(ItensService);
  private funcionariosApi = inject(FuncionariosService);
  private setoresApi = inject(SetoresService);
  private dialogo = inject(DialogoService);
  readonly tela = inject(ActivatedRoute).snapshot.data['tela'] as string;
  locais: LocalizacaoModel[] = [];
  itens: ItemModel[] = [];
  funcionarios: FuncionarioModel[] = [];
  setores: SetorModel[] = [];
  inventarios: InventarioBanco[] = [];
  pesquisa = ''; sala = ''; selecionado: number | null = null;
  localForm: LocalizacaoModel = this.novoLocal();
  nomeSetor = '';
  funcionarioEditando: FuncionarioModel | null = null;
  funcionarioForm: FuncionarioPayload = this.novoFuncionario();
  carregando = false; salvando = false; erro = '';
  idFuncionario: number | null = null; idLocalizacao: number | null = null;
  contagens: Contagem[] = [];
  filter_fun: string = '';
  ngOnInit() { this.carregar(); }
  get titulo() { return ({ painel: 'Painel de localizações', configuracoes: 'Funcionários e setores', conferencia: 'Inventário físico',
    divergencias: 'Central de alertas', relatorios: 'Relatório de estoque' } as Record<string,string>)[this.tela] ?? 'Estoque'; }
  get ativo() { return this.inventarios.find(i => !i.dataFim); }
  get locaisLegados() { return this.locais.filter(l => !l.grupoKey); }
  get salas() { return [...new Set(this.locais.map(l => l.sala))].sort(); }
  get filtrados() {
    const q = this.pesquisa.trim().toLocaleLowerCase('pt-BR');
    return this.locais.filter(l => (!this.sala || l.sala === this.sala) &&
      (!q || [this.label(l), ...this.estoques(l.idLocalizacao).map(e => e.item.descricaoItem)].join(' ').toLocaleLowerCase('pt-BR').includes(q)));
  }
  get localSelecionado() { return this.locais.find(l => l.idLocalizacao === this.selecionado); }
  get estoqueBaixo() { return this.locais.filter(l => l.statusL === 'A').flatMap(l => this.estoques(l.idLocalizacao)
    .filter(e => e.item.statusIt === 'A' && e.eMinimo > 0 && e.saldo < e.eMinimo).map(e => ({ ...e, local: l }))); }
  get divergencias() { return this.inventarios.filter(i => i.status === 'F').flatMap(i => i.divergencias.map(d => ({ ...d, inventario: i.idInventario }))); }
  get estoqueRelatorio() { return this.locais.flatMap(l => this.estoques(l.idLocalizacao).map(e => ({ ...e, local: l }))); }
  get funcionariosFiltrados() {
    if (!this.filter_fun) return this.funcionarios;
    return this.funcionarios.filter(f => f.statusFu === this.filter_fun);
  }
  label(l: LocalizacaoModel) { return (l.descricaoL || l.sala + ' / ' + l.andar + ' / ' + l.posicao) + ' · #' + l.idLocalizacao; }
  nomeLocal(id: number) { const l = this.locais.find(x => x.idLocalizacao === id); return l ? this.label(l) : '#' + id; }
  nomeItem(id: number) { return this.itens.find(x => x.idItem === id)?.descricaoItem ?? '#' + id; }
  nomeFuncionario(id: number) { return this.funcionarios.find(x => x.idFuncionario === id)?.nomeFu ?? '#' + id; }
  estoques(id: number) { return this.itens.flatMap(item => (item.estoques ?? []).filter(e => e.idLocalizacao === id).map(e => ({ ...e, item }))); }
  estado(l: LocalizacaoModel) {
    if (l.statusL !== 'A') return 'inativo';
    if (this.inventarios.some(i => !i.dataFim && i.idLocalizacao === l.idLocalizacao)) return 'review';
    const e = this.estoques(l.idLocalizacao);
    if (e.some(x => x.eMinimo > 0 && x.saldo < x.eMinimo)) return 'low';
    return e.some(x => x.saldo > 0) ? 'good' : 'empty';
  }
  carregar() {
    if (this.carregando) return;
    this.carregando = true; this.erro = ''; this.falhaConsulta = false;
    this.cdr.markForCheck();
    forkJoin({ locais: this.itensApi.listarLocalizacoes(), itens: this.itensApi.listar(),
      funcionarios: this.funcionariosApi.listar(), setores: this.setoresApi.listar(),
      inventarios: this.api.get<InventarioBanco[]>('Inventario') }).pipe(
      timeout(15000),
      finalize(() => { this.carregando = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: d => {
        this.locais = d.locais; this.itens = d.itens; this.funcionarios = d.funcionarios; this.setores = d.setores; this.inventarios = d.inventarios;
        const inv = this.ativo;
        this.contagens = inv ? this.estoques(inv.idLocalizacao).map(e => {
          const anterior = inv.divergencias.find(x => x.idItem === e.idItem);
          return { idItem: e.idItem, nome: e.item.descricaoItem, saldo: e.saldo, saldoFisico: anterior?.saldoFisico ?? null, observacao: anterior?.observacao ?? '' };
        }) : []; 
        this.cdr.markForCheck();
      },
      error: (e: unknown) => { this.erro = mensagemErro(e); this.falhaConsulta = true; this.cdr.markForCheck(); }
    });
  }
  novoLocal(): LocalizacaoModel { return { idLocalizacao: 0, sala: '', andar: '', posicao: '', descricaoL: '', statusL: 'A' }; }
  editar(l: LocalizacaoModel) { this.localForm = { ...l }; }
  salvarLocal() {
    if (this.salvando || this.ativo) return;
    const f = { ...this.localForm, sala: this.localForm.sala.trim(), andar: this.localForm.andar.trim(), posicao: this.localForm.posicao.trim(), descricaoL: this.localForm.descricaoL?.trim() ?? '' };
    if (![f.sala,f.andar,f.posicao].every(v => v.length > 0 && v.length <= 4)) { this.erro = 'Informe os três códigos, com até quatro caracteres.'; return; }
    this.salvando = true;
    // Normaliza as respostas do POST (objeto) e PUT (sem conteúdo).
    // O formulário só precisa saber se a gravação foi concluída.
    const req = f.idLocalizacao
      ? this.api.put<void>('Localizacao/' + f.idLocalizacao, f)
      : this.api.post<LocalizacaoModel>('Localizacao', f).pipe(map((): void => {}));
    req.subscribe({
      next: () => { this.salvando = false; this.localForm = this.novoLocal(); this.carregar(); this.cdr.markForCheck(); },
      error: (e: unknown) => {this.falha(e); this.cdr.markForCheck();}
    });
  }
  criarSetor() {
    if (!this.nomeSetor.trim() || this.salvando) return;
    this.salvando = true;
    this.setoresApi.criar({ nomeSetor: this.nomeSetor.trim() }).subscribe({next: () => { this.salvando = false; this.nomeSetor = ''; this.carregar(); this.cdr.markForCheck(); this.carregar(); }, error: e => {this.falha(e); this.cdr.markForCheck();}});
  }
async excluirSetor(setor: SetorModel) {
  if (this.salvando) return;
  this.erro = '';

  if (this.funcionarios.some(f => f.idSetor === setor.idSetor)) {
    this.erro = `O setor "${setor.nomeSetor}" possui funcionários vinculados e não pode ser excluído.`;
    this.cdr.markForCheck();
    return;
  }

  if (!await this.dialogo.confirmar(`Excluir o setor "${setor.nomeSetor}"?`, 'Excluir setor', 'Excluir')) return;

  this.salvando = true;
  this.setoresApi.excluir(setor.idSetor).subscribe({
    next: () => {
      this.salvando = false;
      if (this.funcionarioForm.idSetor === setor.idSetor) this.funcionarioForm.idSetor = 0;
      this.carregar();
    },
    error: e => this.falha(e)
  });
}
  novoFuncionario(): FuncionarioPayload { return { idSetor: 0, nomeFu: '', cargo: '', statusFu: 'A', senha: '' }; }
  limparFuncionario() { this.funcionarioEditando = null; this.funcionarioForm = this.novoFuncionario(); }
  editarFuncionario(f: FuncionarioModel) {
    this.funcionarioEditando = f;
    this.funcionarioForm = { idSetor: f.idSetor, nomeFu: f.nomeFu, cargo: f.cargo, statusFu: f.statusFu, senha: '' };
  }
  salvarFuncionario() {
    if (this.salvando || this.ativo) return;
    const p = { ...this.funcionarioForm };
    if (!p.idSetor || !p.nomeFu.trim() || !p.cargo.trim() || (!this.funcionarioEditando && !p.senha) ||
        (p.senha && p.senha.length < 8)) { this.erro = 'Informe setor, nome, cargo e senha válida.'; return; }
    this.salvando = true;
    const f = this.funcionarioEditando;
    const req = f ? this.funcionariosApi.atualizarChave(f.idFuncionario, f.idSetor, p) : this.funcionariosApi.criar(p);
    req.subscribe({next: () => { this.salvando = false; this.limparFuncionario(); this.carregar(); this.cdr.markForCheck(); }, error: e => {this.falha(e); this.cdr.markForCheck();}});
  }
  iniciar() {
    if (this.salvando || this.ativo || !this.idFuncionario || !this.idLocalizacao) return;
    this.salvando = true;
    this.api.post<InventarioBanco>('Inventario', { idFuncionario: this.idFuncionario, idLocalizacao: this.idLocalizacao }).subscribe({
      next: () => { this.salvando = false; this.carregar(); }, error: e => this.falha(e)
    });
  }
  get contagemCompleta() { return this.contagens.every(c => c.saldoFisico !== null && Number.isSafeInteger(c.saldoFisico) && c.saldoFisico >= 0); }
  async salvarContagem(concluir: boolean) {
    const inv = this.ativo;
    if (!inv || this.salvando || (concluir && !this.contagemCompleta)) return;
    if (concluir && !await this.dialogo.confirmar('Concluir a contagem sem alterar o saldo?', 'Concluir inventário', 'Concluir')) return;
    const contagens = this.contagens.filter(c => c.saldoFisico !== null);
    if (contagens.some(c => !Number.isSafeInteger(c.saldoFisico) || c.saldoFisico! < 0)) { this.erro = 'Informe quantidades inteiras e não negativas.'; return; }
    this.salvando = true;
    this.api.post<InventarioBanco>('Inventario/' + inv.idInventario + '/ocorrencias', { concluir, contagens }).subscribe({
      next: () => { this.salvando = false; this.carregar(); this.cdr.markForCheck(); }, error: e => {this.falha(e); this.cdr.markForCheck();}
    });
  }
  async cancelar() {
    const inv = this.ativo;
    if (!inv || this.salvando || !await this.dialogo.confirmar('Cancelar a contagem e liberar o estoque?', 'Cancelar inventário', 'Cancelar contagem')) return;
    this.salvando = true;
    this.api.post<void>('Inventario/' + inv.idInventario + '/cancelar', {}).subscribe({next: () => { this.salvando = false; this.carregar(); this.cdr.markForCheck(); }, error: e => {this.falha(e); this.cdr.markForCheck();}});
  }
  falha(e: unknown) { this.salvando = false; this.erro = mensagemErro(e); this.cdr.markForCheck(); }
}
