import { Sessao } from '../../core/sessao';
import { MODO_API } from '../../core/modo-api';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { EntradaModel } from '../../models/entrada.model';
import { EntradasService } from '../../services/entradas.service';
import { Router } from '@angular/router';
import { mensagemErro } from '../../core/app-error';
import { DialogoService } from '../../core/dialogo.service';
import { RequisicaoModel } from '../../models/requisicao.model';
import { RequisicoesService } from '../../services/requisicoes.service';

type Tipo = 'Entrada' | 'Saída';
type Campo = 'todos' | 'registro' | 'item' | 'responsavel' | 'origem' | 'local';
type EntradaHistorico = Pick<EntradaModel, 'idEntrada' | 'idItem' | 'quantidade' | 'dataHoraE'> &
  Partial<Pick<EntradaModel, 'idLocalizacao' | 'descricaoItem' | 'unidade' | 'nomeFornecedor' | 'endereco'>> &
  { idFuncionario?: number; idFornecedor?: number | null; tipoE?: string; nomeFuncionario?: string };
interface AjusteInventario {
  idContramedida: number;
  idInventario: number;
  idItem: number;
  descricaoItem: string;
  idLocalizacao: number;
  endereco: string;
  tipo: 'entrada' | 'saida';
  quantidade: number;
  unidade?: string;
  dataRegistro: string;
  responsavel: string;
  descricao: string;
}
interface LinhaHistorico {
  chave: string;
  id: number;
  tipo: Tipo;
  subtipo?: string;
  data: string;
  responsavel: string;
  idResponsavel?: number;
  origem: string;
  idOrigem?: number | null;
  itens: { id: number; nome: string; quantidade: number; unidade?: string; local?: string; idLocal?: number }[];
  requisicao?: RequisicaoModel;
}
const normalizar = (v: unknown) => String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
const porData = (data: string) => Date.parse(data) || 0;
const pessoa = (nome: string | undefined, id: number | undefined) =>
  nome || (id ? 'Funcionário #' + id : 'Não registrado');

@Component({
  selector: 'app-historico',
  standalone: true,
  imports: [FormsModule, DatePipe],
  styleUrl: './historico.css',
  templateUrl: './historico.html',
})
export class Historico implements OnInit {
  readonly sessao = inject(Sessao);
  readonly modoApi = inject(MODO_API);
  private readonly remoto = this.modoApi ? inject(ApiService) : null;
  private readonly entradasDemo = this.modoApi ? null : inject(EntradasService);
  linhas: LinhaHistorico[] = [];
  tipo: 'todas' | Tipo = 'todas';
  campo: Campo = 'todos';
  pesquisa = '';
  carregando = false;
  falhas: string[] = [];

