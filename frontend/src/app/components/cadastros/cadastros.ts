import { Perfil, PerfilComum, Sessao, perfis } from '../../core/sessao';
import { ChangeDetectorRef, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, finalize, forkJoin, map, timeout } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DialogoService } from '../../core/dialogo.service';
import { mensagemErro } from '../../core/app-error';
import { FuncionariosService } from '../../services/funcionarios.service';
import { SetoresService } from '../../services/setores.service';
import { CategoriasService } from '../../services/categorias.service';
import { UnidadesService } from '../../services/unidades.service';
import { SetorModel } from '../../models/setor.model';

type Aba = 'funcionarios' | 'setores' | 'categorias' | 'unidades';
interface Registro {
  id: number | string;
  nome: string;
  idSetor?: number;
  setor?: string;
  cargo?: string;
  status?: string;
  usuario?: string | null;
  perfil?: Perfil | null;
}
const abas: { chave: Aba; titulo: string; singular: string; descricao: string }[] = [
  { chave: 'funcionarios', titulo: 'Funcionários e acessos', singular: 'funcionário', descricao: 'Cadastre funcionários e defina usuário, senha e perfil de acesso.' },
  { chave: 'setores', titulo: 'Setores', singular: 'setor', descricao: 'Departamentos vinculados aos funcionários.' },
  { chave: 'categorias', titulo: 'Categorias', singular: 'categoria', descricao: 'Classificação utilizada nos itens.' },
  { chave: 'unidades', titulo: 'Unidades', singular: 'unidade', descricao: 'Siglas de medida utilizadas nos itens.' },
];

