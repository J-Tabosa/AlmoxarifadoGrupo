import { Barra, Ranking, Resumo, numero, rankingPorMaterial } from './analise';
import { Lancamento, Lancamentos, Periodo, dataBR, duracao } from './dados';

export const abas = {
  materiais: 'Materiais', reposicao: 'Reposição', posicoes: 'Posições', entradas: 'Recebimentos',
  saidas: 'Consumo por setor', lotes: 'Validades', inventarios: 'Inventários', fornecedores: 'Fornecedores',
  movimentos: 'Movimentações', ranking: 'Ranking'
};
export type Aba = keyof typeof abas;
export type Celula = string | number | null;
export interface Tabela {
  colunas: string[];
  linhas: Celula[][];
  nota: string;
  opcoes?: string[];
}
export interface Selecao { aba: Aba; filtro?: string; grupo?: Barra; ponto?: Periodo; material?: Barra }
export const coberturaCurta = 'Cobertura até 7 dias';
export const semConsumo = 'Com saldo e sem saída';
const estados = ['Abaixo do mínimo', 'Acima do máximo', 'Sem saldo', 'Regular', 'Sem limites', 'Inativo'];

export function tabelaRanking(r: Resumo, tipo: Ranking, barras: Barra[], medida: string): Tabela {
  const porMaterial = rankingPorMaterial(tipo);
  const colunas = ['Posição', porMaterial ? 'Material' : 'Grupo', medida];
  if (porMaterial) colunas.push('Un.', 'Quantidade', 'ID');
  const linhas = barras.map((b, i): Celula[] => {
    const linha: Celula[] = [i + 1, b.nome, b.valor];
    if (porMaterial) {
      const id = Number(b.chave);
      const fluxo = tipo === 'entradas' ? r.entradas : r.saidas;
      linha.push(r.itens.get(id)?.unidade ?? null, fluxo.porItem.get(id) ?? 0, id);
    }
    return linha;
  });
  // Com uma unidade selecionada, a medida já é a quantidade.
  if (porMaterial && r.filtros.unidade) {
    colunas.splice(4, 1);
    for (const l of linhas) l.splice(4, 1);
  }
  return { colunas, linhas, nota: medida };
}

export function tabelaMovimentos(r: Resumo, lista: Lancamentos): Tabela {
  const { fornecedores, setores, locais } = r.base;
  const linhas: Celula[][] = [];
  const incluir = (m: Lancamento, entrada: boolean) => {
    const i = r.itens.get(m.item);
    if (!i) return;
    const origem = entrada ? fornecedores.get(m.origem)?.nome : setores.get(m.origem);
    linhas.push([m.data, entrada ? 'Entrada' : 'Saída', m.id, i.nome, i.unidade, m.quantidade,
      origem ?? 'Não informado', m.local == null ? null : locais.get(m.local)?.nome ?? '#' + m.local,
      m.lote || null, i.id]);
  };
  for (const m of lista.entradas) incluir(m, true);
  for (const m of lista.saidas) incluir(m, false);
  return {
    colunas: ['Data e hora', 'Movimento', 'Documento', 'Material', 'Un.', 'Quantidade',
      'Fornecedor / setor', 'Localização', 'Lote', 'ID'],
    nota: 'Um registro por item lançado. Saídas com baixa confirmada.',
    linhas
  };
}

