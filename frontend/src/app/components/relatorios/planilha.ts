import { strToU8, zip } from 'fflate';
import type { Celula } from './detalhes';

export interface Folha {
  nome: string;
  titulo: string;
  contexto: string;
  colunas: string[];
  linhas: Celula[][];
}

export interface Grafico {
  titulo: string;
  tipo: 'barras' | 'linha';
  fonte: Folha;
  colunaRotulos: number;
  colunasValores: { coluna: number; cor: string }[];
  inicio?: number;
  fim?: number;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const PLANILHA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELACAO = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACOTE = 'http://schemas.openxmlformats.org/package/2006';
const DESENHO = 'http://schemas.openxmlformats.org/drawingml/2006';
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CABECALHO = 4;
const caracteres: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const xml = (valor: string) => valor.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/[&<>"]/g, c => caracteres[c]);

function coluna(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : coluna(Math.floor(i / 26) - 1) + coluna(i % 26);
}

function relacoes(itens: [string, string][]) {
  return '<Relationships xmlns="' + PACOTE + '/relationships">' +
    itens.map(([tipo, url], i) =>
      `<Relationship Id="rId${i + 1}" Type="${RELACAO}/${tipo}" Target="${url}"/>`).join('') + '</Relationships>';
}

function textoCelula(ref: string, valor: string, estilo: number) {
  return `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${xml(valor.slice(0, 32767))}</t></is></c>`;
}

function celula(valor: Celula, i: number, j: number, nome: string) {
  const ref = coluna(j) + i;
  if (valor == null) return '';
  const listrada = (i - CABECALHO) % 2 === 0;
  if (typeof valor === 'number')
    return Number.isFinite(valor) ? `<c r="${ref}"${listrada ? ' s="5"' : ''}><v>${valor}</v></c>` : '';
  const hora = nome === 'Data e hora';
  if ((hora || ['Dia', 'Validade', 'Início'].includes(nome)) && /^\d{4}-\d{2}-\d{2}/.test(valor)) {
    // O horário é civil, como no banco. Converte para serial Excel sem aplicar o fuso do navegador.
    const tempo = Date.parse(valor.slice(0, 10) + 'T' + (hora ? (valor.slice(11, 19) || '00:00:00') : '00:00:00') + 'Z');
    if (Number.isFinite(tempo) && tempo >= Date.UTC(1900, 2, 1))
      return `<c r="${ref}" s="${hora ? 4 : 3}"><v>${tempo / 86400000 + 25569}</v></c>`;
  }
  return textoCelula(ref, valor, listrada ? 5 : 0);
}

function folhaXml(f: Folha, desenho: boolean) {
  const largura = f.colunas.map((c, j) => {
    const maior = f.linhas.slice(0, 160).reduce((n, l) => Math.max(n, String(l[j] ?? '').length), c.length);
    return `<col min="${j + 1}" max="${j + 1}" width="${Math.min(52, Math.max(13, maior + 3))}" customWidth="1"/>`;
  }).join('');
  const dados = f.linhas.map((l, k) => {
    const i = k + CABECALHO + 1;
    return `<row r="${i}">${l.map((c, j) => celula(c, i, j, f.colunas[j])).join('')}</row>`;
  }).join('');
  const titulos = f.colunas.map((c, j) => textoCelula(coluna(j) + CABECALHO, c, 2)).join('');
  return `<worksheet xmlns="${PLANILHA}" xmlns:r="${RELACAO}"><sheetViews><sheetView workbookViewId="0" showGridLines="0">` +
    (desenho ? '' : `<pane ySplit="${CABECALHO}" topLeftCell="A${CABECALHO + 1}" activePane="bottomLeft" state="frozen"/>`) +
    '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/>' +
    (largura ? '<cols>' + largura + '</cols>' : '') +
    `<sheetData><row r="1" ht="24" customHeight="1">${textoCelula('A1', f.titulo, 1)}</row>` +
    `<row r="2" ht="21" customHeight="1">${textoCelula('A2', f.contexto, 0)}</row>` +
    `<row r="${CABECALHO}" ht="22" customHeight="1">${titulos}</row>${dados}</sheetData>` +
    (desenho ? '<drawing r:id="rId1"/>' : f.linhas.length ? '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>' : '') +
    '</worksheet>';
}

function tabelaXml(f: Folha, id: number) {
  const nome = 'Relatorio' + id;
  const ref = `A${CABECALHO}:${coluna(f.colunas.length - 1)}${CABECALHO + f.linhas.length}`;
  return `<table xmlns="${PLANILHA}" id="${id}" name="${nome}" displayName="${nome}" ref="${ref}" totalsRowShown="0">` +
    `<autoFilter ref="${ref}"/><tableColumns count="${f.colunas.length}">` +
    f.colunas.map((c, i) => `<tableColumn id="${i + 1}" name="${xml(c)}"/>`).join('') +
    '</tableColumns><tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>';
}

const estilos = `<styleSheet xmlns="${PLANILHA}">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/></numFmts>
<fonts count="3"><font><sz val="10"/><color rgb="FF252A33"/><name val="Calibri"/></font>
<font><b/><sz val="16"/><color rgb="FF344E79"/><name val="Calibri"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF344E79"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1F4F8"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function graficoXml(g: Grafico) {
  const inicio = g.inicio ?? 0;
  const linhas = g.fonte.linhas.slice(inicio, g.fim);
  const primeira = CABECALHO + 1 + inicio;
  const ultima = primeira + linhas.length - 1;
  const referencia = (j: number) => xml(`'${g.fonte.nome}'!$${coluna(j)}$${primeira}:$${coluna(j)}$${ultima}`);
  const pontos = (j: number) => linhas.map((l, i) => `<c:pt idx="${i}"><c:v>${xml(String(l[j] ?? ''))}</c:v></c:pt>`).join('');
  const barras = g.tipo === 'barras';
  const series = g.colunasValores.map(({ coluna, cor }, i) => {
    const corSolida = `<a:solidFill><a:srgbClr val="${cor}"/></a:solidFill>`;
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${xml(g.fonte.colunas[coluna])}</c:v></c:tx>` +
      `<c:spPr>${barras ? corSolida : '<a:ln w="28575">' + corSolida + '</a:ln>'}</c:spPr>` +
      (barras ? '' : '<c:marker><c:symbol val="none"/></c:marker>') +
      `<c:cat><c:strRef><c:f>${referencia(g.colunaRotulos)}</c:f><c:strCache><c:ptCount val="${linhas.length}"/>${pontos(g.colunaRotulos)}</c:strCache></c:strRef></c:cat>` +
      `<c:val><c:numRef><c:f>${referencia(coluna)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${linhas.length}"/>${pontos(coluna)}</c:numCache></c:numRef></c:val></c:ser>`;
  }).join('');
  const tipo = barras ? 'barChart' : 'lineChart';
  const escala = (ordem: string) => `<c:scaling><c:orientation val="${ordem}"/></c:scaling>`;
  const eixoCat = '<c:catAx><c:axId val="1"/>' + escala(barras ? 'maxMin' : 'minMax') +
    `<c:axPos val="${barras ? 'l' : 'b'}"/><c:tickLblPos val="nextTo"/><c:crossAx val="2"/><c:crosses val="autoZero"/>` +
    `<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:tickLblSkip val="${barras ? 1 : Math.max(1, Math.ceil(linhas.length / 8))}"/></c:catAx>`;
  const eixoVal = '<c:valAx><c:axId val="2"/>' + escala('minMax') +
    `<c:axPos val="${barras ? 'b' : 'l'}"/><c:majorGridlines/><c:tickLblPos val="nextTo"/><c:crossAx val="1"/>` +
    `<c:crosses val="${barras ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
  return `<c:chartSpace xmlns:c="${DESENHO}/chart" xmlns:a="${DESENHO}/main"><c:lang val="pt-BR"/><c:chart>` +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${xml(g.titulo)}</a:t></a:r></a:p></c:rich></c:tx></c:title>` +
    `<c:plotArea><c:layout/><c:${tipo}>` + (barras ? '<c:barDir val="bar"/><c:grouping val="clustered"/>' : '<c:grouping val="standard"/>') +
    series + `<c:axId val="1"/><c:axId val="2"/></c:${tipo}>${eixoCat}${eixoVal}</c:plotArea>` +
    (g.colunasValores.length > 1 ? '<c:legend><c:legendPos val="b"/></c:legend>' : '') +
    '<c:plotVisOnly val="1"/></c:chart></c:chartSpace>';
}

