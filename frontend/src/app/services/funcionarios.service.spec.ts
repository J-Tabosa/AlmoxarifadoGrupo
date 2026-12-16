import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MODO_API } from '../core/modo-api';
import { FuncionarioModel } from '../models/funcionario.model';
import { FuncionariosService } from './funcionarios.service';

describe('FuncionariosService', () => {
  it('preserva usuário e perfil enviados pela API para editar o acesso cadastrado', () => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: MODO_API, useValue: true },
    ] });
    const api = TestBed.inject(HttpTestingController);
    let conta: FuncionarioModel | undefined;
    TestBed.inject(FuncionariosService).listar().subscribe(lista => conta = lista[0]);
    api.expectOne('/api/Funcionario').flush([{
      idFuncionario: 4, idSetor: 1, nomeFu: 'Administrador', cargo: 'Gestor', statusFu: 'A',
      usuario: 'admin.almox', perfil: 'administrador', nomeSetor: 'Almoxarifado',
    }]);
    expect(conta).toMatchObject({
      usuario: 'admin.almox', perfil: 'administrador', setor: { idSetor: 1, nomeSetor: 'Almoxarifado' },
    });
    api.verify();
  });
});
