const router = require('express').Router();
const { ok, fail, id, text } = require('../utils/http');
const { PERFIS } = require('../config/permissions');
const { getUser, getUsers, getTechnician } = require('./config');
const pushService = require('../services/pushService');

const demoUser = getUser();
const demoUsers = getUsers();
const departments = [
    { id: 1, nome: 'Departamento de demonstração', ativo: true },
    { id: 2, nome: 'TI e Laboratórios', ativo: true },
    { id: 3, nome: 'Manutenção Predial', ativo: true },
    { id: 4, nome: 'Elétrica', ativo: true },
    { id: 5, nome: 'Segurança', ativo: true },
];
const userDepartments = new Set(['2:1']);
const technicians = [getTechnician()];
const tickets = [];
const histories = new Map();
const statusOperations = new Map();
const ticketOperations = new Map();
const pushSubscriptions = new Map();
let nextTicketId = 1100;

const sla = {
 P1: { prioridade: 'ALTA', horas: 4 },
 P2: { prioridade: 'ALTA', horas: 8 },
 P3: { prioridade: 'MEDIA', horas: 24 },
 P4: { prioridade: 'BAIXA', horas: 72 }
};
const transitions = {
 ABERTO: ['EM_ATENDIMENTO'],
 EM_ATENDIMENTO: ['PENDENTE', 'RESOLVIDO'],
 PENDENTE: ['EM_ATENDIMENTO', 'RESOLVIDO'],
 RESOLVIDO: ['FECHADO'],
 FECHADO: []
};

function exigirPerfil(req, ...perfis) {
 if (!perfis.includes(req.user?.perfil)) throw fail(403, 'Sem permissao para esta operacao.');
}

function podeConsultarChamado(user, ticket) {
 if (['SUPER_ADMIN', 'GESTOR'].includes(user?.perfil)) return true;
 if (user?.perfil === 'PROFESSOR') return ticket.solicitanteId === user.id;
 if (user?.perfil === 'TECNICO') {
  const vinculado = ticket.departmentId != null && userDepartments.has(user.id + ':' + ticket.departmentId);
  return (ticket.tecnicoId === user.id && (ticket.departmentId == null || vinculado)) ||
   (ticket.status === 'ABERTO' && ticket.tecnicoId === null && vinculado);
 }
 return false;
}

function addHistory(ticket, previous, next, observation, usuario = demoUser) {
 const entries = histories.get(ticket.id) || [];
 entries.unshift({
  id: entries.length + 1,
  chamadoId: ticket.id,
  usuarioId: usuario.id,
  statusAnterior: previous,
  statusNovo: next,
  observacao: observation,
  dataAlteracao: new Date().toISOString()
 });
 histories.set(ticket.id, entries);
}

function findTicket(value) {
 const ticketId = id(value);
 const ticket = tickets.find(item => item.id === ticketId);
 if (!ticket) throw fail(404, 'Chamado não encontrado.');
 return ticket;
}
function withDepartment(ticket) {
 const department=departments.find(item=>item.id===ticket.departmentId);
 return {...ticket,departmentName:department?.nome ?? null};
}

function seedTicket({ id: ticketId, titulo, descricao, laboratorio, categoria, prioridade, status, tecnicoId, openedHoursAgo }) {
 const opened = new Date(Date.now() - openedHoursAgo * 60 * 60 * 1000);
 const level = { ALTA: 'P2', MEDIA: 'P3', BAIXA: 'P4' }[prioridade];
 const due = new Date(opened.getTime() + sla[level].horas * 60 * 60 * 1000);
 const technician = technicians.find(item => item.id === tecnicoId) || null;
 const ticket = {
  id: ticketId,
  titulo,
  descricao,
  laboratorio,
  categoria,
  prioridade,
  status,
  departmentId: null,
  departmentName: null,
  solicitanteId: demoUser.id,
  solicitanteNome: demoUser.nome,
  tecnicoId: technician?.id ?? null,
  tecnicoNome: technician?.nome ?? null,
  dataAbertura: opened.toISOString(),
  dataAtualizacao: opened.toISOString(),
  nivelSla: level,
  prazoSla: due.toISOString()
 };
 tickets.push(ticket);
 if (technician) addHistory(ticket, 'ABERTO', 'EM_ATENDIMENTO', 'Chamado atribuído ao técnico de demonstração.');
}

