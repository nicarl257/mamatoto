const express = require('express');
const router = express.Router();
const { getMe } = require('../controllers/radiologistAuthController');
const { protectRadiologist } = require('../middleware/radiologistAuth');

router.get('/me', protectRadiologist, getMe);

module.exports = router;
