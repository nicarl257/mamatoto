const Mother = require('../models/Mother');
const HealthReading = require('../models/HealthReading');
const LabVisit = require('../models/LabVisit');
const RadiologyOrder = require('../models/RadiologyOrder');
const Visit = require('../models/Visit');
const Prescription = require('../models/Prescription');
const MissedVisitAlert = require('../models/MissedVisitAlert');
const { reassessMother } = require('../services/preeclampsia');

// Throws a 404/403 error if the mother doesn't exist or isn't this clinician's patient.
async function assertAssigned(clinician, motherId) {
  const mother = await Mother.findById(motherId);
  if (!mother) {
    const err = new Error('Mother not found');
    err.status = 404;
    throw err;
  }
  if (!mother.assignedClinician?.phone || mother.assignedClinician.phone !== clinician.phone) {
    const err = new Error('This mother is not assigned to you');
    err.status = 403;
    throw err;
  }
  return mother;
}

// GET /api/clinician-portal/mothers - flags mothers with at least one visit
// this clinician has already closed, so the dashboard can split current vs. past.
exports.getMyMothers = async (req, res) => {
  try {
    const mothers = await Mother.find({ 'assignedClinician.phone': req.clinician.phone }).sort({ name: 1 });
    const motherIds = mothers.map((m) => m._id);
    const closedIds = await Visit.distinct('mother', { mother: { $in: motherIds }, status: 'closed' });
    const closedSet = new Set(closedIds.map(String));

    const result = mothers.map((m) => {
      const obj = m.toObject();
      obj.hasClosedVisit = closedSet.has(String(m._id));
      return obj;
    });
    res.json(result);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/clinician-portal/missed-visits - missed-visit alerts scoped to
// this clinician's own assigned mothers, unlike the staff/nurse bell's
// /api/missed-visit-alerts which returns every open alert. Reads from the
// same persisted MissedVisitAlert collection the scheduled sweep in
// services/missedVisitMonitor.js maintains, just filtered.
exports.getMyMissedVisitAlerts = async (req, res) => {
  try {
    const mothers = await Mother.find({ 'assignedClinician.phone': req.clinician.phone }).select('_id');
    const motherIds = mothers.map((m) => m._id);
    const alerts = await MissedVisitAlert.find({ mother: { $in: motherIds }, resolvedAt: null, acknowledged: false })
      .populate('mother', 'name phoneNumber')
      .sort({ createdAt: -1 });
    res.json(alerts);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// POST /api/clinician-portal/readings/latest-batch - latest reading per mother,
// scoped to this clinician's own assigned mothers (dashboard overview stats).
exports.getMyLatestReadingsBatch = async (req, res) => {
  try {
    const mothers = await Mother.find({ 'assignedClinician.phone': req.clinician.phone }).select('_id');
    const motherIds = mothers.map((m) => m._id);
    const rows = await HealthReading.aggregate([
      { $match: { motherId: { $in: motherIds } } },
      { $sort: { motherId: 1, timestamp: -1 } },
      { $group: { _id: '$motherId', reading: { $first: '$$ROOT' } } },
    ]);
    const result = {};
    rows.forEach((r) => { result[r._id.toString()] = r.reading; });
    res.json(result);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id
exports.getMyMother = async (req, res) => {
  try {
    const mother = await assertAssigned(req.clinician, req.params.id);
    res.json(mother);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id/readings
exports.getMyMotherReadings = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const readings = await HealthReading.find({ motherId: req.params.id })
      .sort({ timestamp: -1 })
      .limit(Number(req.query.limit) || 50);
    res.json(readings);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id/readings/latest
exports.getMyMotherLatestReading = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const reading = await HealthReading.findOne({ motherId: req.params.id }).sort({ timestamp: -1 });
    res.json(reading);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id/labs
exports.getMyMotherLabs = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const visits = await LabVisit.find({ mother: req.params.id }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id/visits
exports.getMyMotherVisits = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const visits = await Visit.find({ mother: req.params.id }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// POST /api/clinician-portal/mothers/:id/visits - doctor starts a visit for their own patient
exports.createMyVisit = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const { type, visitDate } = req.body;
    const visitType = Visit.VISIT_TYPES.includes(type) ? type : 'ANC';

    const priorCount = await Visit.countDocuments({ mother: req.params.id, type: visitType });

    const visit = await Visit.create({
      mother: req.params.id,
      type: visitType,
      visitNumber: priorCount + 1,
      visitDate: visitDate || Date.now(),
      createdByClinician: req.clinician._id,
    });
    res.status(201).json(visit);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// PUT /api/clinician-portal/mothers/:id/visits/:visitId - save notes and/or close a visit
exports.updateMyVisit = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const visit = await Visit.findOne({ _id: req.params.visitId, mother: req.params.id });
    if (!visit) {
      const err = new Error('Visit not found');
      err.status = 404;
      throw err;
    }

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

    const reassessed = await reassessMother(req.params.id, { io: req.app.get('io'), visitId: visit._id });
    res.json(reassessed?.visit || visit);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// POST /api/clinician-portal/mothers/:id/labs - doctor orders lab tests, optionally tied to a visit
exports.orderMyLabTest = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const { tests, visit, visitDate } = req.body;
    const names = (tests || []).map((t) => (t.name || '').trim()).filter(Boolean);
    if (!names.length) return res.status(400).json({ message: 'At least one test is required' });

    if (visit) {
      const linkedVisit = await Visit.findOne({ _id: visit, mother: req.params.id });
      if (!linkedVisit) return res.status(404).json({ message: 'Visit not found' });
    }

    const labVisit = await LabVisit.create({
      mother: req.params.id,
      visit: visit || undefined,
      visitDate: visitDate || Date.now(),
      tests: names.map((name) => ({ name, result: '', normalRange: '', status: 'pending' })),
      status: 'ordered',
      orderedBy: req.clinician._id,
    });
    res.status(201).json(labVisit);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id/radiology - scan requests + reports,
// so a report the radiologist just posted shows up like a fulfilled lab order
exports.getMyMotherRadiology = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const orders = await RadiologyOrder.find({ mother: req.params.id })
      .populate('reportedBy', 'name qualification')
      .sort({ requestDate: -1 });
    res.json(orders);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// POST /api/clinician-portal/mothers/:id/radiology - doctor requests an
// obstetric ultrasound, optionally tied to a visit. Goes straight to the
// radiologist portal's pending queue, the same way lab orders reach the lab.
exports.orderMyUltrasound = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const { visit, indication, requestDate } = req.body;

    if (visit) {
      const linkedVisit = await Visit.findOne({ _id: visit, mother: req.params.id });
      if (!linkedVisit) return res.status(404).json({ message: 'Visit not found' });
    }

    const order = await RadiologyOrder.create({
      mother: req.params.id,
      visit: visit || undefined,
      scanType: 'Obstetric Ultrasound',
      indication: (indication || '').trim(),
      requestDate: requestDate || Date.now(),
      status: 'requested',
      orderedBy: req.clinician._id,
    });
    res.status(201).json(order);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// POST /api/clinician-portal/mothers/:id/prescriptions - doctor prescribes for their own patient
exports.createMyPrescription = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const { drugs, notes, visit } = req.body;
    if (!Array.isArray(drugs) || !drugs.length) return res.status(400).json({ message: 'At least one drug is required' });

    const prescription = await Prescription.create({
      mother: req.params.id,
      drugs,
      notes,
      visit: visit || undefined,
      prescribedByClinician: req.clinician._id,
    });
    res.status(201).json(prescription);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};

// GET /api/clinician-portal/mothers/:id/prescriptions
exports.getMyMotherPrescriptions = async (req, res) => {
  try {
    await assertAssigned(req.clinician, req.params.id);
    const prescriptions = await Prescription.find({ mother: req.params.id })
      .populate('prescribedBy', 'name')
      .populate('prescribedByClinician', 'name')
      .sort({ date: -1 });
    res.json(prescriptions);
  } catch (err) { res.status(err.status || 500).json({ message: err.message }); }
};
