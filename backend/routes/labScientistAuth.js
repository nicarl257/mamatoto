const express = require('express');
const router = express.Router();
const { getMe } = require('../controllers/labScientistAuthController');
const { protectLabScientist } = require('../middleware/labScientistAuth');

router.get('/me', protectLabScientist, getMe);

module.exports = router;
