const { test, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'development';
process.env.DEMO_MODE = 'true';
process.env.DEMO_EMAIL = 'demo@localhost.test';
process.env.DEMO_PASSWORD = 'test-demo-password-long-enough';
process.env.DEMO_PROFESSOR_PASSWORD = 'test-professor-demo-password';
process.env.DEMO_TECHNICIAN_PASSWORD = 'test-technician-demo-password';

const server = require('../src/app').listen(0, '127.0.0.1');

async function request(path, token, options = {}) {
 if (!server.listening) await new Promise(resolve => server.once('listening', resolve));
 return fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
  ...options,
  headers: {
   ...(token ? { Authorization: 'Bearer ' + token } : {}),
   ...(options.body ? { 'Content-Type': 'application/json' } : {}),
   ...options.headers
  }
 });
}

after(async () => new Promise(resolve => server.close(resolve)));

test('demo local publica somente o e-mail e exige a senha configurada', async () => {
 const config = await request('/config');
 assert.equal(config.status, 200);
assert.deepEqual((await config.json()).data, { mode: 'demo', demoEmail: process.env.DEMO_EMAIL, vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '' }); // linha alterada para considerar a chave pública de  vapid . Einstein Neves 

 const rejected = await request('/login', null, {
  method: 'POST',
  body: JSON.stringify({ email: process.env.DEMO_EMAIL, senha: 'senha-incorreta' })
 });
 assert.equal(rejected.status, 401);

 const login = await request('/login', null, {
  method: 'POST',
  body: JSON.stringify({ email: process.env.DEMO_EMAIL, senha: process.env.DEMO_PASSWORD })
 });
 assert.equal(login.status, 200);
 const session = (await login.json()).data.session;
 assert.ok(session.access_token);
 assert.notEqual(session.access_token, process.env.DEMO_PASSWORD);
 assert.equal((await request('/tickets')).status, 401);
 assert.equal((await request('/users/me', session.access_token)).status, 200);
});

test('modo demo oferece departamentos de demonstração para equipes distintas', async () => {
 const login = await request('/login', null, {
  method: 'POST',
  body: JSON.stringify({ email: process.env.DEMO_EMAIL, senha: process.env.DEMO_PASSWORD })
 });
 const token = (await login.json()).data.session.access_token;
 const response = await request('/departments', token);
 assert.equal(response.status, 200);
 const departments = (await response.json()).data;
 const names = new Set(departments.map(department => department.nome));
 for (const name of ['Departamento de demonstração', 'TI e Laboratórios', 'Manutenção Predial', 'Elétrica', 'Segurança']) {
  assert.ok(names.has(name), `Departamento de demonstração ausente: ${name}`);
 }
 assert.equal(departments.find(department => department.id === 1).nome, 'Departamento de demonstração');
});

