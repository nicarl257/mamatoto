let _sms = null;

function getClient() {
  if (_sms) return _sms;
  if (!process.env.AT_API_KEY || !process.env.AT_USERNAME) return null;
  const AT = require('africastalking');
  _sms = AT({ apiKey: process.env.AT_API_KEY, username: process.env.AT_USERNAME }).SMS;
  return _sms;
}

async function sendSMS(to, message) {
  const client = getClient();
  if (!client) {
    console.log(`[SMS not configured] → ${Array.isArray(to) ? to.join(', ') : to}`);
    console.log(`[SMS body] ${message}`);
    return { simulated: true };
  }
  return client.send({
    to: Array.isArray(to) ? to : [to],
    message,
    from: process.env.AT_SENDER_ID || undefined,
  });
}

async function sendAssignmentSMS(chw, mother) {
  const message =
    `MamaToto Link: You have been assigned a new patient.\n` +
    `Name: ${mother.name}\n` +
    `Phone: ${mother.phoneNumber || 'N/A'}\n` +
    `Week: ${mother.weekOfPregnancy} of pregnancy\n` +
    `Please follow up with her soon.`;
  return sendSMS(chw.phone, message);
}

async function sendAlertSMS(mother, reading) {
  const results = [];

  // Systolic/diastolic are stored separately on HealthReading - there is no
  // single `bloodPressure` field, so this line used to always send "BP: ?".
  const bp = reading.bloodPressureSystolic && reading.bloodPressureDiastolic
    ? `${reading.bloodPressureSystolic}/${reading.bloodPressureDiastolic}`
    : '?';

  if (mother.assignedCHW?.phone) {
    // Everything a CHW needs to act on the SMS alone, without opening the
    // app first: what's wrong, and how/where to reach her.
    const location = [mother.locationOfResidence, mother.nearestHealthFacility && `near ${mother.nearestHealthFacility}`]
      .filter(Boolean).join(', ') || 'not recorded';
    const msg =
      `ALERT - MamaToto Link: ${mother.name} needs urgent attention.\n` +
      `BP: ${bp}, HR: ${reading.heartRate || '?'} bpm, SpO2: ${reading.bloodOxygen || '?'}%` +
      `${reading.bodyTemperature ? `, Temp: ${reading.bodyTemperature}°C` : ''}.\n` +
      `Call her: ${mother.phoneNumber || 'phone not on file'}\n` +
      `Location: ${location}\n` +
      `Please respond immediately.`;
    results.push(sendSMS(mother.assignedCHW.phone, msg));
  }

  if (mother.nextOfKinPhone) {
    const msg =
      `MamaToto Link: ${mother.name}'s health needs urgent attention. ` +
      `Her care team has been notified and is responding.`;
    results.push(sendSMS(mother.nextOfKinPhone, msg));
  }

  return Promise.allSettled(results);
}

// Orange-tier band BP (elevated but not yet severe) - CHW only, no
// next-of-kin text. Deliberately lighter-weight than sendAlertSMS: this is
// "repeat the measurement and review within 24h", not "respond immediately".
async function sendElevatedBPSMS(mother, reading) {
  if (!mother.assignedCHW?.phone) return { skipped: true };

  const bp = `${reading.bloodPressureSystolic}/${reading.bloodPressureDiastolic}`;
  const msg =
    `MamaToto Link: ${mother.name}'s blood pressure (${bp} mmHg) is in the moderate range.\n` +
    `Repeat the measurement and arrange a clinic review within 24 hours.\n` +
    `Call her: ${mother.phoneNumber || 'phone not on file'}`;
  return sendSMS(mother.assignedCHW.phone, msg);
}

async function sendPreeclampsiaAlertSMS(mother, featureSummary) {
  const results = [];

  if (mother.assignedCHW?.phone) {
    const msg =
      `ALERT - MamaToto Link: ${mother.name} shows signs of severe pre-eclampsia.\n` +
      `${featureSummary || 'Severe features detected.'}\n` +
      `Please respond immediately.`;
    results.push(sendSMS(mother.assignedCHW.phone, msg));
  }

  if (mother.nextOfKinPhone) {
    const msg =
      `MamaToto Link: ${mother.name}'s health needs urgent attention. ` +
      `Her care team has been notified and is responding.`;
    results.push(sendSMS(mother.nextOfKinPhone, msg));
  }

  return Promise.allSettled(results);
}

async function sendDeviceOfflineSMS(mother, hoursSilent) {
  const results = [];
  const hours = Number.isFinite(hoursSilent) ? hoursSilent : '12+';

  if (mother.assignedCHW?.phone) {
    const msg =
      `MamaToto Link: ${mother.name}'s wearable has not reported for over ${hours} hours - ` +
      `she has not been monitored in that time.\n` +
      `Call her: ${mother.phoneNumber || 'phone not on file'}\n` +
      `Please check on her in person.`;
    results.push(sendSMS(mother.assignedCHW.phone, msg));
  }

  if (mother.nextOfKinPhone) {
    const msg =
      `MamaToto Link: ${mother.name}'s health wearable has not reported for over ${hours} hours. ` +
      `Please check that she is okay and remind her to put it back on.`;
    results.push(sendSMS(mother.nextOfKinPhone, msg));
  }

  return Promise.allSettled(results);
}

async function sendManualNotifySMS(mother) {
  const results = [];

  if (mother.assignedCHW?.phone) {
    const msg =
      `MamaToto Link: ${mother.name} requires your attention. ` +
      `Please check in with her as soon as possible.`;
    results.push(sendSMS(mother.assignedCHW.phone, msg));
  }

  if (mother.nextOfKinPhone) {
    const msg =
      `MamaToto Link: The care team has sent an update regarding ${mother.name}. ` +
      `Please contact her Community Health Worker for details.`;
    results.push(sendSMS(mother.nextOfKinPhone, msg));
  }

  return Promise.allSettled(results);
}

async function sendVisitReminderSMS(mother, nextVisitDate) {
  if (!mother.phoneNumber) return { skipped: true };
  const dateStr = new Date(nextVisitDate).toLocaleDateString('en-KE', { day: 'numeric', month: 'long', year: 'numeric' });
  const msg = `MamaToto Link: Reminder - your next antenatal visit is on ${dateStr}. Please plan to visit your facility.`;
  return sendSMS(mother.phoneNumber, msg);
}

module.exports = { sendSMS, sendAssignmentSMS, sendAlertSMS, sendElevatedBPSMS, sendPreeclampsiaAlertSMS, sendDeviceOfflineSMS, sendManualNotifySMS, sendVisitReminderSMS };
