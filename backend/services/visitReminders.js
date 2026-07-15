const Visit = require('../models/Visit');
const { sendVisitReminderSMS } = require('./sms');

// How far ahead of nextVisitDate a mother gets texted. Mirrors the
// lastAlertNotifiedAt cooldown pattern in healthController.js, but keyed
// per-visit (reminderSentAt) since nextVisitDate lives on the Visit that
// set it, not on the Mother.
const REMINDER_WINDOW_DAYS = 3;

// Finds visits whose nextVisitDate is within the reminder window and
// haven't been texted about yet, sends the SMS, and marks them sent.
// Called on a daily schedule from server.js.
async function sendDueVisitReminders() {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + REMINDER_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const dueVisits = await Visit.find({
    nextVisitDate: { $gte: now, $lte: windowEnd },
    reminderSentAt: null,
  }).populate('mother');

  let sent = 0;
  for (const visit of dueVisits) {
    if (!visit.mother?.phoneNumber) continue;
    try {
      await sendVisitReminderSMS(visit.mother, visit.nextVisitDate);
      visit.reminderSentAt = new Date();
      await visit.save();
      sent += 1;
    } catch (err) {
      console.error(`Visit reminder SMS failed for visit ${visit._id}:`, err.message);
    }
  }
  return sent;
}

module.exports = { sendDueVisitReminders, REMINDER_WINDOW_DAYS };
