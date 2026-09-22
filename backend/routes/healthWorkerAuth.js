const express = require('express');
const router = express.Router();
const { login } = require('../controllers/healthWorkerAuthController');
const { rateLimit } = require('../middleware/rateLimit');

// Same reasoning as /api/auth/login's limiter - National ID + phone is a
// credential too, and this is another way in.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many sign-in attempts. Please wait a few minutes and try again.' });

router.post('/login', loginLimiter, login);

module.exports = router;
