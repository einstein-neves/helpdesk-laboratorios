// Serviço de OCR do backend.
// Reaproveita o fluxo do módulo js/ocr.js do SIGAC, que rodava no navegador:
//  1. PDF com camada de texto -> lê o texto direto (rápido e exato);
//  2. PDF escaneado (sem texto) -> renderiza a página como imagem e passa no OCR;
//  3. Imagem (foto) -> OCR direto.
// Diferenças em relação ao SIGAC: roda no servidor, lê todas as páginas (até o
// limite configurado, não só a primeira) e usa o dicionário de português instalado
// pelo npm (@tesseract.js-data/por), sem baixar nada de CDN.
const path = require('path');
const { imageSize } = require('image-size');
const { fail } = require('../../utils/http');
const { detectarDados, limparTexto } = require('./textPatterns');

const TIPOS_ACEITOS = Object.freeze({
 'application/pdf': 'PDF',
 'image/png': 'PNG',
 'image/jpeg': 'JPEG',
 'image/webp': 'WEBP'
});
const MAX_TEXTO = 100000;
const MIN_TEXTO_PAGINA = 30; // mesmo critério do SIGAC para considerar a camada de texto útil

function numeroEnv(nome, padrao, min, max) {
 const bruto = process.env[nome];
 if (bruto === undefined || bruto === '') return padrao;
 const valor = Number(bruto);
 if (!Number.isInteger(valor) || valor < min || valor > max) throw new Error(`${nome} deve ser um inteiro entre ${min} e ${max}.`);
 return valor;
}
function configuracao() {
 return {
  maxPaginas: numeroEnv('OCR_MAX_PAGINAS', 5, 1, 50),
  timeoutMs: numeroEnv('OCR_TIMEOUT_MS', 120000, 5000, 600000),
  maxPixels: numeroEnv('OCR_MAX_PIXELS', 40000000, 1000000, 100000000)
 };
}

