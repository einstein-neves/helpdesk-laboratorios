const router = require('express').Router();
const { createClient } = require('@supabase/supabase-js');
const pool = require('../config/database');
const { getSupabaseConfig } = require('../config/supabase');
const { exigirUsuario, permitir } = require('../middlewares/auth');
const { PERFIS } = require('../config/permissions');
const { ok, fail, id, text } = require('../utils/http');
// Primeiro acesso integrado: cria o perfil PROFESSOR a partir da identidade
// verificada pelo middleware. Nome, perfil e identidade não são promovidos pelo cliente.
router.post('/me', async (req, res) => {
 const nome = text(req.body?.nome, 'Nome', 150);
 if (req.user) return ok(res, req.user);
 const result = await pool.query(
  'INSERT INTO users(auth_user_id,nome,email) VALUES($1,$2,$3) ON CONFLICT(auth_user_id) DO UPDATE SET auth_user_id=EXCLUDED.auth_user_id RETURNING id,nome,email,perfil,ativo',
  [req.identity.id, nome, req.identity.email.trim().toLowerCase()]);
 return ok(res, result.rows[0], 201);
});
router.use(exigirUsuario);
// Endpoints abaixo só operam sobre uma conta local autenticada.
router.post('/', permitir('SUPER_ADMIN'), async (req,res) => {
 const nome = text(req.body?.nome, 'Nome', 150);
 const email = text(req.body?.email, 'E-mail', 254).toLowerCase();
 const perfil = req.body?.perfil;
 const perfisPermitidos = ['PROFESSOR','TECNICO','GESTOR'];
 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400,'E-mail invalido.');
 if (!perfisPermitidos.includes(perfil)) throw fail(400,'Perfil invalido.');

 const existente = await pool.query('SELECT id FROM users WHERE lower(email)=lower($1) LIMIT 1',[email]);
 if (existente.rowCount) throw fail(409,'Ja existe um usuario com este e-mail.');

 const { url, key } = getSupabaseConfig({admin:true});
 const supabase = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 let invited;
 try {
  invited = await supabase.auth.admin.inviteUserByEmail(email,{data:{nome}});
 } catch {
  throw fail(503,'Nao foi possivel convidar o usuario pelo servico de autenticacao.');
 }
 if (invited.error) {
  const status = invited.error.status === 429 ? 429 : invited.error.status >= 400 && invited.error.status < 500 ? 409 : 503;
  throw fail(status,'Nao foi possivel convidar o usuario pelo servico de autenticacao.');
 }
 const identity = invited.data?.user;
 if (!identity?.id || !identity.email) throw fail(502,'Resposta invalida do servico de autenticacao.');

 let result;
 try {
  result = await pool.query(
   'INSERT INTO users(auth_user_id,nome,email,perfil) VALUES($1,$2,$3,$4) RETURNING id,nome,email,perfil,ativo',
   [identity.id,nome,identity.email.trim().toLowerCase(),perfil]);
 } catch (error) {
  try {
   const cleanup = await supabase.auth.admin.deleteUser(identity.id);
   if (cleanup.error) console.error('Falha ao remover identidade Supabase apos erro de cadastro local:',cleanup.error.status || 'AUTH_ERROR');
  } catch (cleanupError) {
   console.error('Falha ao remover identidade Supabase apos erro de cadastro local:',cleanupError.status || cleanupError.name || 'AUTH_ERROR');
  }
  throw error;
 }
 ok(res,{...result.rows[0],conviteEnviado:true},201);
});
router.get('/technicians', permitir('GESTOR','SUPER_ADMIN'), async (req,res) => {
 const departmentId = req.query.departmentId === undefined ? null : id(req.query.departmentId);
 const result = departmentId === null
  ? await pool.query("SELECT id,nome FROM users WHERE perfil='TECNICO' AND ativo=TRUE ORDER BY nome,id")
  : await pool.query(
   `SELECT u.id,u.nome FROM users u
    JOIN user_departments ud ON ud.user_id=u.id
    WHERE u.perfil='TECNICO' AND u.ativo=TRUE AND ud.department_id=$1
    ORDER BY u.nome,u.id`,
   [departmentId]);
 ok(res,result.rows);
});
router.get('/me', (req,res) => ok(res,req.user));
router.get('/', permitir('SUPER_ADMIN'), async (req,res) => {
 const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
 if (!Number.isSafeInteger(offset) || offset < 0) throw fail(400,'Offset invalido.');
 const result = await pool.query('SELECT id,nome,email,perfil,ativo,criado_em FROM users ORDER BY id LIMIT 50 OFFSET $1',[offset]);
 ok(res,result.rows);
});
router.patch('/:id', permitir('SUPER_ADMIN'), async (req,res) => {
 const userId = id(req.params.id);
 const {perfil, ativo} = req.body || {};
 if (perfil === undefined && ativo === undefined) throw fail(400,'Informe perfil ou ativo.');
 if (perfil !== undefined && !PERFIS.includes(perfil)) throw fail(400,'Perfil invalido.');
 if (ativo !== undefined && typeof ativo !== 'boolean') throw fail(400,'Ativo deve ser booleano.');
 if (userId === req.user.id && (ativo === false || (perfil !== undefined && perfil !== 'SUPER_ADMIN')))
  throw fail(409,'Nao e permitido remover seu proprio acesso administrativo.');
 const client=await pool.connect(); let result;
 try {
  await client.query('BEGIN');
  const current=await client.query('SELECT id,perfil,ativo FROM users WHERE id=$1 FOR UPDATE',[userId]);
  if(!current.rowCount) throw fail(404,'Usuario nao encontrado.');
  const desativandoTecnico=current.rows[0].perfil==='TECNICO' && (ativo===false || (perfil!==undefined && perfil!=='TECNICO'));
  if(desativandoTecnico){
   const tickets=await client.query("SELECT id FROM tickets WHERE tecnico_id=$1 AND status NOT IN ('RESOLVIDO','FECHADO') LIMIT 1",[userId]);
   if(tickets.rowCount) throw fail(409,'O tecnico possui chamados ativos atribuídos. Resolva-os ou trate as atribuicoes antes de desativar ou mudar o perfil.');
  }
  result=await client.query('UPDATE users SET perfil=COALESCE($1,perfil),ativo=COALESCE($2,ativo),atualizado_em=NOW() WHERE id=$3 RETURNING id,nome,email,perfil,ativo',[perfil ?? null,ativo ?? null,userId]);
  await client.query('COMMIT');
 }catch(error){try{await client.query('ROLLBACK');}catch(rollbackError){console.error('Falha no rollback da atualizacao de usuario:',rollbackError.code||rollbackError.name);}throw error;}finally{client.release();}
 ok(res,result.rows[0]);
});
module.exports = router;
