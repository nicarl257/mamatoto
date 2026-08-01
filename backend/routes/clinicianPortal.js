const express = require('express');
const router = express.Router();
const { protectClinician } = require('../middleware/clinicianAuth');
const {
  getMyMothers,
  getMyMissedVisitAlerts,
  getMyLatestReadingsBatch,
  getMyMother,
  getMyMotherReadings,
  getMyMotherLatestReading,
  getMyMotherLabs,
  orderMyLabTest,
  getMyMotherRadiology,
  orderMyUltrasound,
  getMyMotherVisits,
  createMyVisit,
  updateMyVisit,
  getMyMotherPrescriptions,
  createMyPrescription,
} = require('../controllers/clinicianPortalController');

router.use(protectClinician);
router.get('/mothers',                       getMyMothers);
router.get('/missed-visits',                 getMyMissedVisitAlerts);
router.post('/readings/latest-batch',        getMyLatestReadingsBatch);
router.get('/mothers/:id',                   getMyMother);
router.get('/mothers/:id/readings',          getMyMotherReadings);
router.get('/mothers/:id/readings/latest',   getMyMotherLatestReading);
router.get('/mothers/:id/labs',              getMyMotherLabs);
router.post('/mothers/:id/labs',             orderMyLabTest);
router.get('/mothers/:id/radiology',         getMyMotherRadiology);
router.post('/mothers/:id/radiology',        orderMyUltrasound);
router.get('/mothers/:id/visits',            getMyMotherVisits);
router.post('/mothers/:id/visits',           createMyVisit);
router.put('/mothers/:id/visits/:visitId',   updateMyVisit);
router.get('/mothers/:id/prescriptions',     getMyMotherPrescriptions);
router.post('/mothers/:id/prescriptions',    createMyPrescription);

module.exports = router;
