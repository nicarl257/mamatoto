const express = require('express');
const router = express.Router();
const { getNurses, getNurse, approveNurse, rejectNurse } = require('../controllers/nurseController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',              getNurses);
router.get('/:id',           getNurse);
router.put('/:id/approve',   authorize('admin', 'super_admin'), approveNurse);
router.put('/:id/reject',    authorize('admin', 'super_admin'), rejectNurse);

module.exports = router;
