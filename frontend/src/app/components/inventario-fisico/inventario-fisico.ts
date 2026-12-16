import { Sessao } from '../../core/sessao';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, finalize, forkJoin, tap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { FuncionarioModel } from '../../models/funcionario.model';
import { FuncionariosService } from '../../services/funcionarios.service';
import { Grupo, PlantaService, Posicao } from '../../services/planta';

interface EstanteInventario {
  sala: string;
  idEstante: number;
}
interface LocalInventario {
  idLocalizacao: number;
  sala: string;
  idEstante: number | null;
  andar: string;
  posicao: string;
  endereco: string;
}
interface ContagemInventario {
  idLocalizacao: number;
  idItem: number;
  descricaoItem: string;
  saldoSistema: number;
  saldoTotal: number;
  saldoFisico: number | null;
  observacao: string | null;
}
interface Inventario {
  idInventario: number;
  idLocalizacao: number;
  idFuncionario: number;
  dataInicio: string;
  dataFim?: string;
  status: string;
  locais: LocalInventario[];
  contagens?: ContagemInventario[];
  divergencias: {
    id: number; idItem: number; idLocalizacao: number;
    saldoSistema: number | null; saldoFisico: number; observacao: string | null;
  }[];
}
interface EstanteContagem {
  chave: string;
  nome: string;
  andares: Map<string, LinhaContagem[]>;
}
interface LinhaContagem extends ContagemInventario {
  posicao: string;
}
const chaveEstante = (sala: string, idEstante: number | null, idLocalizacao?: number) =>
  idEstante == null ? 'legado:' + idLocalizacao : sala + ':' + idEstante;
const ordemNumerica = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

