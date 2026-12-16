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
    const atualizarSetor = vi.fn(() => of({ idSetor: 1, nomeSetor: 'Logística' }));
    const criarCategoria = vi.fn(() => of({ idCategoria: 2, tipo: 'Limpeza' }));
    const atualizarFuncionario = vi.fn(() => of({ idFuncionario: 1, idSetor: 1, nomeFu: 'João', cargo: 'Analista', statusFu: 'I' }));
    TestBed.configureTestingModule({ imports: [Cadastros], providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: FuncionariosService, useValue: { listar: () => of([
        { idFuncionario: 1, idSetor: 1, nomeFu: 'João', cargo: 'Analista', statusFu: 'A' },
        { idFuncionario: 2, idSetor: 1, nomeFu: 'Maria', cargo: 'Auxiliar', statusFu: 'I' }
      ]), atualizarChave: atualizarFuncionario } },
      { provide: SetoresService, useValue: { listar: setores, atualizar: atualizarSetor } },
      { provide: CategoriasService, useValue: { listar: () => of([{ idCategoria: 1, tipo: 'Papelaria' }]), criar: criarCategoria } },
      { provide: UnidadesService, useValue: { listar: () => of([{ codigo: 'UN', descricao: 'Unidade' }]), criar, excluir } },
      { provide: DialogoService, useValue: { confirmar, sucesso: vi.fn(), erro: vi.fn(), estado: () => null } },
    ] });
    const fixture = TestBed.createComponent(Cadastros);
    fixture.detectChanges();
    return { tela: fixture.componentInstance, criar, excluir, confirmar, setores, atualizarSetor, criarCategoria, atualizarFuncionario };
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
  it('edita setor usando o ID original', () => {
    const { tela, atualizarSetor } = montar();
    tela.trocar('setores'); tela.abrir(tela.registros[0]); tela.nome = 'Logística'; tela.salvar();
    expect(atualizarSetor).toHaveBeenCalledWith(1, { nomeSetor: 'Logística' });
  });
  it('cria categoria com seu próprio formulário', () => {
    const { tela, criarCategoria } = montar();
    tela.trocar('categorias'); tela.abrir(); tela.nome = 'Limpeza'; tela.salvar();
    expect(criarCategoria).toHaveBeenCalledWith({ tipo: 'Limpeza' });
  });
  it('edita funcionário com chave composta e sem exigir nova senha', () => {
    const { tela, atualizarFuncionario } = montar();
    tela.abrir(tela.registros[0]); tela.status = 'I'; tela.salvar();
    expect(atualizarFuncionario).toHaveBeenCalledWith(1, 1, {
      idSetor: 1, nomeFu: 'João', cargo: 'Analista', statusFu: 'I', usuario: '', perfil: 'consulta'
    });
  });
  it('não exclui sem confirmação', async () => {
    const { tela, excluir, confirmar } = montar();
    tela.trocar('unidades'); confirmar.mockResolvedValueOnce(false);
    await tela.excluir(tela.registros[0]); expect(excluir).not.toHaveBeenCalled();
    await tela.excluir(tela.registros[0]); expect(excluir).toHaveBeenCalledWith('UN');
  });
});
