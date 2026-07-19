const express = require('express');
const router = express.Router();
const Mother = require('../models/Mother');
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

// Saves a screening result onto a mother's record, which is what surfaces
// her risk band in the mothers registry. Deliberately a separate, explicit
// call rather than a side effect of /calculate: a clinician can load a
// mother and then freely edit the inputs to explore what-ifs, and those
// hypotheticals must not overwrite her record.
router.post('/mothers/:id', async (req, res) => {
  try {
    // Recomputed here from the submitted inputs rather than trusting risk
    // figures sent by the client - the stored band has to be one this
    // service actually produced.
    const result = assessPreeclampsiaRisk(req.body || {});
    if (!result.ok) return res.status(400).json({ message: 'Invalid input', errors: result.errors });

    const mother = await Mother.findById(req.params.id);
    if (!mother) return res.status(404).json({ message: 'Mother not found' });

    // Doctors may only screen mothers assigned to them, mirroring the
    // clinician portal's own gate. Staff and nurses cover the whole facility,
    // so they are not narrowed here.
    if (req.clinician) {
      const assignedPhone = mother.assignedClinician?.phone;
      if (!assignedPhone || assignedPhone !== req.clinician.phone) {
        return res.status(403).json({ message: 'This mother is not assigned to you' });
      }
    }

    const gestation = parseFloat(req.body?.currentGestationWeeks);

    mother.preeclampsiaScreening = {
      riskBand: result.riskBand,
      pretermRisk: result.risks.pretermPreeclampsia.risk,
      aspirinIndicated: result.aspirin.indicated,
      screenedAt: new Date(),
      screenedByName: req.clinicalActor?.name,
      gestationAtScreeningWeeks: Number.isFinite(gestation) ? gestation : undefined,
    };
    await mother.save();

    res.json({ ...result, screening: mother.preeclampsiaScreening, motherName: mother.name });
  } catch (err) {
    res.status(500).json({ message: 'Could not save the screening result' });
  }
});

module.exports = router;
