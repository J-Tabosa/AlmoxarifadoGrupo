import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MODO_API } from '../../core/modo-api';
import { BancoLocal } from '../../core/banco-local.service';
import { Dados, dadosLocais, duracao, ultimos } from './dados';
import { analisar, classificar, preparar, semFiltros, situacao, variacao } from './analise';
import { detalhar, gerarCsv, ordenar } from './detalhes';
import { Relatorios } from './relatorios';

const periodo = ultimos(7, '2026-12-14');
function dados(): Dados {
  return {
    hoje: periodo.fim,
    itens: [
      { id: 1, nome: 'Água', categoria: 'Líquidos', unidade: 'L', ativo: true, minimo: 3, maximo: 30 },
      { id: 2, nome: 'Copo', categoria: 'Copa', unidade: 'UN', ativo: true, minimo: 0, maximo: 0 }
    ],
    locais: [1, 2, 3].map(id => ({ id, sala: '1', andar: '2', posicao: String(id), ativo: id !== 3 })),
    estoques: [
      { item: 1, local: 1, saldo: 0, minimo: 5, maximo: 15 },
      { item: 1, local: 2, saldo: 8, minimo: 2, maximo: 14 },
      { item: 2, local: 3, saldo: 1, minimo: 9, maximo: 13 }
    ],
    entradas: [
      { item: 1, origem: 0, dia: '2026-12-01', quantidade: 6, linhas: 2 },
      { item: 1, origem: 1, dia: '2026-12-08T00:00:00', quantidade: 12, linhas: 3 },
      { item: 2, origem: 1, dia: '2026-12-14T00:00:00', quantidade: 4, linhas: 1 }
    ],
    saidas: [{ item: 1, origem: 5, dia: '2026-12-14T00:00:00', quantidade: 16, linhas: 2 }],
    setores: [{ id: 5, nome: 'Oficina' }],
    fornecedores: [{ id: 1, nome: 'Empresa', uf: 'SE', ativo: true }],
    lotes: [{ item: 1, fornecedor: 1, local: 2, lote: '001', validade: '2026-12-15' }],
    inventarios: [{ id: 1, inicio: '2026-12-10', fim: null, local: 2, status: 'P',
      divergencias: [{ item: 1, local: 2, sistema: null, fisico: 2 }, { item: 2, local: 3, sistema: 9, fisico: 1 }] }]
  };
}