function desenhoXml(graficos: Grafico[]) {
  let linha = 3;
  const posicao = (tipo: string, col: number, row: number) => `<xdr:${tipo}><xdr:col>${col}</xdr:col>` +
    `<xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:${tipo}>`;
  return `<xdr:wsDr xmlns:xdr="${DESENHO}/spreadsheetDrawing" xmlns:a="${DESENHO}/main" xmlns:r="${RELACAO}">` +
    graficos.map((g, i) => {
      const origem = linha;
      linha += g.tipo === 'barras' ? Math.max(15, (g.fim ?? g.fonte.linhas.length) - (g.inicio ?? 0) + 5) : 18;
      return `<xdr:twoCellAnchor>${posicao('from', 0, origem)}${posicao('to', 14, linha++)}<xdr:graphicFrame macro="">` +
        `<xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 1}" name="${xml(g.titulo)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
        `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${DESENHO}/chart">` +
        `<c:chart xmlns:c="${DESENHO}/chart" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame>` +
        '<xdr:clientData/></xdr:twoCellAnchor>';
    }).join('') + '</xdr:wsDr>';
}

export async function planilha(folhas: Folha[], graficos: Grafico[]): Promise<Blob> {
  if (folhas.some(f => f.linhas.length + CABECALHO > 1048576))
    throw new Error('O intervalo ultrapassa o limite de linhas do Excel. Use um período menor.');
  const arquivos: Record<string, Uint8Array> = {};
  const tipos: [string, string][] = [];
  const gravar = (nome: string, conteudo: string, tipo?: string) => {
    arquivos[nome] = strToU8(XML + conteudo);
    if (tipo) tipos.push([nome, tipo]);
  };
  const temGraficos = graficos.length > 0;
  const abas = temGraficos ? [...folhas, { nome: 'Gráficos', titulo: 'Gráficos',
    contexto: folhas[0].contexto, colunas: [], linhas: [] }] : folhas;
  const tipoPlanilha = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const tipoDesenho = 'application/vnd.openxmlformats-officedocument.drawing';
  gravar('_rels/.rels', relacoes([['officeDocument', 'xl/workbook.xml']]));
  gravar('xl/workbook.xml', `<workbook xmlns="${PLANILHA}" xmlns:r="${RELACAO}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>` +
    abas.map((f, i) => `<sheet name="${xml(f.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>',
    tipoPlanilha + 'sheet.main+xml');
  gravar('xl/_rels/workbook.xml.rels', relacoes([
    ...abas.map((_, i): [string, string] => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']
  ]));
  gravar('xl/styles.xml', estilos, tipoPlanilha + 'styles+xml');
  abas.forEach((f, i) => {
    const id = i + 1;
    gravar(`xl/worksheets/sheet${id}.xml`, folhaXml(f, temGraficos && f.nome === 'Gráficos'), tipoPlanilha + 'worksheet+xml');
    if (f.linhas.length) {
      gravar(`xl/worksheets/_rels/sheet${id}.xml.rels`, relacoes([['table', `../tables/table${id}.xml`]]));
      gravar(`xl/tables/table${id}.xml`, tabelaXml(f, id), tipoPlanilha + 'table+xml');
    }
  });
  if (temGraficos) {
    gravar(`xl/worksheets/_rels/sheet${abas.length}.xml.rels`, relacoes([['drawing', '../drawings/drawing1.xml']]));
    gravar('xl/drawings/drawing1.xml', desenhoXml(graficos), tipoDesenho + '+xml');
    gravar('xl/drawings/_rels/drawing1.xml.rels', relacoes(graficos.map((_, i) => ['chart', `../charts/chart${i + 1}.xml`])));
    graficos.forEach((g, i) => gravar(`xl/charts/chart${i + 1}.xml`, graficoXml(g), tipoDesenho + 'ml.chart+xml'));
  }
  gravar('[Content_Types].xml', `<Types xmlns="${PACOTE}/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
    tipos.map(([nome, tipo]) => `<Override PartName="/${nome}" ContentType="${tipo}"/>`).join('') + '</Types>');
  const bytes = await new Promise<Uint8Array>((resolver, rejeitar) =>
    zip(arquivos, { level: 4 }, (erro, dados) => erro ? rejeitar(erro) : resolver(dados)));
  return new Blob([new Uint8Array(bytes)], { type: MIME });
}
