const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getRecentEmergencies, acknowledgeEmergency } = require('../controllers/emergencyController');

router.use(protect);
router.get('/',                  getRecentEmergencies);
router.put('/:id/acknowledge',   acknowledgeEmergency);

module.exports = router;
