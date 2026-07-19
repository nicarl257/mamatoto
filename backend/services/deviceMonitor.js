const Mother = require('../models/Mother');
const HealthReading = require('../models/HealthReading');
const DeviceAlert = require('../models/DeviceAlert');

// A device that has said nothing for this long is not measuring. The band
// reports on a roughly 18-second cycle, so 30 minutes is far outside any
// normal gap - it means off the wrist, charging, out of range or flat.
// Mirrors STALE_AFTER_MS in frontend/src/data/monitoringStatus.js.
const DEVICE_OFFLINE_AFTER_MS = 30 * 60 * 1000;

// Upper bound on what counts as "it stopped". Past this a mother is simply
// not being monitored, which is a standing condition rather than an event
// worth interrupting anyone about.
//
// This bound is load-bearing, not a nicety: without it the very first sweep
// after deployment would raise an alert for every mother who has ever worn a
// band at any point in the past, burying the real ones. Anything older than
// this is left alone entirely.
const DEVICE_DORMANT_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Pure decision core - no database, so the interesting logic is testable
 * without Mongo (which this dev sandbox cannot reach anyway).
 *
 * Returns 'raise' | 'resolve' | 'none'.
 */
function evaluateDevice({ lastReadingAt, hasOpenAlert, now = Date.now() }) {
  // Never produced a reading: "unmonitored", not a device that stopped.
  // Nothing has been lost, so there is nothing to report.
  if (!lastReadingAt) return 'none';

  const age = now - new Date(lastReadingAt).getTime();
  if (!Number.isFinite(age)) return 'none';

  if (age <= DEVICE_OFFLINE_AFTER_MS) {
    // Reporting normally. If an alert was open, the device has come back.
    return hasOpenAlert ? 'resolve' : 'none';
  }

  if (age > DEVICE_DORMANT_AFTER_MS) return 'none';

  // Silent for between 30 minutes and a day. One alert per episode - the
  // sweep runs every few minutes and must not re-raise on each pass.
  return hasOpenAlert ? 'none' : 'raise';
}

/**
 * Scans every actively-monitored mother and opens or closes device-offline
 * alerts. Called on a schedule from server.js.
 *
 * Deliberately does NOT send SMS. Health workers are texted for clinical
 * emergencies; a band falling off the wrist is an operational problem, and
 * texting it would train people to ignore the channel that carries the
 * pre-eclampsia alerts.
 */
async function sweepOfflineDevices({ io } = {}) {
  // Only mothers actually issued a device can have one go quiet.
  const mothers = await Mother.find({
    isActive: true,
    deviceId: { $exists: true, $nin: [null, ''] },
  }).select('_id name deviceId');

  if (!mothers.length) return { raised: 0, resolved: 0, checked: 0 };

  const ids = mothers.map((m) => m._id);

  // One aggregate rather than a latest-reading query per mother.
  const latest = await HealthReading.aggregate([
    { $match: { motherId: { $in: ids } } },
    { $sort: { timestamp: -1 } },
    { $group: { _id: '$motherId', lastReadingAt: { $first: '$timestamp' } } },
  ]);
  const lastReadingByMother = new Map(latest.map((r) => [String(r._id), r.lastReadingAt]));

  const openAlerts = await DeviceAlert.find({ mother: { $in: ids }, resolvedAt: null });
  const openByMother = new Map(openAlerts.map((a) => [String(a.mother), a]));

  const now = Date.now();
  let raised = 0;
  let resolved = 0;

  for (const mother of mothers) {
    const key = String(mother._id);
    const lastReadingAt = lastReadingByMother.get(key) || null;
    const openAlert = openByMother.get(key) || null;

    const action = evaluateDevice({ lastReadingAt, hasOpenAlert: !!openAlert, now });

    if (action === 'raise') {
      const silentForMinutes = Math.floor((now - new Date(lastReadingAt).getTime()) / 60000);
      const alert = await DeviceAlert.create({
        mother: mother._id,
        type: 'DEVICE_OFFLINE',
        lastReadingAt,
        silentForMinutes,
      });
      raised += 1;

      if (io) {
        io.emit('device_alert', {
          _id: alert._id,
          motherId: mother._id,
          motherName: mother.name,
          lastReadingAt,
          silentForMinutes,
          createdAt: alert.createdAt,
        });
      }
    } else if (action === 'resolve') {
      openAlert.resolvedAt = new Date();
      await openAlert.save();
      resolved += 1;
      if (io) io.emit('device_alert_resolved', { _id: openAlert._id, motherId: mother._id });
    }
  }

  return { raised, resolved, checked: mothers.length };
}

module.exports = {
  evaluateDevice,
  sweepOfflineDevices,
  DEVICE_OFFLINE_AFTER_MS,
  DEVICE_DORMANT_AFTER_MS,
};
