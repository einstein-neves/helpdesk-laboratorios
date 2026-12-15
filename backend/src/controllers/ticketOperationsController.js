const pool = require('../config/database');
const { ok, fail, id, text } = require('../utils/http');
const { podeConsultar } = require('../config/permissions');
// Colunas e junções comuns mantêm o formato da resposta consistente nas consultas.
const fields = `t.id,t.titulo,t.descricao,t.laboratorio,t.categoria,t.prioridade,t.status,
 t.solicitante_id AS "solicitanteId",s.nome AS "solicitanteNome",
 t.tecnico_id AS "tecnicoId",u.nome AS "tecnicoNome",
 t.department_id AS "departmentId",d.nome AS "departmentName",
 t.data_abertura AS "dataAbertura",t.data_atualizacao AS "dataAtualizacao",
 t.nivel_sla AS "nivelSla",t.prazo_sla AS "prazoSla"`;
const from = ' FROM tickets t JOIN users s ON s.id=t.solicitante_id LEFT JOIN users u ON u.id=t.tecnico_id LEFT JOIN departments d ON d.id=t.department_id ';
const formatoUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statusValidos = ['ABERTO','EM_ATENDIMENTO','PENDENTE','RESOLVIDO','FECHADO'];

function validarOperacaoId(valor) {
 if (valor == null) return null;
 if (typeof valor !== 'string' || !formatoUuid.test(valor)) throw fail(400,'Identificador da operação inválido.');
 return valor;
}

async function operacaoJaAplicada(client, req, { operationId, tipo, ticketId, departmentId = null, tecnicoId = null }) {
 if (!operationId) return false;
 const result = await client.query(
  'SELECT chamado_id,tipo,department_id,tecnico_id FROM ticket_client_operations WHERE usuario_id=$1 AND client_operation_id=$2 FOR SHARE',
  [req.user.id, operationId]
 );
 if (!result.rowCount) return false;
 const anterior = result.rows[0];
 if (String(anterior.chamado_id) !== String(ticketId) || anterior.tipo !== tipo ||
     (anterior.department_id == null ? null : String(anterior.department_id)) !== (departmentId == null ? null : String(departmentId)) ||
     (anterior.tecnico_id == null ? null : String(anterior.tecnico_id)) !== (tecnicoId == null ? null : String(tecnicoId))) {
  throw fail(409,'Identificador da operação já utilizado.');
 }
 return true;
}