@Component({
  selector: 'app-cadastros',
  imports: [FormsModule, RouterLink],
  templateUrl: './cadastros.html',
  styleUrls: ['./cadastros.css', '../consultation-filters.css'],
})
export class Cadastros implements OnInit {
  readonly sessao = inject(Sessao);
  private readonly funcionarios = inject(FuncionariosService);
  private readonly setores = inject(SetoresService);
  private readonly categorias = inject(CategoriasService);
  private readonly unidades = inject(UnidadesService);
  private readonly dialogo = inject(DialogoService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly rota = inject(ActivatedRoute);
  readonly abas = abas;
  aba: Aba = 'funcionarios';
  registros: Registro[] = [];
  listaSetores: SetorModel[] = [];
  busca = '';
  situacao = '';
  carregando = false;
  salvando = false;
  falha = '';
  modal = false;
  editando: Registro | null = null;
  nome = '';
  codigo = '';
  cargo = '';
  idSetor = 0;
  status = 'A';
  usuario = '';
  senha = '';
  perfil: PerfilComum = 'consulta';
  readonly perfis = perfis;

  ngOnInit() {
    const inicial = abas.find(a => a.chave === this.rota.snapshot.queryParamMap.get('aba'));
    if (inicial) this.aba = inicial.chave;
    this.carregar();
  }
  get atual() { return abas.find(a => a.chave === this.aba)!; }
  private normalizar(s: string) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  get filtrados() {
    const q = this.normalizar(this.busca);
    return this.registros.filter(r => (!this.situacao || r.status === this.situacao) &&
      this.normalizar([r.id, r.nome, r.cargo, r.setor, r.usuario].join(' ')).includes(q));
  }
  chave(r: Registro) { return String(r.id) + ':' + (r.idSetor ?? ''); }
  podeEditar(r: Registro) {
    return r.perfil !== 'master' && (r.perfil !== 'administrador' || this.sessao.master() ||
      r.id === this.sessao.conta()?.idFuncionario);
  }
  podeExcluir(r: Registro) {
    return r.perfil !== 'master' && (r.perfil !== 'administrador' || this.sessao.master());
  }
  get administrandoPropriaConta() {
    return this.editando?.perfil === 'administrador' && !this.sessao.master();
  }
  trocar(aba: Aba) {
    if (this.carregando || this.salvando || this.modal || this.aba === aba) return;
    this.aba = aba; this.busca = ''; this.situacao = ''; this.registros = []; this.listaSetores = [];
    this.carregar();
  }
  carregar() {
    if (this.carregando) return;
    this.carregando = true; this.falha = '';
    let consulta: Observable<Registro[]>;
    switch (this.aba) {
      case 'funcionarios':
        consulta = forkJoin({ funcionarios: this.funcionarios.listar(), setores: this.setores.listar() }).pipe(map(d => {
          this.listaSetores = d.setores;
          return d.funcionarios.map(f => ({ id: f.idFuncionario, nome: f.nomeFu, idSetor: f.idSetor,
            setor: f.setor?.nomeSetor ?? d.setores.find(s => s.idSetor === f.idSetor)?.nomeSetor ?? '#' + f.idSetor,
            cargo: f.cargo, status: f.statusFu, usuario: f.usuario, perfil: f.perfil }));
        })); break;
      case 'setores':
        consulta = this.setores.listar().pipe(map(d => d.map(s => ({ id: s.idSetor, nome: s.nomeSetor })))); break;
      case 'categorias':
        consulta = this.categorias.listar().pipe(map(d => d.map(c => ({ id: c.idCategoria, nome: c.tipo })))); break;
      case 'unidades':
        consulta = this.unidades.listar().pipe(map(d => d.map(u => ({ id: u.codigo, nome: u.descricao })))); break;
    }
    consulta.pipe(timeout(15000), takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.carregando = false; this.cdr.markForCheck();
    })).subscribe({
      next: d => this.registros = d,
      error: e => { this.registros = []; this.falha = mensagemErro(e); },
    });
  }
  abrir(r: Registro | null = null) {
    if (this.salvando || this.carregando || this.falha || (r && !this.podeEditar(r))) return;
    this.editando = r; this.nome = r?.nome ?? ''; this.codigo = this.aba === 'unidades' && r ? String(r.id) : '';
    this.cargo = r?.cargo ?? ''; this.idSetor = r?.idSetor ?? 0; this.status = r?.status ?? 'A'; this.senha = '';
    this.usuario = r?.usuario ?? ''; this.perfil = r?.perfil && r.perfil !== 'master' ? r.perfil : 'consulta';
    this.modal = true;
  }
  fechar() {
    if (this.salvando) return;
    this.modal = false; this.editando = null; this.senha = '';
  }
  @HostListener('document:keydown.escape')
  escape() { if (this.modal && !this.dialogo.estado()) this.fechar(); }
  get maxNome() { return this.aba === 'unidades' ? 60 : this.aba === 'funcionarios' ? 50 : 45; }
  get valido() {
    if (!this.nome.trim() || this.nome.trim().length > this.maxNome) return false;
    if (this.aba === 'unidades') return /^[A-Z][A-Z0-9]?$/.test(this.codigo.trim().toUpperCase());
    if (this.aba === 'funcionarios') return this.idSetor > 0 && !!this.cargo.trim() && this.cargo.trim().length <= 45 &&
      this.usuario.trim().toLowerCase() !== 'pqsup' &&
      (!this.administrandoPropriaConta || !!this.usuario.trim()) &&
      (!this.usuario.trim() || (/^[a-z0-9][a-z0-9._-]{2,39}$/i.test(this.usuario.trim()) &&
        ((!this.senha && !!this.editando?.usuario) || (this.senha.trim().length > 0 && this.senha.length >= 12 && this.senha.length <= 128))));
    return true;
  }
  salvar() {
    if (this.salvando || !this.valido || !this.modal) return;
    const r = this.editando, nome = this.nome.trim();
    let req: Observable<unknown>;
    switch (this.aba) {
      case 'funcionarios': {
        const p = { idSetor: this.idSetor, nomeFu: nome, cargo: this.cargo.trim(), statusFu: this.status,
          usuario: this.usuario.trim(), perfil: this.perfil, senha: this.usuario.trim() ? this.senha : undefined };
        req = r ? this.funcionarios.atualizarChave(Number(r.id), r.idSetor!, p) : this.funcionarios.criar(p); break;
      }
      case 'setores':
        req = r ? this.setores.atualizar(Number(r.id), { nomeSetor: nome }) : this.setores.criar({ nomeSetor: nome }); break;
      case 'categorias':
        req = r ? this.categorias.atualizar(Number(r.id), { tipo: nome }) : this.categorias.criar({ tipo: nome }); break;
      case 'unidades': {
        const p = { codigo: this.codigo.trim().toUpperCase(), descricao: nome };
        req = r ? this.unidades.atualizar(String(r.id), p) : this.unidades.criar(p); break;
      }
    }
    this.executar(req, 'Registro salvo com sucesso.');
  }
  async excluir(r: Registro) {
    if (this.salvando || this.carregando || this.modal || !this.podeExcluir(r)) return;
    this.salvando = true;
    const confirmar = await this.dialogo.confirmar('Excluir "' + r.nome + '"? Registros vinculados ao histórico não podem ser excluídos.');
    if (!confirmar) { this.salvando = false; this.cdr.markForCheck(); return; }
    let req: Observable<unknown>;
    switch (this.aba) {
      case 'funcionarios': req = this.funcionarios.excluirChave(Number(r.id), r.idSetor!); break;
      case 'setores': req = this.setores.excluir(Number(r.id)); break;
      case 'categorias': req = this.categorias.excluir(Number(r.id)); break;
      case 'unidades': req = this.unidades.excluir(String(r.id)); break;
    }
    this.executar(req, 'Registro excluído com sucesso.');
  }
  private executar(req: Observable<unknown>, mensagem: string) {
    this.salvando = true;
    req.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.salvando = false; this.cdr.markForCheck();
    })).subscribe({
      next: () => {
        this.salvando = false; this.fechar(); this.carregar();
        this.dialogo.sucesso(mensagem);
      },
      error: e => this.dialogo.erro(mensagemErro(e)),
    });
  }
}
