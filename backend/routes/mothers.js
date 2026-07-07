const express = require('express');
const router = express.Router();
const { getAllMothers, getMother, createMother, updateMother } = require('../controllers/motherController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/', getAllMothers);
router.get('/:id', getMother);
router.post('/', createMother);
router.put('/:id', updateMother);

module.exports = router;
