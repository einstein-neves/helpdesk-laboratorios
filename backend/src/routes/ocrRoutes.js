const router = require('express').Router();
const attachments = require('../controllers/attachmentsController');
const { exigirUsuario, permitir } = require('../middlewares/auth');
const { uploadArquivo } = require('../middlewares/upload');
// Pré-visualização do OCR na abertura do chamado (o arquivo não é salvo).
router.post('/ocr/preview', exigirUsuario, uploadArquivo, attachments.preview);
// Busca nos anexos já indexados: por tombamento, ordem de serviço ou texto.
router.get('/attachments/search', exigirUsuario, permitir('GESTOR', 'SUPER_ADMIN'), attachments.buscar);
module.exports = router;
