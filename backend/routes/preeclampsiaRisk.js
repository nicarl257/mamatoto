const express = require('express');
const router = express.Router();
const { protectClinicalUser } = require('../middleware/clinicalAuth');
const { assessPreeclampsiaRisk } = require('../services/preeclampsiaRisk');

router.use(protectClinicalUser);

// Stateless: every input comes from the request body and nothing is
// persisted, so this is safe for any clinical portal to call and needs no
// per-mother authorisation check.
router.post('/calculate', (req, res) => {
  const result = assessPreeclampsiaRisk(req.body || {});
  if (!result.ok) return res.status(400).json({ message: 'Invalid input', errors: result.errors });
  res.json(result);
});

module.exports = router;
