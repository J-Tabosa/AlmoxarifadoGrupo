import { TestBed } from '@angular/core/testing';
import { BancoLocalService } from './banco-local.service';
import { ItensService } from '../services/itens.service';
import { CategoriasService } from '../services/categorias.service';

describe('Banco local sem cadastros de exemplo', () => {
  const key = 'almoxarifado.crud.local.v1';
  let anterior: string | null;

  beforeEach(() => {
    anterior = localStorage.getItem(key);
    localStorage.removeItem(key);
  });

  afterEach(() => {
    if (anterior === null) localStorage.removeItem(key);
    else localStorage.setItem(key, anterior);
  });

  it('inicia todos os cadastros vazios', () => {
    TestBed.inject(BancoLocalService).ler(d => d).subscribe(d => {
      expect(d.itens).toEqual([]);
      expect(d.funcionarios).toEqual([]);
      expect(d.categorias).toEqual([]);
      expect(d.setores).toEqual([]);
      expect(d.localizacoes).toEqual([]);
    });
  });

  it('permite cadastrar um item real após criar sua categoria', () => {
    const categorias = TestBed.inject(CategoriasService);
    const itens = TestBed.inject(ItensService);
    categorias.criar({ tipo: 'Categoria de teste' }).subscribe(c => {
      itens.criar({ idCategoria: c.idCategoria, descricaoItem: 'Material novo', unidade: 'UN', statusIt: 'A', estoques: [] })
        .subscribe(i => {
          expect(i.saldoTotal).toBe(0);
          expect(i.estoques).toEqual([]);
        });
    });
  });

  it('preserva dados gravados anteriormente', () => {
    localStorage.setItem(key, JSON.stringify({ setores: [{ idSetor: 17, nomeSetor: 'Setor existente' }] }));
    TestBed.inject(BancoLocalService).ler(d => d).subscribe(d => {
      expect(d.setores).toEqual([{ idSetor: 17, nomeSetor: 'Setor existente' }]);
      expect(d.itens).toEqual([]);
    });
  });
});
