// Testes do OCR (Hilccer): detecção de dados, extração de PDF/imagem e rotas no modo demo.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'development';
process.env.DEMO_MODE = 'true';
process.env.DEMO_EMAIL = 'demo@localhost.test';
process.env.DEMO_PASSWORD = 'test-demo-password-long-enough';

const { detectarDados } = require('../src/services/ocr/textPatterns');
const ocr = require('../src/services/ocr/ocrService');
const { nomeSeguro } = require('../src/services/attachmentsService');
const arquivos = require('./helpers/arquivosOcr');

const LAUDO = [
 'LAUDO TECNICO',
 'Equipamento: Projetor Epson',
 'Patrimonio n 123456',
 'OS 2024-0153  Data: 12/03/2026',
 'Conclusao: lampada queimada'
];

const server = require('../src/app').listen(0, '127.0.0.1');
after(async () => {
 await ocr.encerrarWorker();
 await new Promise(resolve => server.close(resolve));
});

async function request(path, token, options = {}) {
 if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
 return fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
  ...options,
  headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options.headers }
 });
}
async function login() {
 const resposta = await request('/login', null, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: process.env.DEMO_EMAIL, senha: process.env.DEMO_PASSWORD })
 });
 return (await resposta.json()).data.session.access_token;
}
function formulario(buffer, nome, tipo) {
 const form = new FormData();
 form.append('arquivo', new Blob([buffer], { type: tipo }), nome);
 return form;
}

// --- Detecção de dados no texto ---

test('detecta tombamento, OS, série, datas e conclusão de laudo com acentos', () => {
 const dados = detectarDados([
  'Laudo Técnico nº 45',
  'Tombamento nº 012.345 e Patrimônio: 778899',
  'Ordem de Serviço Nº OS-2026/0042',
  'Número de série: X7K-99812',
  'Data: 5/3/2026 e 31/02/1980',
  'Conclusão: fonte de alimentação queimada'
 ].join('\n'));
 assert.equal(dados.tipoDocumento, 'LAUDO_TECNICO');
 assert.deepEqual(dados.tombamentos, ['012345', '778899']);
 assert.deepEqual(dados.ordensServico, ['OS-2026/0042']);
 assert.deepEqual(dados.numerosSerie, ['X7K-99812']);
 assert.deepEqual(dados.datas, ['05/03/2026']);
 assert.equal(dados.conclusaoLaudo, 'fonte de alimentação queimada');
 assert.match(dados.resumo, /laudo técnico/);
});

test('não confunde o artigo "os" com ordem de serviço', () => {
 const dados = detectarDados('Trocar os 120 cabos e os 300 conectores do laboratório');
 assert.deepEqual(dados.ordensServico, []);
 assert.equal(dados.tipoDocumento, 'OUTRO');
});

test('texto vazio gera resumo de análise manual', () => {
 const dados = detectarDados('');
 assert.deepEqual(dados.tombamentos, []);
 assert.match(dados.resumo, /análise manual/);
});

test('reconhece nota fiscal e ordem de serviço como tipo de documento', () => {
 assert.equal(detectarDados('DANFE - Nota Fiscal eletronica 000123').tipoDocumento, 'NOTA_FISCAL');
 assert.equal(detectarDados('ORDEM DE SERVICO 2026-77 manutencao preventiva').tipoDocumento, 'ORDEM_SERVICO');
});

// --- Tipo do arquivo e nome ---

test('identifica o tipo pelo conteúdo, não pela extensão', () => {
 assert.equal(ocr.detectarTipo(arquivos.pdfComTexto([['abc']])), 'application/pdf');
 assert.equal(ocr.detectarTipo(arquivos.imagemComTexto(['x'])), 'image/png');
 assert.equal(ocr.detectarTipo(arquivos.imagemComTexto(['x'], 'jpeg')), 'image/jpeg');
 assert.equal(ocr.detectarTipo(Buffer.from('MZ executavel disfarcado de pdf')), null);
});

test('limpa o nome do arquivo enviado', () => {
 assert.equal(nomeSeguro('..\\..\\windows\\laudo "final".pdf', 'application/pdf'), 'laudo final.pdf');
 assert.equal(nomeSeguro('', 'image/png'), 'anexo.png');
});

// --- Extração real (pdf.js + Tesseract com dicionário local) ---

test('PDF digital usa a camada de texto em todas as páginas', async () => {
 const resultado = await ocr.processarArquivo(arquivos.pdfComTexto([LAUDO, ['Termo de responsabilidade', 'Tombamento: 998877 sala 12']]));
 assert.equal(resultado.metodoOcr, 'TEXTO_PDF');
 assert.equal(resultado.paginasTotais, 2);
 assert.equal(resultado.paginasProcessadas, 2);
 assert.equal(resultado.confiancaOcr, 100);
 assert.deepEqual(resultado.dados.tombamentos, ['123456', '998877']);
 assert.deepEqual(resultado.dados.ordensServico, ['2024-0153']);
});

