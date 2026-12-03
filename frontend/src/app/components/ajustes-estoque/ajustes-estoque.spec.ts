import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { MODO_API } from '../../core/modo-api';
import { AjustesEstoque } from './ajustes-estoque';

describe('Movimentos de ajuste por tipo', () => {
  let fixture: ComponentFixture<AjustesEstoque>;
  let get: ReturnType<typeof vi.fn>;
  const dados = [
    { idContramedida: 4, idInventario: 3, idItem: 5, descricaoItem: 'Lápis',
      idLocalizacao: 10, endereco: 'Estante A / P1', tipo: 'entrada', quantidade: 2,
      unidade: 'un', dataRegistro: '2026-12-03T10:00:00', responsavel: 'Maria' },
    { idContramedida: 5, idInventario: 3, idItem: 6, descricaoItem: 'Caneta',
      idLocalizacao: 11, endereco: 'Estante B / P1', tipo: 'saida', quantidade: 5,
      unidade: 'un', dataRegistro: '2026-12-03T11:00:00', responsavel: 'Ana' },
  ];

  beforeEach(async () => {
    get = vi.fn(() => of(dados));
    await TestBed.configureTestingModule({ imports: [AjustesEstoque], providers: [
      provideRouter([]), { provide: MODO_API, useValue: true }, { provide: ApiService, useValue: { get } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(AjustesEstoque);
  });

  for (const [tipo, nome, local, quantidade, pessoa, outro] of [
    ['entrada', 'Lápis', 'Estante A / P1', '2 un', 'Maria', 'Caneta'],
    ['saida', 'Caneta', 'Estante B / P1', '5 un', 'Ana', 'Lápis'],
  ] as const) {
    it('exibe apenas ajustes do sentido ' + tipo, async () => {
      fixture.componentRef.setInput('tipo', tipo);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(get).toHaveBeenCalledWith('Alertas/movimentos-inventario');
      const linhas = fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>;
      expect(linhas).toHaveLength(1);
      for (const texto of [nome, local, quantidade, pessoa, 'Inventário #3', '03/12/2026']) {
        expect(linhas[0].textContent).toContain(texto);
      }
      expect(linhas[0].textContent).not.toContain(outro);
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/historico');
    });
  }

  it('avisa da falha e não mostra estado vazio incorreto', async () => {
    get.mockReturnValueOnce(throwError(() => new Error('Indisponível')));
    fixture.componentRef.setInput('tipo', 'saida');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Indisponível');
    expect(fixture.nativeElement.textContent).not.toContain('Nenhuma movimentação');
  });
});
