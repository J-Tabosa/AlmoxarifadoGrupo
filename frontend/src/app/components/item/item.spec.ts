import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DialogoService } from '../../core/dialogo.service';
import { CategoriasService } from '../../services/categorias.service';
import { ItensService } from '../../services/itens.service';
import { Item } from './item';

describe('Cadastro de item (F2) – limites totais', () => {
  const catalogo = { idItem: 1, idCategoria: 2, descricaoItem: 'Papel', unidade: 'UN',
    statusIt: 'A', iMinimo: 10, iMaximo: 20 };

  function montar() {
    const gravar = vi.fn(() => of(catalogo));
    const erro = vi.fn();
    TestBed.configureTestingModule({ imports: [Item], providers: [
      { provide: ItensService, useValue: {
        listar: () => of([catalogo]), listarLocalizacoes: () => of([]), atualizar: gravar, criar: gravar,
      } },
      { provide: CategoriasService, useValue: { listar: () => of([{ idCategoria: 2, tipo: 'Papéis' }]) } },
      { provide: DialogoService, useValue: { erro, sucesso: vi.fn() } },
    ] });
    const fixture = TestBed.createComponent(Item);
    fixture.detectChanges();
    return { fixture, gravar, erro };
  }

  it('edita os limites totais e aceita máximo zero como não definido', async () => {
    const { fixture, gravar } = montar();
    (fixture.nativeElement.querySelector('button.edit') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement.querySelector('#iMinimo') as HTMLInputElement).value).toBe('10');
    expect((fixture.nativeElement.querySelector('#iMaximo') as HTMLInputElement).value).toBe('20');
    fixture.componentInstance.iMaximo = 0;
    fixture.componentInstance.salvar();
    expect(gravar).toHaveBeenCalledWith(1, expect.objectContaining({ iMinimo: 10, iMaximo: 0 }));
  });

  it('recusa máximo menor que mínimo antes de gravar', () => {
    const { fixture, gravar, erro } = montar();
    fixture.componentInstance.abrirModalEdicao({ ...catalogo, iMinimo: 20, iMaximo: 10 });
    fixture.componentInstance.salvar();
    expect(gravar).not.toHaveBeenCalled();
    expect(erro).toHaveBeenCalledWith(expect.any(String), 'Limites totais inválidos');
  });
});
