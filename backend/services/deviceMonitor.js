const Mother = require('../models/Mother');
const HealthReading = require('../models/HealthReading');
const DeviceAlert = require('../models/DeviceAlert');
const { sendDeviceOfflineSMS } = require('../services/sms');
const { notifyMother, describeRecipients, joinList } = require('../services/motherNotify');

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

// Past this much total silence, a quiet band stops being "check the bell
// when convenient" and becomes "someone should physically go check on her" -
// worth interrupting the CHW and next of kin for, unlike the 30-minute
// DeviceAlert itself (see the file-level comment on why that one stays
// SMS-free). Falls comfortably inside DEVICE_DORMANT_AFTER_MS, so it only
// ever fires on episodes the sweep is already tracking.
const DEVICE_OFFLINE_SMS_AFTER_MS = 12 * 60 * 60 * 1000;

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
 * Same "pure, no database" shape as evaluateDevice - decides whether THIS
 * pass is the one that should text the CHW/next of kin about a still-open
 * device-offline episode. One SMS per episode: once smsSentAt is set on the
 * DeviceAlert, every later pass says no until the alert resolves and a new
 * one (with a fresh, null smsSentAt) is eventually raised.
 */
function shouldSendOfflineSMS({ lastReadingAt, smsSentAt, now = Date.now() }) {
  if (!lastReadingAt || smsSentAt) return false;
  const age = now - new Date(lastReadingAt).getTime();
  if (!Number.isFinite(age)) return false;
  return age >= DEVICE_OFFLINE_SMS_AFTER_MS;
}

/**
 * Scans every actively-monitored mother and opens or closes device-offline
 * alerts. Called on a schedule from server.js.
 *
 * The 30-minute raise/resolve cycle itself deliberately does NOT send SMS -
 * a band falling off the wrist is common and usually nothing, and texting
 * every one would train people to ignore the channel that carries the
 * pre-eclampsia alerts. Past DEVICE_OFFLINE_SMS_AFTER_MS (12h) of unbroken
 * silence that stops being true, so a still-open episode escalates to a
 * one-time CHW/next-of-kin text via shouldSendOfflineSMS.
 */
async function sweepOfflineDevices({ io } = {}) {
  // Only mothers actually issued a device can have one go quiet.
  const mothers = await Mother.find({
    isActive: true,
    deviceId: { $exists: true, $nin: [null, ''] },
  }).select('_id name deviceId phoneNumber nextOfKinPhone nextOfKinName assignedCHW locationOfResidence nearestHealthFacility');

  if (!mothers.length) return { raised: 0, resolved: 0, smsSent: 0, checked: 0 };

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
  let smsSent = 0;

  for (const mother of mothers) {
    const key = String(mother._id);
    const lastReadingAt = lastReadingByMother.get(key) || null;
    const openAlert = openByMother.get(key) || null;

    const action = evaluateDevice({ lastReadingAt, hasOpenAlert: !!openAlert, now });

    // Tracks whichever DeviceAlert document is open for this mother after
    // the raise/resolve decision below, so the SMS-escalation check further
    // down has one thing to look at regardless of which branch ran.
    let currentAlert = openAlert;

    if (action === 'raise') {
      const silentForMinutes = Math.floor((now - new Date(lastReadingAt).getTime()) / 60000);
      const alert = await DeviceAlert.create({
        mother: mother._id,
        type: 'DEVICE_OFFLINE',
        lastReadingAt,
        silentForMinutes,
      });
      raised += 1;
      currentAlert = alert;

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
      currentAlert = null;
      if (io) io.emit('device_alert_resolved', { _id: openAlert._id, motherId: mother._id });
    }

    if (currentAlert && shouldSendOfflineSMS({ lastReadingAt, smsSentAt: currentAlert.smsSentAt, now })) {
      currentAlert.smsSentAt = new Date();
      await currentAlert.save();
      smsSent += 1;

      const hoursSilent = Math.floor((now - new Date(lastReadingAt).getTime()) / 3600000);
      sendDeviceOfflineSMS(mother, hoursSilent).catch((err) =>
        console.error('Device offline SMS failed:', err.message)
      );
      const recipients = describeRecipients(mother);
      if (recipients.length > 0) {
        notifyMother(
          mother._id, 'DEVICE_OFFLINE',
          `An SMS about your wearable being silent for over ${hoursSilent}h was sent to ${joinList(recipients)}.`
        ).catch((err) => console.error('Mother notification failed:', err.message));
      }

      // The SMS alone doesn't reach anyone watching the dashboard - without
      // this, an already-open 30-minute DeviceAlert crossing the 12h mark
      // is silent on the staff side even though CHW/kin were just texted.
      if (io) {
        io.emit('device_alert_escalated', {
          _id: currentAlert._id,
          motherId: mother._id,
          motherName: mother.name,
          lastReadingAt,
          hoursSilent,
          smsSentAt: currentAlert.smsSentAt,
        });
      }
    }
  }

  return { raised, resolved, smsSent, checked: mothers.length };
}

module.exports = {
  evaluateDevice,
  shouldSendOfflineSMS,
  sweepOfflineDevices,
  DEVICE_OFFLINE_AFTER_MS,
  DEVICE_DORMANT_AFTER_MS,
  DEVICE_OFFLINE_SMS_AFTER_MS,
};