seedTicket({
 id: 1042, titulo: 'Projetor não apresenta imagem', descricao: 'O projetor liga, mas não exibe imagem.',
 laboratorio: 'Laboratório 01', categoria: 'Projetor', prioridade: 'ALTA', status: 'ABERTO',
 tecnicoId: null, openedHoursAgo: 1
});
seedTicket({
 id: 1038, titulo: 'Computador sem acesso à rede', descricao: 'A estação perdeu conexão com a rede local.',
 laboratorio: 'Laboratório 02', categoria: 'Rede', prioridade: 'MEDIA', status: 'ABERTO',
 tecnicoId: null, openedHoursAgo: 3
});
seedTicket({
 id: 1031, titulo: 'Instalar software de laboratório', descricao: 'Instalar os aplicativos previstos para a aula.',
 laboratorio: 'Laboratório 03', categoria: 'Software', prioridade: 'BAIXA', status: 'ABERTO',
 tecnicoId: null, openedHoursAgo: 6
});
seedTicket({
 id: 1030, titulo: 'Teclado com falha', descricao: 'Algumas teclas não respondem.',
 laboratorio: 'Laboratório 01', categoria: 'Periférico', prioridade: 'MEDIA', status: 'EM_ATENDIMENTO',
 tecnicoId: technicians[0].id, openedHoursAgo: 2
});

