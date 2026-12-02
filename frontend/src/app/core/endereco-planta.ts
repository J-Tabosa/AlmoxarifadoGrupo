import { LocalizacaoModel } from '../models/localizacao.model';

// Códigos de 4 caracteres do MWB: @ + grupo base36, ID da estante base36,
// dois dígitos da prateleira + dois dígitos base36 da posição.
export function decodificarLocal(l: LocalizacaoModel): LocalizacaoModel {
  if (!/^@[0-9A-Z]{3}$/.test(l.sala) || !/^[0-9A-Z]{4}$/.test(l.andar) ||
      !/^\d{2}[0-9A-Z]{2}$/.test(l.posicao)) return l;
  const grupo = parseInt(l.sala.slice(1),36), estante = parseInt(l.andar,36);
  const prateleira = Number(l.posicao.slice(0,2)), posicao = parseInt(l.posicao.slice(2),36);
  if (estante < 1 || prateleira < 1 || prateleira > 30 || posicao < 1) return l;
  return { ...l, grupoKey: grupo === 0 ? 'central' : 'grupo-' + grupo,
    idEstante: estante, prateleira, posicaoInterna: posicao };
}
