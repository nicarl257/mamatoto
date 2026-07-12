const express = require('express');
const router = express.Router();
const { getPrescriptions, createPrescription } = require('../controllers/prescriptionController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/:motherId', getPrescriptions);
router.post('/',         authorize('admin', 'super_admin'), createPrescription);

module.exports = router;
