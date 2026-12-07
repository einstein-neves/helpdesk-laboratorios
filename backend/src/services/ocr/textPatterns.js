// Detecção de dados úteis no texto extraído pelo OCR.
// Adaptado do módulo de OCR do SIGAC (detectTextPatterns): lá ele procurava
// horas, nome e instituição em certificados; aqui procura o que interessa a um
// chamado de laboratório: tombamento/patrimônio, ordem de serviço, número de
// série, datas e o tipo do documento (laudo, OS, nota fiscal...).

const MAX_ITENS = 20;

// Remove acentos e espaços repetidos para comparar sem depender da grafia.
function normalizarParaBusca(texto) {
 return String(texto || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/[ \t]+/g, ' ')
  .trim();
}

// Mantém o texto original legível: une espaços, mas preserva quebras de linha.
function limparTexto(texto) {
 return String(texto || '')
  .replace(/\r\n?/g, '\n')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/[ \t]+/g, ' ')
  .replace(/ *\n */g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();
}

function unicos(valores) {
 const vistos = new Set();
 const resultado = [];
 for (const valor of valores) {
  const chave = valor.toUpperCase();
  if (!valor || vistos.has(chave)) continue;
  vistos.add(chave);
  resultado.push(valor);
  if (resultado.length >= MAX_ITENS) break;
 }
 return resultado;
}

function coletar(texto, padrao, tratar) {
 const valores = [];
 for (const match of texto.matchAll(padrao)) {
  const valor = tratar(match[1]);
  if (valor) valores.push(valor);
 }
 return unicos(valores);
}

// Número de tombamento/patrimônio: só dígitos (pontos e espaços são ruído do
// documento ou do OCR), opcionalmente com barra/hífen de ano ou dígito verificador.
function tratarCodigoNumerico(valor) {
 const limpo = String(valor || '').trim().replace(/[.\s]/g, '').replace(/[-/]+$/, '');
 if (!/^\d[\d/-]{2,19}$/.test(limpo)) return '';
 const digitos = limpo.replace(/\D/g, '');
 if (digitos.length < 3 || digitos.length > 15) return '';
 return limpo;
}

function tratarCodigoAlfanumerico(valor) {
 const limpo = String(valor || '').trim().replace(/[.,;:]+$/, '');
 if (!/^[A-Z0-9][A-Z0-9/-]{2,29}$/i.test(limpo) || !/\d/.test(limpo)) return '';
 return limpo.toUpperCase();
}

// "Nº", "No.", "Num.", "#" e ":" aparecem entre o rótulo e o número.
const SEPARADOR = String.raw`\s*(?:[nN](?:[ºo°]|um(?:ero)?)?\.?\s*|#\s*)?[:\-]?\s*`;
const NUMERO = String.raw`(\d[\d./-]{1,24}\d|\d{3,})`;
const CODIGO_OS = String.raw`([A-Z]{0,4}-?\d[\d/-]{1,19})`;

const PADRAO_TOMBAMENTO = new RegExp(
 String.raw`\b(?:tombamentos?|tomb\.?|patrimonios?|patrim\.?|pat\.|plaqueta|bem\s+patrimonial)` + SEPARADOR + NUMERO,
 'gi'
);
const PADRAO_ORDEM_SERVICO = new RegExp(
 String.raw`\b(?:ordem\s+de\s+servico|o\.\s?s\.)` + SEPARADOR + CODIGO_OS,
 'gi'
);
// A sigla "OS" sem pontos só vale em maiúsculas, para não confundir com o artigo "os".
const PADRAO_SIGLA_OS = new RegExp(String.raw`\bOS\b` + SEPARADOR + CODIGO_OS, 'g');
const PADRAO_NUMERO_SERIE = new RegExp(
 String.raw`\b(?:numero\s+de\s+serie|n\.?\s*de\s+serie|serial(?:\s+number)?|s\/n|n\/s)` + String.raw`\s*[:\-]?\s*([A-Z0-9][A-Z0-9/-]{2,29})`,
 'gi'
);
const PADRAO_DATA = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g;

function coletarDatas(texto) {
 const datas = [];
 for (const [, d, m, a] of texto.matchAll(PADRAO_DATA)) {
  const dia = Number(d), mes = Number(m);
  const ano = a.length === 2 ? 2000 + Number(a) : Number(a);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12 || ano < 1990 || ano > 2100) continue;
  datas.push(`${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${ano}`);
 }
 return unicos(datas);
}

