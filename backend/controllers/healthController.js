const mongoose = require('mongoose');
const HealthReading = require('../models/HealthReading');
const Mother = require('../models/Mother');
const VitalsAlert = require('../models/VitalsAlert');
const { sendAlertSMS } = require('../services/sms');

const ALERT_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes between auto-SMS per patient

// Alert thresholds for pregnant mothers
const THRESHOLDS = {
  heartRate:       { low: 50, high: 100 },
  bloodOxygen:     { low: 95 },
  stressLevel:     { high: 70 },
  bodyTemperature: { low: 36.1, high: 37.8 },
};

function generateAlerts(data) {
  const alerts = [];
  const { heartRate, bloodOxygen, stressLevel, bodyTemperature } = data;

  if (heartRate) {
    if (heartRate > THRESHOLDS.heartRate.high)
      alerts.push({ type: 'HIGH_HEART_RATE', severity: 'high', message: `Heart rate ${heartRate} bpm is above safe range` });
    if (heartRate < THRESHOLDS.heartRate.low)
      alerts.push({ type: 'LOW_HEART_RATE', severity: 'medium', message: `Heart rate ${heartRate} bpm is too low` });
  }
  if (bloodOxygen && bloodOxygen < THRESHOLDS.bloodOxygen.low)
    alerts.push({ type: 'LOW_SPO2', severity: 'high', message: `Blood oxygen ${bloodOxygen}% is dangerously low` });
  if (stressLevel && stressLevel > THRESHOLDS.stressLevel.high)
    alerts.push({ type: 'HIGH_STRESS', severity: 'medium', message: `Stress level ${stressLevel} is elevated` });
  if (bodyTemperature) {
    if (bodyTemperature > THRESHOLDS.bodyTemperature.high)
      alerts.push({ type: 'FEVER', severity: 'high', message: `Temperature ${bodyTemperature}°C indicates fever` });
    if (bodyTemperature < THRESHOLDS.bodyTemperature.low)
      alerts.push({ type: 'LOW_TEMP', severity: 'medium', message: `Temperature ${bodyTemperature}°C is below normal` });
  }
  return alerts;
}

