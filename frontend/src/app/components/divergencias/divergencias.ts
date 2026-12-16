import { Sessao } from '../../core/sessao';
import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError, catchError, finalize, map, of, throwIfEmpty, timeout } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { mensagemErro } from '../../core/app-error';
import { AlertaModel, ContramedidaPayload, TipoAlerta, TipoContramedida } from '../../models/alerta.model';
import { AlertasService } from '../../services/alertas.service';

@Component({
  imports: [FormsModule, DatePipe, NgTemplateOutlet, RouterLink],
  selector: 'app-divergencias',
  styleUrl: './divergencias.css',
  templateUrl: './divergencias.html',
})
export class Divergencias implements OnInit {
  readonly sessao = inject(Sessao);
  private readonly api = inject(AlertasService);
  private readonly cdr = inject(ChangeDetectorRef);
  alertas: AlertaModel[] = [];
  pesquisa = '';
  filtroTipo: 'todos' | TipoAlerta = 'todos';
  filtroEstado: 'aberto' | 'resolvido' | 'todos' = 'aberto';
  filtroGravidade: 'todas' | 'critico' | 'atencao' = 'todas';
  selecionado: AlertaModel | null = null;
  erro = '';
  carregando = false;
  dadosCarregados = false;
  avisoAtualizacao = '';
  salvando = false;
  editandoMedida = false;
  mensagem = '';
  motivoDivergencia = '';
  medida: ContramedidaPayload = this.medidaVazia();

  ngOnInit(): void { this.carregar(); }

  get abertos() { return this.alertas.filter(a => a.estado === 'aberto'); }
  get criticos() { return this.abertos.filter(a => a.gravidade === 'critico').length; }
  get resolvidos() { return this.alertas.filter(a => a.estado === 'resolvido').length; }
  get comContramedida() { return this.abertos.filter(a => a.contramedidas.length > 0).length; }

  contar(tipo: TipoAlerta): number { return this.abertos.filter(a => a.tipo === tipo).length; }

  tipoNome(tipo: TipoAlerta): string {
    return {
      estoque_minimo: 'Estoque mínimo',
      divergencia_entrada: 'Divergência de entrada',
      divergencia_saida: 'Divergência de saída',
      divergencia_inventario: 'Divergência de inventário'
    }[tipo];
  }

