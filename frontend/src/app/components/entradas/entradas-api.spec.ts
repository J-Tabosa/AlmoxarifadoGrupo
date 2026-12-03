import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Entradas } from './entradas';
import { MODO_API } from '../../core/modo-api';
import { PlantaService } from '../../services/planta';

describe('Entrada pelo painel no modo MySQL', () => {
  let http: HttpTestingController;
  let component: Entradas;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Entradas], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: MODO_API, useValue: true },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ grupo: 'central', estante: '1', prateleira: '2' }) } } }
    ] }).compileComponents();
    const planta = TestBed.inject(PlantaService);
    planta.prontoBanco = true;
    planta.revisaoBanco = 1;
    http = TestBed.inject(HttpTestingController);
    component = TestBed.createComponent(Entradas).componentInstance;
    component.ngOnInit();
  });
  afterEach(() => http.verify());

  function carregarDados() {
    http.expectOne('/api/Item').flush([{ idItem: 9, idCategoria: 1, descricaoItem: 'Material novo', unidade: 'UN', statusIt: 'A', categoria: 'Expediente', estoque: [] }]);
    http.expectOne('/api/Fornecedor').flush([{ idFornecedor: 2, nomeFo: 'Fornecedor', statusFo: 'A' }]);
    http.expectOne('/api/Localizacao').flush([{
      idLocalizacao: 320, sala: '1', andar: '2', posicao: '1', statusL: 'A',
      grupoNumero: 1, idEstante: 1, andarNumero: 2, posicaoNumero: 1
    }]);
    http.expectOne('/api/Funcionario').flush([{ idFuncionario: 3, idSetor: 1, nomeFu: 'Responsável', cargo: 'Almoxarife', statusFu: 'A' }]);
    http.expectOne('/api/Movimentacoes/entradas').flush([]);
  }

  it('pré-seleciona estante e prateleira e lista item recém cadastrado sem estoque', () => {
    carregarDados();
    expect(component.idEstante).toBe(1);
    expect(component.prateleira).toBe(2);
    expect(component.posicao).toBeNull();
    expect(component.mapaAberto).toBe(false);
    expect(component.itensFiltradosModal().map(i => i.idItem)).toEqual([9]);
    expect(component.carregandoItens).toBe(false);
  });

  it('usa o ID já gerado pela planta e mantém o formulário se a API rejeitar', () => {
    carregarDados();
    component.trocarItem(9);
    component.idFuncionario = 3; component.idFornecedor = 2;
    component.quantidade = 5; component.lote = 'L1';
    component.escolherPosicao(1);
    component.eMinimo = 1; component.eMaximo = 10;
    expect(component.podeSalvar).toBe(true);
    component.salvar();
    http.expectNone('/api/Planta/posicao');
    const entrada = http.expectOne('/api/Movimentacoes/entradas');
    expect(entrada.request.method).toBe('POST');
    expect(entrada.request.body.idLocalizacao).toBe(320);
    expect(entrada.request.body.idItem).toBe(9);
    expect(entrada.request.body.quantidade).toBe(5);
    entrada.flush('Entrada rejeitada', { status: 409, statusText: 'Conflict' });
    expect(component.salvando).toBe(false);
    expect(component.idItem).toBe(9);
    expect(component.erro).toContain('Entrada rejeitada');
  });
  it('não grava entrada em posição que não existe no banco', () => {
    carregarDados();
    component.trocarItem(9);
    component.idFuncionario = 3; component.idFornecedor = 2;
    component.quantidade = 5; component.lote = 'L1';
    component.escolherPosicao(2);
    expect(component.enderecoValidoBanco).toBe(false);
    component.salvar();
    http.expectNone('/api/Planta/posicao');
    http.expectNone('/api/Movimentacoes/entradas');
  });

});
