const express = require('express');
const router = express.Router();
const { getAllMothers, getMother, createMother, updateMother, notifyMother } = require('../controllers/motherController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/',           getAllMothers);
router.get('/:id',        getMother);
router.post('/',          createMother);
router.put('/:id',        updateMother);
router.post('/:id/notify', notifyMother);

module.exports = router;
