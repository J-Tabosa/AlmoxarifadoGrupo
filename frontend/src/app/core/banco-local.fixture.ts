import { BancoLocal } from './banco-local.service';

// Somente para testes automatizados. A aplicação começa sem cadastros.
export function dadosDeTeste(): BancoLocal {
  return {
    setores: [
      { idSetor: 1, nomeSetor: 'Administrativo' },
      { idSetor: 2, nomeSetor: 'Manutenção' }
    ],
    categorias: [
      { idCategoria: 1, tipo: 'Material de expediente' },
      { idCategoria: 2, tipo: 'Material de limpeza' }
    ],
    funcionarios: [
      { idFuncionario: 1, idSetor: 2, nomeFu: 'Carlos Almeida', cargo: 'Almoxarife', statusFu: 'A' },
      { idFuncionario: 2, idSetor: 1, nomeFu: 'Mariana Santos', cargo: 'Solicitante', statusFu: 'A' },
      { idFuncionario: 3, idSetor: 2, nomeFu: 'Pedro Oliveira', cargo: 'Técnico de manutenção', statusFu: 'A' }
    ],
    itens: [
      { idItem: 1, idCategoria: 1, descricaoItem: 'Papel A4', unidade: 'PC', statusIt: 'A', estoques: [], saldoTotal: 0 },
      { idItem: 2, idCategoria: 2, descricaoItem: 'Detergente neutro', unidade: 'UN', statusIt: 'A', estoques: [], saldoTotal: 0 }
    ],
    fornecedores: [], localizacoes: [], requisicoes: [], entradas: [], inventarios: [], alertas: []
  };
}

export function prepararBancoDeTeste(): void {
  localStorage.setItem('almoxarifado.crud.local.v1', JSON.stringify(dadosDeTeste()));
}
