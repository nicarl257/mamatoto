const Mother = require('../models/Mother');
const Visit = require('../models/Visit');
const MissedVisitAlert = require('../models/MissedVisitAlert');

// How far past a Visit's nextVisitDate a mother can go with no new Visit
// logged before it counts as missed, not just "not yet due".
const MISSED_VISIT_AFTER_MS = 5 * 24 * 60 * 60 * 1000;

/**
 * Pure decision core - no database, so the interesting logic is testable
 * without Mongo. nextVisitDate is always the MOST RECENT visit's own
 * nextVisitDate; once a newer visit is logged it becomes the new "most
 * recent" and carries its own (usually unset) nextVisitDate, so a mother
 * showing up - even late - naturally clears the overdue state on the next
 * sweep without any extra bookkeeping.
 *
 * Returns 'raise' | 'resolve' | 'none'.
 */
function evaluateMissedVisit({ nextVisitDate, hasOpenAlert, now = Date.now() }) {
  // No follow-up was ever scheduled off the latest visit - nothing to miss.
  if (!nextVisitDate) return hasOpenAlert ? 'resolve' : 'none';

  const overdueMs = now - new Date(nextVisitDate).getTime();
  if (!Number.isFinite(overdueMs) || overdueMs < MISSED_VISIT_AFTER_MS) {
    return hasOpenAlert ? 'resolve' : 'none';
  }

  // One alert per overdue episode - the sweep runs repeatedly and must not
  // re-raise on each pass.
  return hasOpenAlert ? 'none' : 'raise';
}

/**
 * Scans every mother's most recent visit and opens or closes missed-visit
 * alerts. Called on a schedule from server.js.
 */
async function sweepMissedVisits({ io } = {}) {
  const mothers = await Mother.find({ isActive: true }).select('_id name');
  if (!mothers.length) return { raised: 0, resolved: 0, checked: 0 };

  const ids = mothers.map((m) => m._id);

  // One aggregate rather than a latest-visit query per mother.
  const latest = await Visit.aggregate([
    { $match: { mother: { $in: ids } } },
    { $sort: { visitDate: -1 } },
    { $group: { _id: '$mother', nextVisitDate: { $first: '$nextVisitDate' } } },
  ]);
  const nextVisitByMother = new Map(latest.map((v) => [String(v._id), v.nextVisitDate]));

  const openAlerts = await MissedVisitAlert.find({ mother: { $in: ids }, resolvedAt: null });
  const openByMother = new Map(openAlerts.map((a) => [String(a.mother), a]));

  const now = Date.now();
  let raised = 0;
  let resolved = 0;

  for (const mother of mothers) {
    const key = String(mother._id);
    const nextVisitDate = nextVisitByMother.get(key) || null;
    const openAlert = openByMother.get(key) || null;

    const action = evaluateMissedVisit({ nextVisitDate, hasOpenAlert: !!openAlert, now });

    if (action === 'raise') {
      const daysOverdue = Math.floor((now - new Date(nextVisitDate).getTime()) / 86400000);
      const alert = await MissedVisitAlert.create({
        mother: mother._id,
        type: 'MISSED_VISIT',
        nextVisitDate,
        daysOverdue,
      });
      raised += 1;

      if (io) {
        io.emit('missed_visit_alert', {
          _id: alert._id,
          motherId: mother._id,
          motherName: mother.name,
          nextVisitDate,
          daysOverdue,
          createdAt: alert.createdAt,
        });
      }
    } else if (action === 'resolve') {
      openAlert.resolvedAt = new Date();
      await openAlert.save();
      resolved += 1;
      if (io) io.emit('missed_visit_alert_resolved', { _id: openAlert._id, motherId: mother._id });
    }
  }

  return { raised, resolved, checked: mothers.length };
}

module.exports = { evaluateMissedVisit, sweepMissedVisits, MISSED_VISIT_AFTER_MS };
