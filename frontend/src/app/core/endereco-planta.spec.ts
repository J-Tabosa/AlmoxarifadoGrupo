import { decodificarLocal, rotuloLocal } from './endereco-planta';
describe('Endereços gerados da planta', () => {
  it('prioriza os atributos numéricos sem confundir andar, estante ou ID do endereço', () => {
    const l = decodificarLocal({ idLocalizacao: 90, sala: '2', andar: '6', posicao: '5',
      statusL: 'a', grupoNumero: 2, idEstante: 3, andarNumero: 6, posicaoNumero: 5 });
    expect(l.statusL).toBe('A');
    expect(l.prateleira).toBe(6);
    expect(l.posicaoInterna).toBe(5);
    expect(rotuloLocal(l)).toBe('ID 90 · Grupo 2 / Estante 3 / Andar 6 / Posição 5');
  });

  it('distingue ID lógico de estante e ID real da localização', () => {
    const l = decodificarLocal({ idLocalizacao: 320, sala: '@000', andar: '001S', posicao: '0501', statusL: 'A' });
    expect(l.idLocalizacao).toBe(320);
    expect(l.idEstante).toBe(64);
    expect(l.grupoKey).toBe('central');
    expect(l.prateleira).toBe(5);
    expect(l.posicaoInterna).toBe(1);
  });
  it('decodifica grupos e posições adicionais', () => {
    const l = decodificarLocal({ idLocalizacao: 500, sala: '@01T', andar: '001T', posicao: '020Z', statusL: 'A' });
    expect(l.grupoKey).toBe('grupo-65');
    expect(l.idEstante).toBe(65);
    expect(l.prateleira).toBe(2);
    expect(l.posicaoInterna).toBe(35);
  });
  it('não atribui endereços legados a estantes', () => {
    const l = { idLocalizacao: 3, sala: 'A', andar: '01', posicao: '002', statusL: 'A' };
    expect(decodificarLocal(l)).toEqual(l);
  });
});