describe('Análises do almoxarifado', () => {
  it('não soma unidades distintas nem duplica materiais em várias posições', () => {
    const r = analisar(preparar(dados(), periodo), semFiltros);
    expect(r.estoque).toBe(2);
    expect(r.entradas.total).toBe(4);
    expect(r.entradas.anterior).toBe(2);
    expect(r.saidas.total).toBe(2);
    expect(r.pontos.map(p => p.entradas)).toEqual([3, 0, 0, 0, 0, 0, 1]);
    expect(r.materiais[0].cobertura).toBe(3.5);
    expect(r.materiais[1].cobertura).toBeNull();
    expect([r.risco, r.parados, r.baixos, r.faltas]).toEqual([1, 1, 1, 1]);
    expect(r.materiais[0].situacao).toBe('Regular');
    expect(detalhar(r, { aba: 'posicoes', filtro: 'Abaixo do mínimo' }).linhas[0][7]).toBe(5);
    expect(situacao(3, { minimo: 3, maximo: 0 }, true)).toBe('Regular');
    expect(situacao(7, { minimo: 0, maximo: 6 }, true)).toBe('Acima do máximo');
  });

  it('planeja a reposição por unidade, respeita o máximo e cobre mínimos sem consumo', () => {
    const d = dados();
    d.itens[1].minimo = 3;
    const r = analisar(preparar(d, periodo), semFiltros);
    expect(detalhar(r, { aba: 'reposicao' }).linhas.map(l => l[8])).toEqual([8, 2]);
    const plano = detalhar(r, { aba: 'reposicao' }, 30);
    expect(plano.linhas[0].slice(-3)).toEqual([69, 22, 'Planejar entregas parciais']);
  });

  it('cruza os filtros, usa quantidades e preserva os saldos desconhecidos', () => {
    const r = analisar(preparar(dados(), periodo), { categoria: 'Líquidos', unidade: 'L', busca: 'agua' });
    expect([r.estoque, r.entradas.total, r.entradas.anterior, r.saidas.total]).toEqual([8, 12, 6, 16]);
    expect(classificar(r, 'setores')).toEqual([{ chave: '5', nome: 'Oficina', valor: 16 }]);
    expect(classificar(r, 'categorias')[0].valor).toBe(8);
    expect(r.entradas.delta).toBe('↑ 100%');
    expect(variacao(10, 0)).toBe('Sem base anterior');
    expect([r.abertos, r.divergencias]).toEqual([1, 1]);
    expect(detalhar(r, { aba: 'inventarios' }).linhas[0].at(-1)).toBeNull();
    expect(detalhar(r, { aba: 'lotes' }).linhas[0][1]).toBe(1);
  });

  it('mantém o último dia e limita o gráfico para períodos longos', () => {
    const ano = ultimos(366, '2026-12-14');
    const r = analisar(preparar(dados(), ano), semFiltros);
    expect(r.pontos.length).toBe(13);
    expect(r.pontos.at(-1)?.fim).toBe(ano.fim);
    expect(r.pontos.reduce((n,p) => n + duracao(p), 0)).toBe(366);
    expect(r.pontos.reduce((n,p) => n + p.entradas, 0)).toBe(6);
    expect(ultimos(2, '2024-03-01').inicio).toBe('2024-02-29');
  });

  it('isola a demonstração, descarta saídas sem baixa e deduplica lotes no horizonte de validade', () => {
    const entrada = { dataHoraE: '2026-12-14', validade: '2027-01-13', lote: 'L1', idItem: 1, quantidade: 1 };
    const demo = { categorias: [], itens: [], localizacoes: [], setores: [], funcionarios: [], inventarios: [],
      fornecedores: [], requisicoes: [{ dataHoraS: '2026-12-12', itens: [{ idItem: 1, quantidadeS: 9 }] }],
      entradas: [entrada, entrada, { ...entrada, validade: '2027-01-14' }, { ...entrada, dataHoraE: '2026-11-30' }]
    } as unknown as BancoLocal;
    const d = dadosLocais(demo, periodo, periodo.fim);
    expect(d.saidas).toHaveLength(0);
    expect(d.entradas).toHaveLength(3);
    expect(d.lotes).toHaveLength(1);
  });

  it('ordena números, mantém nulos no fim e exporta texto sem fórmulas', () => {
    const linhas = ordenar({ colunas: ['Qtd'], linhas: [[null], [9], [12]], nota: '' }, 0, true);
    expect(linhas).toEqual([[12], [9], [null]]);
    const csv = gerarCsv(['Nome', 'Diferença'], [['=1+1', -2], ['A;"B"', 1.5]]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain(';-2');
    expect(csv).toContain('"A;""B""";1,5');
  });
});

describe('Relatórios F9', () => {
  function montar() {
    TestBed.configureTestingModule({ imports: [Relatorios], providers: [
      provideHttpClient(), provideHttpClientTesting(), { provide: MODO_API, useValue: true }
    ] });
    const fixture = TestBed.createComponent(Relatorios);
    const http = TestBed.inject(HttpTestingController);
    const pedido = () => http.expectOne(req => req.method === 'GET' && req.url.startsWith('/api/Relatorios?'));
    return { fixture, http, pedido, c: fixture.componentInstance };
  }

  it('filtra e pagina no cliente, cancela requisições obsoletas e encerra a consulta ao sair', () => {
    const { fixture, http, pedido, c } = montar();
    const primeiro = pedido();
    c.escolher(7);
    expect(primeiro.cancelled).toBe(true);
    const d = dados();
    for (let id = 3; id < 35; id++) d.itens.push({ ...d.itens[1], id });
    pedido().flush(d);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(15);
    expect(c.linhas().length).toBe(34);
    c.filtrar({ categoria: 'Líquidos' });
    expect(c.linhas().length).toBe(1);
    c.aplicar({ inicio: '2025-01-01', fim: '2024-01-01' });
    expect(c.validacao).toBeTruthy();
    http.verify();
    c.atualizar();
    const pendente = pedido();
    fixture.destroy();
    expect(pendente.cancelled).toBe(true);
  });

  it('mostra falha sem inventar zeros nem substituir o banco por dados da demonstração', () => {
    const { fixture, http, pedido, c } = montar();
    pedido().flush(null, { status: 500, statusText: 'Erro' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    expect(c.resumo()).toBeNull();
    c.atualizar();
    pedido().flush(dados());
    c.atualizar();
    pedido().flush(null, { status: 500, statusText: 'Erro' });
    expect(c.resumo()?.estoque).toBe(2);
    expect(c.erro()).toBeTruthy();
    http.verify();
    fixture.destroy();
  });

  it('abre os lançamentos do ponto sem substituir o período do painel e cancela a consulta ao trocar de ponto', () => {
    const { fixture, http, pedido, c } = montar();
    pedido().flush(dados());
    const periodoGeral = c.periodo;
    const dia = { inicio: '2026-12-14', fim: '2026-12-14' };
    c.selecionarPonto(dia);
    const antiga = http.expectOne('/api/Relatorios/Movimentos?inicio=2026-12-14&fim=2026-12-14');
    c.selecionarPonto({ inicio: '2026-12-13', fim: '2026-12-13' });
    expect(antiga.cancelled).toBe(true);
    http.expectOne('/api/Relatorios/Movimentos?inicio=2026-12-13&fim=2026-12-13').flush({
      entradas: [{ id: 8, data: '2026-12-13T08:00:00', item: 1, origem: 1, local: 2, quantidade: 12 }],
      saidas: [{ id: 9, data: '2026-12-13T10:00:00', item: 2, origem: 5, local: 3, quantidade: 3 }]
    });
    expect(c.periodo).toBe(periodoGeral);
    expect(c.selecao().aba).toBe('movimentos');
    expect(c.linhas().map(l => l.slice(1, 6))).toEqual([
      ['Saída', 9, 'Copo', 'UN', 3], ['Entrada', 8, 'Água', 'L', 12]
    ]);
    c.filtrar({ unidade: 'L' });
    expect(c.linhas()).toHaveLength(1);
    http.verify();
    fixture.destroy();
  });

  it('oferece 5, 10 e 100 lugares e abre o consumo em ordem alfabética por setor', () => {
    const { fixture, http, pedido, c } = montar();
    const d = dados();
    d.setores.push({ id: 6, nome: 'Administrativo' });
    for (let id = 3; id <= 112; id++) {
      d.itens.push({ ...d.itens[1], id, nome: 'Material ' + id });
      d.saidas.push({ item: id, origem: 6, dia: '2026-12-14', quantidade: id, linhas: 1 });
    }
    pedido().flush(d);
    for (const n of [5, 10, 100]) {
      c.alterarRanking('saidas', n);
      expect(c.barras()).toHaveLength(n);
    }
    c.abrir('ranking');
    expect(c.linhas()).toHaveLength(100);
    expect(c.visiveis()).toHaveLength(15);
    c.abrir('saidas');
    expect(c.ordem()).toEqual({ coluna: 0, desc: false });
    expect(c.linhas().at(0)?.[0]).toBe('Administrativo');
    expect(c.linhas().at(-1)?.[0]).toBe('Oficina');
    c.setorConsumo('5');
    expect(c.linhas().map(l => l[0])).toEqual(['Oficina']);
    c.alterarRanking('entradas', 10);
    expect(c.barras().map(b => b.nome)).toContain('Copo');
    http.verify();
    fixture.destroy();
  });

  it('atualiza em cinco minutos, suspende na aba oculta e retoma sem duplicar', () => {
    vi.useFakeTimers();
    const visibilidade = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const { fixture, http, pedido } = montar();
    try {
      pedido().flush(dados());
      vi.advanceTimersByTime(300_000);
      pedido().flush(dados());
      visibilidade.mockReturnValue(true);
      vi.advanceTimersByTime(300_000);
      http.verify();
      visibilidade.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));
      pedido().flush(dados());
      fixture.destroy();
      vi.advanceTimersByTime(300_000);
      http.verify();
    } finally {
      visibilidade.mockRestore();
      vi.useRealTimers();
    }
  });

  it('abre a demonstração sem HTTP ou iframe', () => {
    TestBed.configureTestingModule({ imports: [Relatorios], providers: [{ provide: MODO_API, useValue: false }] });
    const fixture = TestBed.createComponent(Relatorios);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Demonstração local');
    fixture.destroy();
  });
});
