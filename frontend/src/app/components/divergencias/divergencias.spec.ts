import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { AlertaModel } from '../../models/alerta.model';
import { AlertasService } from '../../services/alertas.service';
import { Divergencias } from './divergencias';

const falta: AlertaModel = {
  id: 1, chave: 'inventario:9:1', idInventario: 9, tipo: 'divergencia_inventario',
  gravidade: 'critico', estado: 'aberto', detectadoEm: '2026-12-03T10:00:00',
  titulo: 'Falta identificada', descricao: 'Caneta', endereco: 'Grupo 1',
  quantidadeContada: 2, saldoSistema: 5, diferenca: -3, ajusteDisponivel: true, estanteBloqueada: true,
  quantidadePendente: 3, responsavelSugerido: 'Ana', contramedidas: [],
};
const sobra: AlertaModel = {
  ...falta, id: 2, chave: 'inventario:9:2', titulo: 'Sobra identificada',
  quantidadeContada: 8, diferenca: 3, quantidadePendente: 2,
  contramedidas: [{ id: 7, idAlerta: 2, descricao: 'Primeira correção', responsavel: 'Ana',
    dataRegistro: '2026-12-03T10:05:00', quantidade: 1, tipo: 'entrada' }],
};

describe('Divergências do inventário', () => {
  let component: Divergencias;
  let fixture: ComponentFixture<Divergencias>;
  let listar: ReturnType<typeof vi.fn>;
  let listarSalvos: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    registrar = vi.fn(() => of([falta, sobra]));
    listar = vi.fn(() => of([falta, sobra, { ...falta, id: 3, idInventario: 5 }]));
    listarSalvos = vi.fn(() => of([sobra]));
    await TestBed.configureTestingModule({
      imports: [Divergencias],
      providers: [provideRouter([]), { provide: AlertasService, useValue: {
        listar, listarSalvos, registrarContramedida: registrar,
      }}],
    }).compileComponents();

    fixture = TestBed.createComponent(Divergencias);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  const dialogo = () => fixture.nativeElement.querySelector('[role=dialog]') as HTMLElement;
  const clicarAplicar = () => {
    const botao = [...dialogo().querySelectorAll('button')].find(b => b.textContent?.includes('Registrar e aplicar ajuste'))!;
    expect(botao).toBeTruthy();
    botao.click();
    fixture.detectChanges();
  };

  it('agrupa ocorrências e lista as contramedidas em menus recolhidos por inventário', () => {
    const grupos = [...fixture.nativeElement.querySelectorAll('details.inventario-alertas')] as HTMLDetailsElement[];
    expect(grupos.length).toBe(2);
    expect(grupos[0].open).toBe(false);
    expect(grupos[0].querySelector('summary')?.textContent).toContain('Inventário #9');
    expect(grupos[0].querySelector('summary')?.textContent).toContain('2 pendente(s) · 1 contramedida(s)');
    const medida = grupos[0].querySelector('.contramedidas-lista');
    expect(medida?.textContent).toContain('Contramedida #7 · Entrada');
    expect(medida?.textContent).toContain('Alerta #2 · Ana');
    expect(medida?.textContent).not.toContain('Prazo');
  });

  it('preenche a saída para falta e a entrada para sobra, com o saldo ainda pendente', () => {
    component.abrir(falta);
    component.iniciarMedida();
    expect(component.medida).toMatchObject({ descricao: expect.stringContaining('Saída'), tipo: 'saida', quantidade: 3, responsavel: 'Ana' });
    expect(component.podeEncerrarDivergencia).toBe(false);
    component.abrir(sobra);
    component.iniciarMedida();
    expect(component.medida).toMatchObject({ descricao: expect.stringContaining('Entrada'), tipo: 'entrada', quantidade: 2, responsavel: 'Ana' });
    expect(component.podeEncerrarDivergencia).toBe(false);
  });

  it('rejeita quantidade acima do restante e envia ajuste parcial com chave de operação', () => {
    component.abrir(sobra);
    component.iniciarMedida();
    component.medida.quantidade = 3;
    component.salvarMedida();
    expect(registrar).not.toHaveBeenCalled();
    component.medida.quantidade = 1;
    component.salvarMedida();
    const chave = component.medida.chaveOperacao;
    expect(registrar).toHaveBeenCalledWith(2, { ...component.medida, tipo: 'entrada', quantidade: 1, chaveOperacao: chave });
    expect(chave).toMatch(/^[0-9a-f-]{36}$/);
    expect(component.mensagem).toContain('Ajuste parcial');
  });

  it('envia pelo clique real, mostra processamento e elimina o silêncio se a quantidade estiver inválida', async () => {
    const request = new Subject<AlertaModel[]>();
    registrar.mockReturnValueOnce(request);
    component.abrir(falta);
    component.iniciarMedida();
    component.medida.quantidade = 0;
    fixture.detectChanges();
    await fixture.whenStable();
    clicarAplicar();
    expect(registrar).not.toHaveBeenCalled();
    expect(dialogo().querySelector('[role=alert]')?.textContent).toContain('quantidade inteira');
    component.medida.quantidade = 3;
    fixture.detectChanges();
    clicarAplicar();
    expect(registrar).toHaveBeenCalledTimes(1);
    expect(dialogo().querySelector('[role=status]')?.textContent).toContain('Registrando');
    request.next([{ ...falta, estado: 'resolvido', estanteBloqueada: true, ajusteDisponivel: false }, sobra]);
    request.complete();
    fixture.detectChanges();
    expect(dialogo().querySelector('[role=status]')?.textContent).toContain('Outras divergências');
    expect(component.gruposInventario[0].alertas).toHaveLength(2);
    expect(component.gruposInventario[0].encerrado).toBe(false);
  });

  it('preserva a chave quando perde a resposta e mostra encerramento e liberação após a última', async () => {
    const anterior = { ...sobra, estado: 'resolvido' as const, ajusteDisponivel: false, estanteBloqueada: true };
    component.alertas = [falta, anterior];
    const encerrado = { ...falta, estado: 'resolvido' as const, ajusteDisponivel: false, estanteBloqueada: false };
    registrar.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
      .mockReturnValueOnce(of([encerrado, { ...anterior, estanteBloqueada: false }]));
    component.abrir(falta);
    component.iniciarMedida();
    fixture.detectChanges();
    await fixture.whenStable();
    clicarAplicar();
    expect(dialogo().querySelector('[role=alert]')?.textContent).toContain('não foi confirmada');
    clicarAplicar();
    expect(registrar).toHaveBeenCalledTimes(2);
    expect(registrar.mock.calls[0][1].chaveOperacao).toBe(registrar.mock.calls[1][1].chaveOperacao);
    expect(dialogo().querySelector('[role=status]')?.textContent).toContain('estantes foram liberadas');
    expect(component.gruposInventario[0].encerrado).toBe(true);
    expect(component.filtroEstado).toBe('todos');
  });

  it('mostra alertas e contramedidas salvos quando a sincronização falha', () => {
    listar.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    component.carregar();
    fixture.detectChanges();
    expect(listarSalvos).toHaveBeenCalledTimes(1);
    expect(component.alertas).toEqual([sobra]);
    expect(fixture.nativeElement.textContent).toContain('Mostrando os alertas já gravados');
    expect(fixture.nativeElement.textContent).toContain('Primeira correção');
  });

  it('preserva a última lista se as duas consultas falharem', () => {
    const erro = throwError(() => new HttpErrorResponse({ status: 500 }));
    listar.mockReturnValueOnce(erro);
    listarSalvos.mockReturnValueOnce(erro);
    component.carregar();
    expect(component.alertas).toHaveLength(3);
    expect(component.avisoAtualizacao).toContain('última lista carregada');
    expect(component.carregando).toBe(false);
  });

  it('não mostra zero como se a consulta inicial tivesse dado certo', () => {
    const erro = throwError(() => new HttpErrorResponse({ status: 500 }));
    listar.mockReturnValueOnce(erro);
    listarSalvos.mockReturnValueOnce(erro);
    const inicial = TestBed.createComponent(Divergencias);
    inicial.detectChanges();
    expect(inicial.nativeElement.textContent).toContain('Total indisponível');
    expect(inicial.nativeElement.querySelector('.alert-metric strong').textContent.trim()).toBe('—');
    expect(inicial.nativeElement.textContent).not.toContain('0 alerta(s) encontrado(s)');
  });
});