async function guardarOperacao(client, req, { operationId, tipo, ticketId, departmentId = null, tecnicoId = null }) {
 if (!operationId) return;
 await client.query(
  'INSERT INTO ticket_client_operations(usuario_id,client_operation_id,chamado_id,tipo,department_id,tecnico_id) VALUES($1,$2,$3,$4,$5,$6)',
  [req.user.id, operationId, ticketId, tipo, departmentId, tecnicoId]
 );
}
async function listar(req,res) {
 const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
 if (!Number.isSafeInteger(offset) || offset<0) throw fail(400,'Offset invalido.');
 const filters = [];
 const params = [];
 // A consulta já filtra por perfil para não depender de filtros enviados pelo navegador.
 if (req.user.perfil === 'PROFESSOR') {
  params.push(req.user.id);
  filters.push('t.solicitante_id=$'+params.length);
 } else if (req.user.perfil === 'TECNICO') {
  params.push(req.user.id);
  const userParam = '$'+params.length;
  const linked = "EXISTS (SELECT 1 FROM user_departments ud WHERE ud.user_id="+userParam+" AND ud.department_id=t.department_id)";
  filters.push("((t.tecnico_id="+userParam+" AND (t.department_id IS NULL OR "+linked+")) OR (t.status='ABERTO' AND t.tecnico_id IS NULL AND "+linked+"))");
 }
 if (req.query.status !== undefined) {
  const statuses = ['ABERTO','EM_ATENDIMENTO','PENDENTE','RESOLVIDO','FECHADO'];
  if (!statuses.includes(req.query.status)) throw fail(400,'Status invalido.');
  params.push(req.query.status);
  filters.push('t.status=$'+params.length);
 }
 if (req.query.departmentId !== undefined) {
  const departmentId = Number(req.query.departmentId);
  if (!Number.isSafeInteger(departmentId) || departmentId <= 0) throw fail(400,'Departamento invalido.');
  params.push(departmentId);
  filters.push('t.department_id=$'+params.length);
 }
 params.push(offset);
 const where = filters.length ? filters.join(' AND ') : 'TRUE';
 const result=await pool.query("SELECT "+fields+from+"WHERE "+where+" ORDER BY t.prazo_sla ASC,CASE t.nivel_sla WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 ELSE 4 END,t.data_abertura ASC,t.id ASC LIMIT 50 OFFSET $"+params.length,params);
 ok(res,result.rows);
}
async function contar(req,res) {
 const params=[];
 const filters=[];
 if(req.user.perfil==='PROFESSOR'){
  params.push(req.user.id);
  filters.push('t.solicitante_id=$'+params.length);
 }else if(req.user.perfil==='TECNICO'){
  params.push(req.user.id);
  const userParam='$'+params.length;
  const linked='EXISTS (SELECT 1 FROM user_departments ud WHERE ud.user_id='+userParam+' AND ud.department_id=t.department_id)';
  filters.push("((t.tecnico_id="+userParam+" AND (t.department_id IS NULL OR "+linked+")) OR (t.status='ABERTO' AND t.tecnico_id IS NULL AND "+linked+"))");
 }
 const where=filters.length?filters.join(' AND '):'TRUE';
 const result=await pool.query(`
  SELECT 'status' AS tipo,t.status AS chave,NULL::text AS nome,COUNT(*)::integer AS total
  FROM tickets t WHERE ${where} GROUP BY t.status
  UNION ALL
  SELECT 'departamento' AS tipo,COALESCE(t.department_id::text,'') AS chave,
         COALESCE(d.nome,'Sem departamento') AS nome,COUNT(*)::integer AS total
  FROM tickets t LEFT JOIN departments d ON d.id=t.department_id
  WHERE ${where} GROUP BY t.department_id,d.nome`,params);
 const porStatus=Object.fromEntries(statusValidos.map(status=>[status,0]));
 const porDepartamento=[];
 for(const row of result.rows){
  if(row.tipo==='status') porStatus[row.chave]=row.total;
  else porDepartamento.push({departmentId:row.chave?Number(row.chave):null,departmentName:row.nome,total:row.total});
 }
 porDepartamento.sort((a,b)=>b.total-a.total||a.departmentName.localeCompare(b.departmentName));
 ok(res,{porStatus,porDepartamento});
}
async function buscar(req,res) {
 const ticketId=id(req.params.id);
 const client=await pool.connect();
 try {
  await client.query('BEGIN');
  const result=await client.query('SELECT t.*,FALSE AS tecnico_no_departamento FROM tickets t WHERE t.id=$1 FOR SHARE',[ticketId]);
  if(!result.rowCount) throw fail(404,'Chamado nao encontrado.');
  const ticket=result.rows[0];
  if(req.user.perfil==='TECNICO' && ticket.department_id!=null){const link=await client.query('SELECT user_id FROM user_departments WHERE user_id=$1 AND department_id=$2 FOR SHARE',[req.user.id,ticket.department_id]);ticket.tecnico_no_departamento=link.rowCount>0;}
  if(!podeConsultar(req.user,ticket)) throw fail(404,'Chamado nao encontrado.');
  const detail=await client.query('SELECT '+fields+from+'WHERE t.id=$1',[ticketId]);
  await client.query('COMMIT'); ok(res,detail.rows[0]);
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
async function criar(req, res) {
    // Dados de solicitante, responsável e prazo são definidos pelo backend autenticado.
    const body = req.body || {};
    const titulo = text(body.titulo, 'Titulo', 200);
    const descricao = text(body.descricao, 'Descricao', 10000);
    const laboratorio = text(body.laboratorio, 'Laboratorio', 150);
    const departmentId = id(body.departmentId);
    const categoria = body.categoria == null ? null : text(body.categoria, 'Categoria', 100);
    const prioridade = body.prioridade ?? 'MEDIA';

    if (!['ALTA', 'MEDIA', 'BAIXA'].includes(prioridade)) {
        throw fail(400, 'Prioridade invalida.');
    }

    const nivelSla = body.nivelSla ?? { ALTA: 'P2', MEDIA: 'P3', BAIXA: 'P4' }[prioridade];
    const sla = {
        P1: { prioridade: 'ALTA', horas: 4 },
        P2: { prioridade: 'ALTA', horas: 8 },
        P3: { prioridade: 'MEDIA', horas: 24 },
        P4: { prioridade: 'BAIXA', horas: 72 },
    };

    if (!Object.hasOwn(sla, nivelSla) || sla[nivelSla].prioridade !== prioridade) {
        throw fail(400, 'SLA incompativel com a prioridade.');
    }

    const clientRequestId = body.clientRequestId ?? null;
    const formatoUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (clientRequestId !== null &&
        (typeof clientRequestId !== 'string' || !formatoUuid.test(clientRequestId))) {
        throw fail(400, 'Identificador do chamado invalido.');
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Se essa chave já foi usada por este solicitante, devolve o chamado existente.
        if (clientRequestId) {
            const existente = await client.query(
                'SELECT id FROM tickets WHERE solicitante_id=$1 AND client_request_id=$2',
                [req.user.id, clientRequestId]
            );

            if (existente.rowCount) {
                const detail = await client.query(
                    'SELECT ' + fields + from + 'WHERE t.id=$1',
                    [existente.rows[0].id]
                );
                await client.query('COMMIT');
                ok(res, detail.rows[0]);
                return;
            }
        }

        const department = await client.query(
            'SELECT id FROM departments WHERE id=$1 AND ativo=TRUE FOR SHARE',
            [departmentId]
        );

        if (!department.rowCount) {
            throw fail(400, 'Departamento invalido ou inativo.');
        }

        const result = await client.query(
            `INSERT INTO tickets
                (titulo, descricao, laboratorio, categoria, prioridade, department_id,
                 solicitante_id, nivel_sla, prazo_sla, client_request_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
                     NOW() + ($9 * INTERVAL '1 hour'), $10)
             ON CONFLICT (solicitante_id, client_request_id) DO NOTHING
             RETURNING id`,
            [
                titulo,
                descricao,
                laboratorio,
                categoria,
                prioridade,
                departmentId,
                req.user.id,
                nivelSla,
                sla[nivelSla].horas,
                clientRequestId,
            ]
        );

        // Outra tentativa pode ter chegado ao mesmo tempo. Nesse caso, busca a primeira.
        let ticketId = result.rows[0]?.id;

        if (!ticketId && clientRequestId) {
            const existente = await client.query(
                'SELECT id FROM tickets WHERE solicitante_id=$1 AND client_request_id=$2',
                [req.user.id, clientRequestId]
            );
            ticketId = existente.rows[0]?.id;
        }

        if (!ticketId) {
            throw new Error('Nao foi possivel confirmar a criacao do chamado.');
        }

        const detail = await client.query(
            'SELECT ' + fields + from + 'WHERE t.id=$1',
            [ticketId]
        );

        await client.query('COMMIT');
        if (result.rowCount && nivelSla === 'P1') {
            require('../services/pushService').notifyP1Ticket(ticketId)
                .catch(error => console.error('Falha ao enviar alerta P1:', error.code || error.name));
        }
        ok(res, detail.rows[0], result.rowCount ? 201 : 200);
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
async function classificar(req,res){
 const ticketId=id(req.params.id),departmentId=id(req.body?.departmentId),client=await pool.connect();
 const clientOperationId=validarOperacaoId(req.body?.clientOperationId);
 try{
  await client.query('BEGIN');
  const ticket=await client.query('SELECT id,department_id,tecnico_id FROM tickets WHERE id=$1 FOR UPDATE',[ticketId]);
  if(!ticket.rowCount)throw fail(404,'Chamado nao encontrado.');
  if(await operacaoJaAplicada(client,req,{operationId:clientOperationId,tipo:'CLASSIFICAR_CHAMADO',ticketId,departmentId})){
   await client.query('COMMIT');
   ok(res,(await pool.query('SELECT '+fields+from+'WHERE t.id=$1',[ticketId])).rows[0]);
   return;
  }
  if(ticket.rows[0].department_id!==null)throw fail(409,'Chamado ja possui departamento.');
  const department=await client.query('SELECT id FROM departments WHERE id=$1 AND ativo=TRUE FOR SHARE',[departmentId]);
  if(!department.rowCount)throw fail(400,'Departamento invalido ou inativo.');
  if(ticket.rows[0].tecnico_id!==null){
   const technicianLink=await client.query('SELECT user_id FROM user_departments WHERE user_id=$1 AND department_id=$2 FOR SHARE',[ticket.rows[0].tecnico_id,departmentId]);
   if(!technicianLink.rowCount)throw fail(409,'O tecnico atualmente atribuido nao pertence ao departamento escolhido. Associe-o ao departamento ou trate a atribuicao antes de classificar.');
  }
  await client.query('UPDATE tickets SET department_id=$1,data_atualizacao=NOW() WHERE id=$2',[departmentId,ticketId]);
  await guardarOperacao(client,req,{operationId:clientOperationId,tipo:'CLASSIFICAR_CHAMADO',ticketId,departmentId});
  await client.query('COMMIT');
 }catch(error){try{await client.query('ROLLBACK');}catch(rollbackError){console.error('Falha no rollback da classificacao:',rollbackError.code||rollbackError.name);}throw error;}finally{client.release();}
 ok(res,(await pool.query('SELECT '+fields+from+'WHERE t.id=$1',[ticketId])).rows[0]);
}
async function atribuir(req,res) {
 const ticketId=id(req.params.id);
const tecnicoId = id(req.body?.tecnicoId);
const clientOperationId=validarOperacaoId(req.body?.clientOperationId);
 // O bloqueio transacional impede que dois técnicos assumam o mesmo chamado.
 const client=await pool.connect();
 try {
  await client.query('BEGIN');
  const result=await client.query('SELECT * FROM tickets WHERE id=$1 FOR UPDATE',[ticketId]);
  if (!result.rowCount) throw fail(404,'Chamado nao encontrado.');
  const ticket=result.rows[0];
  if(await operacaoJaAplicada(client,req,{operationId:clientOperationId,tipo:'ATRIBUIR_TECNICO',ticketId,tecnicoId})){
   await client.query('COMMIT');
   ok(res,(await pool.query('SELECT '+fields+from+'WHERE t.id=$1',[ticketId])).rows[0]);
   return;
  }
  if (ticket.status!=='ABERTO' || ticket.tecnico_id!==null) throw fail(409,'Chamado nao disponivel para atribuicao.');
  if (!ticket.department_id) throw fail(409,'Chamado antigo sem departamento; classifique o chamado antes de atribuir um tecnico.');
  const department=await client.query('SELECT id FROM departments WHERE id=$1 AND ativo=TRUE FOR SHARE',[ticket.department_id]);
  if(!department.rowCount) throw fail(409,'O departamento do chamado esta inativo; nao e possivel atribuir um tecnico.');
  const tecnico=await client.query(
   `SELECT u.id FROM users u JOIN user_departments ud ON ud.user_id=u.id
    WHERE u.id=$1 AND u.perfil='TECNICO' AND u.ativo=TRUE AND ud.department_id=$2
    FOR SHARE OF u,ud`,
   [tecnicoId,ticket.department_id]);
  if (!tecnico.rowCount) throw fail(400,'Tecnico invalido, desativado ou sem vinculo com o departamento do chamado.');
  await client.query("UPDATE tickets SET tecnico_id=$1,status='EM_ATENDIMENTO',data_atualizacao=NOW() WHERE id=$2",[tecnicoId,ticketId]);
  await client.query("INSERT INTO ticket_history(chamado_id,usuario_id,status_anterior,status_novo,observacao) VALUES($1,$2,'ABERTO','EM_ATENDIMENTO',$3)",[ticketId,req.user.id,'Atribuido ao tecnico '+tecnicoId]);
  await guardarOperacao(client,req,{operationId:clientOperationId,tipo:'ATRIBUIR_TECNICO',ticketId,tecnicoId});
  await client.query('COMMIT');
 } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
 ok(res,(await pool.query('SELECT '+fields+from+'WHERE t.id=$1',[ticketId])).rows[0]);
}
module.exports={listar,contar,buscar,criar,atribuir,classificar};
