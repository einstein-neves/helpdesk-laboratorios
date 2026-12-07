const webpush = require('web-push');
const pool = require('../config/database');

function configured() {
    return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function configure() {
    if (!configured()) return false;
    webpush.setVapidDetails(
        process.env.VAPID_SUBJECT || 'mailto:helpdesk@example.invalid',
        process.env.VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY
    );
    return true;
}

async function sendToSubscriptions(subscriptions, ticket) {
    if (!configure() || !subscriptions.length) return;
    const payload = JSON.stringify({
        title: `Chamado P1: ${ticket.titulo}`,
        body: `Chamado #${ticket.id} · ${ticket.departmentName || 'Sem departamento'}`,
        ticketId: ticket.id,
        url: '/atendimentos.html'
    });
    const results = await Promise.allSettled(subscriptions.map(async (subscription) => {
        try {
            await webpush.sendNotification(subscription, payload, { TTL: 60 * 60 });
        } catch (error) {
            if ([404, 410].includes(error.statusCode) && subscription._id) {
                await pool.query('DELETE FROM push_subscriptions WHERE id=$1', [subscription._id]);
            }
            throw error;
        }
    }));
    for (const result of results) {
        if (result.status === 'rejected') console.error('Push P1 não entregue:', result.reason?.statusCode || result.reason?.code || 'erro');
    }
}

async function notifyP1Ticket(ticketId) {
    if (!configure()) return;
    const query = await pool.query(
        `SELECT ps.id AS _id, ps.endpoint, ps.p256dh, ps.auth
         FROM push_subscriptions ps
         JOIN users u ON u.id=ps.user_id
         WHERE u.ativo=TRUE AND (
           u.perfil IN ('GESTOR','SUPER_ADMIN') OR
           (u.perfil='TECNICO' AND EXISTS (
             SELECT 1 FROM user_departments ud
             JOIN tickets t ON t.department_id=ud.department_id
             WHERE ud.user_id=u.id AND t.id=$1
           ))
         )`, [ticketId]
    );
    if (!query.rowCount) return;
    const ticketResult = await pool.query(
        'SELECT id,titulo,department_id AS "departmentId",(SELECT nome FROM departments WHERE id=department_id) AS "departmentName" FROM tickets WHERE id=$1',
        [ticketId]
    );
    if (!ticketResult.rowCount) return;
    await sendToSubscriptions(query.rows, ticketResult.rows[0]);
}

module.exports = { notifyP1Ticket, sendToSubscriptions };