  private normalizar(v: string): string {
    return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private corresponde(a: AlertaModel, q: string): boolean {
    return (this.filtroTipo === 'todos' || a.tipo === this.filtroTipo) &&
      (this.filtroGravidade === 'todas' || a.gravidade === this.filtroGravidade) &&
      (!q || this.normalizar([a.id, a.idItem, a.idLocalizacao, a.idEstante, a.idInventario, a.titulo,
        a.descricao, a.endereco, this.tipoNome(a.tipo)].join(' ')).includes(q));
  }

  get alertasGerais(): AlertaModel[] {
    const q = this.normalizar(this.pesquisa);
    return this.alertas.filter(a => a.tipo !== 'divergencia_inventario' && this.corresponde(a, q) &&
      (this.filtroEstado === 'todos' || a.estado === this.filtroEstado));
  }

  get gruposInventario(): { id: number | null; alertas: AlertaModel[]; abertas: number; medidas: number; encerrado: boolean }[] {
    const grupos = new Map<number | null, AlertaModel[]>();
    for (const a of this.alertas) {
      if (a.tipo !== 'divergencia_inventario') continue;
      const id = a.idInventario ?? null;
      const alertas = grupos.get(id);
      if (alertas) alertas.push(a);
      else grupos.set(id, [a]);
    }

    const q = this.normalizar(this.pesquisa);
    return [...grupos.entries()].flatMap(([id, todas]) => {
      const abertas = todas.filter(a => a.estado === 'aberto').length;
      const encerrado = abertas === 0 && !todas.some(a => a.estanteBloqueada);
      if (this.filtroEstado === 'aberto' && encerrado || this.filtroEstado === 'resolvido' && !encerrado) return [];
      const alertas = todas.filter(a => this.corresponde(a, q));
      return alertas.length ? [{ id, alertas, abertas, medidas: todas.reduce((n, a) => n + a.contramedidas.length, 0), encerrado }] : [];
    }).sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
  }

  get quantidadeExibida(): number {
    return this.alertasGerais.length + this.gruposInventario.reduce((n, grupo) => n + grupo.alertas.length, 0);
  }

  carregar(): void {
    if (this.carregando) return;
    this.carregando = true;
    this.avisoAtualizacao = '';
    (this.sessao.operar() ? this.api.listar() : this.api.listarSalvos()).pipe(
      timeout({ first: 12_000 }),
      map(dados => ({ dados, aviso: '' })),
      catchError(erro => {
        const detalhe = mensagemErro(erro);
        return this.api.listarSalvos().pipe(
          timeout({ first: 8_000 }),
          map(dados => ({ dados, aviso: 'A atualização falhou. Mostrando os alertas já gravados. ' + detalhe })),
          catchError(falha => {
            if (this.dadosCarregados) return of({ dados: this.alertas, aviso:
              'A atualização falhou. Mostrando a última lista carregada, que pode estar desatualizada. ' + detalhe });
            throw new Error('Não foi possível carregar os alertas. ' + detalhe + ' A consulta de registros salvos também falhou: ' + mensagemErro(falha));
          }),
        );
      }),
      finalize(() => { this.carregando = false; this.cdr.markForCheck(); }),
    ).subscribe({
      next: ({ dados, aviso }) => {
        this.alertas = dados;
        this.dadosCarregados = true;
        this.avisoAtualizacao = aviso;
        if (this.selecionado && !this.editandoMedida) this.selecionado = dados.find(a => a.id === this.selecionado?.id) ?? null;
      },
      error: e => { this.avisoAtualizacao = mensagemErro(e); },
    });
  }

  filtrar(tipo: 'todos' | TipoAlerta): void {
    this.filtroTipo = tipo;
    this.filtroEstado = 'aberto';
    this.filtroGravidade = 'todas';
  }

  abrir(a: AlertaModel): void {
    this.selecionado = a;
    this.motivoDivergencia = '';
    this.editandoMedida = false;
    this.medida = this.medidaVazia();
    this.mensagem = '';
    this.erro = '';
  }

  fechar(): void {
    if (this.salvando) return;
    this.selecionado = null;
    this.editandoMedida = false;
    this.erro = '';
    this.mensagem = '';
  }

  @HostListener('document:keydown.escape')
  escape(): void {
    if (!this.selecionado || this.salvando) return;
    if (this.editandoMedida) this.editandoMedida = false;
    else this.fechar();
  }

  private medidaVazia(): ContramedidaPayload {
    return { descricao: '', responsavel: '', tipo: 'entrada' };
  }

  get sugestao(): string {
    if (!this.selecionado) return '';
    const a = this.selecionado;
    if (a.ajusteDisponivel) {
      const tipo = (a.diferenca ?? 0) > 0 ? 'Entrada' : 'Saída';
      return tipo + ' de ajuste após contagem física do inventário #' + a.idInventario + '.';
    }
    return a.tipo === 'estoque_minimo'
      ? 'Verificar o saldo físico e a demanda. Providenciar reposição de pelo menos ' +
        Math.max(0, (a.minimo ?? 0) - (a.saldo ?? 0)) + ' ' + (a.unidade ?? '') +
        ' na localização indicada; registrar a entrada após o recebimento.'
      : 'Conferir a documentação e o saldo físico, identificar a causa e registrar a correção autorizada.';
  }

  get podeEncerrarDivergencia(): boolean {
    return this.selecionado?.tipo === 'divergencia_inventario' &&
      this.selecionado.estado === 'aberto' &&
      !this.selecionado.estanteBloqueada &&
      this.selecionado.contramedidas.some(m => m.tipo === 'entrada' || m.tipo === 'saida');
  }

  encerrarDivergencia(): void {
    if (!this.selecionado || !this.podeEncerrarDivergencia || this.salvando || !this.motivoDivergencia.trim()) return;
    this.salvando = true;
    this.erro = '';
    this.api.encerrarDivergencia(this.selecionado.id, this.motivoDivergencia).subscribe({
      next: dados => {
        this.alertas = dados;
        this.selecionado = dados.find(a => a.id === this.selecionado?.id) ?? null;
        this.salvando = false;
        this.motivoDivergencia = '';
        this.mensagem = 'Divergência encerrada. O histórico do inventário foi preservado.';
        this.cdr.markForCheck();
      },
      error: e => { this.erro = mensagemErro(e); this.salvando = false;
        this.cdr.markForCheck(); }
    });
  }

  tipoMedida(tipo?: TipoContramedida | null): string {
    return tipo === 'entrada' ? 'Entrada' : tipo === 'saida' ? 'Saída' : 'Não registrado (legado)';
  }

  private validarMedida(a: AlertaModel): string {
    if (!this.medida.descricao.trim()) return 'Preencha a descrição da contramedida.';
    if (!this.medida.responsavel.trim()) return 'Informe quem é responsável pela contramedida.';
    if (!a.ajusteDisponivel) return '';
    const qtd = this.medida.quantidade ?? 0;
    if (!Number.isSafeInteger(qtd) || qtd < 1 || qtd > Math.min(a.quantidadePendente ?? 0, 2_147_483_647))
      return 'Informe uma quantidade inteira maior que zero e até o saldo pendente.';
    return '';
  }

  private chaveOperacao(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const hex = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }

  iniciarMedida(): void {
    const a = this.selecionado;
    if (!a || a.estado !== 'aberto' || (a.estanteBloqueada && !a.ajusteDisponivel)) return;
    this.medida = {
      descricao: this.sugestao,
      responsavel: a.responsavelSugerido ?? '',
      tipo: (a.diferenca ?? 0) < 0 ? 'saida' : 'entrada',
      ...(a.ajusteDisponivel ? { quantidade: Math.min(a.quantidadePendente ?? 0, 2_147_483_647) } : {}),
    };
    this.editandoMedida = true;
    this.erro = '';
    this.mensagem = '';
  }

  salvarMedida(evento?: Event): void {
    evento?.preventDefault();
    const alerta = this.selecionado;
    if (!alerta || this.salvando) return;
    this.mensagem = '';
    this.erro = this.validarMedida(alerta);
    if (this.erro) return;

    const aplica = !!alerta.ajusteDisponivel;
    if (aplica && !this.medida.chaveOperacao) {
      try { this.medida.chaveOperacao = this.chaveOperacao(); }
      catch { this.erro = 'Não foi possível preparar o ajuste neste navegador. Atualize a página e tente novamente.'; return; }
    }
    const enviada = { ...this.medida, descricao: this.medida.descricao.trim(), responsavel: this.medida.responsavel.trim() };
    this.salvando = true;
    this.api.registrarContramedida(alerta.id, enviada).pipe(
      timeout({ first: 20_000 }),
      throwIfEmpty(() => new Error('A API não confirmou a gravação. Atualize os alertas antes de repetir o ajuste.')),
      finalize(() => { this.salvando = false; this.cdr.markForCheck(); }),
    ).subscribe({
      next: dados => {
        if (!Array.isArray(dados)) {
          this.erro = 'A API não retornou uma confirmação válida. Confira se o backend foi atualizado e veja o Histórico antes de repetir o ajuste.';
          return;
        }
        this.alertas = dados;
        const atualizado = dados.find(a => a.id === alerta.id);
        if (!atualizado) {
          this.erro = 'Não encontrei confirmação para este alerta. Atualize a lista antes de repetir o ajuste.';
          return;
        }
        this.selecionado = atualizado;
        this.editandoMedida = false;
        if (!aplica) {
          this.mensagem = 'Contramedida registrada, sem alteração no estoque.';
          return;
        }
        const movimento = this.tipoMedida(enviada.tipo) + ' de ajuste registrada no Histórico (' +
          enviada.quantidade + ' ' + (atualizado.unidade || 'un.') + ').';
        const liberado = atualizado.estado === 'resolvido' && !atualizado.estanteBloqueada &&
          !dados.some(a => a.tipo === 'divergencia_inventario' && a.idInventario === atualizado.idInventario &&
            (a.estado === 'aberto' || a.estanteBloqueada));
        if (liberado && this.filtroEstado === 'aberto') this.filtroEstado = 'todos';
        this.mensagem = atualizado.estado !== 'resolvido' ? 'Ajuste parcial. ' + movimento + ' Ainda há diferença nesta posição.'
          : liberado ? movimento + ' Inventário encerrado. As estantes foram liberadas.'
          : movimento + ' Diferença concluída. Outras divergências ainda mantêm o inventário bloqueado.';
      },
      error: e => {
        this.erro = mensagemErro(e);
        if (e instanceof TimeoutError || e instanceof HttpErrorResponse && (e.status === 0 || e.status >= 500))
          this.erro += ' A gravação não foi confirmada. Confira o Histórico ou tente de novo sem alterar os dados.';
      },
    });
  }
}
