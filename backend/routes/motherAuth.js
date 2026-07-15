const express = require('express');
const router = express.Router();
const { login } = require('../controllers/motherAuthController');

router.post('/login', login);

module.exports = router;
