// Anexos com OCR no modo demo: o OCR roda de verdade, mas os arquivos ficam em
// memória e somem ao reiniciar o servidor (igual aos chamados do demo).
const express = require('express');
const { ok, fail, id } = require('../utils/http');
const { uploadArquivo } = require('../middlewares/upload');
const anexos = require('../services/attachmentsService');
const { textoParaBusca } = require('../services/ocr/textPatterns');

module.exports = function criarRotasAnexos({ findTicket, getUser, podeConsultarChamado }) {
 const router = express.Router();
 const lista = [];
 let proximoId = 1;

 function publico(anexo) {
  const { conteudo, sha256, ...resto } = anexo;
  return { ...resto };
 }

 function chamadoAutorizado(req, valor) {
  const ticket = findTicket(valor);
  if (!podeConsultarChamado(req.user, ticket)) throw fail(404, 'Chamado nao encontrado.');
  return ticket;
 }

 router.post('/ocr/preview', uploadArquivo, async (req, res) => {
  ok(res, anexos.resumoPreview(await anexos.analisarArquivo(req.file)));
 });

 router.get('/attachments/search', (req, res) => {
  if (!['GESTOR', 'SUPER_ADMIN'].includes(req.user?.perfil)) throw fail(403, 'Sem permissao para esta operacao.');
  const { tombamento, os, q } = req.query;
  const informados = [tombamento, os, q].filter(valor => valor !== undefined);
  if (informados.length !== 1 || typeof informados[0] !== 'string' || !informados[0].trim() || informados[0].length > 100) {
   throw fail(400, 'Informe um unico filtro: tombamento, os ou q (ate 100 caracteres).');
  }
  const termo = informados[0].trim();
  const encontrados = lista.filter(anexo => {
   if (tombamento !== undefined) return anexo.tombamentos.includes(termo.replace(/[.\s]/g, ''));
   if (os !== undefined) return anexo.ordensServico.includes(termo.toUpperCase());
   return textoParaBusca(anexo.textoExtraido || '').includes(textoParaBusca(termo));
  });
  ok(res, encontrados.slice(0, 50).map(anexo => {
   const ticket = findTicket(anexo.chamadoId);
   return {
    id: anexo.id, chamadoId: anexo.chamadoId, chamadoTitulo: ticket.titulo, chamadoStatus: ticket.status,
    nomeArquivo: anexo.nomeArquivo, tipoDocumento: anexo.tipoDocumento, tombamentos: anexo.tombamentos,
    ordensServico: anexo.ordensServico, criadoEm: anexo.criadoEm
   };
  }));
 });

 router.post('/tickets/:id/attachments', uploadArquivo, async (req, res) => {
  const ticket = chamadoAutorizado(req, req.params.id);
  if (anexos.STATUS_CHAMADO_SEM_ANEXO.includes(ticket.status)) throw fail(409, 'Chamado fechado nao aceita novos anexos.');
  const analise = await anexos.analisarArquivo(req.file);
  const doChamado = lista.filter(anexo => anexo.chamadoId === ticket.id);
  if (doChamado.length >= anexos.MAX_ANEXOS_POR_CHAMADO) throw fail(409, `Limite de ${anexos.MAX_ANEXOS_POR_CHAMADO} anexos por chamado atingido.`);
  if (doChamado.some(anexo => anexo.sha256 === analise.sha256)) throw fail(409, 'Este arquivo ja foi anexado a este chamado.');
  const { dados } = analise;
  const anexo = {
   id: proximoId++,
   chamadoId: ticket.id,
   usuarioId: getUser(req).id,
   usuarioNome: getUser(req).nome,
   nomeArquivo: analise.nomeArquivo,
   tipoMime: analise.tipoMime,
   tamanhoBytes: analise.tamanhoBytes,
   statusOcr: analise.statusOcr,
   metodoOcr: analise.metodoOcr,
   confiancaOcr: analise.confiancaOcr,
   paginasTotais: analise.paginasTotais,
   paginasProcessadas: analise.paginasProcessadas,
   textoExtraido: analise.textoExtraido,
   tipoDocumento: dados.tipoDocumento,
   tombamentos: dados.tombamentos,
   ordensServico: dados.ordensServico,
   numerosSerie: dados.numerosSerie,
   dadosExtraidos: { datas: dados.datas, conclusaoLaudo: dados.conclusaoLaudo, resumo: dados.resumo },
   criadoEm: new Date().toISOString(),
   sha256: analise.sha256,
   conteudo: analise.conteudo
  };
  lista.unshift(anexo);
  ticket.dataAtualizacao = anexo.criadoEm;
  ok(res, publico(anexo), 201);
 });

 router.get('/tickets/:id/attachments', (req, res) => {
  const ticket = chamadoAutorizado(req, req.params.id);
  ok(res, lista.filter(anexo => anexo.chamadoId === ticket.id).map(publico));
 });

 router.get('/tickets/:id/attachments/:attachmentId/download', (req, res) => {
  const ticket = chamadoAutorizado(req, req.params.id);
  const anexoId = id(req.params.attachmentId);
  const anexo = lista.find(item => item.id === anexoId && item.chamadoId === ticket.id);
  if (!anexo) throw fail(404, 'Anexo nao encontrado.');
  anexos.enviarDownload(res, anexo);
 });

 return router;
};
