const MotherNotification = require('../models/MotherNotification');

// One shared helper so every SMS-trigger site (healthController,
// preeclampsia, deviceMonitor, motherController) writes the same shape of
// record, rather than each one re-deriving the schema. Callers dispatch this
// fire-and-forget with .catch(...), same convention as the sendXSMS calls it
// sits next to - a failed write here must never block the request/sweep that
// triggered it.
function notifyMother(motherId, type, message) {
  return MotherNotification.create({ mother: motherId, type, message });
}

// Who actually got texted for this event, in the same words the mother-facing
// message uses ("your CHW (Jane), your next of kin (John)") - so she sees
// exactly who was contacted on her behalf, not just that "someone" was.
// { includeKin: false } for the CHW-assignment SMS, which never texts kin.
function describeRecipients(mother, { includeKin = true } = {}) {
  const recipients = [];
  if (mother.assignedCHW?.phone) {
    recipients.push(`your CHW${mother.assignedCHW.name ? ` (${mother.assignedCHW.name})` : ''}`);
  }
  if (includeKin && mother.nextOfKinPhone) {
    recipients.push(`your next of kin${mother.nextOfKinName ? ` (${mother.nextOfKinName})` : ''}`);
  }
  return recipients;
}

function joinList(items) {
  if (items.length <= 1) return items[0] || '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

module.exports = { notifyMother, describeRecipients, joinList };
