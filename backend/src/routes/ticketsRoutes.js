const router = require('express').Router();
const controller = require('../controllers/ticketsController');
const operations = require('../controllers/ticketOperationsController');
const attachments = require('../controllers/attachmentsController');
const { permitir } = require('../middlewares/auth');
const { uploadArquivo } = require('../middlewares/upload');
// Cada operação delega validação de domínio e acesso ao controlador correspondente.
router.get('/', operations.listar);
router.get('/counts', operations.contar);
router.post('/', operations.criar);
router.get('/:id', operations.buscar);
router.patch('/:id/assign', permitir('GESTOR', 'SUPER_ADMIN'), operations.atribuir);
router.patch('/:id/department', permitir('SUPER_ADMIN'), operations.classificar);
router.patch('/:id/status', permitir('TECNICO', 'SUPER_ADMIN'), controller.atualizarStatus);
router.get('/:id/history', controller.consultarHistorico);
// Anexos com OCR (Hilccer): o acesso segue a mesma regra de consulta do chamado.
router.post('/:id/attachments', uploadArquivo, attachments.enviar);
router.get('/:id/attachments', attachments.listar);
router.get('/:id/attachments/:attachmentId/download', attachments.baixar);
module.exports = router;
