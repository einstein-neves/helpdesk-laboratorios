const router = require('express').Router();
const pool = require('../config/database');
const { ok, fail } = require('../utils/http');

function validar(subscription) {
    if (!subscription || typeof subscription.endpoint !== 'string' ||
        !/^https:\/\//i.test(subscription.endpoint) ||
        typeof subscription.keys?.p256dh !== 'string' || typeof subscription.keys?.auth !== 'string' ||
        subscription.endpoint.length > 2048 || subscription.keys.p256dh.length > 256 || subscription.keys.auth.length > 128) {
        throw fail(400, 'Inscrição de notificações inválida.');
    }
    return subscription;
}

router.post('/subscriptions', async (req, res) => {
    if (!['TECNICO', 'GESTOR', 'SUPER_ADMIN'].includes(req.user.perfil)) throw fail(403, 'Seu perfil não recebe alertas P1.');
    const subscription = validar(req.body);
    await pool.query(
        `INSERT INTO push_subscriptions(user_id,endpoint,p256dh,auth)
         VALUES($1,$2,$3,$4)
         ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth`,
        [req.user.id, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth]
    );
    ok(res, { saved: true }, 201);
});

router.delete('/subscriptions', async (req, res) => {
    const endpoint = req.body?.endpoint;
    if (typeof endpoint !== 'string' || !/^https:\/\//i.test(endpoint)) throw fail(400, 'Endpoint de inscrição inválido.');
    await pool.query('DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2', [req.user.id, endpoint]);
    ok(res, { removed: true });
});

module.exports = router;
