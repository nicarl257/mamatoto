const express = require('express');
const router = express.Router();
const { ingestReading, getReadings, getLatest, getLatestBatch } = require('../controllers/healthController');
const { protect } = require('../middleware/auth');

router.post('/', ingestReading);                          // mobile bridge (no auth needed for device POST)
router.post('/latest-batch', protect, getLatestBatch);    // staff dashboard - latest reading for many mothers in one call
router.get('/:motherId', protect, getReadings);           // staff dashboard
router.get('/:motherId/latest', protect, getLatest);      // staff dashboard

module.exports = router;
