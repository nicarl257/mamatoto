const express = require('express');
const router = express.Router();
const { getAllRadiologyOrders, getRadiologyOrdersForMother } = require('../controllers/radiologyController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/',           getAllRadiologyOrders);
router.get('/:motherId',  getRadiologyOrdersForMother);

module.exports = router;
