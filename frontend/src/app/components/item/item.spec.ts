import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DialogoService } from '../../core/dialogo.service';
import { UnidadesService } from '../../services/unidades.service';
import { CategoriasService } from '../../services/categorias.service';
import { ItensService } from '../../services/itens.service';
import { Grupo, PlantaService, Posicao } from '../../services/planta';
import { ItemModel } from '../../models/item.model';
import { Item } from './item';

describe('Cadastro de item (F2) – limites totais', () => {
  const catalogo = { idItem: 1, idCategoria: 2, descricaoItem: 'Papel', unidade: 'UN',
    statusIt: 'A', iMinimo: 10, iMaximo: 20 };

  const estante = (id: number, descricao: string): Posicao =>
    ({ idlocalizacao: id, descricao, r: 1, c: 1, blocked: false, review: false, contents: [] });
  const grupos: Grupo[] = [
    { key: 'principal', numero: 1, name: 'Principal', rows: 1, cols: 1, slots: [estante(2, 'Norte')], archived: [] },
    { key: 'anexo', numero: 2, name: 'Anexo', rows: 1, cols: 1, slots: [estante(2, 'Sul')], archived: [] },
  ];
  const estoque = (sala: string, idEstante: number, idLocalizacao: number) => ({
    idItem: 1, idLocalizacao, saldo: 1, eMinimo: 0, eMaximo: 10,
    localizacao: { idLocalizacao, sala, idEstante, andar: '1', posicao: '1', statusL: 'A' },
  });
  const amostra: ItemModel[] = [
    { ...catalogo, idItem: 1, descricaoItem: 'Papel', estoques: [estoque('2', 2, 24), estoque('1', 2, 15)] },
    { ...catalogo, idItem: 2, idCategoria: 1, descricaoItem: 'Álcool', unidade: 'L', estoques: [estoque('1', 10, 30)] },
    { ...catalogo, idItem: 3, descricaoItem: 'Envelope', statusIt: 'I' },
    { ...catalogo, idItem: 4, descricaoItem: 'Cola', estoques: [estoque('1', 2, 15)] },
  ];

  function montar(itens: ItemModel[] = [catalogo]) {
    const gravar = vi.fn(() => of(catalogo));
    const erro = vi.fn();
    const confirmar = vi.fn(async (_mensagem: string) => true);
    const criarCategoria = vi.fn(({ tipo }: { tipo: string }) => of({ idCategoria: 7, tipo }));
    TestBed.configureTestingModule({ imports: [Item], providers: [
      { provide: ItensService, useValue: {
        listar: () => of(itens), listarLocalizacoes: () => of([]), atualizar: gravar, criar: gravar,
      } },
      { provide: UnidadesService, useValue: { listar: () => of([...new Set(['UN','CX','PC','L','KG', ...itens.map(i => i.unidade)])].map(codigo => ({ codigo, descricao: codigo }))), criar: (u: {codigo: string; descricao: string}) => of(u) } },
      { provide: CategoriasService, useValue: { criar: criarCategoria, listar: () => of([{ idCategoria: 2, tipo: 'Papéis' }, { idCategoria: 1, tipo: 'Limpeza' }]) } },
      { provide: PlantaService, useValue: {
        groups: grupos, plantaGerada: true, showBlocked: true,
        situacao: () => 'good', carregarBanco: () => of(true),
        grupoDoLocal: (l: { sala: string }) => grupos.find(g => g.numero === Number(l.sala)),
      } },
      { provide: DialogoService, useValue: { erro, confirmar, sucesso: vi.fn() } },
    ] });
    const fixture = TestBed.createComponent(Item);
    fixture.detectChanges();
    return { fixture, gravar, erro, confirmar, criarCategoria };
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

  it('bloqueia categoria nova até confirmar e gravar o nome digitado', async () => {
    const { fixture, confirmar, criarCategoria, gravar } = montar();
    const tela = fixture.componentInstance;
    fixture.nativeElement.querySelector('.consultation-actions .primary').click();
    await fixture.whenStable();
    const digitar = (id: string, valor: string) => {
      const input = fixture.nativeElement.querySelector(id) as HTMLInputElement;
      input.value = valor;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    digitar('#descricaoItem', 'Lona');
    digitar('#categoriaItem', '  Materiais Técnicos  ');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.item-dialog button[type="submit"]').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('#aviso-categoria-item').textContent).toContain('Use +');
    confirmar.mockResolvedValueOnce(false);
    await tela.criarCategoria();
    expect(criarCategoria).not.toHaveBeenCalled();
    expect(tela.podeSalvar).toBe(false);
    await tela.criarCategoria();
    expect(confirmar).toHaveBeenLastCalledWith('Cadastrar a categoria “Materiais Técnicos”?', 'Nova categoria', 'Adicionar');
    expect(criarCategoria).toHaveBeenCalledWith({ tipo: 'Materiais Técnicos' });
    expect(tela.podeSalvar).toBe(true);
    tela.salvar();
    expect(gravar).toHaveBeenCalledWith(expect.objectContaining({ idCategoria: 7 }));
  });

  it('aceita uma nova sigla confirmada e envia zero para ambos os limites totais desativados', async () => {
    const { fixture, gravar } = montar();
    const tela = fixture.componentInstance;
    fixture.nativeElement.querySelector('button.edit').click();
    await fixture.whenStable();
    expect(tela.estoqueLimitado).toBe(true);
    const limite = fixture.nativeElement.querySelector('#estoqueLimitado') as HTMLSelectElement;
    limite.selectedIndex = 0;
    limite.dispatchEvent(new Event('change', { bubbles: true }));
    const unidade = fixture.nativeElement.querySelector('#unidade') as HTMLInputElement;
    unidade.value = 'm2';
    unidade.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('#iMaximo')).toBeNull();
    expect(tela.podeSalvar).toBe(false);
    await tela.adicionarUnidade();
    expect(tela.podeSalvar).toBe(true);
    tela.salvar();
    expect(gravar).toHaveBeenCalledWith(1, expect.objectContaining({ unidade: 'M2', iMinimo: 0, iMaximo: 0 }));
  });

  it('reaproveita siglas já usadas sem exigir nova confirmação', () => {
    const { fixture } = montar([{ ...catalogo, unidade: 'RL' }]);
    const tela = fixture.componentInstance;
    tela.abrirModalNovo();
    tela.descricaoItem = 'Bobina';
    tela.categoriaDigitada = 'papeis';
    tela.unidade = 'RL';
    expect(tela.podeSalvar).toBe(true);
    expect(tela.unidadeNova).toBe(false);
  });

  it('combina pesquisa por categoria sem acentos, situação e localização', () => {
    const { fixture } = montar(amostra);
    const tela = fixture.componentInstance;
    tela.pesquisaItens = 'alcool';
    tela.campoPesquisa = 'descricao';
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([2]);
    tela.pesquisaItens = 'papei';
    tela.campoPesquisa = 'categoria';
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([1, 3, 4]);
    tela.estantesFiltradas = new Set(['anexo:2']);
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([1]);
    tela.estantesFiltradas.add('principal:2');
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([1, 4]);
    tela.filtroSituacao = 'I';
    expect(tela.itensFiltrados).toEqual([]);
    tela.estantesFiltradas.clear();
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([3]);
    tela.filtroSituacao = 'A';
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([1, 4]);
    tela.limparFiltros();
    expect(tela.itensFiltrados).toHaveLength(4);
  });

  it('permite pesquisar unidade sem buscar a mesma letra na descrição', () => {
    const { fixture } = montar(amostra);
    const tela = fixture.componentInstance;
    tela.campoPesquisa = 'unidade';
    tela.pesquisaItens = ' l ';
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([2]);
    tela.pesquisaItens = '';
    expect(tela.temFiltros).toBe(true);
    tela.limparFiltros();
    expect(tela.temFiltros).toBe(false);
  });

  it('mostra vários endereços em linhas separadas sem repetir o item', () => {
    const { fixture } = montar(amostra);
    const linhas = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(linhas).toHaveLength(4);
    const enderecos = linhas[0].querySelectorAll('.item-locations li');
    expect(enderecos).toHaveLength(2);
    expect(enderecos[0].textContent).toContain('ID 24');
    expect(enderecos[1].textContent).toContain('ID 15');
    expect(linhas[2].querySelector('.item-locations').textContent).toContain('Não configurada');
  });

  it('ordena pelos três cabeçalhos e mantém itens sem posição no fim', () => {
    const { fixture } = montar(amostra);
    const tela = fixture.componentInstance;
    const ids = () => tela.itensFiltrados.map(i => i.idItem);
    tela.selecionarOrdem('descricao');
    expect(ids()).toEqual([2, 4, 3, 1]);
    tela.selecionarOrdem('categoria');
    expect(ids()).toEqual([2, 1, 3, 4]);
    tela.selecionarOrdem('localizacao');
    expect(ids()).toEqual([1, 4, 2, 3]);
    tela.selecionarOrdem('localizacao');
    expect(ids()).toEqual([2, 1, 4, 3]);
    expect(tela.itens.map(i => i.idItem)).toEqual([1, 2, 3, 4]);
  });

  it('só aplica escolhas da planta após confirmar o modal', () => {
    const { fixture } = montar(amostra);
    const tela = fixture.componentInstance;
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();
    tela.abrirFiltroEstantes();
    tela.alternarEstante(grupos[0], grupos[0].slots[0]);
    tela.fecharFiltroEstantes(false);
    expect(tela.estantesFiltradas.size).toBe(0);
    tela.abrirFiltroEstantes();
    tela.alternarEstante(grupos[1], grupos[1].slots[0]);
    tela.fecharFiltroEstantes(true);
    expect(tela.itensFiltrados.map(i => i.idItem)).toEqual([1]);
  });
});
