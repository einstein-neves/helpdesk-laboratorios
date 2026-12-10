const multer = require('multer');
const { fail } = require('../utils/http');

const TAMANHO_MAXIMO = 10 * 1024 * 1024; // 10 MB, mesmo limite do CHECK no banco

// Recebe um único arquivo no campo "arquivo" (multipart/form-data) e o mantém
// em memória: ele vai direto para o OCR e depois para o banco, sem tocar o disco.
const receber = multer({
 storage: multer.memoryStorage(),
 defParamCharset: 'utf8',
 limits: { fileSize: TAMANHO_MAXIMO, files: 1, fields: 10, parts: 11, fieldSize: 1024 }
}).single('arquivo');

const MENSAGENS = {
 LIMIT_FILE_SIZE: [413, 'Arquivo maior que 10 MB.'],
 LIMIT_FILE_COUNT: [400, 'Envie apenas um arquivo por vez.'],
 LIMIT_UNEXPECTED_FILE: [400, 'Envie o arquivo no campo "arquivo".'],
 LIMIT_PART_COUNT: [400, 'Formulario com campos demais.'],
 LIMIT_FIELD_COUNT: [400, 'Formulario com campos demais.'],
 LIMIT_FIELD_VALUE: [400, 'Campo do formulario muito grande.']
};

function uploadArquivo(req, res, next) {
 if (!req.is('multipart/form-data')) return next(fail(415, 'Envie o arquivo como multipart/form-data no campo "arquivo".'));
 receber(req, res, erro => {
  if (!erro) return next();
  const [status, mensagem] = MENSAGENS[erro.code] || [400, 'Upload invalido.'];
  next(fail(status, mensagem));
 });
}

module.exports = { uploadArquivo, TAMANHO_MAXIMO };
