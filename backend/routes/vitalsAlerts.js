const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getOpenVitalsAlerts, acknowledgeVitalsAlert } = require('../controllers/vitalsAlertController');

router.use(protect);
router.get('/',                getOpenVitalsAlerts);
router.put('/:id/acknowledge', acknowledgeVitalsAlert);

module.exports = router;
