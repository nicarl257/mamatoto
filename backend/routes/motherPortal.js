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

router.use(protectMotherRecord);
router.get('/me',                getMe);
router.get('/readings',          getMyReadings);
router.get('/readings/latest',   getMyLatestReading);
router.get('/labs',              getMyLabs);
router.get('/visits',            getMyVisits);
router.get('/prescriptions',     getMyPrescriptions);

module.exports = router;
