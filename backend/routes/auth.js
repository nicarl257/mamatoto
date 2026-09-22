const express = require('express');
const router = express.Router();
const { register, login, getCurrentUser, updateFacility, setPassword } = require('../controllers/authController');
const { protect, authorize } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

// Credentials guessed here are what would let someone in far enough to reach
// Approve Staff, so this is rate-limited against brute force - generous
// enough that a person mistyping their password a few times never notices.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
// Generous - a facility onboarding several staff at once is normal - but
// caps spamming applications or probing which National IDs are already taken.
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: 'Too many signup attempts. Please wait a while and try again.' });

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
router.get('/me', protect, getCurrentUser);
router.put('/password', protect, setPassword);
router.put('/facility', protect, authorize('super_admin'), updateFacility);

module.exports = router;
