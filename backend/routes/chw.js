const express = require('express');
const router = express.Router();
const { getCHWs, createCHW, updateCHW, deleteCHW } = require('../controllers/chwController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',       getCHWs);
router.post('/',      authorize('admin', 'super_admin'), createCHW);
router.put('/:id',    authorize('admin', 'super_admin'), updateCHW);
router.delete('/:id', authorize('admin', 'super_admin'), deleteCHW);

module.exports = router;
