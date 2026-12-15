// Anexos dos chamados com OCR (PDF, laudos, fotos de plaqueta de patrimônio...).
const pool = require('../config/database');
const { ok, fail, id } = require('../utils/http');
const { podeConsultar } = require('../config/permissions');
const anexos = require('../services/attachmentsService');
const { textoParaBusca } = require('../services/ocr/textPatterns');

// Campos devolvidos ao front (sem o conteúdo binário do arquivo).
const campos = `a.id,a.chamado_id AS "chamadoId",a.usuario_id AS "usuarioId",u.nome AS "usuarioNome",
 a.nome_arquivo AS "nomeArquivo",a.tipo_mime AS "tipoMime",a.tamanho_bytes AS "tamanhoBytes",
 a.status_ocr AS "statusOcr",a.metodo_ocr AS "metodoOcr",a.confianca_ocr::float8 AS "confiancaOcr",
 a.paginas_totais AS "paginasTotais",a.paginas_processadas AS "paginasProcessadas",
 a.texto_extraido AS "textoExtraido",a.tipo_documento AS "tipoDocumento",
 a.tombamentos,a.ordens_servico AS "ordensServico",a.numeros_serie AS "numerosSerie",
 a.dados_extraidos AS "dadosExtraidos",a.criado_em AS "criadoEm"`;
const origem = ' FROM ticket_attachments a JOIN users u ON u.id=a.usuario_id ';

// Carrega o chamado e aplica a mesma regra de acesso da consulta de chamados.
// Sem acesso responde 404, para não revelar se o chamado existe.
async function carregarChamado(db, chamadoId, user, bloqueio = '') {
 const result = await db.query('SELECT id,status,solicitante_id,tecnico_id,department_id FROM tickets WHERE id=$1' + bloqueio, [chamadoId]);
 if (!result.rowCount) throw fail(404, 'Chamado nao encontrado.');
 const ticket = { ...result.rows[0], tecnico_no_departamento: false };
 if (user.perfil === 'TECNICO' && ticket.department_id != null) {
  const link = await db.query('SELECT user_id FROM user_departments WHERE user_id=$1 AND department_id=$2', [user.id, ticket.department_id]);
  ticket.tecnico_no_departamento = link.rowCount > 0;
 }
 if (!podeConsultar(user, ticket)) throw fail(404, 'Chamado nao encontrado.');
 return ticket;
}

