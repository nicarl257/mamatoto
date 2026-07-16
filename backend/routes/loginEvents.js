const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { getRecentLoginEvents, acknowledgeLoginEvent } = require('../controllers/loginEventController');

// super_admin-only — this is oversight info, not a general staff feature.
router.use(protect, authorize('super_admin'));
router.get('/',                 getRecentLoginEvents);
router.put('/:id/acknowledge',  acknowledgeLoginEvent);

module.exports = router;
