import { normalizarPesquisa, dataHoraLocal } from './formulario';
describe('Funções dos formulários', () => {
  it('pesquisa sem acentos e sem diferenciar maiúsculas', () => {
    expect(normalizarPesquisa('  ÁGUA  ')).toBe('agua');
    expect(normalizarPesquisa(null)).toBe('');
  });
  it('mantém data e horário local', () => {
    expect(dataHoraLocal('2026-12-09T14:30:00')).toBe('2026-12-09T14:30');
    expect(dataHoraLocal('data inválida')).toBe('data inválida');
  });
});
