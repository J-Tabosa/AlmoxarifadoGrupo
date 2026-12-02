import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MODO_API } from '../core/modo-api';
import { BancoLocalService } from '../core/banco-local.service';
import { ItensService } from './itens.service';
import { CategoriasService } from './categorias.service';
describe('Integração HTTP de cadastros', () => {
  let http: HttpTestingController;
  let itens: ItensService;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: MODO_API, useValue: true },
      { provide: BancoLocalService, useValue: { ler: () => { throw new Error('Leitura local indevida'); }, alterar: () => { throw new Error('Gravação local indevida'); } } }
    ] });
    http = TestBed.inject(HttpTestingController);
    itens = TestBed.inject(ItensService);
  });
  afterEach(() => http.verify());
  const payload = { idCategoria: 7, descricaoItem: 'Teste', unidade: 'UN', statusIt: 'A', estoques: [] };
  it('envia POST e utiliza o ID do servidor', () => {
    let id = 0;
    itens.criar(payload).subscribe(i => id = i.idItem);
    const req = http.expectOne('/api/Item');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ...payload, idItem: 0 });
    req.flush({ idItem: 123 }, { status: 201, statusText: 'Created' });
    expect(id).toBe(123);
  });
  it('propaga falhas sem salvar no navegador', () => {
    let erro = 0;
    itens.criar(payload).subscribe({ error: e => erro = e.status });
    http.expectOne('/api/Item').flush('Erro', { status: 500, statusText: 'Server error' });
    expect(erro).toBe(500);
  });
  it('normaliza o estoque retornado pelo controller e suas localizações', () => {
    itens.listar().subscribe(lista => {
      expect(lista[0].saldoTotal).toBe(50);
      expect(lista[0].estoques?.[0].localizacao?.posicao).toBe('001');
      expect(lista[0].categoria?.tipo).toBe('Expediente');
    });
    http.expectOne('/api/Item').flush([{ ...payload, idItem: 123, categoria: 'Expediente',
      estoque: [{ idItem: 123, idLocalizacao: 8, saldo: 50, eMinimo: 5, eMaximo: 100,
        localizacao: { idLocalizacao: 8, sala: '01', andar: '01', posicao: '001', statusL: 'A' } }] }]);
    http.expectNone('/api/Localizacao');
  });
  it('lista um item ativo recém cadastrado, mesmo sem estoque ou localização', () => {
    itens.listar().subscribe(lista => {
      expect(lista.length).toBe(1);
      expect(lista[0].idItem).toBe(123);
      expect(lista[0].statusIt).toBe('A');
      expect(lista[0].saldoTotal).toBe(0);
      expect(lista[0].estoques).toEqual([]);
    });
    http.expectOne('/api/Item').flush([{ ...payload, idItem: 123, statusIt: 'A ', categoria: 'Expediente', estoque: [] }]);
    http.expectNone('/api/Localizacao');
  });
  it('utiliza categorias existentes no MySQL', () => {
    TestBed.inject(CategoriasService).listar().subscribe(cs => expect(cs).toEqual([{ idCategoria: 7, tipo: 'Expediente' }]));
    http.expectOne('/api/Categorium').flush([{ idcategoria: 7, tipo: 'Expediente' }]);
  });
});
