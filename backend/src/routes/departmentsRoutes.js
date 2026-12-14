const router = require('express').Router();
const pool = require('../config/database');
const { exigirUsuario, permitir } = require('../middlewares/auth');
const { ok, fail, id, text } = require('../utils/http');

router.use(exigirUsuario);

router.get('/', async (req,res) => {
 const incluirInativos = req.query.incluirInativos === 'true' && req.user.perfil === 'SUPER_ADMIN';
 const result = await pool.query(
  'SELECT id,nome,ativo,criado_em FROM departments WHERE ($1::boolean OR ativo=TRUE) ORDER BY nome,id',
  [incluirInativos]);
 ok(res,result.rows);
});

router.post('/', permitir('SUPER_ADMIN'), async (req,res) => {
 const nome = text(req.body?.nome,'Nome do departamento',150);
 const result = await pool.query(
  'INSERT INTO departments(nome) VALUES($1) RETURNING id,nome,ativo,criado_em',
  [nome]);
 ok(res,result.rows[0],201);
});

router.patch('/:departmentId', permitir('SUPER_ADMIN'), async (req,res) => {
 const departmentId = id(req.params.departmentId);
 const { nome, ativo } = req.body || {};
 if (nome === undefined && ativo === undefined) throw fail(400,'Informe nome ou ativo.');
 const nomeValidado = nome === undefined ? null : text(nome,'Nome do departamento',150);
 if (ativo !== undefined && typeof ativo !== 'boolean') throw fail(400,'Ativo deve ser booleano.');
 const result = await pool.query(
  'UPDATE departments SET nome=COALESCE($1,nome),ativo=COALESCE($2,ativo),atualizado_em=NOW() WHERE id=$3 RETURNING id,nome,ativo,criado_em',
  [nomeValidado,ativo ?? null,departmentId]);
 if (!result.rowCount) throw fail(404,'Departamento nao encontrado.');
 ok(res,result.rows[0]);
});

router.get('/:departmentId/technicians', permitir('SUPER_ADMIN'), async (req,res) => {
 const departmentId = id(req.params.departmentId);
 const result = await pool.query(
  `SELECT u.id,u.nome,u.email,u.ativo
   FROM user_departments ud JOIN users u ON u.id=ud.user_id
   WHERE ud.department_id=$1 AND u.perfil='TECNICO'
   ORDER BY u.nome,u.id`,
  [departmentId]);
 ok(res,result.rows);
});

router.put('/:departmentId/technicians/:userId', permitir('SUPER_ADMIN'), async (req,res) => {
 const departmentId = id(req.params.departmentId);
 const userId = id(req.params.userId);
 const client=await pool.connect(); let result;
 try {
  await client.query('BEGIN');
  const department=await client.query('SELECT id FROM departments WHERE id=$1 AND ativo=TRUE FOR SHARE',[departmentId]);
  const technician=await client.query("SELECT id FROM users WHERE id=$1 AND perfil='TECNICO' AND ativo=TRUE FOR SHARE",[userId]);
  if(!department.rowCount||!technician.rowCount) throw fail(400,'Departamento inativo ou usuario nao e tecnico ativo.');
  result=await client.query('INSERT INTO user_departments(user_id,department_id) VALUES($1,$2) ON CONFLICT(user_id,department_id) DO NOTHING RETURNING user_id,department_id',[userId,departmentId]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 ok(res,{userId,departmentId,associado:true},result.rowCount ? 201 : 200);
});

router.delete('/:departmentId/technicians/:userId', permitir('SUPER_ADMIN'), async (req,res) => {
 const departmentId = id(req.params.departmentId);
 const userId = id(req.params.userId);
 const client = await pool.connect();
 try {
  await client.query('BEGIN');
  const association = await client.query(
   'SELECT user_id FROM user_departments WHERE department_id=$1 AND user_id=$2 FOR UPDATE',
   [departmentId,userId]);
  if (!association.rowCount) throw fail(404,'Associacao de departamento nao encontrada.');
  const activeTickets = await client.query(
   `SELECT id FROM tickets
    WHERE department_id=$1 AND tecnico_id=$2 AND status NOT IN ('RESOLVIDO','FECHADO')
    LIMIT 1`,
   [departmentId,userId]);
  if (activeTickets.rowCount) throw fail(409,'Reatribua ou encerre os chamados ativos antes de remover o tecnico do departamento.');
  await client.query('DELETE FROM user_departments WHERE department_id=$1 AND user_id=$2',[departmentId,userId]);
  await client.query('COMMIT');
 } catch (error) {
  await client.query('ROLLBACK');
  throw error;
 } finally { client.release(); }
 ok(res,{userId,departmentId,associado:false});
});

module.exports = router;
