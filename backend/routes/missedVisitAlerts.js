const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getOpenMissedVisitAlerts, acknowledgeMissedVisitAlert } = require('../controllers/missedVisitAlertController');

router.use(protect);
router.get('/',                getOpenMissedVisitAlerts);
router.put('/:id/acknowledge', acknowledgeMissedVisitAlert);

module.exports = router;
