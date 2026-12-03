import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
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
  let registrar: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    registrar = vi.fn(() => of([falta, sobra]));
    await TestBed.configureTestingModule({
      imports: [Divergencias],
      providers: [provideRouter([]), { provide: AlertasService, useValue: {
        listar: () => of([falta, sobra, { ...falta, id: 3, idInventario: 5 }]), registrarContramedida: registrar,
      }}],
    }).compileComponents();

    fixture = TestBed.createComponent(Divergencias);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('agrupa ocorrências e lista as contramedidas em menus recolhidos por inventário', () => {
    const grupos = [...fixture.nativeElement.querySelectorAll('details')] as HTMLDetailsElement[];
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
    const chave = component.medida.chaveOperacao;
    component.medida.quantidade = 1;
    component.salvarMedida();
    expect(registrar).toHaveBeenCalledWith(2, { ...component.medida, tipo: 'entrada', quantidade: 1, chaveOperacao: chave });
    expect(chave).toMatch(/^[0-9a-f-]{36}$/);
    expect(component.mensagem).toContain('Ajuste parcial');
  });
});
