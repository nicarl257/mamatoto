const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { protectClinicalUser } = require('../middleware/clinicalAuth');
const { structureVisitNotes } = require('../services/visitNotesAI');
const { answerDashboardQuery } = require('../services/dashboardAI');
const { summarizeMotherVitals } = require('../services/motherVitalsAI');
const Mother = require('../models/Mother');

// Visit-notes structuring - shared by the Staff, Nurse and Doctor portals,
// since all three write onto the same Visit document via VisitVitalsForm.js /
// NurseVitalsForm.js. protectClinicalUser accepts any of the three portals'
// tokens (see middleware/clinicalAuth.js), the same gate the pre-eclampsia
// risk calculator uses for the same reason. Stateless: nothing is saved
// here, the caller applies the result to its own form state and saves
// through the normal visit endpoints.
router.post('/structure-visit-notes', protectClinicalUser, async (req, res) => {
  const text = (req.body?.text || '').trim();
  if (!text) return res.status(400).json({ message: 'Note text is required' });
  if (text.length > 4000) return res.status(400).json({ message: 'Note is too long (max 4000 characters)' });
  try {
    const result = await structureVisitNotes(text);
    res.json(result);
  } catch (err) {
    res.status(502).json({ message: err.message || 'AI assist is unavailable right now' });
  }
});

// Staff dashboard natural-language Q&A. `protect` (not protectClinicalUser):
// this reads whole-facility figures, and doctors already have their own
// scoped dashboard rather than this one.
router.post('/dashboard-query', protect, async (req, res) => {
  const question = (req.body?.question || '').trim();
  if (!question) return res.status(400).json({ message: 'A question is required' });
  if (question.length > 500) return res.status(400).json({ message: 'Question is too long (max 500 characters)' });
  try {
    const result = await answerDashboardQuery(question);
    res.json(result);
  } catch (err) {
    res.status(502).json({ message: err.message || 'AI assist is unavailable right now' });
  }
});

// Mother-specific bracelet summary. This is a clinical review aid used from the
// staff, nurse, and doctor mother-detail screens, so it must accept any token
// that is already authorized for clinical work. The rules-based alert engine
// remains the source of truth for emergency actions.
router.post('/mother-vitals-summary', protectClinicalUser, async (req, res) => {
  const motherId = (req.body?.motherId || '').trim();
  if (!mongoose.Types.ObjectId.isValid(motherId)) {
    return res.status(400).json({ message: 'A valid motherId is required' });
  }
  try {
    const motherExists = await Mother.exists({ _id: motherId });
    if (!motherExists) return res.status(404).json({ message: 'Mother not found' });
    const result = await summarizeMotherVitals(motherId);
    res.json(result);
  } catch (err) {
    res.status(502).json({ message: err.message || 'AI summary is unavailable right now' });
  }
});

module.exports = router;
