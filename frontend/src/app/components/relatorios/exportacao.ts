import { Ranking, Resumo, Barra, rankingPorMaterial, rankings } from './analise';
import { Lancamentos, dataBR, deslocar, duracao } from './dados';
import { Celula, Tabela, ordenar, tabelaMovimentos, tabelaRanking } from './detalhes';
import { Folha, Grafico, planilha } from './planilha';

const azul = '344E79';
const verde = '437954';
const vermelho = 'A73944';

function filtros(r: Resumo) {
  const { periodo } = r.base;
  const { categoria, unidade, busca } = r.filtros;
  return [dataBR(periodo.inicio) + ' a ' + dataBR(periodo.fim),
    categoria && 'Categoria ' + categoria, unidade && 'Unidade ' + unidade,
    busca && 'Material ' + busca].filter(Boolean).join(' · ');
}

function pagina(nome: string, titulo: string, contexto: string, t: Tabela, linhas = t.linhas): Folha {
  return { nome, titulo, contexto, colunas: t.colunas, linhas };
}

function barrasEmGrupos(fonte: Folha, titulo: string, rotulo: number, valor: number): Grafico[] {
  const graficos: Grafico[] = [];
  for (let inicio = 0; inicio < fonte.linhas.length; inicio += 20) {
    const fim = Math.min(inicio + 20, fonte.linhas.length);
    graficos.push({ titulo: fonte.linhas.length > 20 ? titulo + ' · ' + (inicio + 1) + ' a ' + fim : titulo,
      tipo: 'barras', fonte, colunaRotulos: rotulo, colunasValores: [{ coluna: valor, cor: azul }], inicio, fim });
  }
  return graficos;
}

function evolucao(r: Resumo, lista: Lancamentos, contexto: string) {
  const p = r.base.periodo;
  const unidade = r.filtros.unidade;
  const contar = (movs: Lancamentos['entradas']) => {
    const dias = new Map<string, number>();
    for (const m of movs) {
      const dia = m.data.slice(0, 10);
      if (r.itens.has(m.item)) dias.set(dia, (dias.get(dia) ?? 0) + (unidade ? m.quantidade : 1));
    }
    return dias;
  };
  const entradas = contar(lista.entradas);
  const saidas = contar(lista.saidas);
  const linhas = Array.from({ length: duracao(p) }, (_, i) => {
    const dia = deslocar(p.inicio, i);
    return [dia, dataBR(dia).slice(0, 5), entradas.get(dia) ?? 0, saidas.get(dia) ?? 0];
  });
  const fonte: Folha = { nome: 'Evolução', titulo: 'Entradas e saídas por dia',
    contexto, colunas: ['Dia', 'Data', 'Entradas', 'Saídas'], linhas };
  const grafico: Grafico = { titulo: unidade ? 'Entradas e saídas em ' + unidade : 'Entradas e saídas · registros',
    tipo: 'linha', fonte, colunaRotulos: 1, colunasValores: [{ coluna: 2, cor: verde }, { coluna: 3, cor: vermelho }] };
  return { fonte, grafico };
}

function filtrarRanking(r: Resumo, tipo: Ranking, barras: Barra[], movimentos: Lancamentos): Lancamentos {
  const chaves = new Set(barras.map(b => b.chave));
  const porMaterial = rankingPorMaterial(tipo);
  const aceita = (m: Lancamentos['entradas'][number]) => {
    const item = r.itens.get(m.item);
    if (!item) return false;
    if (porMaterial) return chaves.has(String(m.item));
    if (tipo === 'categorias') return chaves.has(item.categoria);
    return chaves.has(String(m.origem));
  };
  return {
    entradas: tipo === 'setores' ? [] : movimentos.entradas.filter(aceita),
    saidas: tipo === 'recebimentos' ? [] : movimentos.saidas.filter(aceita)
  };
}

export async function exportarRanking(r: Resumo, tipo: Ranking, limite: number, medida: string, barras: Barra[],
  buscar: () => Promise<Lancamentos>) {
  const contexto = filtros(r);
  const titulo = 'Top ' + limite + ' · ' + rankings[tipo];
  const ranking = pagina('Ranking', titulo, contexto, tabelaRanking(r, tipo, barras, medida));
  const folhas = [ranking];
  const graficos = barrasEmGrupos(ranking, titulo + ' · ' + medida, 1, 2);
  if (tipo === 'estados') {
    const ufs = new Set(barras.map(b => b.chave));
    folhas.push({ nome: 'Fornecedores', titulo: 'Fornecedores ativos', contexto,
      colunas: ['ID', 'Fornecedor', 'UF'],
      linhas: r.base.d.fornecedores.filter(f => f.ativo && ufs.has(f.uf || 'Sem UF'))
        .map(f => [f.id, f.nome, f.uf || 'Sem UF']) });
  } else if (barras.length) {
    const lista = filtrarRanking(r, tipo, barras, await buscar());
    const t = tabelaMovimentos(r, lista);
    folhas.push(pagina('Movimentações', 'Lançamentos do ranking', contexto, t, ordenar(t, 0, true)));
    const serie = evolucao(r, lista, contexto);
    folhas.push(serie.fonte);
    graficos.push(serie.grafico);
  }
  return planilha(folhas, graficos);
}

export function exportarTabela(r: Resumo, titulo: string, t: Tabela, linhas: Celula[][], selecao: string) {
  const contexto = [filtros(r), selecao].filter(Boolean).join(' · ');
  const folha = pagina('Dados', titulo, contexto, t, linhas);
  const registros = t.colunas.indexOf('Registros');
  const agrupamento = ['Situação', 'Setor solicitante', 'Fornecedor', 'Movimento', 'Estado', 'Motivo', 'UF', 'Validade']
    .find(nome => t.colunas.includes(nome));
  const coluna = agrupamento ? t.colunas.indexOf(agrupamento) : -1;
  if (coluna < 0) return planilha([folha], []);
  const valores = new Map<string, number>();
  for (const l of linhas) {
    const chave = agrupamento === 'Validade' && l[coluna] ? dataBR(String(l[coluna])) : String(l[coluna] ?? 'Sem informação');
    valores.set(chave, (valores.get(chave) ?? 0) + (registros >= 0 ? Number(l[registros]) : 1));
  }
  if (valores.size) {
    const resumo: Folha = { nome: 'Resumo', titulo, contexto, colunas: [t.colunas[coluna], 'Registros'],
      linhas: [...valores].sort((a, b) => b[1] - a[1]) };
    const tituloGrafico = titulo + (valores.size > 100 ? ' · 100 maiores grupos' : ' · registros');
    return planilha([folha, resumo], barrasEmGrupos({ ...resumo, linhas: resumo.linhas.slice(0, 100) }, tituloGrafico, 0, 1));
  }
  return planilha([folha], []);
}
