const express = require('express');
const router = express.Router();
const { protectRadiologist } = require('../middleware/radiologistAuth');
const { getPendingScans, getCompletedScans, fulfillScan } = require('../controllers/radiologistPortalController');

router.use(protectRadiologist);
router.get('/scans/pending',   getPendingScans);
router.get('/scans/completed', getCompletedScans);
router.put('/scans/:id',       fulfillScan);

module.exports = router;
