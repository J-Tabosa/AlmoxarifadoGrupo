import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Cadastros } from './cadastros';
import { FuncionariosService } from '../../services/funcionarios.service';
import { SetoresService } from '../../services/setores.service';
import { CategoriasService } from '../../services/categorias.service';
import { UnidadesService } from '../../services/unidades.service';
import { DialogoService } from '../../core/dialogo.service';

describe('Cadastros administrativos', () => {
  function montar() {
    const criar = vi.fn(() => of({ codigo: 'M2', descricao: 'Metro quadrado' }));
    const excluir = vi.fn(() => of(undefined));
    const confirmar = vi.fn(async () => true);
    const setores = vi.fn(() => of([{ idSetor: 1, nomeSetor: 'Compras' }]));
    TestBed.configureTestingModule({ imports: [Cadastros], providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: FuncionariosService, useValue: { listar: () => of([
        { idFuncionario: 1, idSetor: 1, nomeFu: 'João', cargo: 'Analista', statusFu: 'A' },
        { idFuncionario: 2, idSetor: 1, nomeFu: 'Maria', cargo: 'Auxiliar', statusFu: 'I' }
      ]) } },
      { provide: SetoresService, useValue: { listar: setores } },
      { provide: CategoriasService, useValue: { listar: () => of([{ idCategoria: 1, tipo: 'Papelaria' }]) } },
      { provide: UnidadesService, useValue: { listar: () => of([{ codigo: 'UN', descricao: 'Unidade' }]), criar, excluir } },
      { provide: DialogoService, useValue: { confirmar, sucesso: vi.fn(), erro: vi.fn(), estado: () => null } },
    ] });
    const fixture = TestBed.createComponent(Cadastros);
    fixture.detectChanges();
    return { tela: fixture.componentInstance, criar, excluir, confirmar, setores };
  }
  it('combina busca sem acentos e situação', () => {
    const { tela } = montar();
    tela.busca = 'joao'; tela.situacao = 'A';
    expect(tela.filtrados.map(r => r.id)).toEqual([1]);
    tela.situacao = 'I'; expect(tela.filtrados).toEqual([]);
  });
  it('troca de cadastro, valida a sigla e grava uma unidade sem item', () => {
    const { tela, criar } = montar();
    tela.trocar('unidades'); tela.abrir(); tela.nome = 'Metro quadrado'; tela.codigo = 'm2';
    expect(tela.valido).toBe(true); tela.salvar();
    expect(criar).toHaveBeenCalledWith({ codigo: 'M2', descricao: 'Metro quadrado' });
    expect(tela.modal).toBe(false);
  });
  it('não exclui sem confirmação', async () => {
    const { tela, excluir, confirmar } = montar();
    tela.trocar('unidades'); confirmar.mockResolvedValueOnce(false);
    await tela.excluir(tela.registros[0]); expect(excluir).not.toHaveBeenCalled();
    await tela.excluir(tela.registros[0]); expect(excluir).toHaveBeenCalledWith('UN');
  });
});