test('demo permite abrir, atribuir, transicionar e consultar histórico', async () => {
 const login = await request('/login', null, {
  method: 'POST',
  body: JSON.stringify({ email: process.env.DEMO_EMAIL, senha: process.env.DEMO_PASSWORD })
 });
 const token = (await login.json()).data.session.access_token;
 const departmentResponse = await request('/departments', token, {
  method: 'POST', body: JSON.stringify({ nome: 'Departamento de teste' })
 });
 assert.equal(departmentResponse.status, 201);
 const department = (await departmentResponse.json()).data;
 await request('/departments/'+department.id,token,{method:'PATCH',body:JSON.stringify({ativo:false})});
 const inactiveClassification=await request('/tickets/1042/department',token,{method:'PATCH',body:JSON.stringify({departmentId:department.id})});
 assert.equal(inactiveClassification.status,400);
 await request('/departments/'+department.id,token,{method:'PATCH',body:JSON.stringify({ativo:true})});
 const otherDepartmentResponse=await request('/departments',token,{method:'POST',body:JSON.stringify({nome:'Outro departamento de teste'})});
 const otherDepartment=(await otherDepartmentResponse.json()).data;
 const mismatch=await request('/tickets/1030/department',token,{method:'PATCH',body:JSON.stringify({departmentId:otherDepartment.id})});
 assert.equal(mismatch.status,409);
 const association = await request('/departments/' + department.id + '/technicians/2', token, { method: 'PUT' });
 assert.equal(association.status, 201);
 const assignedClassification=await request('/tickets/1030/department',token,{method:'PATCH',body:JSON.stringify({departmentId:department.id})});
 assert.equal(assignedClassification.status,200);
 const legacyClassification=await request('/tickets/1042/department',token,{method:'PATCH',body:JSON.stringify({departmentId:department.id})});
 assert.equal(legacyClassification.status,200);
 const repeatedClassification=await request('/tickets/1042/department',token,{method:'PATCH',body:JSON.stringify({departmentId:department.id})});
 assert.equal(repeatedClassification.status,409);
 const opened = await request('/tickets', token, {
  method: 'POST',
  body: JSON.stringify({
   titulo: 'Chamado de teste local',
   descricao: 'Verificar o fluxo completo de demonstração.',
   laboratorio: 'Laboratório de teste',
   departmentId: department.id,
   categoria: 'Rede',
   prioridade: 'MEDIA',
   nivelSla: 'P3'
  })
 });
 assert.equal(opened.status, 201);
 const ticket = (await opened.json()).data;
 assert.equal(ticket.status, 'ABERTO');
 assert.equal(ticket.departmentId, department.id);

 const invalidTransition = await request('/tickets/' + ticket.id + '/status', token, {
  method: 'PATCH',
  body: JSON.stringify({ status: 'RESOLVIDO' })
 });
 assert.equal(invalidTransition.status, 409);

 await request('/departments/'+department.id,token,{method:'PATCH',body:JSON.stringify({ativo:false})});
 const assignment = await request('/tickets/' + ticket.id + '/assign', token, {method:'PATCH',body:JSON.stringify({ tecnicoId: 2 })});
 await request('/departments/'+department.id,token,{method:'PATCH',body:JSON.stringify({ativo:true})});
 const actualAssignment = await request('/tickets/' + ticket.id + '/assign', token, {
  method: 'PATCH',
  body: JSON.stringify({ tecnicoId: 2 })
 });
 assert.equal(assignment.status, 409);
 assert.equal(actualAssignment.status, 200);
 assert.equal((await actualAssignment.json()).data.status, 'EM_ATENDIMENTO');
 assert.equal((await request('/users/2',token,{method:'PATCH',body:JSON.stringify({ativo:false})})).status,409);
 assert.equal((await request('/users/2',token,{method:'PATCH',body:JSON.stringify({perfil:'PROFESSOR'})})).status,409);

 for (const status of ['PENDENTE', 'EM_ATENDIMENTO', 'RESOLVIDO', 'FECHADO']) {
  const response = await request('/tickets/' + ticket.id + '/status', token, {
   method: 'PATCH',
   body: JSON.stringify({ status, observacao: 'Transição de demonstração.' })
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.status, status);
 }

 const history = await request('/tickets/' + ticket.id + '/history', token);
 assert.equal(history.status, 200);
 assert.equal((await history.json()).data.length, 5);
});

test('demo oferece contas isoladas de professor e técnico', async () => {
 const login = await request('/login', null, {
  method: 'POST',
  body: JSON.stringify({
   email: 'professor@localhost.test',
   senha: process.env.DEMO_PROFESSOR_PASSWORD
  })
 });
 assert.equal(login.status, 200);
 const token = (await login.json()).data.session.access_token;
 const profile = await request('/users/me', token);
 assert.equal((await profile.json()).data.perfil, 'PROFESSOR');
 assert.equal((await request('/tickets/1042', token)).status, 404);

 const opened = await request('/tickets', token, {
  method: 'POST',
  body: JSON.stringify({
   titulo: 'Chamado do professor demo',
   descricao: 'Teste local do fluxo de solicitante.',
   laboratorio: 'Laboratório de demonstração',
   departmentId: 1,
   categoria: 'Rede',
   prioridade: 'MEDIA',
   nivelSla: 'P3'
  })
 });
 assert.equal(opened.status, 201);
 const ticket = (await opened.json()).data;
 assert.equal(ticket.solicitanteId, 3);
 assert.equal((await request('/tickets/' + ticket.id, token)).status, 200);
 assert.equal((await request('/departments', token, {
  method: 'POST', body: JSON.stringify({ nome: 'Não autorizado' })
 })).status, 403);
 assert.equal((await request('/tickets/1042/status', token, {
  method: 'PATCH', body: JSON.stringify({ status: 'EM_ATENDIMENTO' })
 })).status, 403);

 const wrongTechnicianPassword = await request('/login', null, {
  method: 'POST', body: JSON.stringify({ email: 'tecnico@localhost.test', senha: process.env.DEMO_PASSWORD })
 });
 assert.equal(wrongTechnicianPassword.status, 401);
 const technicianLogin = await request('/login', null, {
  method: 'POST', body: JSON.stringify({ email: 'tecnico@localhost.test', senha: process.env.DEMO_TECHNICIAN_PASSWORD })
 });
 assert.equal(technicianLogin.status, 200);
 const technicianToken = (await technicianLogin.json()).data.session.access_token;
 const technicianProfile = await request('/users/me', technicianToken);
 assert.equal((await technicianProfile.json()).data.perfil, 'TECNICO');
 const technicianDepartments = await request('/departments', technicianToken);
 const departmentNames = new Set((await technicianDepartments.json()).data.map(department => department.nome));
 for (const name of [
  'Departamento de demonstração', 'TI e Laboratórios', 'Manutenção Predial', 'Elétrica', 'Segurança'
 ]) assert.ok(departmentNames.has(name), `Departamento demo ausente para técnico: ${name}`);
 const technicianTickets = await request('/tickets', technicianToken);
 assert.ok((await technicianTickets.json()).data.some(ticket => ticket.id === 1030));
});

test('modo demo falha fechado fora de development', () => {
 const demo = require('../src/demo/config');
 process.env.NODE_ENV = 'production';
 assert.throws(() => demo.validateConfiguration(), /NODE_ENV=development/);
 process.env.NODE_ENV = 'development';
});


//implementação de test sla para calcuilar prazo  por nivel de
// implemtação Einstein neves 10/12/2026


test('SLA calcula prazo por nivel, rejeita combinacao invalida e preserva prazo nas transicoes', async () => {
 const login = await request('/login', null, {
  method: 'POST',
  body: JSON.stringify({ email: process.env.DEMO_EMAIL, senha: process.env.DEMO_PASSWORD })
 });
 const token = (await login.json()).data.session.access_token;

 const depResponse = await request('/departments', token, {
  method: 'POST',
  body: JSON.stringify({ nome: 'Departamento SLA' })
 });
 const dep = (await depResponse.json()).data;

 const invalidSla = await request('/tickets', token, {
  method: 'POST',
  body: JSON.stringify({
   titulo: 'SLA invalido',
   descricao: 'Teste de prioridade incompatível com SLA.',
   laboratorio: 'Lab SLA',
   departmentId: dep.id,
   categoria: 'Rede',
   prioridade: 'BAIXA',
   nivelSla: 'P1'
  })
 });
 assert.equal(invalidSla.status, 400);

 const cenarios = [
  { prioridade: 'ALTA', nivelSla: 'P1', horas: 4 },
  { prioridade: 'ALTA', nivelSla: 'P2', horas: 8 },
  { prioridade: 'MEDIA', nivelSla: 'P3', horas: 24 },
  { prioridade: 'BAIXA', nivelSla: 'P4', horas: 72 }
 ];

 for (const cenario of cenarios) {
  const antes = Date.now();
  const res = await request('/tickets', token, {
   method: 'POST',
   body: JSON.stringify({
    titulo: `Chamado ${cenario.nivelSla}`,
    descricao: 'Validacao de calculo de prazo SLA.',
    laboratorio: 'Lab SLA',
    departmentId: dep.id,
    categoria: 'Software',
    prioridade: cenario.prioridade,
    nivelSla: cenario.nivelSla
   })
  });
  const depois = Date.now();
  assert.equal(res.status, 201);
  const criado = (await res.json()).data;
  assert.equal(criado.nivelSla, cenario.nivelSla);

  const prazoMs = new Date(criado.prazoSla).getTime();
  const esperadoMin = antes + cenario.horas * 3600 * 1000 - 1000;
  const esperadoMax = depois + cenario.horas * 3600 * 1000 + 1000;
  assert.ok(prazoMs >= esperadoMin && prazoMs <= esperadoMax);
 }

 const abertoRes = await request('/tickets', token, {
  method: 'POST',
  body: JSON.stringify({
   titulo: 'Chamado transicao SLA',
   descricao: 'Preservar prazoSla nas mudancas de status.',
   laboratorio: 'Lab SLA',
   departmentId: dep.id,
   categoria: 'Rede',
   prioridade: 'ALTA',
   nivelSla: 'P1'
  })
 });
 const chamado = (await abertoRes.json()).data;
 const prazoOriginal = chamado.prazoSla;


 const assocRes = await request('/departments/' + dep.id + '/technicians/2', token, {
  method: 'PUT'
 });
 assert.equal(assocRes.status, 201);

 const assignRes = await request('/tickets/' + chamado.id + '/assign', token, {
  method: 'PATCH',
  body: JSON.stringify({ tecnicoId: 2 })
 });
 assert.equal(assignRes.status, 200);
 assert.equal((await assignRes.json()).data.prazoSla, prazoOriginal);
 
});
