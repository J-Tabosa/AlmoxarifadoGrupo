import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { DialogoService } from '../../core/dialogo.service';
import { MODO_API } from '../../core/modo-api';
import { RequisicoesService } from '../../services/requisicoes.service';
import { Historico } from './historico';
import { Sessao } from '../../core/sessao';

const entradas = [{
  idEntrada: 7, idItem: 42, descricaoItem: 'Chave de pressão', quantidade: 3,
  idFuncionario: 8, nomeFornecedor: 'Distribuidora', endereco: 'Grupo 1',
  dataHoraE: '2026-12-03T08:00:00',
}];
const saidas = [{
  idRequisicao: 7, idAlmoxarife: 8, idFuncionario: 9, dataHoraS: '2026-12-03T10:00:00',
  baixaAplicada: true, tipoS: 'Consumo', justificativa: '', funcionario: { nomeFu: 'Ana' },
  itens: [{ idItem: 43, descricaoItem: 'Arruela', quantidadeS: 1 }],
}];

describe('Histórico de movimentações', () => {
  let fixture: ComponentFixture<Historico>;
  let api: { get: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    api = { get: vi.fn((rota: string) => of(rota === 'Movimentacoes/entradas' ? entradas : [])) };
    await TestBed.configureTestingModule({
      imports: [Historico],
      providers: [
        provideRouter([]),
        { provide: MODO_API, useValue: true },
        { provide: Sessao, useValue: { administrar: () => true } },
        { provide: ApiService, useValue: api },
        { provide: RequisicoesService, useValue: { listar: () => of(saidas) } },
        { provide: DialogoService, useValue: {} },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Historico);
  });

  const linhas = () => Array.from(fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>);
  const mudar = async (id: string, value: string, evento: string) => {
    const el = fixture.nativeElement.querySelector(id) as HTMLInputElement | HTMLSelectElement;
    el.value = value;
    el.dispatchEvent(new Event(evento));
    fixture.detectChanges();
    await fixture.whenStable();
  };

  it('exibe os dois tipos em ordem de data, mesmo quando os IDs coincidem', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.get).toHaveBeenCalledWith('Movimentacoes/entradas');
    expect(linhas()).toHaveLength(2);
    expect(linhas()[0].textContent).toContain('Saída');
    expect(linhas()[1].textContent).toContain('Entrada');
    expect(linhas()[0].querySelectorAll('button')).toHaveLength(2);
    expect(linhas()[1].querySelectorAll('button')).toHaveLength(0);
  });

  it('combina os selects e a busca sem acentos, e limpa todos os filtros', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    await mudar('#tipoHistorico', 'Entrada', 'change');
    await mudar('#campoHistorico', 'item', 'change');
    await mudar('#pesquisaHistorico', 'pressao', 'input');
    expect(linhas()).toHaveLength(1);
    expect(linhas()[0].textContent).toContain('Chave de pressão');
    await mudar('#campoHistorico', 'responsavel', 'change');
    expect(linhas()[0].textContent).toContain('Nenhuma movimentação corresponde');
    const limpar = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(b => b.textContent?.trim() === 'Limpar')!;
    limpar.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(linhas()).toHaveLength(2);
  });

  it('mostra ajuste de inventário como movimentação somente para consulta', async () => {
    api.get.mockImplementation((rota: string) => of(rota === 'Movimentacoes/entradas' ? entradas : [{
      idContramedida: 7, idInventario: 3, idItem: 42, descricaoItem: 'Chave de pressão',
      idLocalizacao: 1, endereco: 'Grupo 1', tipo: 'saida', quantidade: 1,
      dataRegistro: '2026-12-03T12:00:00', responsavel: 'Auditoria',
    }]));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(linhas()).toHaveLength(3);
    expect(linhas()[0].textContent).toContain('Ajuste de inventário');
    expect(linhas()[0].textContent).toContain('Inventário #3');
    expect(linhas()[0].querySelectorAll('button')).toHaveLength(0);
  });

  it('avisa quando as entradas falham sem esconder as saídas carregadas', async () => {
    api.get.mockImplementation((rota: string) => rota === 'Movimentacoes/entradas'
      ? throwError(() => new Error('Indisponível')) : of([]));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('histórico pode estar incompleto');
    expect(linhas()).toHaveLength(1);
    expect(linhas()[0].textContent).toContain('Saída');
  });
});
