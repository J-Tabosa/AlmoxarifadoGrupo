import { decodificarLocal } from './endereco-planta';
describe('Endereços gerados da planta', () => {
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
