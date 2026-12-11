// Regras comuns aos anexos, usadas tanto pela API integrada quanto pelo modo demo.
const crypto = require('crypto');
const { fail } = require('../utils/http');
const { processarArquivo, detectarTipo } = require('./ocr/ocrService');

const MAX_ANEXOS_POR_CHAMADO = 10;
const STATUS_CHAMADO_SEM_ANEXO = ['FECHADO'];

// Remove caminho, caracteres de controle e símbolos que quebram cabeçalhos HTTP.
function nomeSeguro(nome, tipoMime) {
 const base = String(nome || '').split(/[\\/]/).pop()
  .normalize('NFC')
  .replace(/[\u0000-\u001F\u007F"<>:|?*]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(-200);
 if (base && base !== '.' && base !== '..') return base;
 const extensao = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[tipoMime] || 'bin';
 return 'anexo.' + extensao;
}

function resultadoFalhou(tipoMime) {
 return {
  tipoMime,
  statusOcr: 'FALHOU',
  metodoOcr: null,
  confiancaOcr: null,
  paginasTotais: null,
  paginasProcessadas: null,
  textoExtraido: null,
  dados: {
   tipoDocumento: null, tombamentos: [], ordensServico: [], numerosSerie: [], datas: [], conclusaoLaudo: null,
   resumo: 'Nao foi possivel ler o arquivo agora. O anexo foi recebido e pode ser analisado manualmente.'
  }
 };
}

/**
 * Valida o arquivo recebido pelo multer e roda o OCR.
 * Arquivo inválido gera erro 4xx. Falha interna do OCR (ou demora) não perde o
 * anexo: o resultado volta com statusOcr = 'FALHOU' para revisão manual.
 */
async function analisarArquivo(file) {
 if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) throw fail(400, 'Envie o arquivo no campo "arquivo".');
 const tipoMime = detectarTipo(file.buffer);
 if (!tipoMime) throw fail(415, 'Formato nao suportado. Envie PDF, PNG, JPEG ou WEBP.');
 let ocr;
 try {
  ocr = await processarArquivo(file.buffer);
 } catch (erro) {
  if (erro?.statusCode && erro.statusCode < 500) throw erro;
  console.error('Falha no OCR:', erro?.code || erro?.name || 'ERRO');
  ocr = resultadoFalhou(tipoMime);
 }
 return {
  ...ocr,
  nomeArquivo: nomeSeguro(file.originalname, tipoMime),
  tamanhoBytes: file.buffer.length,
  sha256: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  conteudo: file.buffer
 };
}

// Resposta do preview: o mesmo resultado, sem o conteúdo binário.
function resumoPreview(analise) {
 const { conteudo, sha256, ...publico } = analise;
 return publico;
}

function enviarDownload(res, { nomeArquivo, tipoMime, conteudo }) {
 const ascii = nomeArquivo.normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '') || 'anexo';
 res.set({
  'Content-Type': tipoMime,
  'Content-Length': String(conteudo.length),
  'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nomeArquivo)}`,
  'Cache-Control': 'private, no-store'
 });
 res.end(conteudo);
}

module.exports = { analisarArquivo, resumoPreview, enviarDownload, nomeSeguro, MAX_ANEXOS_POR_CHAMADO, STATUS_CHAMADO_SEM_ANEXO };
