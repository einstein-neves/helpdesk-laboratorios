// Testes das rotas de anexos no modo integrado (Supabase + PostgreSQL simulados).
const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
process.env.DEMO_MODE = 'false';
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';

const pool = require('../src/config/database');
const arquivos = require('./helpers/arquivosOcr');

const realFetch = global.fetch;
const realQuery = pool.query;
const realConnect = pool.connect;
let perfil, ticket, tecnicoNoDepartamento, totalAnexos, inserts, consultas;

beforeEach(() => {
 perfil = { id: 1, nome: 'Prof', perfil: 'PROFESSOR', ativo: true };
 ticket = { id: 9, status: 'ABERTO', solicitante_id: 1, tecnico_id: null, department_id: 7 };
 tecnicoNoDepartamento = true;
 totalAnexos = 0;
 inserts = [];
 consultas = [];
});

pool.query = async (sql, params) => {
 consultas.push({ sql, params });
 if (sql.includes('WHERE auth_user_id')) return { rows: [perfil], rowCount: 1 };
 if (sql.startsWith('SELECT id,status,solicitante_id,tecnico_id,department_id FROM tickets')) return ticket ? { rows: [{ ...ticket }], rowCount: 1 } : { rows: [], rowCount: 0 };
 if (sql.startsWith('SELECT user_id FROM user_departments')) return { rows: tecnicoNoDepartamento ? [{ user_id: perfil.id }] : [], rowCount: tecnicoNoDepartamento ? 1 : 0 };
 if (sql.startsWith('SELECT count(*)::int AS total FROM ticket_attachments')) return { rows: [{ total: totalAnexos }], rowCount: 1 };
 if (sql.startsWith('INSERT INTO ticket_attachments')) { inserts.push(params); return { rows: [{ id: 31 }], rowCount: 1 }; }
 if (sql.includes('FROM ticket_attachments a JOIN users u')) return { rows: [{ id: 31, chamadoId: 9, nomeArquivo: 'laudo.pdf' }], rowCount: 1 };
 if (sql.startsWith('SELECT nome_arquivo,tipo_mime,conteudo')) return { rows: [{ nome_arquivo: 'Laudo técnico.pdf', tipo_mime: 'application/pdf', conteudo: Buffer.from('%PDF-1.4 fake') }], rowCount: 1 };
 if (sql.includes('FROM ticket_attachments a JOIN tickets t')) return { rows: [{ id: 31, chamadoId: 9 }], rowCount: 1 };
 return { rows: [], rowCount: 0 };
};
pool.connect = async () => ({ query: (sql, params) => pool.query(sql, params), release: () => {} });
global.fetch = async (url, options) => {
 if (String(url).startsWith('https://example.supabase.co')) {
  return new Response(JSON.stringify({ id: '00000000-0000-4000-8000-000000000001', email: 'p@example.com', email_confirmed_at: '2026-01-01' }));
 }
 return realFetch(url, options);
};

const server = require('../src/app').listen(0, '127.0.0.1');
after(async () => {
 global.fetch = realFetch;
 pool.query = realQuery;
 pool.connect = realConnect;
 await new Promise(resolve => server.close(resolve));
 await pool.end();
});
async function request(path, options = {}) {
 if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
 return realFetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
  ...options, headers: { Authorization: 'Bearer valid', ...options.headers }
 });
}
function enviarPdf(caminho, linhas = ['Laudo tecnico do projetor', 'Patrimonio: 123456 OS 2026-0001']) {
 const form = new FormData();
 form.append('arquivo', new Blob([arquivos.pdfComTexto([linhas])], { type: 'application/pdf' }), 'laudo.pdf');
 return request(caminho, { method: 'POST', body: form });
}

test('professor anexa PDF ao próprio chamado e os dados do OCR são gravados', async () => {
 const resposta = await enviarPdf('/tickets/9/attachments');
 assert.equal(resposta.status, 201);
 assert.equal(inserts.length, 1);
 const [chamadoId, usuarioId, nome, mime, tamanho, sha256, conteudo, statusOcr, metodo] = inserts[0];
 assert.equal(chamadoId, 9);
 assert.equal(usuarioId, 1);
 assert.equal(nome, 'laudo.pdf');
 assert.equal(mime, 'application/pdf');
 assert.equal(tamanho, conteudo.length);
 assert.match(sha256, /^[0-9a-f]{64}$/);
 assert.equal(statusOcr, 'CONCLUIDO');
 assert.equal(metodo, 'TEXTO_PDF');
 assert.deepEqual(inserts[0][14], ['123456']);
 assert.deepEqual(inserts[0][15], ['2026-0001']);
 assert.equal(JSON.parse(inserts[0][17]).resumo.includes('123456'), true);
 assert.match(inserts[0][18], /^laudo tecnico do projetor/);
 assert.ok(consultas.some(c => c.sql.includes('FOR UPDATE')), 'revalida o chamado com bloqueio');
});

test('professor não acessa anexos de chamado de outra pessoa', async () => {
 ticket.solicitante_id = 2;
 assert.equal((await enviarPdf('/tickets/9/attachments')).status, 404);
 assert.equal((await request('/tickets/9/attachments')).status, 404);
 assert.equal((await request('/tickets/9/attachments/31/download')).status, 404);
 assert.equal(inserts.length, 0);
});

test('técnico fora do departamento não acessa; técnico atribuído acessa', async () => {
 perfil = { id: 3, nome: 'Tec', perfil: 'TECNICO', ativo: true };
 ticket = { ...ticket, status: 'EM_ATENDIMENTO', tecnico_id: 3 };
 tecnicoNoDepartamento = false;
 assert.equal((await request('/tickets/9/attachments')).status, 404);
 tecnicoNoDepartamento = true;
 assert.equal((await request('/tickets/9/attachments')).status, 200);
});

test('chamado fechado e limite de anexos são recusados', async () => {
 ticket.status = 'FECHADO';
 assert.equal((await enviarPdf('/tickets/9/attachments')).status, 409);
 ticket.status = 'ABERTO';
 totalAnexos = 10;
 assert.equal((await enviarPdf('/tickets/9/attachments')).status, 409);
 assert.equal(inserts.length, 0);
});

test('download devolve o arquivo com nome seguro', async () => {
 const resposta = await request('/tickets/9/attachments/31/download');
 assert.equal(resposta.status, 200);
 assert.equal(resposta.headers.get('content-type'), 'application/pdf');
 assert.equal(resposta.headers.get('content-disposition'), `attachment; filename="Laudo tecnico.pdf"; filename*=UTF-8''Laudo%20t%C3%A9cnico.pdf`);
});

test('preview não grava nada no banco', async () => {
 const resposta = await enviarPdf('/ocr/preview');
 assert.equal(resposta.status, 200);
 assert.deepEqual((await resposta.json()).data.dados.tombamentos, ['123456']);
 assert.equal(inserts.length, 0);
});

test('busca por tombamento é só para gestor e super admin', async () => {
 assert.equal((await request('/attachments/search?tombamento=123456')).status, 403);
 perfil = { id: 5, nome: 'Gestor', perfil: 'GESTOR', ativo: true };
 const resposta = await request('/attachments/search?tombamento=12.345 6');
 assert.equal(resposta.status, 200);
 const busca = consultas.find(c => c.sql.includes('FROM ticket_attachments a JOIN tickets t'));
 assert.deepEqual(busca.params, ['123456']);
 assert.ok(busca.sql.includes('a.tombamentos @> ARRAY[$1]::text[]'));
 assert.equal((await request('/attachments/search?tombamento=1&os=2')).status, 400);
});
