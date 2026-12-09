import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin, timeout } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/app-error';
import { ItensService } from '../../services/itens.service';
import { FuncionariosService } from '../../services/funcionarios.service';
import { SetoresService } from '../../services/setores.service';
import { LocalizacaoModel } from '../../models/localizacao.model';
import { FuncionarioModel, FuncionarioPayload } from '../../models/funcionario.model';
import { SetorModel } from '../../models/setor.model';

interface InventarioBanco {
  dataFim: string | null;
}

@Component({ selector: 'app-banco-operacional', imports: [FormsModule, RouterLink],
  templateUrl: './banco-operacional.html', styleUrl: './banco-operacional.css' })
export class BancoOperacional implements OnInit {
  constructor(
    private api: ApiService,
    private cdr: ChangeDetectorRef,
    private itensApi: ItensService,
    private funcionariosApi: FuncionariosService,
    private setoresApi: SetoresService
  ) {}

  falhaConsulta = false;
  readonly titulo = 'Funcionários e setores';
  locais: LocalizacaoModel[] = [];
  funcionarios: FuncionarioModel[] = [];
  setores: SetorModel[] = [];
  inventarios: InventarioBanco[] = [];
  nomeSetor = '';
  funcionarioEditando: FuncionarioModel | null = null;
  funcionarioForm: FuncionarioPayload = this.novoFuncionario();
  carregando = false;
  salvando = false;
  erro = '';
  ngOnInit() { this.carregar(); }
  get ativo() { return this.inventarios.find(i => !i.dataFim); }
  get locaisLegados() { return this.locais.filter(l => !l.grupoKey); }
  label(l: LocalizacaoModel) { return (l.descricaoL || l.sala + ' / ' + l.andar + ' / ' + l.posicao) + ' · #' + l.idLocalizacao; }
  carregar() {
    if (this.carregando) return;
    this.carregando = true;
    this.erro = '';
    this.falhaConsulta = false;
    this.cdr.markForCheck();
    forkJoin({ locais: this.itensApi.listarLocalizacoes(),
      funcionarios: this.funcionariosApi.listar(), setores: this.setoresApi.listar(),
      inventarios: this.api.get<InventarioBanco[]>('Inventario') }).pipe(
      timeout(15000),
      finalize(() => { this.carregando = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: d => {
        this.locais = d.locais;
        this.funcionarios = d.funcionarios;
        this.setores = d.setores;
        this.inventarios = d.inventarios;
        this.cdr.markForCheck();
      },
      error: (e: unknown) => { this.erro = mensagemErro(e); this.falhaConsulta = true; this.cdr.markForCheck(); }
    });
  }
  criarSetor() {
    if (!this.nomeSetor.trim() || this.salvando) return;
    this.salvando = true;
    this.setoresApi.criar({ nomeSetor: this.nomeSetor.trim() }).subscribe({
      next: () => {
        this.salvando = false;
        this.nomeSetor = '';
        this.carregar();
        this.cdr.markForCheck();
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
    req.subscribe({
      next: () => {
        this.salvando = false;
        this.limparFuncionario();
        this.carregar();
        this.cdr.markForCheck();
      },
      error: e => this.falha(e)
    });
  }
  falha(e: unknown) { this.salvando = false; this.erro = mensagemErro(e); this.cdr.markForCheck(); }
}
