const pool = require("../config/database");
const { podeConsultar, podeAlterarStatus } = require("../config/permissions");
const { fail } = require("../utils/http");

// Define quais transições de status são permitidas.
const transicoesPermitidas = {
    ABERTO: ["EM_ATENDIMENTO"],
    EM_ATENDIMENTO: ["PENDENTE", "RESOLVIDO"],
    PENDENTE: ["EM_ATENDIMENTO", "RESOLVIDO"],
    RESOLVIDO: ["FECHADO"],
    FECHADO: []
};

// Verifica se uma transição de status é permitida.
function podeTransicionar(statusAtual, statusNovo) {
    return transicoesPermitidas[statusAtual]?.includes(statusNovo) || false;
}

// Função responsável por alterar o status e registrar o histórico.

async function alterarStatus(chamadoId, usuario, statusNovo, observacao = null, clientOperationId = null) {
    const conexao = await pool.connect();
    let transacaoIniciada = false;

    try {
        await conexao.query("BEGIN");
        transacaoIniciada = true;

        // Busca o chamado e bloqueia sua linha durante a operação.
        const resultado = await conexao.query(
            `SELECT t.id,t.status,t.tecnico_id,t.solicitante_id,t.department_id,
                    EXISTS(SELECT 1 FROM user_departments ud WHERE ud.user_id=$2 AND ud.department_id=t.department_id) AS tecnico_no_departamento
             FROM tickets t
             WHERE t.id = $1
             FOR UPDATE`,
            [chamadoId,usuario?.id]
        );

        if (resultado.rowCount === 0) {
            const erro = new Error("Chamado não encontrado.");
            erro.statusCode = 404;
            throw erro;
        }

        const chamado = resultado.rows[0];
        if (clientOperationId) {
    const operacaoAnterior = await conexao.query(
        `SELECT chamado_id, status_novo, observacao, data_alteracao
         FROM ticket_history
         WHERE usuario_id=$1 AND client_operation_id=$2`,
        [usuario.id, clientOperationId]
    );

    if (operacaoAnterior.rowCount) {
        const anterior = operacaoAnterior.rows[0];
        const mesmaOperacao =
            String(anterior.chamado_id) === String(chamadoId) &&
            anterior.status_novo === statusNovo &&
            (anterior.observacao ?? null) === (observacao ?? null);

        if (!mesmaOperacao) {
            throw fail(409, 'Identificador da operação já utilizado.');
        }

        await conexao.query('COMMIT');
        transacaoIniciada = false;

        return {
            id: chamadoId,
            status: anterior.status_novo,
            dataAtualizacao: anterior.data_alteracao,
        };
    }
}
        if (usuario?.perfil === 'TECNICO' && chamado.department_id != null) {
            const vinculo = await conexao.query(
                `SELECT user_id FROM user_departments
                 WHERE user_id=$1 AND department_id=$2
                 FOR SHARE`,
                [usuario.id, chamado.department_id]
            );
            chamado.tecnico_no_departamento = vinculo.rowCount > 0;
        }
        if (!usuario || !podeAlterarStatus(usuario, chamado)) throw fail(403, "Sem permiss?o para alterar este chamado.");
        const statusAnterior = chamado.status;

        // Verifica se a transição é permitida.
        if (!podeTransicionar(statusAnterior, statusNovo)) {
            const erro = new Error(
                `Não é permitido alterar o status de ${statusAnterior} para ${statusNovo}.`
            );
            erro.statusCode = 409;
            throw erro;
        }

        // Exige a solução aplicada para permitir a resolução do chamado.
        if (statusNovo === "RESOLVIDO" && (typeof observacao !== "string" || !observacao.trim())) {
            throw fail(400, "A solução aplicada é obrigatória para resolver o chamado.");
        }

        // Atualiza o status do chamado.
        const atualizacao = await conexao.query(
            `UPDATE tickets
             SET status = $1,
                 data_atualizacao = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING id, status, data_atualizacao AS "dataAtualizacao"`,
            [statusNovo, chamadoId]
        );

        // Registra a alteração no histórico.
        await conexao.query(
            `INSERT INTO ticket_history
             (chamado_id, usuario_id, status_anterior, status_novo, observacao, client_operation_id)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [chamadoId, usuario.id, statusAnterior, statusNovo, observacao, clientOperationId]
        );

        await conexao.query("COMMIT");
        transacaoIniciada = false;

        return atualizacao.rows[0];

    } catch (erro) {
        if (transacaoIniciada) {
            try {
                await conexao.query("ROLLBACK");
            } catch (erroRollback) {
                console.error("Erro ao executar ROLLBACK:", erroRollback);
            }
        }

        throw erro;

    } finally {
        conexao.release();
    }
}


// Consulta o histórico de alterações de um chamado.
async function consultarHistoricoAntigo(chamadoId, usuario) {
    // Primeiro verifica se o chamado existe.
    const chamado = await pool.query(
        `SELECT t.id,t.status,t.tecnico_id,t.solicitante_id,t.department_id,
                EXISTS(SELECT 1 FROM user_departments ud WHERE ud.user_id=$2 AND ud.department_id=t.department_id) AS tecnico_no_departamento
         FROM tickets t
         WHERE t.id = $1`,
        [chamadoId,usuario?.id]
    );

    if (chamado.rowCount === 0 || !usuario || !podeConsultar(usuario, chamado.rows[0])) {
        const erro = new Error("Chamado não encontrado.");
        erro.statusCode = 404;
        throw erro;
    }

    // Consulta o histórico de alterações do chamado.
    const resultado = await pool.query(
        `SELECT
            h.id,
            h.chamado_id AS "chamadoId",
            h.usuario_id AS "usuarioId",
            h.status_anterior AS "statusAnterior",
            h.status_novo AS "statusNovo",
            h.observacao,
            h.data_alteracao AS "dataAlteracao"
         FROM ticket_history h
         WHERE h.chamado_id = $1
         ORDER BY h.data_alteracao DESC`,
        [chamadoId]
    );

    return resultado.rows;
}

async function consultarHistorico(chamadoId, usuario) {
    const conexao = await pool.connect();
    try {
        await conexao.query("BEGIN");
        const chamado = await conexao.query(
            "SELECT t.id,t.status,t.tecnico_id,t.solicitante_id,t.department_id,FALSE AS tecnico_no_departamento FROM tickets t WHERE t.id=$1 FOR SHARE",
            [chamadoId]
        );
        if (!chamado.rowCount || !usuario) { const erro = new Error("Chamado nÃ£o encontrado."); erro.statusCode = 404; throw erro; }
        if (usuario.perfil === "TECNICO" && chamado.rows[0].department_id != null) {
            const vinculo = await conexao.query("SELECT user_id FROM user_departments WHERE user_id=$1 AND department_id=$2 FOR SHARE", [usuario.id, chamado.rows[0].department_id]);
            chamado.rows[0].tecnico_no_departamento = vinculo.rowCount > 0;
        }
        if (!podeConsultar(usuario, chamado.rows[0])) { const erro = new Error("Chamado nÃ£o encontrado."); erro.statusCode = 404; throw erro; }
        const historico = await conexao.query(
            `SELECT h.id,h.chamado_id AS "chamadoId",h.usuario_id AS "usuarioId",
                    h.status_anterior AS "statusAnterior",h.status_novo AS "statusNovo",
                    h.observacao,h.data_alteracao AS "dataAlteracao"
             FROM ticket_history h WHERE h.chamado_id=$1 ORDER BY h.data_alteracao DESC`, [chamadoId]);
        await conexao.query("COMMIT");
        return historico.rows;
    } catch (erro) { await conexao.query("ROLLBACK"); throw erro; }
    finally { conexao.release(); }
}

module.exports = {
    alterarStatus,
    consultarHistorico,
    podeTransicionar
};