  constructor(
    private readonly requisicoesService: RequisicoesService,
    private readonly dialogo: DialogoService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void { this.carregar(); }

  get linhasFiltradas(): LinhaHistorico[] {
    const termo = normalizar(this.pesquisa).trim();
    return this.linhas.filter(linha => {
      if (this.tipo !== 'todas' && linha.tipo !== this.tipo) return false;
      if (!termo) return true;
      const campos: Record<Exclude<Campo, 'todos'>, unknown[]> = {
        registro: [linha.id],
        item: linha.itens.flatMap(i => [i.id, i.nome]),
        responsavel: [linha.responsavel, linha.idResponsavel],
        origem: [linha.origem, linha.idOrigem],
        local: linha.itens.flatMap(i => [i.local, i.idLocal]),
      };
      const valores = this.campo === 'todos' ? [linha.tipo, linha.subtipo, ...Object.values(campos).flat()] : campos[this.campo];
      return valores.some(v => normalizar(v).includes(termo));
    });
  }

  limpar(): void { this.pesquisa = ''; this.tipo = 'todas'; this.campo = 'todos'; }

  carregar(): void {
    if (this.carregando) return;
    this.carregando = true;
    this.falhas = [];
    const entradas$: Observable<EntradaHistorico[]> = this.remoto
      ? this.remoto.get<EntradaHistorico[]>('Movimentacoes/entradas')
      : this.entradasDemo!.listar();
    const ajustes$ = this.remoto
      ? this.remoto.get<AjusteInventario[]>('Alertas/movimentos-inventario')
      : of([] as AjusteInventario[]);
    forkJoin({
      ajustes: ajustes$.pipe(catchError(erro => {
        this.falhas.push('Ajustes de inventário: ' + mensagemErro(erro));
        return of([] as AjusteInventario[]);
      })),
      entradas: entradas$.pipe(catchError(erro => {
        this.falhas.push('Entradas: ' + mensagemErro(erro));
        return of([] as EntradaHistorico[]);
      })),
      saidas: this.requisicoesService.listar().pipe(catchError(erro => {
        this.falhas.push('Saídas: ' + mensagemErro(erro));
        return of([] as RequisicaoModel[]);
      })),
    }).subscribe(({ entradas, saidas, ajustes }) => {
      this.linhas = [
        ...ajustes.map((a): LinhaHistorico => ({
          chave: 'ajuste:' + a.idContramedida, id: a.idContramedida,
          tipo: a.tipo === 'entrada' ? 'Entrada' : 'Saída', subtipo: 'Ajuste de inventário',
          data: a.dataRegistro, responsavel: a.responsavel, origem: 'Inventário #' + a.idInventario,
          idOrigem: a.idInventario,
          itens: [{ id: a.idItem, nome: a.descricaoItem, unidade: a.unidade,
            quantidade: a.quantidade, local: a.endereco, idLocal: a.idLocalizacao }],
        })),
        ...entradas.map((e): LinhaHistorico => ({
          chave: 'entrada:' + e.idEntrada + ':' + e.idItem, id: e.idEntrada, tipo: 'Entrada',
          subtipo: e.tipoE, data: e.dataHoraE,
          responsavel: pessoa(e.nomeFuncionario, e.idFuncionario), idResponsavel: e.idFuncionario,
          origem: e.nomeFornecedor || (e.idFornecedor ? 'Fornecedor #' + e.idFornecedor : 'Não registrado'),
          idOrigem: e.idFornecedor,
          itens: [{ id: e.idItem, nome: e.descricaoItem || 'Item #' + e.idItem, unidade: e.unidade,
            quantidade: e.quantidade, local: e.endereco, idLocal: e.idLocalizacao }],
        })),
        ...saidas.map((s): LinhaHistorico => ({
          chave: 'saida:' + s.idRequisicao + ':' + s.idFuncionario, id: s.idRequisicao, tipo: 'Saída',
          subtipo: s.tipoS, data: s.dataHoraS, responsavel: pessoa(s.almoxarife?.nomeFu, s.idAlmoxarife),
          idResponsavel: s.idAlmoxarife, origem: pessoa(s.funcionario?.nomeFu, s.idFuncionario),
          idOrigem: s.idFuncionario, requisicao: s,
          itens: s.itens.map(i => ({ id: i.idItem, nome: i.descricaoItem || 'Item #' + i.idItem,
            unidade: i.unidade, quantidade: i.quantidadeS, local: i.endereco, idLocal: i.idLocalizacao })),
        })),
      ].sort((a, b) => porData(b.data) - porData(a.data) || b.id - a.id || a.chave.localeCompare(b.chave));
      this.carregando = false;
      this.cdr.markForCheck();
    });
  }

  editar(requisicao: RequisicaoModel): void {
    this.router.navigate(['/saidas'], { queryParams: { editar: requisicao.idRequisicao } });
  }

  async excluir(requisicao: RequisicaoModel): Promise<void> {
    const confirmado = await this.dialogo.confirmar(
      `Deseja realmente excluir a requisição #${requisicao.idRequisicao}? ${requisicao.baixaAplicada ? 'O saldo será devolvido às localizações originais.' : 'Este registro antigo não realizou baixa; não haverá devolução de saldo.'}`,
      'Excluir requisição',
    );
    if (!confirmado) return;
    this.requisicoesService.excluir(requisicao.idRequisicao, requisicao.idFuncionario).subscribe({
      next: () => { this.dialogo.sucesso('Requisição excluída.', 'Requisição excluída'); this.carregar();
      this.cdr.markForCheck(); },
      error: erro => { this.dialogo.erro(mensagemErro(erro), 'Erro ao excluir requisição');
      this.cdr.markForCheck();},
    });
  }
}
