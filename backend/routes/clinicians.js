const express = require('express');
const router = express.Router();
const { getClinicians, getClinician, createClinician, updateClinician } = require('../controllers/clinicianController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',     getClinicians);
router.get('/:id',  getClinician);
router.post('/',    authorize('admin', 'super_admin'), createClinician);
router.put('/:id',  authorize('admin', 'super_admin'), updateClinician);

module.exports = router;
