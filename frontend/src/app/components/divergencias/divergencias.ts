import { ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { mensagemErro } from '../../core/app-error';
import { AlertaModel, ContramedidaPayload, TipoAlerta, TipoContramedida } from '../../models/alerta.model';
import { AlertasService } from '../../services/alertas.service';

@Component({
  imports: [FormsModule, DatePipe, RouterLink],
  selector: 'app-divergencias',
  styleUrl: './divergencias.css',
  templateUrl: './divergencias.html',
})
export class Divergencias implements OnInit {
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

  get filtrados(): AlertaModel[] {
    const q = this.normalizar(this.pesquisa);
    return this.alertas.filter(a =>
      (this.filtroEstado === 'todos' || a.estado === this.filtroEstado) &&
      (this.filtroTipo === 'todos' || a.tipo === this.filtroTipo) &&
      (this.filtroGravidade === 'todas' || a.gravidade === this.filtroGravidade) &&
      (!q || this.normalizar([a.id, a.idItem, a.idLocalizacao, a.idEstante, a.idInventario, a.titulo, a.descricao, a.endereco, this.tipoNome(a.tipo)].join(' ')).includes(q)));
  }

  get alertasGerais(): AlertaModel[] {
    return this.filtrados.filter(a => a.tipo !== 'divergencia_inventario');
  }

  get gruposInventario(): { id: number | null; alertas: AlertaModel[]; abertas: number; medidas: number }[] {
    const grupos = new Map<number | null, { id: number | null; alertas: AlertaModel[]; abertas: number; medidas: number }>();
    for (const a of this.filtrados) {
      if (a.tipo !== 'divergencia_inventario') continue;
      const id = a.idInventario ?? null;
      let grupo = grupos.get(id);
      if (!grupo) {
        grupo = { id, alertas: [], abertas: 0, medidas: 0 };
        grupos.set(id, grupo);
      }
      grupo.alertas.push(a);
      grupo.abertas += Number(a.estado === 'aberto');
      grupo.medidas += a.contramedidas.length;
    }
    return [...grupos.values()].sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
  }

  carregar(): void {
    this.carregando = true;
    this.erro = '';
    this.api.listar().subscribe({
      next: dados => {
        this.alertas = dados;
        this.carregando = false;
        if (this.selecionado) this.selecionado = dados.find(a => a.id === this.selecionado?.id) ?? null;
        this.cdr.markForCheck();
      },
      error: e => { this.erro = mensagemErro(e); this.carregando = false;
        this.cdr.markForCheck(); }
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

  get medidaValida(): boolean {
    if (!this.medida.descricao.trim() || !this.medida.responsavel.trim()) return false;
    if (!this.selecionado?.ajusteDisponivel) return true;
    const qtd = this.medida.quantidade ?? 0;
    return Number.isSafeInteger(qtd) && qtd > 0 && qtd <= (this.selecionado.quantidadePendente ?? 0);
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
      ...(a.ajusteDisponivel ? { quantidade: Math.min(a.quantidadePendente ?? 0, 2_147_483_647), chaveOperacao: this.chaveOperacao() } : {}),
    };
    this.editandoMedida = true;
    this.erro = '';
    this.mensagem = '';
  }

  salvarMedida(): void {
    if (!this.selecionado || this.salvando || !this.medidaValida) return;
    const aplica = !!this.selecionado.ajusteDisponivel;
    this.salvando = true;
    this.erro = '';
    this.api.registrarContramedida(this.selecionado.id, this.medida).subscribe({
      next: dados => {
        this.alertas = dados;
        this.selecionado = dados.find(a => a.id === this.selecionado?.id) ?? null;
        this.salvando = false;
        this.editandoMedida = false;
        this.mensagem = !aplica ? 'Contramedida registrada, sem alteração no estoque.'
          : this.selecionado?.estado !== 'resolvido' ? 'Ajuste parcial registrado. Ainda há diferença nesta posição.'
          : this.selecionado.estanteBloqueada ? 'Diferença corrigida. O inventário ainda tem outras divergências.'
          : 'Diferença corrigida. O inventário foi concluído e as estantes foram liberadas.';
        this.cdr.markForCheck();
      },
      error: e => { this.erro = mensagemErro(e); this.salvando = false; 
        this.cdr.markForCheck();}
    });
  }
}
