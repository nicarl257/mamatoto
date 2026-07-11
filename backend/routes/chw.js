const express = require('express');
const router = express.Router();
const { getCHWs, createCHW, deleteCHW } = require('../controllers/chwController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/',     getCHWs);
router.post('/',    createCHW);
router.delete('/:id', deleteCHW);

module.exports = router;
