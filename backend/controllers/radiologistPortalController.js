const RadiologyOrder = require('../models/RadiologyOrder');
const {
  AMNIOTIC_FLUID_OPTIONS,
  PLACENTA_POSITION_OPTIONS,
  FETAL_PRESENTATION_OPTIONS,
} = require('../models/RadiologyOrder');
const Visit = require('../models/Visit');
const { reassessMother } = require('../services/preeclampsia');

// GET /api/radiologist-portal/scans/pending
exports.getPendingScans = async (req, res) => {
  try {
    const orders = await RadiologyOrder.find({ status: 'requested' })
      .populate('mother', 'name county subCounty weekOfPregnancy')
      .populate('orderedBy', 'name specialty')
      .sort({ requestDate: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/radiologist-portal/scans/completed - recent history, for reference
exports.getCompletedScans = async (req, res) => {
  try {
    const orders = await RadiologyOrder.find({ status: 'completed' })
      .populate('mother', 'name county subCounty weekOfPregnancy')
      .populate('orderedBy', 'name specialty')
      .sort({ updatedAt: -1 })
      .limit(50);
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// The report is a fixed clinical document, so it is validated field by field
// instead of the lab's "at least one test row" rule.
function validateReport(report = {}) {
  const errors = [];
  const weeks = Number(report.gestationalAgeWeeks);
  if (!Number.isFinite(weeks) || weeks < 4 || weeks > 45) errors.push('Gestational age (weeks) is required, between 4 and 45');
  const days = report.gestationalAgeDays === '' || report.gestationalAgeDays == null ? 0 : Number(report.gestationalAgeDays);
  if (!Number.isFinite(days) || days < 0 || days > 6) errors.push('Gestational age days must be between 0 and 6');
  const fhr = Number(report.fetalHeartRate);
  if (!Number.isFinite(fhr) || fhr < 0 || fhr > 300) errors.push('Fetal heart rate (bpm) is required');
  if (!AMNIOTIC_FLUID_OPTIONS.includes(report.amnioticFluid)) errors.push('Amniotic fluid assessment is required');
  if (!PLACENTA_POSITION_OPTIONS.includes(report.placentaPosition)) errors.push('Placenta position is required');
  if (!FETAL_PRESENTATION_OPTIONS.includes(report.fetalPresentation)) errors.push('Fetal presentation is required');
  if (!report.conclusion || !String(report.conclusion).trim()) errors.push('A conclusion is required');
  return {
    errors,
    clean: {
      gestationalAgeWeeks: weeks,
      gestationalAgeDays: days,
      fetalHeartRate: fhr,
      amnioticFluid: report.amnioticFluid,
      placentaPosition: report.placentaPosition,
      fetalPresentation: report.fetalPresentation,
      iugrSuspected: !!report.iugrSuspected,
      conclusion: String(report.conclusion || '').trim(),
    },
  };
}

// PUT /api/radiologist-portal/scans/:id - post the ultrasound report against
// a pending request. Once saved it appears on the requesting doctor's portal
// exactly the way fulfilled lab orders do.
exports.fulfillScan = async (req, res) => {
  try {
    const { errors, clean } = validateReport(req.body.report);
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    const order = await RadiologyOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Scan request not found' });

    order.report = clean;
    order.status = 'completed';
    order.reportedBy = req.radiologist._id;
    order.reportedAt = new Date();
    await order.save();

    // IUGR/oligohydramnios used to be doctor-ticked checkboxes on the visit;
    // now the ultrasound report is their source of truth, so copy them onto
    // the linked visit's fetalAssessment and re-run the pre-eclampsia
    // assessment - the same pattern the lab follows when it posts results.
    if (order.visit) {
      const visit = await Visit.findOne({ _id: order.visit, mother: order.mother });
      if (visit) {
        visit.fetalAssessment = {
          ...(visit.fetalAssessment?.toObject?.() || visit.fetalAssessment || {}),
          iugrSuspected: clean.iugrSuspected,
          oligohydramnios: clean.amnioticFluid === 'Low (oligohydramnios)',
        };
        await visit.save();
        await reassessMother(order.mother, { io: req.app.get('io'), visitId: order.visit });
      }
    }

    res.json(order);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
