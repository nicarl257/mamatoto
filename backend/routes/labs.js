const express = require('express');
const router = express.Router();
const { getAllLabVisits, getLabVisits, createLabVisit, fulfillLabVisit } = require('../controllers/labController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',           getAllLabVisits);
router.get('/:motherId',  getLabVisits);
router.post('/',          authorize('super_admin'), createLabVisit);
router.put('/:id',        authorize('super_admin'), fulfillLabVisit);

module.exports = router;