test('PDF escaneado passa pelo OCR', async () => {
 const resultado = await ocr.processarArquivo(arquivos.pdfEscaneado(LAUDO));
 assert.equal(resultado.metodoOcr, 'OCR');
 assert.equal(resultado.statusOcr, 'CONCLUIDO');
 assert.ok(resultado.confiancaOcr > 60, 'confiança ' + resultado.confiancaOcr);
 assert.deepEqual(resultado.dados.tombamentos, ['123456']);
 assert.equal(resultado.dados.tipoDocumento, 'LAUDO_TECNICO');
});

test('foto (PNG) passa pelo OCR', async () => {
 const resultado = await ocr.processarArquivo(arquivos.imagemComTexto(['Plaqueta de patrimonio', 'Patrimonio: 554433']));
 assert.equal(resultado.tipoMime, 'image/png');
 assert.deepEqual(resultado.dados.tombamentos, ['554433']);
});

test('respeita o limite de páginas configurado', async () => {
 process.env.OCR_MAX_PAGINAS = '1';
 try {
  const resultado = await ocr.processarArquivo(arquivos.pdfComTexto([LAUDO, ['Tombamento: 998877 pagina dois do documento']]));
  assert.equal(resultado.paginasTotais, 2);
  assert.equal(resultado.paginasProcessadas, 1);
  assert.deepEqual(resultado.dados.tombamentos, ['123456']);
 } finally {
  delete process.env.OCR_MAX_PAGINAS;
 }
});

test('recusa arquivo não suportado e PDF corrompido', async () => {
 await assert.rejects(ocr.processarArquivo(Buffer.from('texto qualquer sem assinatura')), { statusCode: 415 });
 await assert.rejects(ocr.processarArquivo(Buffer.from('%PDF-1.4\nisto nao e um pdf valido de verdade')), { statusCode: 422 });
});

// --- Rotas no modo demo ---

test('demo: preview, anexo, listagem, download e busca por tombamento', async () => {
 const token = await login();
 const pdf = arquivos.pdfComTexto([LAUDO]);

 const preview = await request('/ocr/preview', token, { method: 'POST', body: formulario(pdf, 'laudo.pdf', 'application/pdf') });
 assert.equal(preview.status, 200);
 const dadosPreview = (await preview.json()).data;
 assert.deepEqual(dadosPreview.dados.tombamentos, ['123456']);
 assert.equal(dadosPreview.conteudo, undefined);

 const envio = await request('/tickets/1042/attachments', token, { method: 'POST', body: formulario(pdf, 'Laudo projetor.pdf', 'application/pdf') });
 assert.equal(envio.status, 201);
 const anexo = (await envio.json()).data;
 assert.equal(anexo.chamadoId, 1042);
 assert.equal(anexo.nomeArquivo, 'Laudo projetor.pdf');
 assert.deepEqual(anexo.tombamentos, ['123456']);
 assert.equal(anexo.conteudo, undefined);

 const repetido = await request('/tickets/1042/attachments', token, { method: 'POST', body: formulario(pdf, 'copia.pdf', 'application/pdf') });
 assert.equal(repetido.status, 409);

 const lista = await request('/tickets/1042/attachments', token);
 assert.equal((await lista.json()).data.length, 1);

 const download = await request(`/tickets/1042/attachments/${anexo.id}/download`, token);
 assert.equal(download.status, 200);
 assert.equal(download.headers.get('content-type'), 'application/pdf');
 assert.match(download.headers.get('content-disposition'), /^attachment;/);
 assert.ok(Buffer.from(await download.arrayBuffer()).equals(pdf));

 const busca = await request('/attachments/search?tombamento=123.456', token);
 const encontrados = (await busca.json()).data;
 assert.equal(encontrados.length, 1);
 assert.equal(encontrados[0].chamadoId, 1042);
 assert.equal((await request('/attachments/search', token)).status, 400);
});

test('demo: recusa upload sem arquivo, formato inválido e arquivo grande demais', async () => {
 const token = await login();
 const semArquivo = await request('/tickets/1042/attachments', token, { method: 'POST', body: new FormData() });
 assert.equal(semArquivo.status, 400);
 const json = await request('/tickets/1042/attachments', token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
 assert.equal(json.status, 415);
 const exe = await request('/tickets/1042/attachments', token, { method: 'POST', body: formulario(Buffer.from('MZ............'), 'virus.pdf', 'application/pdf') });
 assert.equal(exe.status, 415);
 const grande = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(10 * 1024 * 1024 + 1, 32)]);
 const enorme = await request('/tickets/1042/attachments', token, { method: 'POST', body: formulario(grande, 'grande.pdf', 'application/pdf') });
 assert.equal(enorme.status, 413);
 const naoExiste = await request('/tickets/999999/attachments', token, { method: 'POST', body: formulario(arquivos.pdfComTexto([LAUDO]), 'a.pdf', 'application/pdf') });
 assert.equal(naoExiste.status, 404);
 assert.equal((await request('/tickets/1042/attachments')).status, 401);
});
