// Pesquisa sem acentos e conversão de datas para os campos datetime-local.
export function normalizarPesquisa(valor: string | null | undefined): string {
  return (valor ?? '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR').trim();
}

export function dataHoraLocal(valor?: string): string {
  const data = valor ? new Date(valor) : new Date();
  if (Number.isNaN(data.getTime())) return (valor ?? '').slice(0, 16);
  const local = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
