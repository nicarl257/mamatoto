const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getOpenDeviceAlerts, acknowledgeDeviceAlert } = require('../controllers/deviceAlertController');

router.use(protect);
router.get('/',                getOpenDeviceAlerts);
router.put('/:id/acknowledge', acknowledgeDeviceAlert);

module.exports = router;