const TIPOS_DOCUMENTO = [
 { tipo: 'LAUDO_TECNICO', rotulo: 'laudo técnico', padrao: /\blaudo\b|\bparecer\s+tecnico\b|\bdiagnostico\s+tecnico\b/i },
 { tipo: 'ORDEM_SERVICO', rotulo: 'ordem de serviço', padrao: /\bordem\s+de\s+servico\b|\bo\.\s?s\.\s*(?:n|:|\d)/i },
 { tipo: 'NOTA_FISCAL', rotulo: 'nota fiscal', padrao: /\bnota\s+fiscal\b|\bdanfe\b|\bnf-?e\b/i },
 { tipo: 'TERMO_PATRIMONIAL', rotulo: 'termo patrimonial', padrao: /\btermo\s+de\s+(?:responsabilidade|transferencia|baixa|recebimento)\b|\bfichas?\s+patrimonial\b/i }
];

// Trecho do laudo que costuma trazer a conclusão do técnico. Procura no texto
// original (com acentos) para devolver a frase como foi escrita.
function extrairConclusao(texto) {
 const match = texto.normalize('NFC').match(/(?:^|[^\p{L}])(?:conclus[aã]o|diagn[oó]stico|parecer(?:\s+t[eé]cnico)?|defeito\s+(?:constatado|apresentado)|causa\s+prov[aá]vel)\s*[:\-]\s*([^\n]{5,300})/iu);
 return match ? match[1].trim() : '';
}

function juntarLista(itens) {
 if (itens.length <= 1) return itens[0] || '';
 return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function montarResumo({ tipoDocumento, rotuloTipo, tombamentos, ordensServico, numerosSerie, datas, texto }) {
 if (!texto) return 'Nenhum texto foi encontrado no arquivo. O chamado segue para análise manual.';
 const achados = [];
 if (tombamentos.length) achados.push(`${tombamentos.length === 1 ? 'o tombamento' : 'os tombamentos'} ${juntarLista(tombamentos)}`);
 if (ordensServico.length) achados.push(`${ordensServico.length === 1 ? 'a ordem de serviço' : 'as ordens de serviço'} ${juntarLista(ordensServico)}`);
 if (numerosSerie.length) achados.push(`${numerosSerie.length === 1 ? 'o número de série' : 'os números de série'} ${juntarLista(numerosSerie)}`);
 if (datas.length) achados.push(`${datas.length === 1 ? 'a data' : 'as datas'} ${juntarLista(datas)}`);
 const inicio = tipoDocumento === 'OUTRO' ? '' : `O documento parece ser um(a) ${rotuloTipo}. `;
 return achados.length
  ? `${inicio}O OCR encontrou ${juntarLista(achados)}.`
  : `${inicio}O texto foi extraído, mas nenhum tombamento, ordem de serviço ou número de série foi identificado.`;
}

function detectarDados(textoOriginal) {
 const texto = limparTexto(textoOriginal);
 const ascii = normalizarParaBusca(texto);
 const tombamentos = coletar(ascii, PADRAO_TOMBAMENTO, tratarCodigoNumerico);
 const todasOs = unicos([
  ...coletar(ascii, PADRAO_ORDEM_SERVICO, tratarCodigoAlfanumerico),
  ...coletar(ascii, PADRAO_SIGLA_OS, tratarCodigoAlfanumerico)
 ]);
 // "OS-2026/0042" também casa como "OS" + "2026/0042"; fica só a versão completa.
 const ordensServico = todasOs.filter(valor => !todasOs.some(outro => outro !== valor && outro.endsWith(valor)));
 const numerosSerie = coletar(ascii, PADRAO_NUMERO_SERIE, tratarCodigoAlfanumerico)
  .filter(valor => !tombamentos.includes(valor));
 const datas = coletarDatas(ascii);
 const encontrado = TIPOS_DOCUMENTO.find(item => item.padrao.test(ascii));
 const tipoDocumento = encontrado ? encontrado.tipo : 'OUTRO';
 const conclusao = tipoDocumento === 'LAUDO_TECNICO' ? extrairConclusao(texto) : '';
 return {
  tipoDocumento,
  tombamentos,
  ordensServico,
  numerosSerie,
  datas,
  conclusaoLaudo: conclusao || null,
  resumo: montarResumo({ tipoDocumento, rotuloTipo: encontrado?.rotulo, tombamentos, ordensServico, numerosSerie, datas, texto })
 };
}

// Texto sem acentos e em minúsculas, gravado à parte para a busca no banco.
function textoParaBusca(texto) {
 return normalizarParaBusca(texto).toLowerCase();
}

module.exports = { detectarDados, limparTexto, normalizarParaBusca, textoParaBusca };
