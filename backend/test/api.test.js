const {test,after}=require('node:test');
const assert=require('node:assert/strict');
process.env.DEMO_MODE='false';
process.env.NODE_ENV='test';
process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_test';
process.env.SUPABASE_SECRET_KEY='sb_secret_test';
const pool=require('../src/config/database');
const realFetch=global.fetch;
const realConnect=pool.connect;
let profile={id:1,perfil:'PROFESSOR',ativo:true};
const queries=[];
const transactionQueries=[];
const authRequests=[];
const invitationRequests=[];
const authCleanupRequests=[];
let failProvisionInsert=false;
let invalidDepartmentTechnician=false;
let hasActiveDepartmentTickets=false;
let legacyAssignedTechnician=null;
let technicianLinkedToClassification=true;
let assignedDepartmentActive=true;
let userToUpdate={id:2,perfil:'TECNICO',ativo:true};
let userHasActiveTickets=false;
pool.query=async(sql,params)=>{
 queries.push({sql,params});
 if(sql.includes("SELECT 'status' AS tipo")) return {rows:[
  {tipo:'status',chave:'ABERTO',nome:null,total:2},
  {tipo:'status',chave:'PENDENTE',nome:null,total:1},
  {tipo:'departamento',chave:'7',nome:'Departamento de teste',total:2},
  {tipo:'departamento',chave:'',nome:'Sem departamento',total:1}
 ],rowCount:4};
 if(sql.includes('WHERE auth_user_id')) return {rows:profile?[profile]:[],rowCount:profile?1:0};
 if(sql.startsWith('SELECT id,nome,ativo,criado_em FROM departments')) return {rows:[{id:7,nome:'Departamento de teste',ativo:true}],rowCount:1};
 if(sql.startsWith('INSERT INTO departments')) return {rows:[{id:7,nome:params[0],ativo:true}],rowCount:1};
 if(sql.startsWith('UPDATE departments')) return {rows:[{id:7,nome:params[0]||'Departamento de teste',ativo:params[1]??true}],rowCount:1};
 if(sql.startsWith('UPDATE users SET perfil=COALESCE')) return {rows:[{...userToUpdate,perfil:params[0]??userToUpdate.perfil,ativo:params[1]??userToUpdate.ativo,nome:'Tecnico',email:'tecnico@example.com'}],rowCount:1};
 if(sql.includes('JOIN user_departments ud')) return {rows:[{id:2,nome:'Tecnico',email:'tecnico@example.com',ativo:true}],rowCount:1};
 if(sql.startsWith('SELECT d.id FROM departments')) return {rows:invalidDepartmentTechnician?[]:[{id:7}],rowCount:invalidDepartmentTechnician?0:1};
 if(sql.startsWith('INSERT INTO user_departments')) return {rows:[{user_id:params[0],department_id:params[1]}],rowCount:1};
 if(sql.includes('SELECT id FROM tickets')&&sql.includes('department_id=$1')) return {rows:hasActiveDepartmentTickets?[{id:9}]:[],rowCount:hasActiveDepartmentTickets?1:0};
 if(sql.startsWith('DELETE FROM user_departments')) return {rows:[{user_id:params[1]}],rowCount:1};
 if(sql.startsWith('SELECT id FROM departments WHERE id=$1 AND ativo=TRUE')) return {rows:[{id:params[0]}],rowCount:1};
 if(sql.startsWith('INSERT INTO tickets')) return {rows:[{id:8}],rowCount:1};
 if(sql.includes('FROM tickets t JOIN users s')) return {rows:[{id:8,departmentId:7,departmentName:'Departamento de teste',solicitanteId:1}],rowCount:1};
 if(sql.includes('FROM tickets t WHERE t.id=$1')) return {rows:[{id:9,solicitante_id:2,tecnico_id:3,status:'EM_ATENDIMENTO',department_id:7,tecnico_no_departamento:true}],rowCount:1};
 if(sql.startsWith('SELECT id FROM users WHERE lower(email)')) return {rows:[],rowCount:0};
 if(sql.startsWith('INSERT INTO users') && params.length===4) {
  if(failProvisionInsert) {const error=new Error('simulated local insert failure');error.code='23505';throw error;}
  return {rows:[{id:20,nome:params[1],email:params[2],perfil:params[3],ativo:true}],rowCount:1};
 }
 if(sql.startsWith('SELECT * FROM tickets')) return {rows:[{id:9,solicitante_id:2,tecnico_id:3,status:'EM_ATENDIMENTO'}],rowCount:1};
 if(sql.startsWith('INSERT INTO users')) return {rows:[{id:1,perfil:'PROFESSOR',ativo:true}],rowCount:1};
 return {rows:[],rowCount:0};
};
pool.connect=async()=>({
 query:async(sql,params)=>{
  transactionQueries.push({sql,params});
  if(sql==='SELECT user_id FROM user_departments WHERE department_id=$1 AND user_id=$2 FOR UPDATE') return {rows:[{user_id:2}],rowCount:1};
  if(sql.includes('SELECT id,department_id,tecnico_id FROM tickets')) return {rows:[{id:9,department_id:null,tecnico_id:legacyAssignedTechnician}],rowCount:1};
  if(sql.includes('SELECT user_id FROM user_departments')&&sql.includes('FOR SHARE')) return {rows:technicianLinkedToClassification?[{user_id:legacyAssignedTechnician}]:[],rowCount:technicianLinkedToClassification?1:0};
  if(sql.includes('SELECT id,perfil,ativo FROM users')) return {rows:[userToUpdate],rowCount:1};
  if(sql.includes('SELECT id FROM tickets WHERE tecnico_id=$1')) return {rows:userHasActiveTickets?[{id:9}]:[],rowCount:userHasActiveTickets?1:0};
  if(sql.includes('SELECT id FROM departments')&&sql.includes('ativo=TRUE FOR SHARE')) return {rows:assignedDepartmentActive?[{id:7}]:[],rowCount:assignedDepartmentActive?1:0};
  if(sql.includes('SELECT id FROM departments')&&sql.includes('FOR SHARE')) return {rows:[{id:7}],rowCount:1};
  if(sql.includes("SELECT id FROM users WHERE id=$1 AND perfil='TECNICO'")) return {rows:invalidDepartmentTechnician?[]:[{id:2}],rowCount:invalidDepartmentTechnician?0:1};
  if(sql.includes('FROM tickets')&&sql.includes('NOT IN')) return {rows:hasActiveDepartmentTickets?[{id:9}]:[],rowCount:hasActiveDepartmentTickets?1:0};
  if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK') return {rows:[],rowCount:0};
  if(sql.includes('SELECT t.*')) return {rows:[{id:9,solicitante_id:2,tecnico_id:3,status:'EM_ATENDIMENTO',department_id:7,tecnico_no_departamento:true}],rowCount:1};
  if(sql.includes('FOR SHARE')&&sql.includes('departments')) return pool.query('SELECT id FROM departments WHERE id=$1 AND ativo=TRUE',params);
  if(sql.startsWith('INSERT INTO tickets')) return pool.query(sql,params);
  if(sql.includes('FROM tickets t JOIN users s')) return pool.query(sql,params);
  return pool.query(sql,params);
 },release:()=>{}
});
global.fetch=async(url,options)=>{
 if(String(url).startsWith('https://example.supabase.co')) {
  if(String(url).endsWith('/auth/v1/invite')) {
   const body=JSON.parse(options.body);invitationRequests.push({body,headers:options.headers});
   const id='00000000-0000-4000-8000-'+String(invitationRequests.length).padStart(12,'0');
   return new Response(JSON.stringify({id,email:body.email,user_metadata:body.data}),{status:200});
  }
  if(String(url).includes('/auth/v1/admin/users/')) {
   authCleanupRequests.push({url:String(url),method:options.method});return new Response('{}',{status:200});
  }
  if(String(url).endsWith('/auth/v1/signup')) {
   authRequests.push({url:String(url),body:JSON.parse(options.body)});
   return new Response(JSON.stringify({user:{id:'signup-user',email:'new@example.com'},session:null}));
  }
  if(String(url).includes('/auth/v1/token?grant_type=password')) {
   authRequests.push({url:String(url),body:JSON.parse(options.body)});
   return new Response(JSON.stringify({
    user:{id:'login-user',email:'test@example.com'},
    session:{access_token:'access-token',refresh_token:'refresh-token'}
   }));
  }
  if(options.headers.Authorization==='Bearer invalid') return new Response('{}',{status:401});
  return new Response(JSON.stringify({id:'00000000-0000-4000-8000-000000000001',email:'test@example.com',email_confirmed_at:'2026-01-01'}));
 }
 return realFetch(url,options);
};
const server=require('../src/app').listen(0,'127.0.0.1');
async function request(path,token='valid',options={}) {
 if(!server.listening) await new Promise(r=>server.once('listening',r));
 return fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{
 ...options,headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'}});
}
after(async()=>{global.fetch=realFetch;pool.connect=realConnect;await new Promise(r=>server.close(r));await pool.end();});

test('config pública não expõe secret key e respostas bloqueiam scripts externos',async()=>{
 const response=await request('/config',null);
 assert.equal(response.status,200);
 assert.deepEqual(Object.keys((await response.json()).data).sort(),['publishableKey','url','vapidPublicKey']); // linha alterada para refletir as chaves públicas disponíveis Einstein
 
 assert.ok(response.headers.get('content-security-policy').includes("script-src 'self'"));
});
test('cadastro público encaminha os dados ao Supabase e responde JSON 201',async()=>{
 const response=await request('/usuarios',null,{method:'POST',body:JSON.stringify({nome:'Nova Pessoa',email:'NEW@example.com',senha:'senha-segura-123'})});
 assert.equal(response.status,201);
 const body=await response.json();
 assert.equal(body.success,true);
 assert.equal(body.data.session,null);
 assert.deepEqual(authRequests.at(-1).body,{email:'new@example.com',password:'senha-segura-123',data:{nome:'Nova Pessoa'}});
});
test('login público retorna JSON 200 com a sessão do Supabase',async()=>{
 const response=await request('/login',null,{method:'POST',body:JSON.stringify({email:'TEST@example.com',senha:'senha-segura-123'})});
 assert.equal(response.status,200);
 const body=await response.json();
 assert.equal(body.data.session.access_token,'access-token');
 assert.equal(body.data.session.refresh_token,'refresh-token');
 assert.equal(authRequests.at(-1).url,'https://example.supabase.co/auth/v1/token?grant_type=password');
});
test('rota desconhecida da API continua respondendo JSON em vez de HTML',async()=>{
 const response=await request('/rota-inexistente');
 assert.match(response.headers.get('content-type'),/application\/json/);
 assert.equal(response.status,404);
});
test('API rejeita aus?ncia de token e token inv?lido',async()=>{
 assert.equal((await request('/tickets',null)).status,401);
 assert.equal((await request('/tickets','invalid')).status,401);
});
test('API bloqueia usu?rio inativo',async()=>{
 profile.ativo=false;assert.equal((await request('/tickets')).status,403);profile.ativo=true;
});
test('professor n?o consulta chamado alheio ou lista usu?rios',async()=>{
 assert.equal((await request('/tickets/9')).status,404);
 assert.equal((await request('/users')).status,403);
 assert.equal((await request('/tickets/9/status','valid',{method:'PATCH',body:JSON.stringify({status:'RESOLVIDO'})})).status,403);
});
test('listagem de professor filtra pelo usu?rio autenticado',async()=>{
 assert.equal((await request('/tickets')).status,200);
 const q=queries.findLast(q=>q.sql.includes('LIMIT 50'));
 assert.ok(q.sql.includes('WHERE t.solicitante_id=$1'));assert.equal(q.params[0],1);
});
test('cadastro ignora perfil e identidade fornecidos pelo cliente',async()=>{
 profile=null;
 const response=await request('/users/me','valid',{method:'POST',body:JSON.stringify({nome:'Teste',perfil:'SUPER_ADMIN',auth_user_id:'forged'})});
 assert.equal(response.status,201);assert.equal((await response.json()).data.perfil,'PROFESSOR');
 const q=queries.findLast(q=>q.sql.startsWith('INSERT INTO users'));
 assert.equal(q.params[0],'00000000-0000-4000-8000-000000000001');assert.equal(q.params.length,3);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('super admin convida perfis permitidos e vincula a identidade ao cadastro local',async()=>{
 profile={id:3,perfil:'SUPER_ADMIN',ativo:true};
 for(const perfil of ['PROFESSOR','TECNICO','GESTOR']) {
  const email=perfil.toLowerCase()+'@example.com';
  const response=await request('/users','valid',{method:'POST',body:JSON.stringify({nome:'Conta '+perfil,email,perfil,auth_user_id:'forged'})});
  assert.equal(response.status,201);
  const body=(await response.json()).data;
  assert.equal(body.perfil,perfil);assert.equal(body.email,email);assert.equal(body.conviteEnviado,true);
  const invite=invitationRequests.at(-1);
  assert.deepEqual(invite.body,{email,data:{nome:'Conta '+perfil}});
  assert.equal(invite.headers.apikey,'sb_secret_test');
  const insert=queries.findLast(q=>q.sql.startsWith('INSERT INTO users')&&q.params.length===4);
  assert.equal(insert.params[0],'00000000-0000-4000-8000-'+String(invitationRequests.length).padStart(12,'0'));
 }
 assert.equal((await request('/users','valid',{method:'POST',body:JSON.stringify({nome:'Admin indevido',email:'elevado@example.com',perfil:'SUPER_ADMIN'})})).status,400);
 assert.equal(invitationRequests.length,3);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('cadastro administrativo valida nome e e-mail antes de convidar',async()=>{
 profile={id:3,perfil:'SUPER_ADMIN',ativo:true};
 assert.equal((await request('/users','valid',{method:'POST',body:JSON.stringify({nome:' ',email:'bad',perfil:'PROFESSOR'})})).status,400);
 assert.equal((await request('/users','valid',{method:'POST',body:JSON.stringify({nome:'Teste',email:'bad',perfil:'PROFESSOR'})})).status,400);
 assert.equal(invitationRequests.length,3);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('somente super admin pode provisionar usuários',async()=>{
 profile={id:1,perfil:'PROFESSOR',ativo:true};
 assert.equal((await request('/users','valid',{method:'POST',body:JSON.stringify({nome:'Bloqueado',email:'bloqueado@example.com',perfil:'GESTOR'})})).status,403);
 assert.equal(invitationRequests.length,3);
});
test('remove a identidade de autenticação se falhar a gravação local',async()=>{
 profile={id:3,perfil:'SUPER_ADMIN',ativo:true};failProvisionInsert=true;
 const response=await request('/users','valid',{method:'POST',body:JSON.stringify({nome:'Falha local',email:'falha@example.com',perfil:'TECNICO'})});
 assert.equal(response.status,409);assert.equal(authCleanupRequests.filter(item=>item.method==='DELETE').length,1);
 failProvisionInsert=false;profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('contagens do dashboard retornam totais reais por status e departamento',async()=>{
 const response=await request('/tickets/counts');
 assert.equal(response.status,200);
 const data=(await response.json()).data;
 assert.deepEqual(data.porStatus,{ABERTO:2,EM_ATENDIMENTO:0,PENDENTE:1,RESOLVIDO:0,FECHADO:0});
 assert.deepEqual(data.porDepartamento,[
  {departmentId:7,departmentName:'Departamento de teste',total:2},
  {departmentId:null,departmentName:'Sem departamento',total:1}
 ]);
 const query=queries.findLast(item=>item.sql.includes("SELECT 'status' AS tipo"));
 assert.ok(query.sql.includes('t.solicitante_id=$1'));
 assert.deepEqual(query.params,[profile.id]);
});

test('departamentos podem ser consultados e administrados pelo super admin',async()=>{
 profile={id:1,perfil:'PROFESSOR',ativo:true};
 assert.equal((await request('/departments')).status,200);
 assert.equal((await request('/departments','valid',{method:'POST',body:JSON.stringify({nome:'Sem permissao'})})).status,403);
 profile={id:3,perfil:'SUPER_ADMIN',ativo:true};
 assert.equal((await request('/departments','valid',{method:'POST',body:JSON.stringify({nome:'Novo setor'})})).status,201);
 assert.equal((await request('/departments/7/technicians')).status,200);
 assert.equal((await request('/departments/7/technicians/2','valid',{method:'PUT'})).status,201);
 assert.equal((await request('/departments/7/technicians/2','valid',{method:'DELETE'})).status,200);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('tecnicos sao filtrados pelo departamento solicitado',async()=>{
 profile={id:4,perfil:'GESTOR',ativo:true};
 assert.equal((await request('/users/technicians?departmentId=7')).status,200);
 const query=queries.findLast(item=>item.sql.includes('JOIN user_departments ud')&&item.sql.includes('department_id=$1'));
 assert.deepEqual(query.params,[7]);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('fila de chamados de tecnico aplica departamento e preserva chamados antigos atribuidos',async()=>{
 profile={id:2,perfil:'TECNICO',ativo:true};
 assert.equal((await request('/tickets')).status,200);
 const query=queries.findLast(item=>item.sql.includes('LIMIT 50')&&item.sql.includes('user_departments'));
 assert.ok(query.sql.includes('t.department_id IS NULL'));
 assert.ok(query.sql.includes("t.status='ABERTO' AND t.tecnico_id IS NULL"));
 assert.deepEqual(query.params,[2,0]);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('professor precisa indicar departamento e chamado retorna seus dados',async()=>{
 profile={id:1,perfil:'PROFESSOR',ativo:true};
 const body={titulo:'Chamado departamental',descricao:'Descricao',laboratorio:'Lab 1',categoria:'Rede',prioridade:'MEDIA',nivelSla:'P3'};
 assert.equal((await request('/tickets','valid',{method:'POST',body:JSON.stringify(body)})).status,400);
 const response=await request('/tickets','valid',{method:'POST',body:JSON.stringify({...body,departmentId:7})});
 assert.equal(response.status,201);
 const ticket=(await response.json()).data;
 assert.equal(ticket.departmentId,7);assert.equal(ticket.departmentName,'Departamento de teste');
 const insert=queries.findLast(item=>item.sql.startsWith('INSERT INTO tickets'));
 assert.equal(insert.params[5],7);

 for(const categoria of ['Manutenção predial','Elétrica','Ar-condicionado','Segurança/Infraestrutura']) {
  const categorized=await request('/tickets','valid',{method:'POST',body:JSON.stringify({...body,departmentId:7,categoria})});
  assert.equal(categorized.status,201,`Categoria não aceita: ${categoria}`);
  const categoryInsert=transactionQueries.findLast(item=>item.sql.startsWith('INSERT INTO tickets'));
  assert.equal(categoryInsert.params[3],categoria);
 }
});
test('somente SUPER_ADMIN classifica chamado legado e recusa nova classificação',async()=>{
 profile={id:1,perfil:'GESTOR',ativo:true};
 assert.equal((await request('/tickets/9/department','valid',{method:'PATCH',body:JSON.stringify({departmentId:7})})).status,403);
 profile={id:1,perfil:'SUPER_ADMIN',ativo:true};
 const response=await request('/tickets/9/department','valid',{method:'PATCH',body:JSON.stringify({departmentId:7})});
 assert.equal(response.status,200);
 const departmentLock=transactionQueries.some(entry=>entry.sql.includes('FOR SHARE')&&entry.sql.includes('departments'));
 assert.equal(departmentLock,true);
});
test('classificacao preserva acesso do tecnico atribuido',async()=>{
 profile={id:3,perfil:'SUPER_ADMIN',ativo:true};legacyAssignedTechnician=2;technicianLinkedToClassification=false;
 const body=JSON.stringify({departmentId:7});
 const rejected=await request('/tickets/9/department','valid',{method:'PATCH',body});
 assert.equal(rejected.status,409);
 assert.match((await rejected.json()).message,/tecnico atualmente atribuido nao pertence/);
 technicianLinkedToClassification=true;
 assert.equal((await request('/tickets/9/department','valid',{method:'PATCH',body})).status,200);
 assert.ok(transactionQueries.some(entry=>entry.sql.includes('user_departments')&&entry.sql.includes('FOR SHARE')));
 legacyAssignedTechnician=null;technicianLinkedToClassification=true;profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('bloqueia desativacao ou mudanca de perfil de tecnico com chamados ativos',async()=>{
 profile={id:3,perfil:'SUPER_ADMIN',ativo:true};userToUpdate={id:2,perfil:'TECNICO',ativo:true};userHasActiveTickets=true;
 const deactivation=await request('/users/2','valid',{method:'PATCH',body:JSON.stringify({ativo:false})});
 assert.equal(deactivation.status,409);
 assert.match((await deactivation.json()).message,/chamados ativos atribu/);
 const roleChange=await request('/users/2','valid',{method:'PATCH',body:JSON.stringify({perfil:'PROFESSOR'})});
 assert.equal(roleChange.status,409);
 userHasActiveTickets=false;
 assert.equal((await request('/users/2','valid',{method:'PATCH',body:JSON.stringify({ativo:false})})).status,200);
 assert.ok(transactionQueries.some(entry=>entry.sql.includes('FOR UPDATE')&&entry.sql.includes('users')));
 userToUpdate={id:2,perfil:'TECNICO',ativo:true};profile={id:1,perfil:'PROFESSOR',ativo:true};
});
test('gestor so pode atribuir tecnico vinculado ao departamento do chamado',async()=>{
 let technicianBelongs=false;
 pool.connect=async()=>({
  query:async(sql)=>{
   if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK') return {rows:[],rowCount:0};
   if(sql.includes('FOR UPDATE')) return {rows:[{id:9,status:'ABERTO',tecnico_id:null,department_id:7}],rowCount:1};
   if(sql.includes('FROM departments')&&sql.includes('FOR SHARE')) return {rows:assignedDepartmentActive?[{id:7}]:[],rowCount:assignedDepartmentActive?1:0};
   if(sql.includes('FROM users u JOIN user_departments ud')) return {rows:technicianBelongs?[{id:2}]:[],rowCount:technicianBelongs?1:0};
   return {rows:[],rowCount:1};
  },release:()=>{}
 });
 profile={id:4,perfil:'GESTOR',ativo:true};
 const body=JSON.stringify({tecnicoId:2});
 assignedDepartmentActive=false;
 const inactiveDepartment=await request('/tickets/9/assign','valid',{method:'PATCH',body});
 assert.equal(inactiveDepartment.status,409);
 assert.match((await inactiveDepartment.json()).message,/departamento do chamado esta inativo/);
 assignedDepartmentActive=true;
 assert.equal((await request('/tickets/9/assign','valid',{method:'PATCH',body})).status,400);
 technicianBelongs=true;
 assert.equal((await request('/tickets/9/assign','valid',{method:'PATCH',body})).status,200);
 profile={id:1,perfil:'PROFESSOR',ativo:true};
});