export function detalhar(r: Resumo, { aba, filtro, grupo, material: itemDetalhado }: Selecao, horizonte = 7): Tabela {
  const { locais, fornecedores, setores } = r.base;
  const endereco = (id: number | null) => id == null ? null : locais.get(id)?.nome ?? '#' + id;
  const material = (id: number | null) => id == null ? null : r.itens.get(id)?.nome ?? '#' + id;
  const aceita = (chave: string | number) => !grupo || grupo.chave === String(chave);
  switch (aba) {
    case 'ranking':
    case 'movimentos':
      return { colunas: [], linhas: [], nota: '' };
    case 'materiais':
      return {
        colunas: ['ID', 'Material', 'Categoria', 'Un.', 'Saldo', 'Mín.', 'Máx.', 'Entrou', 'Saiu', 'Cobertura (dias)', 'Situação'],
        opcoes: ['Com saldo', coberturaCurta, semConsumo, ...estados],
        nota: 'Saldo atual em todas as posições. A cobertura estima quantos dias o saldo duraria pela média diária de saídas do período. Sem consumo, não há estimativa.',
        linhas: r.materiais.filter(i => {
          if (filtro === 'Com saldo') return i.saldo > 0;
          if (filtro === coberturaCurta) return i.ativo && i.saldo > 0 && i.cobertura !== null && i.cobertura <= 7;
          if (filtro === semConsumo) return i.ativo && i.saldo > 0 && i.consumo === 0;
          return !filtro || i.situacao === filtro;
        }).map(i => [i.id, i.nome, i.categoria, i.unidade, i.saldo, i.minimo || null, i.maximo || null,
          i.recebido, i.consumo, i.cobertura, i.situacao])
      };
    case 'reposicao': {
      const dias = duracao(r.base.periodo);
      const linhas: Celula[][] = [];
      for (const i of r.materiais) {
        if (!i.ativo) continue;
        const demanda = Math.ceil(i.consumo * horizonte / dias);
        const alvo = Math.max(i.minimo, demanda);
        if (i.saldo >= alvo) continue;
        const cabe = i.maximo > 0 ? Math.min(i.maximo, alvo) : alvo;
        const sugerido = Math.max(0, cabe - i.saldo);
        const motivo = cabe < alvo ? 'Planejar entregas parciais'
          : i.saldo < i.minimo ? 'Abaixo do mínimo' : 'Consumo previsto';
        linhas.push([i.id, i.nome, i.unidade, i.saldo, i.minimo || null, i.maximo || null,
          i.cobertura, demanda, sugerido, motivo]);
      }
      return {
        colunas: ['ID', 'Material', 'Un.', 'Saldo', 'Mín.', 'Máx.', 'Cobertura (dias)', 'Demanda (' + horizonte + ' dias)', 'Repor agora', 'Motivo'],
        nota: 'Projeção para materiais ativos pela média de saídas no período. A sugestão cobre o maior valor entre a demanda prevista e o mínimo total, respeitando o máximo. Confira pedidos em trânsito antes da compra.',
        linhas
      };
    }
    case 'posicoes':
      return {
        colunas: ['ID', 'Material', 'Localização', 'Un.', 'Saldo', 'Mín.', 'Máx.', 'Falta p/ mínimo', 'Situação'],
        opcoes: ['Zeradas com mínimo', ...estados],
        nota: 'Limites por material e localização. Confira possíveis transferências entre posições antes de comprar. Vínculos inativos não geram sugestão.',
        linhas: r.posicoes.filter(e => filtro === 'Zeradas com mínimo'
          ? e.situacao === 'Abaixo do mínimo' && !e.saldo : !filtro || e.situacao === filtro)
          .map(e => [e.item, e.material.nome, endereco(e.local), e.material.unidade, e.saldo,
            e.minimo || null, e.maximo || null, e.situacao === 'Abaixo do mínimo' ? e.minimo - e.saldo : null, e.situacao])
      };
    case 'entradas':
    case 'saidas': {
      const saida = aba === 'saidas';
      return {
        colunas: [saida ? 'Setor solicitante' : 'Fornecedor', 'ID', 'Material', 'Categoria', 'Un.', 'Registros', 'Quantidade'],
        nota: saida ? 'Saídas com baixa comprovada, agrupadas pelo setor atual do solicitante. Cada item de uma requisição conta como um registro.'
          : 'Entradas por fornecedor e material no período. Ajustes de inventário não entram nos recebimentos.',
        linhas: (saida ? r.saidas : r.entradas).grupos.filter(m =>
          aceita(m.origem) && (!itemDetalhado || itemDetalhado.chave === String(m.item.id)))
          .map(m => [(saida ? setores.get(m.origem) : fornecedores.get(m.origem)?.nome) || 'Não informado',
            m.item.id, m.item.nome, m.item.categoria, m.item.unidade, m.linhas, m.quantidade])
      };
    }
    case 'lotes':
      return {
        colunas: ['Validade', 'Dias restantes', 'Lote', 'Material', 'Fornecedor', 'Localização'],
        nota: 'De hoje até 30 dias, independentemente do período. Confira o saldo físico de cada lote, pois as saídas não identificam o lote consumido.',
        linhas: r.lotes.map(l => [l.validade, duracao({ inicio: r.base.d.hoje, fim: l.validade }) - 1,
          l.lote || 'Sem lote', material(l.item), fornecedores.get(l.fornecedor)?.nome ?? null, endereco(l.local)])
      };
    case 'inventarios': {
      const linhas: Celula[][] = [];
      for (const i of r.inventarios) {
        if (filtro === 'Em aberto' && i.fim || filtro === 'Com divergência' && !i.divergencias.length) continue;
        const estado = i.fim ? 'Finalizado' : i.status === 'P' ? 'Em ajuste' : 'Em contagem';
        const inicio = [i.id, i.inicio.slice(0, 10), estado];
        if (!i.divergencias.length) linhas.push([...inicio, null, null, null, null, null, null]);
        for (const v of i.divergencias) {
          linhas.push([...inicio, material(v.item), endereco(v.local), v.item ? r.itens.get(v.item)?.unidade ?? null : null,
            v.sistema, v.fisico, v.sistema == null ? null : v.fisico - v.sistema]);
        }
      }
      return {
        colunas: ['Inventário', 'Início', 'Estado', 'Material', 'Localização', 'Un.', 'Sistema', 'Físico', 'Diferença'],
        opcoes: ['Em aberto', 'Com divergência'],
        nota: 'Inventários em aberto ou iniciados no período, exceto cancelados. A diferença é a contagem menos o saldo original. Filtros de material selecionam apenas divergências correspondentes.',
        linhas
      };
    }
    case 'fornecedores':
      return {
        colunas: ['ID', 'Fornecedor', 'UF'],
        nota: 'Cadastro geral de fornecedores ativos, pelo primeiro endereço. Independe dos filtros de material e período.',
        linhas: r.base.d.fornecedores.filter(f => f.ativo && aceita(f.uf || 'Sem UF'))
          .map(f => [f.id, f.nome, f.uf || 'Sem UF'])
      };
  }
}