// POST /api/health - called by mobile bridge
exports.ingestReading = async (req, res) => {
  try {
    const {
      motherId, heartRate, bloodOxygen, bloodPressureSystolic, bloodPressureDiastolic,
      stressLevel, steps, sleepHours, bodyTemperature, source,
    } = req.body;
    if (!motherId) return res.status(400).json({ message: 'motherId required' });

    // Blood pressure isn't run through generateAlerts()/auto-SMS - optical wrist
    // sensors are known-inaccurate for BP, so treat it as informational-only for now
    // rather than risk false alarms to health workers off a low-confidence reading.
    const alerts = generateAlerts({ heartRate, bloodOxygen, stressLevel, bodyTemperature });

    const reading = await HealthReading.create({
      motherId, heartRate, bloodOxygen, bloodPressureSystolic, bloodPressureDiastolic,
      stressLevel, steps, sleepHours, bodyTemperature, source, alerts,
    });

    // Emit real-time update via socket.io (attached to req.app)
    const io = req.app.get('io');
    if (io) {
      io.to(`mother_${motherId}`).emit('new_reading', reading);
      if (alerts.length > 0) {
        io.emit('alert', { motherId, alerts, timestamp: reading.timestamp });
      }
    }

    // High-severity alerts raise the mother into an active emergency: a
    // persisted, bell-visible VitalsAlert (so staff see it even if no one's
    // watching a socket right now) plus a CHW/next-of-kin SMS. Same
    // cooldown-gated threshold as before - medium/low alerts still ride the
    // unscoped 'alert' socket event above, but don't rise to "call someone".
    const hasHighAlert = alerts.some((a) => a.severity === 'high');
    if (hasHighAlert) {
      const mother = await Mother.findById(motherId);
      if (mother) {
        const vitalsSnapshot = {
          heartRate, bloodOxygen, bloodPressureSystolic, bloodPressureDiastolic,
          stressLevel, bodyTemperature,
        };

        // One open VitalsAlert per mother - a sustained breach across many
        // ~18s-cycle readings updates the existing bell entry in place
        // instead of flooding the panel with near-duplicates.
        const existing = await VitalsAlert.findOne({ mother: motherId, acknowledged: false });
        let vitalsAlert;
        let isNew = false;
        if (existing) {
          existing.reading = reading._id;
          existing.vitals = vitalsSnapshot;
          existing.alerts = alerts;
          vitalsAlert = await existing.save();
        } else {
          isNew = true;
          vitalsAlert = await VitalsAlert.create({
            mother: motherId,
            reading: reading._id,
            vitals: vitalsSnapshot,
            alerts,
          });
        }

        if (io) {
          io.emit(isNew ? 'vitals_alert' : 'vitals_alert_updated', {
            _id: vitalsAlert._id,
            motherId,
            motherName: mother.name,
            motherPhone: mother.phoneNumber,
            nextOfKinPhone: mother.nextOfKinPhone,
            locationOfResidence: mother.locationOfResidence,
            nearestHealthFacility: mother.nearestHealthFacility,
            vitals: vitalsSnapshot,
            alerts,
            createdAt: vitalsAlert.createdAt,
          });
        }

        const lastSent = mother.lastAlertNotifiedAt?.getTime() || 0;
        if (Date.now() - lastSent > ALERT_COOLDOWN_MS) {
          sendAlertSMS(mother, reading).catch((err) =>
            console.error('Alert SMS failed:', err.message)
          );
          await Mother.findByIdAndUpdate(motherId, { lastAlertNotifiedAt: new Date() });
        }
      }
    }

    res.status(201).json({ success: true, reading });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/health/:motherId
exports.getReadings = async (req, res) => {
  try {
    const { motherId } = req.params;
    const { limit = 50, from } = req.query;
    const query = { motherId };
    if (from) query.timestamp = { $gte: new Date(from) };
    const readings = await HealthReading.find(query).sort({ timestamp: -1 }).limit(Number(limit));
    res.json(readings);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// mobile/src/services/stepTracking.js flushes steps as small per-2-minute
// deltas (e.g. "3"), so a single HealthReading's raw `steps` is meaningless
// as a display value - sum today's deltas instead. Scoped to source:
// 'phone_accelerometer' since that's the only thing that ever writes steps.
async function getTodayStepsTotal(motherId) {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const result = await HealthReading.aggregate([
    { $match: { motherId: new mongoose.Types.ObjectId(motherId), source: 'phone_accelerometer', timestamp: { $gte: startOfDay } } },
    { $group: { _id: null, total: { $sum: '$steps' } } },
  ]);
  return result[0]?.total || 0;
}

// GET /api/health/:motherId/latest
exports.getLatest = async (req, res) => {
  try {
    const reading = await HealthReading.findOne({ motherId: req.params.motherId }).sort({ timestamp: -1 });
    if (reading) {
      // Overridden with today's total here (not changed at the source) so
      // the phone keeps sending raw deltas - stepTracking.js's own
      // day-seeding logic sums the history endpoint's readings and would
      // double-count if those became cumulative too.
      reading.steps = await getTodayStepsTotal(req.params.motherId);
    }
    res.json(reading);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/health/latest-batch - { motherIds?: string[] }
// Returns { [motherId]: reading | undefined } for the latest reading per mother
// in a single query, instead of making callers fetch one-by-one per mother.
exports.getLatestBatch = async (req, res) => {
  try {
    const { motherIds } = req.body || {};
    const pipeline = [];
    if (Array.isArray(motherIds)) {
      // $in: [] correctly matches nothing - an explicit empty selection
      // should return no readings, not fall through to "all mothers".
      const ids = motherIds
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      pipeline.push({ $match: { motherId: { $in: ids } } });
    }
    pipeline.push(
      { $sort: { motherId: 1, timestamp: -1 } },
      { $group: { _id: '$motherId', reading: { $first: '$$ROOT' } } }
    );
    const rows = await HealthReading.aggregate(pipeline);
    const result = {};
    rows.forEach((r) => { result[r._id.toString()] = r.reading; });
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
