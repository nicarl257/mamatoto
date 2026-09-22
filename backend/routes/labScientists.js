const express = require('express');
const router = express.Router();
const { getLabScientists, getLabScientist, createLabScientist, updateLabScientist } = require('../controllers/labScientistController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.get('/',     getLabScientists);
router.get('/:id',  getLabScientist);
router.post('/',    authorize('admin', 'super_admin'), createLabScientist);
router.put('/:id',  authorize('admin', 'super_admin'), updateLabScientist);

module.exports = router;
