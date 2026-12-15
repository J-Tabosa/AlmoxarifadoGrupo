import { Dados, Limites, Material, Movimento, Periodo, deslocar, duracao } from './dados';

export interface Filtros { categoria: string; unidade: string; busca: string }
export const semFiltros: Filtros = { categoria: '', unidade: '', busca: '' };
export interface Ponto extends Periodo { entradas: number; saidas: number }
export interface Barra { chave: string; nome: string; valor: number }
export type Resumo = ReturnType<typeof analisar>;
export const rankings = {
  saidas: 'Saídas por material', entradas: 'Entradas por material', categorias: 'Estoque por categoria',
  setores: 'Saídas por setor', recebimentos: 'Entradas por fornecedor', estados: 'Fornecedores por UF'
};
export type Ranking = keyof typeof rankings;
export const rankingPorMaterial = (tipo: Ranking) => tipo === 'entradas' || tipo === 'saidas';

export function medidaRanking(tipo: Ranking, unidade: string) {
  if (tipo === 'categorias') return unidade ? 'Saldo em ' + unidade : 'Materiais com saldo';
  if (tipo === 'estados') return 'Fornecedores ativos · Cadastro geral';
  return unidade ? 'Quantidade em ' + unidade : 'Registros de material';
}

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const numero = (v: number) => formato.format(v);

export function variacao(atual: number, anterior: number) {
  if (!anterior) return atual ? 'Sem base anterior' : 'Sem movimento';
  const delta = (atual / anterior - 1) * 100;
  if (delta === 0) return 'Sem variação';
  return (delta > 0 ? '↑ ' : '↓ ') + (Math.abs(delta) < 0.1 ? '< 0,1' : numero(Math.abs(delta))) + '%';
}

export function situacao(saldo: number, limites: Limites, ativo: boolean) {
  if (!ativo) return 'Inativo';
  if (saldo < limites.minimo) return 'Abaixo do mínimo';
  if (limites.maximo > 0 && saldo > limites.maximo) return 'Acima do máximo';
  if (!saldo) return 'Sem saldo';
  if (!limites.minimo && !limites.maximo) return 'Sem limites';
  return 'Regular';
}

export function preparar(d: Dados, periodo: Periodo) {
  const ordenado = (lista: string[]) => [...new Set(lista)].sort((a,b) => a.localeCompare(b, 'pt-BR'));
  const locais = new Map(d.locais.map(l => {
    const texto = l.idEstante != null
      ? 'Grupo ' + l.sala + ' / Estante ' + l.idEstante + ' / Andar ' + l.andar + ' / Posição ' + l.posicao
      : l.descricaoL || [l.sala, l.andar, l.posicao].filter(Boolean).join(' / ');
    return [l.id, { ativo: l.ativo, nome: '#' + l.id + ' · ' + texto }];
  }));
  const saldo = new Map<number, number>();
  for (const e of d.estoques) saldo.set(e.item, (saldo.get(e.item) ?? 0) + e.saldo);
  const itens = d.itens.map(i => ({ ...i, termo: normalizar(i.nome + ' #' + i.id), saldo: saldo.get(i.id) ?? 0 }));
  return {
    d, periodo, locais, itens,
    categorias: ordenado(itens.map(i => i.categoria)),
    unidades: ordenado(itens.map(i => i.unidade)),
    fornecedores: new Map(d.fornecedores.map(f => [f.id, f])),
    setores: new Map(d.setores.map(s => [s.id, s.nome]))
  };
}

export interface Fluxo { item: Material; origem: number; linhas: number; quantidade: number }

function movimentos(lista: Movimento[], itens: Map<number, Material>, periodo: Periodo, porQuantidade: boolean) {
  const porDia = new Map<string, number>();
  const porItem = new Map<number, number>();
  const grupos = new Map<string, Fluxo>();
  let total = 0, anterior = 0;
  for (const m of lista) {
    const item = itens.get(m.item);
    if (!item) continue;
    const dia = m.dia.slice(0, 10);
    const valor = porQuantidade ? m.quantidade : m.linhas;
    if (dia < periodo.inicio) { anterior += valor; continue; }
    if (dia > periodo.fim) continue;
    total += valor;
    porDia.set(dia, (porDia.get(dia) ?? 0) + valor);
    porItem.set(m.item, (porItem.get(m.item) ?? 0) + m.quantidade);
    const chave = m.item + ':' + m.origem;
    const grupo = grupos.get(chave);
    if (grupo) {
      grupo.quantidade += m.quantidade;
      grupo.linhas += m.linhas;
    } else {
      grupos.set(chave, { item, origem: m.origem, linhas: m.linhas, quantidade: m.quantidade });
    }
  }
  return { total, anterior, delta: variacao(total, anterior), porDia, porItem, grupos: [...grupos.values()] };
}

