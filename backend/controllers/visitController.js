const Visit = require('../models/Visit');
const { reassessMother } = require('../services/preeclampsia');

// GET /api/visits/:motherId
exports.getVisitsForMother = async (req, res) => {
  try {
    const visits = await Visit.find({ mother: req.params.motherId }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// POST /api/visits — start a new clinical visit for a mother. Labs,
// prescriptions, and charges added later in this workflow attach to it.
exports.createVisit = async (req, res) => {
  try {
    const { mother, type, visitDate } = req.body;
    if (!mother) return res.status(400).json({ message: 'mother is required' });

    const visitType = type || 'ANC';
    const priorCount = await Visit.countDocuments({ mother, type: visitType });

    const visit = await Visit.create({
      mother,
      type: visitType,
      visitNumber: priorCount + 1,
      visitDate: visitDate || Date.now(),
      createdBy: req.user._id,
    });
    res.status(201).json(visit);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// PUT /api/visits/:id — save vitals/notes and/or close a visit. Used by the
// Nurse Portal to enter vitals when starting a visit (mirrors
// clinicianPortalController.updateMyVisit, minus the "assigned to me" gate
// since staff/nurse visibility is facility-wide, not per-clinician).
exports.updateVisit = async (req, res) => {
  try {
    const visit = await Visit.findById(req.params.id);
    if (!visit) return res.status(404).json({ message: 'Visit not found' });

    if (req.body.notes !== undefined) visit.notes = req.body.notes;
    if (req.body.vitals) visit.vitals = { ...visit.vitals?.toObject?.(), ...req.body.vitals };
    if (req.body.preventiveCare) visit.preventiveCare = { ...visit.preventiveCare?.toObject?.(), ...req.body.preventiveCare };
    if (req.body.symptoms) visit.symptoms = { ...visit.symptoms?.toObject?.(), ...req.body.symptoms };
    if (req.body.fetalAssessment) visit.fetalAssessment = { ...visit.fetalAssessment?.toObject?.(), ...req.body.fetalAssessment };
    if (req.body.nextVisitDate !== undefined) visit.nextVisitDate = req.body.nextVisitDate || null;
    if (req.body.close) {
      visit.status = 'closed';
      visit.closedAt = new Date();
    }
    await visit.save();

    const reassessed = await reassessMother(visit.mother, { io: req.app.get('io'), visitId: visit._id });
    res.json(reassessed?.visit || visit);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
