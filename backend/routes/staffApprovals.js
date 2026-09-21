const express = require('express');
const router = express.Router();
const { list, approve, reject } = require('../controllers/staffApprovalController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect, authorize('admin', 'super_admin'));
router.get('/',                        list);
router.put('/:kind/:id/approve',       approve);
router.put('/:kind/:id/reject',        reject);

module.exports = router;
