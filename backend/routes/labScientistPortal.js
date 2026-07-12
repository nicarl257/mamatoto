const express = require('express');
const router = express.Router();
const { protectLabScientist } = require('../middleware/labScientistAuth');
const { getPendingOrders, getCompletedOrders, fulfillOrder } = require('../controllers/labScientistPortalController');

router.use(protectLabScientist);
router.get('/orders/pending',   getPendingOrders);
router.get('/orders/completed', getCompletedOrders);
router.put('/orders/:id',       fulfillOrder);

module.exports = router;
