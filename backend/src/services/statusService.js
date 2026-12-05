const pool = require("../config/database");
const { podeConsultar, podeAlterarStatus } = require("../config/permissions");
const { fail } = require("../utils/http");

// Define quais transições de status são permitidas.
const transicoesPermitidas = {
    ABERTO: ["EM_ATENDIMENTO"],
    EM_ATENDIMENTO: ["PENDENTE", "RESOLVIDO"],// talvez coloquemos o aberto aqui.
    PENDENTE: ["EM_ATENDIMENTO", "RESOLVIDO"],
    RESOLVIDO: ["FECHADO"],
    FECHADO: []
};

// Verifica se uma transição de status é permitida.
function podeTransicionar(statusAtual, statusNovo) {
    return transicoesPermitidas[statusAtual]?.includes(statusNovo) || false;
}



//  inicios da Função responsável por alterar o status e registrar o histórico. Einstein

async function alterarStatus(chamadoId, usuario, statusNovo, observacao = null) {
    const conexao = await pool.connect();
    let transacaoIniciada = false;

    try {
        await conexao.query("BEGIN");
        transacaoIniciada = true;

        // Busca o chamado e bloqueia sua linha durante a operação.
        // Mantém prazo_sla intacto durante todo o ciclo de vida do chamado.
        const resultado = await conexao.query(
            `SELECT id, status, tecnico_id, solicitante_id, prazo_sla
             FROM tickets
             WHERE id = $1
             FOR UPDATE`,
            [chamadoId]
        );

        if (resultado.rowCount === 0) {
            const erro = new Error("Chamado não encontrado.");
            erro.statusCode = 404;
            throw erro;
        }

        const chamado = resultado.rows[0];
        if (!usuario || !podeAlterarStatus(usuario, chamado)) {
            throw fail(403, "Sem permissão para alterar este chamado.");
        }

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

        // Atualiza apenas status e data_atualizacao; prazo_sla permanece fixo.
        const atualizacao = await conexao.query(
            `UPDATE tickets
             SET status = $1,
                 data_atualizacao = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING id, status, prazo_sla AS "prazoSla", data_atualizacao AS "dataAtualizacao"`,
            [statusNovo, chamadoId]
        );

        // Registra a alteração no histórico.
        await conexao.query(
            `INSERT INTO ticket_history
             (chamado_id, usuario_id, status_anterior, status_novo, observacao)
             VALUES ($1, $2, $3, $4, $5)`,
            [chamadoId, usuario.id, statusAnterior, statusNovo, observacao]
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
}// fim da edição do status do chamado sla Einstein


// Consulta o histórico de alterações de um chamado.
async function consultarHistorico(chamadoId, usuario) {
    // Primeiro verifica se o chamado existe.
    const chamado = await pool.query(
        `SELECT id, status, tecnico_id, solicitante_id
         FROM tickets
         WHERE id = $1`,
        [chamadoId]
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

module.exports = {
    alterarStatus,
    consultarHistorico,
    podeTransicionar
};
