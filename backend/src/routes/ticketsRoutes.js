const router = require('express').Router();
const controller = require('../controllers/ticketsController');
const operations = require('../controllers/ticketOperationsController');
const { permitir } = require('../middlewares/auth');
// Cada operação delega validação de domínio e acesso ao controlador correspondente.
router.get('/', operations.listar);
router.get('/counts', operations.contar);
router.post('/', operations.criar);
router.get('/:id', operations.buscar);
router.patch('/:id/assign', permitir('GESTOR', 'SUPER_ADMIN'), operations.atribuir);
router.patch('/:id/department', permitir('SUPER_ADMIN'), operations.classificar);
router.patch('/:id/status', permitir('TECNICO', 'SUPER_ADMIN'), controller.atualizarStatus);
router.get('/:id/history', controller.consultarHistorico);
module.exports = router;