const comparar = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
export function ordenar(t: Tabela, coluna: number, desc: boolean) {
  return [...t.linhas].sort((a,b) => {
    const x = a[coluna], y = b[coluna];
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : comparar.compare(String(x), String(y));
    return cmp ? (desc ? -cmp : cmp) : coluna === 0 && t.colunas[0] === 'Setor solicitante'
      ? comparar.compare(String(a[2]), String(b[2])) : 0;
  });
}

export function exibir(c: Celula, coluna: string) {
  if (c == null) return '—';
  if (typeof c === 'number') return ['ID', 'Inventário', 'Documento'].includes(coluna) ? String(c) : numero(c);
  if (coluna === 'Data e hora') return dataBR(c) + (c.length > 10 ? ' ' + c.slice(11, 16) : '');
  return coluna === 'Validade' || coluna === 'Início' ? dataBR(c) : c;
}

function campoCsv(c: Celula): string {
  if (typeof c === 'number') return String(Math.round(c * 100) / 100).replace('.', ',');
  let texto = c ?? '';
  // Impede que descrições e lotes sejam interpretados como fórmulas na planilha.
  if (/^\s*[=+@-]/.test(texto) || /^[\t\r\n]/.test(texto)) texto = "'" + texto;
  return '"' + texto.replace(/"/g, '""') + '"';
}

export function gerarCsv(colunas: string[], linhas: Celula[][]) {
  const linha = (valores: Celula[]) => valores.map(campoCsv).join(';');
  return '\uFEFF' + linha(colunas) + '\r\n' + linhas.map(linha).join('\r\n');
}