router.get('/auth/me', (req, res) => ok(res, req.user));
router.post('/users/me', (req, res) => {
 text(req.body?.nome, 'Nome', 150);
 ok(res, req.user);
});
router.get('/users/me', (req, res) => ok(res, req.user));
router.get('/users/technicians', (req, res) => {
 exigirPerfil(req, 'GESTOR', 'SUPER_ADMIN');
 const departmentId = req.query.departmentId === undefined ? null : id(req.query.departmentId);
 const result = technicians.filter(item => item.ativo && (departmentId === null || userDepartments.has(item.id+':'+departmentId)));
 ok(res,result.map(({id,nome})=>({id,nome})));
});
router.get('/departments', (req,res) => ok(res,departments.filter(item=>item.ativo).map(item=>({...item}))));
router.post('/push/subscriptions', (req,res) => {
 exigirPerfil(req, 'TECNICO', 'GESTOR', 'SUPER_ADMIN');
 const value=req.body;
 if(!value || typeof value.endpoint!=='string' || !/^https:\/\//i.test(value.endpoint) || typeof value.keys?.p256dh!=='string' || typeof value.keys?.auth!=='string') throw fail(400,'Inscrição de notificações inválida.');
 pushSubscriptions.set(value.endpoint,value);
 ok(res,{saved:true},201);
});
router.delete('/push/subscriptions', (req,res) => {
 exigirPerfil(req, 'TECNICO', 'GESTOR', 'SUPER_ADMIN');
 const endpoint=req.body?.endpoint;
 if(typeof endpoint==='string') pushSubscriptions.delete(endpoint);
 ok(res,{removed:true});
});
router.post('/departments', (req,res) => {
 exigirPerfil(req, 'SUPER_ADMIN');
 const nome=text(req.body?.nome,'Nome do departamento',150);
 if (departments.some(item=>item.nome.toLocaleLowerCase()===nome.toLocaleLowerCase())) throw fail(409,'Departamento ja cadastrado.');
 const department={id:departments.reduce((max,item)=>Math.max(max,item.id),0)+1,nome,ativo:true};
 departments.push(department);ok(res,{...department},201);
});
router.patch('/departments/:departmentId', (req,res) => {
 exigirPerfil(req, 'SUPER_ADMIN');
 const department=departments.find(item=>item.id===id(req.params.departmentId));
 if (!department) throw fail(404,'Departamento nao encontrado.');
 const {nome,ativo}=req.body||{};
 if(nome===undefined&&ativo===undefined) throw fail(400,'Informe nome ou ativo.');
 if(nome!==undefined) department.nome=text(nome,'Nome do departamento',150);
 if(ativo!==undefined&&typeof ativo!=='boolean') throw fail(400,'Ativo deve ser booleano.');
 if(ativo!==undefined) department.ativo=ativo;
 ok(res,{...department});
});
router.get('/departments/:departmentId/technicians',(req,res)=>{
 exigirPerfil(req, 'SUPER_ADMIN');
 const departmentId=id(req.params.departmentId);
 if(!departments.some(item=>item.id===departmentId)) throw fail(404,'Departamento nao encontrado.');
 ok(res,technicians.filter(item=>userDepartments.has(item.id+':'+departmentId)).map(({id,nome,email,ativo})=>({id,nome,email,ativo})));
});
router.put('/departments/:departmentId/technicians/:userId',(req,res)=>{
 exigirPerfil(req, 'SUPER_ADMIN');
 const departmentId=id(req.params.departmentId),userId=id(req.params.userId);
 const department=departments.find(item=>item.id===departmentId&&item.ativo);
 const technician=technicians.find(item=>item.id===userId&&item.ativo&&item.perfil==='TECNICO');
 if(!department||!technician) throw fail(400,'Departamento inativo ou usuario nao e tecnico ativo.');
 userDepartments.add(userId+':'+departmentId);ok(res,{userId,departmentId,associado:true},201);
});
router.delete('/departments/:departmentId/technicians/:userId',(req,res)=>{
 exigirPerfil(req, 'SUPER_ADMIN');
 const departmentId=id(req.params.departmentId),userId=id(req.params.userId),key=userId+':'+departmentId;
 if(tickets.some(item=>item.departmentId===departmentId&&item.tecnicoId===userId&&!['RESOLVIDO','FECHADO'].includes(item.status))) throw fail(409,'Reatribua ou encerre os chamados ativos antes de remover o tecnico do departamento.');
 if(!userDepartments.delete(key)) throw fail(404,'Associacao de departamento nao encontrada.');
 ok(res,{userId,departmentId,associado:false});
});
router.get('/users', (req, res) => {
 exigirPerfil(req, 'SUPER_ADMIN');
 const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
 if (!Number.isSafeInteger(offset) || offset < 0) throw fail(400, 'Offset inválido.');
 const users = [...demoUsers, ...technicians].slice(offset, offset + 50);
 ok(res, users);
});
router.patch('/users/:id', (req, res) => {
 exigirPerfil(req, 'SUPER_ADMIN');
 const userId = id(req.params.id);
 const user = [...demoUsers, ...technicians].find(item => item.id === userId);
 if (!user) throw fail(404, 'Usuário não encontrado.');
 const { perfil, ativo } = req.body || {};
 if (perfil === undefined && ativo === undefined) throw fail(400, 'Informe perfil ou ativo.');
 if (perfil !== undefined && !PERFIS.includes(perfil)) throw fail(400, 'Perfil inválido.');
 if (ativo !== undefined && typeof ativo !== 'boolean') throw fail(400, 'Ativo deve ser booleano.');
 if (user.perfil==='TECNICO' && (ativo===false || (perfil!==undefined && perfil!=='TECNICO')) &&
     tickets.some(ticket=>ticket.tecnicoId===userId&&!['RESOLVIDO','FECHADO'].includes(ticket.status))) {
  throw fail(409,'O tecnico possui chamados ativos atribuidos. Resolva-os ou trate as atribuicoes antes de desativar ou mudar o perfil.');
 }
 if (userId === req.user.id && (ativo === false || (perfil !== undefined && perfil !== 'SUPER_ADMIN'))) {
  throw fail(409, 'Não é permitido remover o acesso administrativo da conta demo.');
 }
 if (perfil !== undefined) user.perfil = perfil;
 if (ativo !== undefined) user.ativo = ativo;
 ok(res, user);
});

router.get('/tickets', (req, res) => {
 const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
 if (!Number.isSafeInteger(offset) || offset < 0) throw fail(400, 'Offset inválido.');
 const statuses = ['ABERTO', 'EM_ATENDIMENTO', 'PENDENTE', 'RESOLVIDO', 'FECHADO'];
 if (req.query.status !== undefined && !statuses.includes(req.query.status)) throw fail(400, 'Status inválido.');
 const departmentId = req.query.departmentId === undefined ? null : id(req.query.departmentId);
 const result = tickets.filter(item => podeConsultarChamado(req.user, item) &&
  (!req.query.status || item.status === req.query.status) &&
  (departmentId === null || item.departmentId === departmentId)
 );
 ok(res, [...result].sort((a, b) => new Date(a.prazoSla) - new Date(b.prazoSla) ||
  new Date(a.dataAbertura) - new Date(b.dataAbertura) || a.id - b.id)
  .slice(offset, offset + 50).map(withDepartment));
});
router.get('/tickets/counts', (req,res) => {
 const porStatus=Object.fromEntries(['ABERTO','EM_ATENDIMENTO','PENDENTE','RESOLVIDO','FECHADO'].map(status=>[status,0]));
 const departamentos=new Map();
 for(const ticket of tickets.filter(item => podeConsultarChamado(req.user, item))){
  porStatus[ticket.status]=(porStatus[ticket.status]||0)+1;
  const id=ticket.departmentId??null;
  const nome=departments.find(item=>item.id===id)?.nome??'Sem departamento';
  const antigo=departamentos.get(id);
  departamentos.set(id,{departmentId:id,departmentName:nome,total:(antigo?.total||0)+1});
 }
 const porDepartamento=[...departamentos.values()].sort((a,b)=>b.total-a.total||a.departmentName.localeCompare(b.departmentName));
 ok(res,{porStatus,porDepartamento});
});
router.post('/tickets', (req, res) => {
 const body = req.body || {};
 const titulo = text(body.titulo, 'Título', 200);
 const descricao = text(body.descricao, 'Descrição', 10000);
 const laboratorio = text(body.laboratorio, 'Laboratório', 150);
 const categoria = body.categoria == null ? null : text(body.categoria, 'Categoria', 100);
 const prioridade = body.prioridade ?? 'MEDIA';
 const departmentId=id(body.departmentId);
 const department=departments.find(item=>item.id===departmentId&&item.ativo);
 if(!department) throw fail(400,'Departamento invalido ou inativo.');
 const nivelSla = body.nivelSla ?? { ALTA: 'P2', MEDIA: 'P3', BAIXA: 'P4' }[prioridade];
 if (!['ALTA', 'MEDIA', 'BAIXA'].includes(prioridade) || !sla[nivelSla] || sla[nivelSla].prioridade !== prioridade) {
  throw fail(400, 'Prioridade ou SLA inválido.');
 }
 const now = new Date();
 const ticket = {
  id: nextTicketId++,
  titulo,
  descricao,
  laboratorio,
  categoria,
  prioridade,
  status: 'ABERTO',
  departmentId:department.id,
  departmentName:department.nome,
  solicitanteId: req.user.id,
  solicitanteNome: req.user.nome,
  tecnicoId: null,
  tecnicoNome: null,
  dataAbertura: now.toISOString(),
  dataAtualizacao: now.toISOString(),
  nivelSla,
  prazoSla: new Date(now.getTime() + sla[nivelSla].horas * 60 * 60 * 1000).toISOString()
 };
 tickets.unshift(ticket);
 if(nivelSla==='P1') pushService.sendToSubscriptions([...pushSubscriptions.values()],ticket)
  .catch(error=>console.error('Falha ao enviar alerta P1:',error.code || error.name));
 ok(res, withDepartment(ticket), 201);
});
router.get('/tickets/:id', (req, res) => {
 const ticket = findTicket(req.params.id);
 if (!podeConsultarChamado(req.user, ticket)) throw fail(404, 'Chamado nao encontrado.');
 ok(res, withDepartment(ticket));
});
router.patch('/tickets/:id/department', (req,res) => {
 exigirPerfil(req, 'SUPER_ADMIN');
 const ticket=findTicket(req.params.id);
 const departmentId=id(req.body?.departmentId);
 const clientOperationId=req.body?.clientOperationId;
 const formatoUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(clientOperationId!=null&&(typeof clientOperationId!=='string'||!formatoUuid.test(clientOperationId)))throw fail(400,'Identificador da operação inválido.');
 const operationKey=clientOperationId?req.user.id+':'+clientOperationId:null;
 if(operationKey){
  const previous=ticketOperations.get(operationKey);
  if(previous){
   if(previous.ticketId!==String(ticket.id)||previous.tipo!=='CLASSIFICAR_CHAMADO'||previous.departmentId!==String(departmentId))throw fail(409,'Identificador da operação já utilizado.');
   return ok(res,withDepartment(ticket));
  }
 }
 if(ticket.departmentId!==null) throw fail(409,'Chamado ja possui departamento.');
 const department=departments.find(item=>item.id===departmentId&&item.ativo);
 if(!department) throw fail(400,'Departamento invalido ou inativo.');
 if(ticket.tecnicoId!==null&&!userDepartments.has(ticket.tecnicoId+':'+departmentId)) throw fail(409,'O tecnico atualmente atribuido nao pertence ao departamento escolhido. Associe-o ao departamento ou trate a atribuicao antes de classificar.');
 ticket.departmentId=department.id;ticket.departmentName=department.nome;ticket.dataAtualizacao=new Date().toISOString();
 if(operationKey)ticketOperations.set(operationKey,{ticketId:String(ticket.id),tipo:'CLASSIFICAR_CHAMADO',departmentId:String(departmentId)});
 ok(res,withDepartment(ticket));
});
router.patch('/tickets/:id/assign', (req, res) => {
 exigirPerfil(req, 'GESTOR', 'SUPER_ADMIN');
 const ticket = findTicket(req.params.id);
 const technicianId = id(req.body?.tecnicoId);
 const clientOperationId=req.body?.clientOperationId;
 const formatoUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(clientOperationId!=null&&(typeof clientOperationId!=='string'||!formatoUuid.test(clientOperationId)))throw fail(400,'Identificador da operação inválido.');
 const operationKey=clientOperationId?req.user.id+':'+clientOperationId:null;
 if(operationKey){
  const previous=ticketOperations.get(operationKey);
  if(previous){
   if(previous.ticketId!==String(ticket.id)||previous.tipo!=='ATRIBUIR_TECNICO'||previous.tecnicoId!==String(technicianId))throw fail(409,'Identificador da operação já utilizado.');
   return ok(res,withDepartment(ticket));
  }
 }
 const department=departments.find(item=>item.id===ticket.departmentId&&item.ativo);
 if(!department) throw fail(409,'O departamento do chamado esta inativo; nao e possivel atribuir um tecnico.');
 const technician = technicians.find(item => item.id === technicianId && item.ativo && userDepartments.has(item.id+':'+ticket.departmentId));
 if (!technician) throw fail(400, 'Técnico inválido ou desativado.');
 if (ticket.status !== 'ABERTO' || ticket.tecnicoId !== null) {
  throw fail(409, 'Chamado não disponível para atribuição.');
 }
 ticket.tecnicoId = technician.id;
 ticket.tecnicoNome = technician.nome;
 ticket.status = 'EM_ATENDIMENTO';
 ticket.dataAtualizacao = new Date().toISOString();
 addHistory(ticket, 'ABERTO', 'EM_ATENDIMENTO', 'Chamado atribuído a ' + technician.nome + '.', req.user);
 if(operationKey)ticketOperations.set(operationKey,{ticketId:String(ticket.id),tipo:'ATRIBUIR_TECNICO',tecnicoId:String(technicianId)});
 ok(res, withDepartment(ticket));
});
router.patch('/tickets/:id/status', (req, res) => {
    exigirPerfil(req, 'TECNICO', 'SUPER_ADMIN');
    const ticket = findTicket(req.params.id);
    const status = req.body?.status;
    const observation = req.body?.observacao;
    const clientOperationId = req.body?.clientOperationId;

    if (typeof status !== 'string' || !status.trim()) {
        throw fail(400, 'O novo status é obrigatório.');
    }

    if (observation !== undefined && observation !== null &&
        (typeof observation !== 'string' || observation.length > 2000)) {
        throw fail(400, 'A observação deve ser um texto de até 2000 caracteres.');
    }

    const next = status.trim();
    if (!Object.hasOwn(transitions, next)) {
        throw fail(400, 'Status inválido.');
    }

    const formatoUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (clientOperationId != null &&
        (typeof clientOperationId !== 'string' || !formatoUuid.test(clientOperationId))) {
        throw fail(400, 'Identificador da operação inválido.');
    }

    const observacaoNormalizada = observation?.trim() || null;
    const operationKey = clientOperationId
        ? req.user.id + ':' + clientOperationId
        : null;

    if (operationKey) {
        const anterior = statusOperations.get(operationKey);

        if (anterior) {
            const mesmaOperacao =
                String(anterior.ticketId) === String(ticket.id) &&
                anterior.status === next &&
                anterior.observacao === observacaoNormalizada;

            if (!mesmaOperacao) {
                throw fail(409, 'Identificador da operação já utilizado.');
            }

            return ok(res, anterior.resultado);
        }
    }

    if (!transitions[ticket.status].includes(next)) {
        throw fail(409, `Não é permitido alterar o status de ${ticket.status} para ${next}.`);
    }

    const previous = ticket.status;
    ticket.status = next;
    ticket.dataAtualizacao = new Date().toISOString();
    addHistory(ticket, previous, next, observacaoNormalizada, req.user);

    const resultado = {
        id: ticket.id,
        status: ticket.status,
        dataAtualizacao: ticket.dataAtualizacao,
    };

    if (operationKey) {
        statusOperations.set(operationKey, {
            ticketId: ticket.id,
            status: next,
            observacao: observacaoNormalizada,
            resultado,
        });
    }

    ok(res, resultado);
});
router.get('/tickets/:id/history', (req, res) => {
 const ticket = findTicket(req.params.id);
 if (!podeConsultarChamado(req.user, ticket)) throw fail(404, 'Chamado nao encontrado.');
 ok(res, histories.get(ticket.id) || []);
});

// Anexos com OCR (Hilccer).
router.use(require('./attachments')({ findTicket, getUser: req => req.user, podeConsultarChamado }));

module.exports = router;