@Component({
  selector: 'app-inventario-fisico',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './inventario-fisico.html',
  styleUrl: './inventario-fisico.css',
})
export class InventarioFisico implements OnInit {
  readonly sessao = inject(Sessao);
  @ViewChild('mapa') private mapa?: ElementRef<HTMLDialogElement>;
  readonly planta = inject(PlantaService);
  private readonly api = inject(ApiService);
  private readonly funcionariosApi = inject(FuncionariosService);
  private readonly dialogo = inject(DialogoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  idInventario: number | null = null;
  funcionarios: FuncionarioModel[] = [];
  inventarios: Inventario[] = [];
  inventario: Inventario | null = null;
  idFuncionario: number | null = null;
  selecionadas = new Map<string, EstanteInventario>();
  private estantesBloqueadas = new Set<string>();
  private estantesElegiveis = new Set<string>();
  private selecaoAnterior = new Map<string, EstanteInventario>();
  grupoKey = '';
  estantesContagem: EstanteContagem[] = [];
  estanteAtiva = '';
  andarAtivo = '';
  erro = '';
  aviso = '';
  carregando = false;
  salvando = false;
  sujo = false;
  private aceitarEscolha = false;

  get emConsulta(): boolean { return this.idInventario !== null; }
  get grupo(): Grupo | undefined { return this.planta.groups.find(g => g.key === this.grupoKey) ?? this.planta.groups[0]; }
  get estante(): EstanteContagem | undefined { return this.estantesContagem.find(e => e.chave === this.estanteAtiva); }
  get andares(): string[] { return Array.from(this.estante?.andares.keys() ?? []).sort(ordemNumerica); }
  get linhas(): LinhaContagem[] { return this.estante?.andares.get(this.andarAtivo) ?? []; }
  get editavel(): boolean { return this.sessao.operar() && this.inventario?.status === 'A'; }

  ngOnInit(): void {
    this.rota.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      const id = params.get('id');
      this.idInventario = id === null ? null : Number(id);
      this.recarregar();
    });
  }

  recarregar(): void {
    if (this.salvando || this.carregando) return;
    this.carregando = true;
    this.erro = '';
    this.aviso = '';
    const id = this.idInventario;
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) {
      this.erro = 'Inventário inválido.';
      this.carregando = false;
      return;
    }
    const consulta: Observable<unknown> = id === null
      ? forkJoin({
        inventarios: this.api.get<Inventario[]>('Inventario'),
        funcionarios: this.funcionariosApi.listar(),
      }).pipe(tap(({ inventarios, funcionarios }) => {
        this.inventarios = inventarios;
        this.funcionarios = funcionarios;
        this.estantesBloqueadas = new Set(inventarios.filter(i => ['A', 'P'].includes(i.status))
          .flatMap(i => (i.locais ?? []).map(l => chaveEstante(l.sala, l.idEstante, l.idLocalizacao))));
        this.estantesElegiveis = new Set(this.planta.locaisBanco
          .filter(l => l.statusL === 'A' && l.idEstante != null).map(l => chaveEstante(l.sala, l.idEstante!)));
        this.grupoKey ||= this.planta.groups[0]?.key ?? '';
        this.selecionadas.clear();
      }))
      : this.api.get<Inventario>('Inventario/' + id).pipe(tap(i => this.exibirContagem(i)));
    consulta.pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      this.carregando = false;
      this.cdr.markForCheck();
    })).subscribe({ error: erro => { this.erro = mensagemErro(erro); } });
  }

  nomeFuncionario(id: number): string { return this.funcionarios.find(f => f.idFuncionario === id)?.nomeFu ?? '#' + id; }
  nomeStatus(status: string): string {
    return ({ A: 'Em contagem', P: 'Aguardando contramedidas', F: 'Finalizado', C: 'Cancelado' } as Record<string, string>)[status] ?? status;
  }
  nomeEstante(s: Posicao): string {
    return s.descricao?.trim() || String(s.r).padStart(2, '0') + '-' + String(s.c).padStart(2, '0');
  }
  quantidadeEstantes(i: Inventario): number {
    return new Set((i.locais ?? []).map(l => chaveEstante(l.sala, l.idEstante, l.idLocalizacao))).size;
  }
  bloqueada(g: Grupo, e: Posicao): boolean {
    return this.estantesBloqueadas.has(chaveEstante(String(g.numero), e.idlocalizacao));
  }
  elegivel(g: Grupo, e: Posicao): boolean {
    return g.numero != null && !e.blocked && !this.bloqueada(g, e) &&
      this.estantesElegiveis.has(chaveEstante(String(g.numero), e.idlocalizacao));
  }
  selecionada(g: Grupo, e: Posicao): boolean { return this.selecionadas.has(chaveEstante(String(g.numero), e.idlocalizacao)); }
  alternar(g: Grupo, e: Posicao): void {
    if (!this.elegivel(g, e)) return;
    const sala = String(g.numero);
    const chave = chaveEstante(sala, e.idlocalizacao);
    if (!this.selecionadas.delete(chave)) this.selecionadas.set(chave, { sala, idEstante: e.idlocalizacao });
  }
  abrirMapa(): void {
    const dialog = this.mapa?.nativeElement;
    if (!dialog || dialog.open) return;
    this.selecaoAnterior = new Map(this.selecionadas);
    this.aceitarEscolha = false;
    dialog.showModal();
  }
  fecharMapa(aceitar: boolean): void {
    this.aceitarEscolha = aceitar;
    this.mapa?.nativeElement.close();
  }
  aoFecharMapa(): void {
    if (!this.aceitarEscolha) this.selecionadas = this.selecaoAnterior;
  }

  iniciar(): void {
    if (!this.idFuncionario || !this.selecionadas.size) return;
    this.executar(this.api.post<Inventario>('Inventario', {
      idFuncionario: this.idFuncionario, estantes: Array.from(this.selecionadas.values()),
    }), i => { void this.router.navigate(['/conferencia', 'contagem', i.idInventario]); });
  }

  private exibirContagem(i: Inventario): void {
    this.inventario = i;
    this.sujo = false;
    const locais = new Map((i.locais ?? []).map(l => [l.idLocalizacao, l]));
    const estantes = new Map<string, EstanteContagem>();
    const linhaEstante = new Map<number, LinhaContagem[]>();
    const ordenados = [...locais.values()].sort((a, b) => ordemNumerica(a.sala, b.sala) ||
      (a.idEstante ?? 0) - (b.idEstante ?? 0) || ordemNumerica(a.andar, b.andar) || ordemNumerica(a.posicao, b.posicao));
    for (const l of ordenados) {
      const k = chaveEstante(l.sala, l.idEstante, l.idLocalizacao);
      let e = estantes.get(k);
      if (!e) {
        const g = this.planta.groups.find(x => String(x.numero) === l.sala);
        const s = g?.slots.find(x => x.idlocalizacao === l.idEstante);
        const nome = l.idEstante == null
          ? (l.endereco || 'Localização #' + l.idLocalizacao)
          : (g?.name ?? 'Grupo ' + l.sala) + ' / Estante ' + (s ? this.nomeEstante(s) : '#' + l.idEstante);
        e = { chave: k, nome, andares: new Map() };
        estantes.set(k, e);
      }
      if (!e.andares.has(l.andar)) e.andares.set(l.andar, []);
      linhaEstante.set(l.idLocalizacao, e.andares.get(l.andar)!);
    }
    const contagens = (i.contagens ?? []).slice().sort((a, b) =>
      ordemNumerica(locais.get(a.idLocalizacao)?.posicao ?? '', locais.get(b.idLocalizacao)?.posicao ?? '') || a.idItem - b.idItem);
    for (const linha of contagens) linhaEstante.get(linha.idLocalizacao)?.push({
      ...linha, saldoFisico: linha.saldoFisico ?? null, posicao: locais.get(linha.idLocalizacao)?.posicao ?? '',
    });
    this.estantesContagem = Array.from(estantes.values());
    const estante = this.estantesContagem.some(e => e.chave === this.estanteAtiva) ? this.estanteAtiva : this.estantesContagem[0]?.chave;
    this.selecionarEstante(estante ?? '', this.andarAtivo);
  }

  selecionarEstante(chave: string, preferido = ''): void {
    this.estanteAtiva = chave;
    this.andarAtivo = this.andares.includes(preferido) ? preferido : this.andares[0] ?? '';
  }

  navegarAbas(evento: KeyboardEvent): void {
    const abas = this.andares;
    if (!abas.length) return;
    const atual = abas.indexOf(this.andarAtivo);
    let proximo: number;
    switch (evento.key) {
      case 'ArrowLeft': proximo = (atual + abas.length - 1) % abas.length; break;
      case 'ArrowRight': proximo = (atual + 1) % abas.length; break;
      case 'Home': proximo = 0; break;
      case 'End': proximo = abas.length - 1; break;
      default: return;
    }
    evento.preventDefault();
    this.andarAtivo = abas[proximo];
    (evento.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role=tab]')[proximo]?.focus();
  }

  salvar(concluir: boolean): void {
    if (!this.editavel || this.idInventario === null || this.salvando) return;
    const linhas = this.estantesContagem.flatMap(e => Array.from(e.andares.values()).flat());
    const contagens = [];
    for (const linha of linhas) {
      const saldo = linha.saldoFisico;
      if ((concluir && saldo === null) || (saldo !== null && (!Number.isInteger(saldo) || saldo < 0 || saldo > 2147483647))) {
        this.erro = concluir ? 'Informe uma contagem física válida para todos os materiais.' : 'Use apenas números inteiros não negativos na contagem.';
        return;
      }
      contagens.push({ idItem: linha.idItem, idLocalizacao: linha.idLocalizacao, saldoFisico: linha.saldoFisico, observacao: linha.observacao });
    }
    this.executar(this.api.post<Inventario>('Inventario/' + this.idInventario + '/ocorrencias', { contagens, concluir }), i => {
      this.exibirContagem(i);
      this.aviso = !concluir ? 'Rascunho de contagem salvo.' :
        i.status === 'P' ? 'Contagem enviada para Alertas. As estantes continuam bloqueadas.' : 'Inventário concluído.';
    });
  }

  async cancelar(): Promise<void> {
    if (!this.editavel || this.idInventario === null || this.salvando) return;
    if (!await this.dialogo.confirmar('Descartar a contagem e liberar as estantes selecionadas?', 'Cancelar inventário', 'Cancelar contagem')) return;
    this.executar(this.api.post<void>('Inventario/' + this.idInventario + '/cancelar', {}), () => {
      this.sujo = false;
      void this.router.navigate(['/conferencia']);
    });
  }

  podeSair(): boolean | Promise<boolean> {
    return !this.sujo || this.dialogo.confirmar('As alterações que não foram salvas serão perdidas. A contagem continua aberta.', 'Sair da contagem', 'Sair sem salvar');
  }

  private executar<T>(req: Observable<T>, ok: (r: T) => void): void {
    if (this.salvando) return;
    this.salvando = true;
    this.erro = ''; this.aviso = '';
    req.pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      this.salvando = false;
      this.cdr.markForCheck();
    })).subscribe({ next: ok, error: erro => { this.erro = mensagemErro(erro); } });
  }
}
