const express = require('express');
const router = express.Router();
const { getVisitsForMother, createVisit, updateVisit } = require('../controllers/visitController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/:motherId', getVisitsForMother);
router.post('/',         authorize('admin', 'super_admin', 'nurse'), createVisit);
router.put('/:id',       authorize('admin', 'super_admin', 'nurse'), updateVisit);

module.exports = router;
