const express = require('express');
const router = express.Router();
const { getMe } = require('../controllers/clinicianAuthController');
const { protectClinician } = require('../middleware/clinicianAuth');

router.get('/me', protectClinician, getMe);

module.exports = router;
