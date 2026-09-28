const express = require('express');
const router = express.Router();
const { list, approve, reject, createAccount } = require('../controllers/staffApprovalController');
const { protect, authorize } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

// Keyed per admin account (mounted after protect(), so req.user exists),
// not per IP - several admins can share an office IP, and an IP-wide limit
// would let one account's runaway script lock out the others. Generous: a
// human processing a real backlog of applications won't come close.
const decisionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  keyFn: (req) => String(req.user._id),
  message: 'Too many staff decisions in a short time. Please wait a while and try again.',
});

router.use(protect, authorize('admin', 'super_admin'));
router.get('/',                                    list);
router.post('/accounts', authorize('super_admin'), createAccount);
router.put('/:kind/:id/approve', decisionLimiter,   approve);
router.put('/:kind/:id/reject',  decisionLimiter,   reject);

module.exports = router;