export function analisar(base: ReturnType<typeof preparar>, filtros: Filtros) {
  const { periodo, d, locais } = base;
  const dias = duracao(periodo);
  const termo = normalizar(filtros.busca);
  const selecionados = base.itens.filter(i =>
    (!filtros.categoria || i.categoria === filtros.categoria) &&
    (!filtros.unidade || i.unidade === filtros.unidade) && i.termo.includes(termo));
  const itens = new Map(selecionados.map(i => [i.id, i]));
  const entradas = movimentos(d.entradas, itens, periodo, !!filtros.unidade);
  const saidas = movimentos(d.saidas, itens, periodo, !!filtros.unidade);
  const materiais = selecionados.map(i => {
    const consumo = saidas.porItem.get(i.id) ?? 0;
    const cobertura = consumo > 0 ? i.saldo * dias / consumo : null;
    return { ...i, recebido: entradas.porItem.get(i.id) ?? 0, consumo, cobertura,
      situacao: situacao(i.saldo, i, i.ativo) };
  });
  const posicoes = d.estoques.filter(e => itens.has(e.item)).map(e => {
    const item = itens.get(e.item)!;
    const ativa = item.ativo && !!locais.get(e.local)?.ativo;
    return { ...e, material: item, situacao: situacao(e.saldo, e, ativa) };
  });
  const baixos = posicoes.filter(e => e.situacao === 'Abaixo do mínimo');
  const faltas = baixos.filter(e => !e.saldo).length;
  const risco = materiais.filter(i => i.ativo && i.saldo > 0 && i.cobertura !== null && i.cobertura <= 7).length;
  const parados = materiais.filter(i => i.ativo && i.saldo > 0 && !i.consumo).length;
  const lotes = d.lotes.filter(l => itens.has(l.item));
  const filtrado = !!(termo || filtros.categoria || filtros.unidade);
  const inventarios = d.inventarios.map(i => ({ ...i,
    divergencias: i.divergencias.filter(v => !filtrado || (v.item != null && itens.has(v.item)))
  })).filter(i => !filtrado || i.divergencias.length);
  const abertos = inventarios.filter(i => !i.fim).length;
  const divergencias = inventarios.reduce((s, i) => s + i.divergencias.length, 0);

  // No máximo 45 pontos interativos, inclusive em intervalos de um ano.
  const passo = dias <= 45 ? 1 : dias <= 180 ? 7 : 30;
  const pontos: Ponto[] = [];
  for (let i = 0; i < dias; i++) {
    const dia = deslocar(periodo.inicio, i);
    if (i % passo === 0) pontos.push({ inicio: dia, fim: dia, entradas: 0, saidas: 0 });
    const ponto = pontos[pontos.length - 1];
    ponto.fim = dia;
    ponto.entradas += entradas.porDia.get(dia) ?? 0;
    ponto.saidas += saidas.porDia.get(dia) ?? 0;
  }
  const comSaldo = materiais.filter(i => i.saldo > 0);
  const estoque = filtros.unidade ? comSaldo.reduce((s, i) => s + i.saldo, 0) : comSaldo.length;
  return { base, filtros, itens, materiais, posicoes, lotes, estoque, entradas, saidas, passo, pontos,
    baixos: baixos.length, faltas, risco, parados, inventarios, abertos, divergencias, filtrado };
}

export function classificar(r: Resumo, tipo: Ranking): Barra[] {
  const grupos = new Map<string, Barra>();
  function somar(chave: string, nome: string, valor: number) {
    if (!valor) return;
    const grupo = grupos.get(chave);
    if (grupo) grupo.valor += valor;
    else grupos.set(chave, { chave, nome, valor });
  }
  const unidade = r.filtros.unidade;
  if (tipo === 'categorias') {
    for (const i of r.materiais) if (i.saldo) somar(i.categoria, i.categoria, unidade ? i.saldo : 1);
  } else if (tipo === 'estados') {
    for (const f of r.base.d.fornecedores) {
      if (!f.ativo) continue;
      const uf = f.uf || 'Sem UF';
      somar(uf, uf, 1);
    }
  } else if (rankingPorMaterial(tipo)) {
    for (const m of (tipo === 'entradas' ? r.entradas : r.saidas).grupos)
      somar(String(m.item.id), m.item.nome, unidade ? m.quantidade : m.linhas);
  } else {
    const setor = tipo === 'setores';
    for (const m of (setor ? r.saidas : r.entradas).grupos) {
      const nome = setor ? r.base.setores.get(m.origem) : r.base.fornecedores.get(m.origem)?.nome;
      somar(String(m.origem), nome || 'Não informado', unidade ? m.quantidade : m.linhas);
    }
  }
  return [...grupos.values()].sort((a,b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'));
}
