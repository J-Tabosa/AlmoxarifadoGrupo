import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DialogoService } from '../../core/dialogo.service';
import { MODO_API } from '../../core/modo-api';
import { FornecedorModel } from '../../models/fornecedor.model';
import { ConsultaCadastroService } from '../../services/consulta-cadastro.service';
import { FornecedoresService } from '../../services/fornecedores.service';
import { Fornecedor } from './fornecedor';

describe('Lista de fornecedores (F3)', () => {
  const endereco = (cidade: string, estado: string) =>
    ({ cidade, estado, cep: '', logradouro: '', numero: '', bairro: '', pais: 'Brasil' });
  const registros: FornecedorModel[] = [
    { idFornecedor: 2, idEndereco: 12, nomeFo: 'Ápice 10', cnpj: '11223344000111',
      contato: 'Telefone', statusFo: 'I', endereco: endereco('São Paulo', 'SP') },
    { idFornecedor: 3, idEndereco: 13, nomeFo: 'Zeta', cnpj: '22334455000155',
      contato: '', statusFo: 'A', endereco: endereco('', '') },
    { idFornecedor: 1, idEndereco: 11, nomeFo: 'Ápice 2', cnpj: '00112233000100',
      contato: 'Comercial', statusFo: 'A', endereco: endereco('Aracaju', 'SE'), razaoSocial: 'Papelaria Arco' },
  ];
  function montar(modoApi = true) {
    TestBed.configureTestingModule({ imports: [Fornecedor], providers: [
      { provide: MODO_API, useValue: modoApi },
      { provide: FornecedoresService, useValue: { listar: () => of(registros) } },
      { provide: DialogoService, useValue: { erro: vi.fn() } },
      { provide: ConsultaCadastroService, useValue: {} },
    ] });
    const fixture = TestBed.createComponent(Fornecedor);
    fixture.detectChanges();
    const tela = fixture.componentInstance;
    const ids = () => tela.fornecedoresFiltrados.map(x => x.idFornecedor);
    return { fixture, tela, ids };
  }

  it('combina situação com buscas por nome, CNPJ formatado ou município sem acentos', () => {
    const { tela, ids } = montar();
    tela.campoBusca = 'municipio';
    tela.pesquisaFornecedores = 'sao paulo';
    expect(ids()).toEqual([2]);
    tela.filtroSituacao = 'A';
    expect(ids()).toEqual([]);
    tela.campoBusca = 'cnpj';
    tela.pesquisaFornecedores = '00.112.233/0001-00';
    expect(ids()).toEqual([1]);
    tela.campoBusca = 'nome';
    tela.pesquisaFornecedores = 'apice';
    expect(ids()).toEqual([1]);
    tela.limparFiltros();
    expect(ids()).toEqual([1, 2, 3]);
  });

  it('ordena naturalmente e mantém cadastros sem município no fim em ambas as direções', () => {
    const { tela, ids } = montar();
    tela.alternarOrdem('nome');
    expect(ids()).toEqual([1, 2, 3]);
    tela.alternarOrdem('nome');
    expect(ids()).toEqual([3, 2, 1]);
    tela.alternarOrdem('municipio');
    expect(ids()).toEqual([1, 2, 3]);
    tela.alternarOrdem('municipio');
    expect(ids()).toEqual([2, 1, 3]);
    expect(registros.map(x => x.idFornecedor)).toEqual([2, 3, 1]);
  });

  it('mostra razão social na demonstração e mantém o acesso à edição pela lista', async () => {
    const { fixture, ids } = montar(false);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const campo = host.querySelector('#campo-pesquisa-fornecedores') as HTMLSelectElement;
    const pesquisa = host.querySelector('#pesquisa-fornecedores') as HTMLInputElement;
    campo.value = 'nome';
    campo.dispatchEvent(new Event('change'));
    pesquisa.value = 'arco';
    pesquisa.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(ids()).toEqual([1]);
    expect(host.querySelectorAll('tbody tr').length).toBe(1);
    expect(host.querySelector('tbody tr')?.textContent).toContain('Papelaria Arco');
    (host.querySelector('tbody button.edit') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelector('#supplier-modal-title')?.textContent).toContain('Editar fornecedor #1');
    const cells = host.querySelectorAll('tbody td');
    expect(cells[cells.length - 1].firstElementChild?.classList.contains('supplier-row-actions')).toBe(true);
  });
});
