const express = require('express');
const router = express.Router();
const { getVisitsForMother, createVisit } = require('../controllers/visitController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/:motherId', getVisitsForMother);
router.post('/',         authorize('admin', 'super_admin'), createVisit);

module.exports = router;
