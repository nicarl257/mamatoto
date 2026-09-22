const express = require('express');
const router = express.Router();
const { getRadiologists, getRadiologist, createRadiologist, updateRadiologist } = require('../controllers/radiologistController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',     getRadiologists);
router.get('/:id',  getRadiologist);
router.post('/',    authorize('admin', 'super_admin'), createRadiologist);
router.put('/:id',  authorize('admin', 'super_admin'), updateRadiologist);

module.exports = router;
