import type { BancoLocal } from '../../core/banco-local.service';

export interface Periodo { inicio: string; fim: string }
export interface Nome { id: number; nome: string }
export interface Limites { minimo: number; maximo: number }
export interface Material extends Nome, Limites { categoria: string; unidade: string; ativo: boolean }
export interface Posicao extends Limites { item: number; local: number; saldo: number }
export interface Movimento { dia: string; item: number; origem: number; quantidade: number; linhas: number }
export interface Lancamento {
  id: number; data: string; item: number; local?: number | null;
  origem: number; quantidade: number; lote?: string;
}
export interface Lancamentos { entradas: Lancamento[]; saidas: Lancamento[] }
interface Endereco {
  id: number; sala: string; idEstante?: number | null; andar: string;
  posicao: string; descricaoL?: string | null; ativo: boolean;
}
interface Lote { item: number; fornecedor: number; lote: string; validade: string; local: number | null }
interface Inventario {
  id: number; inicio: string; fim: string | null; status: string; local: number | null;
  divergencias: { item: number | null; local: number | null; sistema: number | null; fisico: number }[];
}
export interface Dados {
  hoje: string;
  itens: Material[];
  locais: Endereco[];
  estoques: Posicao[];
  entradas: Movimento[];
  saidas: Movimento[];
  setores: Nome[];
  fornecedores: (Nome & { uf: string | null; ativo: boolean })[];
  lotes: Lote[];
  inventarios: Inventario[];
}

// Dias civis do almoxarifado. Aritmética em UTC evita mudar o dia com fuso/horário de verão.
const DIA = 86_400_000;
export function dataLocal(agora = new Date()) {
  return new Date(agora.getTime() - agora.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function deslocar(data: string, dias: number) {
  return new Date(Date.parse(data) + dias * DIA).toISOString().slice(0, 10);
}
export function duracao(p: Periodo) {
  return (Date.parse(p.fim) - Date.parse(p.inicio)) / DIA + 1;
}
export function ultimos(dias: number, fim = dataLocal()): Periodo {
  return { inicio: deslocar(fim, 1 - dias), fim };
}
export function dataBR(data: string) { return data.slice(0, 10).split('-').reverse().join('/'); }

export function lancamentosLocais(b: BancoLocal, p: Periodo, itens?: ReadonlySet<number>): Lancamentos {
  const setor = new Map(b.funcionarios.map(f => [f.idFuncionario, f.idSetor]));
  const noPeriodo = (data: string) => data.slice(0, 10) >= p.inicio && data.slice(0, 10) <= p.fim;
  const aceita = (id: number) => !itens || itens.has(id);
  return {
    entradas: b.entradas.filter(e => noPeriodo(e.dataHoraE) && aceita(e.idItem))
      .map(e => ({ id: e.idEntrada, data: e.dataHoraE, item: e.idItem, local: e.idLocalizacao,
        origem: e.idFornecedor ?? 0, quantidade: e.quantidade, lote: e.lote })),
    saidas: b.requisicoes.filter(r => r.baixaAplicada && noPeriodo(r.dataHoraS)).flatMap(r =>
      r.itens.filter(i => aceita(i.idItem)).map(i => ({ id: r.idRequisicao, data: r.dataHoraS,
        item: i.idItem, local: i.idLocalizacao, origem: setor.get(r.idFuncionario) ?? 0,
        quantidade: i.quantidadeS })))
  };
}

// O modo demonstração usa uma única leitura local, sem acessar a API.
export function dadosLocais(b: BancoLocal, p: Periodo, hoje = dataLocal()): Dados {
  const anterior = deslocar(p.inicio, -duracao(p));
  const limite = deslocar(hoje, 30);
  const categorias = new Map(b.categorias.map(c => [c.idCategoria, c.tipo]));
  const setor = new Map(b.funcionarios.map(f => [f.idFuncionario, f.idSetor]));
  const entradas: Movimento[] = [];
  const saidas: Movimento[] = [];
  const lotes = new Map<string, Lote>();
  for (const e of b.entradas) {
    const dia = e.dataHoraE.slice(0, 10);
    if (dia >= anterior && dia <= p.fim)
      entradas.push({ dia, item: e.idItem, origem: e.idFornecedor ?? 0, quantidade: e.quantidade, linhas: 1 });
    if (dia <= hoje && e.validade && e.validade >= hoje && e.validade <= limite) {
      const lote = { item: e.idItem, local: e.idLocalizacao, fornecedor: e.idFornecedor ?? 0,
        lote: e.lote, validade: e.validade };
      lotes.set(JSON.stringify(lote), lote);
    }
  }
  for (const r of b.requisicoes) {
    const dia = r.dataHoraS.slice(0, 10);
    if (!r.baixaAplicada || dia < anterior || dia > p.fim) continue;
    for (const i of r.itens)
      saidas.push({ dia, item: i.idItem, origem: setor.get(r.idFuncionario) ?? 0,
        quantidade: i.quantidadeS, linhas: 1 });
  }
  return {
    hoje, entradas, saidas, lotes: [...lotes.values()],
    itens: b.itens.map(i => ({ id: i.idItem, nome: i.descricaoItem, unidade: i.unidade,
      categoria: categorias.get(i.idCategoria) ?? 'Sem categoria', ativo: i.statusIt === 'A',
      minimo: i.iMinimo ?? 0, maximo: i.iMaximo ?? 0 })),
    locais: b.localizacoes.map(l => ({ id: l.idLocalizacao, sala: l.sala, idEstante: l.idEstante, andar: l.andar,
      posicao: l.posicao, descricaoL: l.descricaoL, ativo: l.statusL === 'A' })),
    estoques: b.itens.flatMap(i => (i.estoques ?? []).map(e => ({ item: i.idItem, local: e.idLocalizacao,
      minimo: e.eMinimo, maximo: e.eMaximo, saldo: e.saldo }))),
    setores: b.setores.map(s => ({ id: s.idSetor, nome: s.nomeSetor })),
    fornecedores: b.fornecedores.map(f => ({ id: f.idFornecedor, nome: f.nomeFo,
      uf: f.endereco?.estado, ativo: f.statusFo === 'A' })),
    inventarios: b.inventarios.filter(i => i.status !== 'cancelado' &&
      (!i.dataFim || (i.dataInicio.slice(0, 10) >= p.inicio && i.dataInicio.slice(0, 10) <= p.fim)))
      .map(i => ({ id: i.idInventario, inicio: i.dataInicio, fim: i.dataFim,
        status: i.dataFim ? 'F' : 'A', local: null,
        divergencias: i.divergencias.map(d => ({ item: d.idItem, local: d.idLocalizacao ?? null,
          sistema: d.saldoSistema, fisico: d.quantidadeContada })) }))
  };
}
