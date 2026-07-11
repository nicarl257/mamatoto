const express = require('express');
const router = express.Router();
const { register, login, getCurrentUser, updateFacility } = require('../controllers/authController');
const { protect, authorize } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getCurrentUser);
router.put('/facility', protect, authorize('super_admin'), updateFacility);

module.exports = router;
