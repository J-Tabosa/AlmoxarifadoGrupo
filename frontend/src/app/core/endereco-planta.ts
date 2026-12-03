import { LocalizacaoModel } from '../models/localizacao.model';

// Coordenadas numéricas são a fonte oficial da API. O decodificador legado
// só existe para leitura de respostas antigas e não cria novos códigos.
export function decodificarLocal(l: LocalizacaoModel): LocalizacaoModel {
  l = { ...l, statusL: l.statusL?.trim().toUpperCase() };
  if ([l.grupoNumero, l.idEstante, l.andarNumero, l.posicaoNumero].every(n => Number.isSafeInteger(n) && n! > 0)) {
    return { ...l, prateleira: l.andarNumero!, posicaoInterna: l.posicaoNumero! };
  }
  if (!/^@[0-9A-Z]{3}$/.test(l.sala) || !/^[0-9A-Z]{4}$/.test(l.andar) ||
      !/^\d{2}[0-9A-Z]{2}$/.test(l.posicao)) return l;
  const grupo = parseInt(l.sala.slice(1),36), estante = parseInt(l.andar,36);
  const prateleira = Number(l.posicao.slice(0,2)), posicao = parseInt(l.posicao.slice(2),36);
  if (estante < 1 || prateleira < 1 || prateleira > 30 || posicao < 1) return l;
  return { ...l, grupoKey: grupo === 0 ? 'central' : 'grupo-' + grupo,
    idEstante: estante, prateleira, posicaoInterna: posicao };
}

export function rotuloLocal(l: LocalizacaoModel): string {
  const id = 'ID ' + l.idLocalizacao;
  if (l.grupoNumero != null && l.idEstante != null && l.prateleira != null && l.posicaoInterna != null)
    return id + ' · Grupo ' + l.grupoNumero + ' / Estante ' + l.idEstante +
      ' / Andar ' + l.prateleira + ' / Posição ' + l.posicaoInterna;
  const endereco = l.descricaoL || [l.sala, l.andar, l.posicao].filter(Boolean).join(' / ');
  return endereco ? id + ' · ' + endereco : id;
}
