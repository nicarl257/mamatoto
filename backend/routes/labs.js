const express = require('express');
const router = express.Router();
const { getLabVisits, createLabVisit } = require('../controllers/labController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/:motherId', getLabVisits);
router.post('/',         authorize('super_admin'), createLabVisit);

module.exports = router;
