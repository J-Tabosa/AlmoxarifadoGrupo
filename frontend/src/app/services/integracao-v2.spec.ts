import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MODO_API } from '../core/modo-api';
import { BancoLocalService } from '../core/banco-local.service';
import { FornecedoresService } from './fornecedores.service';
import { FuncionariosService } from './funcionarios.service';
import { SetoresService } from './setores.service';
import { RequisicoesService } from './requisicoes.service';
import { AlertasService } from './alertas.service';

describe('Integração com o banco v2', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: MODO_API, useValue: true },
      { provide: BancoLocalService, useFactory: () => { throw new Error('Modo API não pode gravar ou ler dados locais.'); } }
    ] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('grava fornecedor e endereço no mesmo POST', () => {
    const payload = { nomeFo: 'Fornecedor teste', cnpj: '12345678000199', contato: '79999999999', statusFo: 'A',
      endereco: { cep: '49000000', logradouro: 'Rua A', numero: '1', cidade: 'Aracaju', bairro: 'Centro', estado: 'SE', pais: 'Brasil' } };
    TestBed.inject(FornecedoresService).criar(payload).subscribe(f => expect(f.idFornecedor).toBe(8));
    const req = http.expectOne('/api/Fornecedor');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ ...payload, idFornecedor: 8, idEndereco: 3 });
  });

  it('cadastra setor e funcionário pelo banco', () => {
    TestBed.inject(SetoresService).criar({nomeSetor: 'Compras'}).subscribe(s => expect(s.idSetor).toBe(7));
    http.expectOne('/api/Setor').flush({ idSetor: 7, nomeSetor: 'Compras' });
    const p = { idSetor: 7, nomeFu: 'Teste', cargo: 'Almoxarife', statusFu: 'A', senha: 'SenhaTeste123' };
    TestBed.inject(FuncionariosService).criar(p).subscribe(f => expect(f.idFuncionario).toBe(9));
    const req = http.expectOne('/api/Funcionario');
    expect(req.request.body).toEqual(p);
    req.flush({ idFuncionario: 9, idSetor: 7, nomeFu: 'Teste', cargo: 'Almoxarife', statusFu: 'A' });
  });

  it('envia saída completa e mantém erro HTTP em caso de saldo insuficiente', () => {
    const p = { idFuncionario: 9, idAlmoxarife: 10, tipoS: 'consumo', justificativa: 'Consumo', dataHoraS: '2026-12-01T10:00',
      itens: [{ idItem: 1, idLocalizacao: 2, quantidadeS: 3 }] };
    let erro = 0;
    TestBed.inject(RequisicoesService).criar(p).subscribe({ error: e => erro = e.status });
    const req = http.expectOne('/api/Movimentacoes/saidas');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(p);
    req.flush('Saldo insuficiente', { status: 409, statusText: 'Conflict' });
    expect(erro).toBe(409);
  });

  it('sincroniza e salva contramedidas pela API', () => {
    const service = TestBed.inject(AlertasService);
    service.listar().subscribe();
    const sync = http.expectOne('/api/Alertas/sincronizar');
    expect(sync.request.method).toBe('POST');
    sync.flush([]);
    service.registrarContramedida(5, { descricao: 'Repor', responsavel: 'Teste', prazo: null, situacao: 'executada' }).subscribe();
    const acao = http.expectOne('/api/Alertas/5/contramedidas');
    expect(acao.request.method).toBe('POST');
    acao.flush([]);
  });
});
