const express = require('express');
const router = express.Router();
const { protectMotherRecord } = require('../middleware/motherAuth');
const {
  getMe,
  getMyReadings,
  getMyLatestReading,
  getMyLabs,
  getMyVisits,
  getMyPrescriptions,
} = require('../controllers/motherPortalController');
const { triggerEmergency, postLocation } = require('../controllers/emergencyController');

router.use(protectMotherRecord);
router.get('/me',                getMe);
router.get('/readings',          getMyReadings);
router.get('/readings/latest',   getMyLatestReading);
router.get('/labs',              getMyLabs);
router.get('/visits',            getMyVisits);
router.get('/prescriptions',     getMyPrescriptions);
router.post('/emergency',        triggerEmergency);
router.post('/location',         postLocation);

module.exports = router;
