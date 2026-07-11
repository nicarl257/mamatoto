const express = require('express');
const router = express.Router();
const { getAllMothers, getMother, createMother, updateMother, notifyMother } = require('../controllers/motherController');
const { getClinicalSummary } = require('../controllers/aiController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',           getAllMothers);
router.get('/:id',        getMother);
router.post('/',          createMother);
router.put('/:id',        authorize('admin', 'super_admin'), updateMother);
router.post('/:id/notify', notifyMother);
router.post('/:id/clinical-summary', getClinicalSummary);

module.exports = router;