// Identifica o tipo pelo conteúdo (assinatura do arquivo), não pela extensão ou
// pelo Content-Type enviado pelo navegador, que podem ser falsificados.
function detectarTipo(buffer) {
 if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
 if (buffer.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
 if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
 if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
 if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
 return null;
}

// --- Tesseract: um único worker reaproveitado entre as requisições ---
let workerPromise = null;
function obterWorker() {
 if (!workerPromise) {
  workerPromise = (async () => {
   const { createWorker, OEM } = require('tesseract.js');
   const langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/por/package.json')), '4.0.0_best_int');
   return createWorker('por', OEM.LSTM_ONLY, { langPath, gzip: true, cacheMethod: 'none' });
  })();
  workerPromise.catch(() => { workerPromise = null; });
 }
 return workerPromise;
}
async function encerrarWorker() {
 const atual = workerPromise;
 workerPromise = null;
 if (atual) {
  try { await (await atual).terminate(); } catch { /* worker já encerrado */ }
 }
}
async function reconhecer(imagem) {
 const worker = await obterWorker();
 const { data } = await worker.recognize(imagem);
 return { texto: data.text || '', confianca: Number(data.confidence) || 0 };
}

// --- Imagens ---
function validarDimensoes(buffer, maxPixels) {
 let dimensoes;
 try { dimensoes = imageSize(buffer); } catch { throw fail(422, 'Imagem invalida ou corrompida.'); }
 if (!dimensoes.width || !dimensoes.height) throw fail(422, 'Imagem invalida ou corrompida.');
 if (dimensoes.width * dimensoes.height > maxPixels) throw fail(413, 'Imagem com resolucao muito alta para o OCR.');
}
async function extrairDeImagem(buffer, cfg) {
 validarDimensoes(buffer, cfg.maxPixels);
 const { texto, confianca } = await reconhecer(buffer);
 return { texto, metodo: 'OCR', confianca, paginasTotais: 1, paginasProcessadas: 1 };
}

// --- PDFs ---
let pdfjsPromise = null;
function carregarPdfjs() {
 pdfjsPromise ||= import('pdfjs-dist/legacy/build/pdf.mjs');
 return pdfjsPromise;
}
function textoDaPagina(conteudo) {
 let texto = '';
 for (const item of conteudo.items) {
  if (typeof item.str !== 'string') continue;
  texto += item.str + (item.hasEOL ? '\n' : ' ');
 }
 return texto;
}
async function renderizarPagina(documento, pagina, maxPixels) {
 const base = pagina.getViewport({ scale: 1 });
 // Escala 2x melhora o OCR; reduz se a página ficar grande demais.
 const escala = Math.min(2, Math.sqrt(maxPixels / (base.width * base.height)));
 const viewport = pagina.getViewport({ scale: escala });
 const largura = Math.max(1, Math.floor(viewport.width));
 const altura = Math.max(1, Math.floor(viewport.height));
 const { canvas, context } = documento.canvasFactory.create(largura, altura);
 try {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, largura, altura);
  await pagina.render({ canvas, canvasContext: context, viewport }).promise;
  return canvas.toBuffer('image/png');
 } finally {
  documento.canvasFactory.destroy({ canvas, context });
 }
}
// O pdf.js exige barra "/" no fim das pastas, inclusive no Windows.
function pastaComBarra(...partes) {
 return path.join(...partes).split(path.sep).join('/') + '/';
}
async function extrairDePdf(buffer, cfg) {
 const pdfjs = await carregarPdfjs();
 const pastaPdfjs = path.dirname(require.resolve('pdfjs-dist/package.json'));
 const tarefa = pdfjs.getDocument({
  data: new Uint8Array(buffer),
  isEvalSupported: false,
  disableFontFace: true,
  useSystemFonts: false,
  enableXfa: false,
  standardFontDataUrl: pastaComBarra(pastaPdfjs, 'standard_fonts'),
  cMapUrl: pastaComBarra(pastaPdfjs, 'cmaps'),
  cMapPacked: true,
  verbosity: 0
 });
 let documento;
 try {
  documento = await tarefa.promise;
 } catch (erro) {
  await tarefa.destroy().catch(() => {});
  if (erro?.name === 'PasswordException') throw fail(422, 'PDF protegido por senha nao e suportado.');
  throw fail(422, 'Arquivo PDF invalido ou corrompido.');
 }
 try {
  const paginasTotais = documento.numPages;
  const paginasProcessadas = Math.min(paginasTotais, cfg.maxPaginas);
  const textos = [];
  const confiancas = [];
  let usouTexto = false, usouOcr = false;
  for (let numero = 1; numero <= paginasProcessadas; numero++) {
   const pagina = await documento.getPage(numero);
   try {
    const camada = textoDaPagina(await pagina.getTextContent()).trim();
    if (camada.replace(/\s/g, '').length >= MIN_TEXTO_PAGINA) {
     textos.push(camada);
     confiancas.push(100);
     usouTexto = true;
    } else {
     const imagem = await renderizarPagina(documento, pagina, cfg.maxPixels);
     const { texto, confianca } = await reconhecer(imagem);
     textos.push(texto.trim());
     confiancas.push(confianca);
     usouOcr = true;
    }
   } finally {
    pagina.cleanup();
   }
  }
  const metodo = usouTexto && usouOcr ? 'MISTO' : usouOcr ? 'OCR' : 'TEXTO_PDF';
  const confianca = confiancas.length ? confiancas.reduce((a, b) => a + b, 0) / confiancas.length : 0;
  return { texto: textos.filter(Boolean).join('\n\n'), metodo, confianca, paginasTotais, paginasProcessadas };
 } finally {
  await tarefa.destroy().catch(() => {});
 }
}

function comTimeout(promessa, ms) {
 let timer;
 const limite = new Promise((resolve, reject) => {
  timer = setTimeout(() => reject(fail(504, 'O OCR demorou demais para processar o arquivo.')), ms);
 });
 return Promise.race([promessa, limite]).finally(() => clearTimeout(timer));
}

/**
 * Extrai o texto de um PDF ou imagem e identifica tombamento, OS, série e datas.
 * Lança erro com statusCode 4xx para arquivo inválido; erros inesperados sobem como 500.
 */
async function processarArquivo(buffer) {
 const tipoMime = detectarTipo(buffer);
 if (!tipoMime) throw fail(415, 'Formato nao suportado. Envie PDF, PNG, JPEG ou WEBP.');
 const cfg = configuracao();
 let resultado;
 try {
  resultado = await comTimeout(
   tipoMime === 'application/pdf' ? extrairDePdf(buffer, cfg) : extrairDeImagem(buffer, cfg),
   cfg.timeoutMs
  );
 } catch (erro) {
  // Um worker travado no timeout é descartado para não bloquear a fila.
  if (erro?.statusCode === 504) await encerrarWorker();
  throw erro;
 }
 const texto = limparTexto(resultado.texto).slice(0, MAX_TEXTO);
 return {
  tipoMime,
  statusOcr: texto ? 'CONCLUIDO' : 'SEM_TEXTO',
  metodoOcr: resultado.metodo,
  confiancaOcr: Math.round(Math.max(0, Math.min(100, resultado.confianca)) * 100) / 100,
  paginasTotais: resultado.paginasTotais,
  paginasProcessadas: resultado.paginasProcessadas,
  textoExtraido: texto,
  dados: detectarDados(texto)
 };
}

module.exports = { processarArquivo, detectarTipo, encerrarWorker, TIPOS_ACEITOS };