// POST /api/tickets/:id/attachments  (multipart, campo "arquivo")
async function enviar(req, res) {
 const chamadoId = id(req.params.id);
 // Confere o acesso antes do OCR, que é a parte demorada.
 const antes = await carregarChamado(pool, chamadoId, req.user);
 if (anexos.STATUS_CHAMADO_SEM_ANEXO.includes(antes.status)) throw fail(409, 'Chamado fechado nao aceita novos anexos.');
 const analise = await anexos.analisarArquivo(req.file);
 const client = await pool.connect();
 try {
  await client.query('BEGIN');
  // Revalida com bloqueio: o chamado pode ter mudado enquanto o OCR rodava.
  const ticket = await carregarChamado(client, chamadoId, req.user, ' FOR UPDATE');
  if (anexos.STATUS_CHAMADO_SEM_ANEXO.includes(ticket.status)) throw fail(409, 'Chamado fechado nao aceita novos anexos.');
  const total = await client.query('SELECT count(*)::int AS total FROM ticket_attachments WHERE chamado_id=$1', [chamadoId]);
  if (total.rows[0].total >= anexos.MAX_ANEXOS_POR_CHAMADO) throw fail(409, `Limite de ${anexos.MAX_ANEXOS_POR_CHAMADO} anexos por chamado atingido.`);
  const { dados } = analise;
  const inserido = await client.query(
   `INSERT INTO ticket_attachments(chamado_id,usuario_id,nome_arquivo,tipo_mime,tamanho_bytes,sha256,conteudo,
     status_ocr,metodo_ocr,confianca_ocr,paginas_totais,paginas_processadas,texto_extraido,tipo_documento,
     tombamentos,ordens_servico,numeros_serie,dados_extraidos,texto_busca)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
   [chamadoId, req.user.id, analise.nomeArquivo, analise.tipoMime, analise.tamanhoBytes, analise.sha256, analise.conteudo,
    analise.statusOcr, analise.metodoOcr, analise.confiancaOcr, analise.paginasTotais, analise.paginasProcessadas,
    analise.textoExtraido, dados.tipoDocumento, dados.tombamentos, dados.ordensServico, dados.numerosSerie,
    JSON.stringify({ datas: dados.datas, conclusaoLaudo: dados.conclusaoLaudo, resumo: dados.resumo }),
    analise.textoExtraido ? textoParaBusca(analise.textoExtraido) : null]
  );
  await client.query('UPDATE tickets SET data_atualizacao=NOW() WHERE id=$1', [chamadoId]);
  const detalhe = await client.query('SELECT ' + campos + origem + 'WHERE a.id=$1', [inserido.rows[0].id]);
  await client.query('COMMIT');
  ok(res, detalhe.rows[0], 201);
 } catch (erro) {
  await client.query('ROLLBACK');
  if (erro.code === '23505') throw fail(409, 'Este arquivo ja foi anexado a este chamado.');
  throw erro;
 } finally {
  client.release();
 }
}

// GET /api/tickets/:id/attachments
async function listar(req, res) {
 const chamadoId = id(req.params.id);
 await carregarChamado(pool, chamadoId, req.user);
 const result = await pool.query('SELECT ' + campos + origem + 'WHERE a.chamado_id=$1 ORDER BY a.criado_em DESC,a.id DESC', [chamadoId]);
 ok(res, result.rows);
}

// GET /api/tickets/:id/attachments/:attachmentId/download
async function baixar(req, res) {
 const chamadoId = id(req.params.id);
 const anexoId = id(req.params.attachmentId);
 await carregarChamado(pool, chamadoId, req.user);
 const result = await pool.query('SELECT nome_arquivo,tipo_mime,conteudo FROM ticket_attachments WHERE id=$1 AND chamado_id=$2', [anexoId, chamadoId]);
 if (!result.rowCount) throw fail(404, 'Anexo nao encontrado.');
 const linha = result.rows[0];
 anexos.enviarDownload(res, { nomeArquivo: linha.nome_arquivo, tipoMime: linha.tipo_mime, conteudo: linha.conteudo });
}

// POST /api/ocr/preview  (multipart, campo "arquivo")
// Lê o arquivo sem salvar: a tela de abertura mostra o texto antes do chamado existir.
async function preview(req, res) {
 ok(res, anexos.resumoPreview(await anexos.analisarArquivo(req.file)));
}

// GET /api/attachments/search?tombamento=...|os=...|q=...  (GESTOR e SUPER_ADMIN)
async function buscar(req, res) {
 const { tombamento, os, q } = req.query;
 const informados = [tombamento, os, q].filter(valor => valor !== undefined);
 if (informados.length !== 1 || typeof informados[0] !== 'string' || !informados[0].trim() || informados[0].length > 100) {
  throw fail(400, 'Informe um unico filtro: tombamento, os ou q (ate 100 caracteres).');
 }
 let filtro, valor;
 if (tombamento !== undefined) { filtro = 'a.tombamentos @> ARRAY[$1]::text[]'; valor = tombamento.trim().replace(/[.\s]/g, ''); }
 else if (os !== undefined) { filtro = 'a.ordens_servico @> ARRAY[$1]::text[]'; valor = os.trim().toUpperCase(); }
 else { filtro = "to_tsvector('portuguese', coalesce(a.texto_busca,'')) @@ plainto_tsquery('portuguese', $1)"; valor = textoParaBusca(q); }
 const result = await pool.query(
  `SELECT a.id,a.chamado_id AS "chamadoId",t.titulo AS "chamadoTitulo",t.status AS "chamadoStatus",
    a.nome_arquivo AS "nomeArquivo",a.tipo_documento AS "tipoDocumento",a.tombamentos,
    a.ordens_servico AS "ordensServico",a.criado_em AS "criadoEm"
   FROM ticket_attachments a JOIN tickets t ON t.id=a.chamado_id
   WHERE ${filtro} ORDER BY a.criado_em DESC,a.id DESC LIMIT 50`,
  [valor]
 );
 ok(res, result.rows);
}

module.exports = { enviar, listar, baixar, preview, buscar, carregarChamado };
