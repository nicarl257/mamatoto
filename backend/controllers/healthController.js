const mongoose = require('mongoose');
const HealthReading = require('../models/HealthReading');
const Mother = require('../models/Mother');
const VitalsAlert = require('../models/VitalsAlert');
const { sendAlertSMS, sendElevatedBPSMS } = require('../services/sms');
const { notifyMother, describeRecipients, joinList } = require('../services/motherNotify');

const ALERT_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes between auto-SMS per patient
const BP_ALERT_COOLDOWN_MS = 30 * 60 * 1000; // separate cooldown - see Mother.lastBPAlertNotifiedAt

// Alert thresholds for pregnant mothers
const THRESHOLDS = {
  heartRate:       { low: 50, high: 100 },
  bloodOxygen:     { low: 95 },
  stressLevel:     { high: 70 },
  bodyTemperature: { low: 36.1, high: 37.8 },
  // Mirrors the vitals band's own color code (green/orange/red) and
  // frontend/src/components/MotherDetails.js's getBPStatus(). Only the
  // orange band is alerted here - severe (red) band readings stay excluded
  // from automated alerting, same as before: optical wrist sensors aren't
  // trusted enough to fire an urgent CHW/next-of-kin escalation off alone.
  bloodPressure:   { elevatedSystolic: 140, elevatedDiastolic: 90, severeSystolic: 160, severeDiastolic: 110 },
};

function generateAlerts(data) {
  const alerts = [];
  const { heartRate, bloodOxygen, stressLevel, bodyTemperature, bloodPressureSystolic, bloodPressureDiastolic } = data;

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
  if (bloodPressureSystolic && bloodPressureDiastolic) {
    const bp = THRESHOLDS.bloodPressure;
    const isSevere = bloodPressureSystolic >= bp.severeSystolic || bloodPressureDiastolic >= bp.severeDiastolic;
    const isElevated = bloodPressureSystolic >= bp.elevatedSystolic || bloodPressureDiastolic >= bp.elevatedDiastolic;
    if (isElevated && !isSevere) {
      alerts.push({
        type: 'ELEVATED_BP', severity: 'medium',
        message: `Blood pressure ${bloodPressureSystolic}/${bloodPressureDiastolic} mmHg is in the moderate range`,
      });
    }
  }
  return alerts;
}

// POST /api/health - called by mobile bridge
exports.ingestReading = async (req, res) => {
  try {
    const {
      motherId, heartRate, bloodOxygen, bloodPressureSystolic, bloodPressureDiastolic,
      stressLevel, sleepHours, bodyTemperature, source,
    } = req.body;
    if (!motherId) return res.status(400).json({ message: 'motherId required' });

    // Severe (red-band) BP still isn't run through auto-SMS - optical wrist
    // sensors are known-inaccurate for BP, so a single severe-looking reading
    // stays informational-only rather than risk a false urgent alarm. Orange
    // (moderate) BP is alerted below, but deliberately via its own lighter
    // CHW-only channel, not the urgent path.
    const alerts = generateAlerts({ heartRate, bloodOxygen, stressLevel, bodyTemperature, bloodPressureSystolic, bloodPressureDiastolic });

    const reading = await HealthReading.create({
      motherId, heartRate, bloodOxygen, bloodPressureSystolic, bloodPressureDiastolic,
      stressLevel, sleepHours, bodyTemperature, source, alerts,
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
    // watching a socket right now) plus a CHW/next-of-kin SMS. Orange-band
    // BP raises the same kind of VitalsAlert (so it's visible on "the
    // system"/dashboard too) but takes a lighter CHW-only SMS path with its
    // own cooldown - see the hasElevatedBP branch below. Plain medium/low
    // alerts (HR, stress, temp) still only ride the unscoped 'alert' socket
    // event above; they don't rise to a bell entry or an SMS.
    const hasHighAlert = alerts.some((a) => a.severity === 'high');
    const hasElevatedBP = alerts.some((a) => a.type === 'ELEVATED_BP');
    if (hasHighAlert || hasElevatedBP) {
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

        if (hasHighAlert) {
          const lastSent = mother.lastAlertNotifiedAt?.getTime() || 0;
          if (Date.now() - lastSent > ALERT_COOLDOWN_MS) {
            sendAlertSMS(mother, reading).catch((err) =>
              console.error('Alert SMS failed:', err.message)
            );
            const recipients = describeRecipients(mother);
            if (recipients.length > 0) {
              const summary = alerts.filter((a) => a.severity === 'high').map((a) => a.message).join('; ');
              notifyMother(
                motherId, 'VITALS_ALERT',
                `An SMS about your vitals (${summary}) was sent to ${joinList(recipients)}.`
              ).catch((err) => console.error('Mother notification failed:', err.message));
            }
            await Mother.findByIdAndUpdate(motherId, { lastAlertNotifiedAt: new Date() });
          }
        } else if (hasElevatedBP) {
          // Own cooldown field (lastBPAlertNotifiedAt) so this never blocks,
          // or gets blocked by, the urgent path's cooldown above. CHW only -
          // no next-of-kin text for a moderate reading.
          const lastBPSent = mother.lastBPAlertNotifiedAt?.getTime() || 0;
          if (Date.now() - lastBPSent > BP_ALERT_COOLDOWN_MS) {
            sendElevatedBPSMS(mother, reading).catch((err) =>
              console.error('Elevated BP SMS failed:', err.message)
            );
            await Mother.findByIdAndUpdate(motherId, { lastBPAlertNotifiedAt: new Date() });
          }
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

// GET /api/health/:motherId/latest
exports.getLatest = async (req, res) => {
  try {
    const reading = await HealthReading.findOne({ motherId: req.params.motherId }).sort({ timestamp: -1 });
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
