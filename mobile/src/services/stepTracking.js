// Phone-accelerometer step counting. The wearable has no accelerometer, so
// this is the only source of `steps` (routes/health.js, source:
// 'phone_accelerometer') - started from inside locationTracking's
// foreground-service task so it keeps counting while the app is backgrounded.
import { accelerometer, setUpdateIntervalForType, SensorTypes } from 'react-native-sensors';
import { fetchReadings, postSteps } from './api';

const FLUSH_INTERVAL_MS = 2 * 60 * 1000;

// A step shows up as a brief spike in acceleration magnitude above gravity
// (~9.8 m/s²), then a dip below it, as the foot strikes and lifts. Two
// thresholds, not one: magnitude has to swing all the way from above HIGH
// to below LOW before the next step can register, so a small jostle that
// only wobbles near a single cutoff (e.g. picking the phone up) can't
// re-trigger on every tiny oscillation the way one shared threshold did.
const STEP_THRESHOLD_HIGH = 13; // m/s^2 - filtered magnitude rising past this starts a candidate step
const STEP_THRESHOLD_LOW = 9; // m/s^2 - must fall back below this to re-arm for the next candidate

// Raw accelerometer samples are noisy enough on their own (hand tremor, the
// phone settling in a pocket) that they can cross both thresholds several
// times in under a second without a single real step happening. Smoothing
// the magnitude with an EMA before thresholding collapses that noise into
// the one underlying rise-and-fall a real footstep produces - the same
// low-pass step every pedometer, phone or dedicated, runs before counting.
const LOW_PASS_ALPHA = 0.5;

// A candidate crossing only becomes a counted step once it's part of a run
// of at least this many candidates spaced within a plausible walking
// cadence (STEP_INTERVAL_MIN/MAX_MS apart) - the "rhythm lock" real
// pedometers use so that picking the phone up or resettling it never
// contributes steps. A genuine walk locks in within its first few strides
// and then every following step counts immediately for as long as the
// cadence holds; a one-off jostle almost never produces enough evenly-paced
// candidates to reach the lock, so it costs nothing.
const RHYTHM_LOCK_STEPS = 4;
const STEP_INTERVAL_MIN_MS = 300; // faster than any real gait - catches the same footstrike re-triggering
const STEP_INTERVAL_MAX_MS = 2000; // slowest plausible walking pace before it's a different bout

let stepsSinceFlush = 0;
let stepsToday = 0; // server-confirmed total (seeded on start) + everything counted locally since - survives the flush cycle, only clears at midnight or app restart
let todayKey = new Date().toDateString();
let subscription = null;
let flushLoopRunning = false;
let subscribeError = null;

let filteredMagnitude = null; // EMA state; null until the first sample seeds it directly
let debugPeakMagnitude = 0; // highest filtered magnitude seen since start/reset - TEMPORARY, for calibrating STEP_THRESHOLD_HIGH against a real device (see ExploreScreen's debug line)
let wasAboveThreshold = false;
let pendingStepTimes = []; // unconfirmed candidates, building toward RHYTHM_LOCK_STEPS
let rhythmLocked = false;
let lastConfirmedAt = 0;

// So the Dashboard and Explore screens can both show the exact same live
// number instead of each re-deriving their own from a snapshot of readings.
export function getStepTrackingStatus() {
  return {
    isCounting: !!subscription,
    unflushedSteps: stepsSinceFlush,
    stepsToday,
    subscribeError,
    debugMagnitude: filteredMagnitude,
    debugPeakMagnitude,
    debugPendingCount: pendingStepTimes.length,
    debugRhythmLocked: rhythmLocked,
  };
}

function rolloverIfNewDay() {
  const key = new Date().toDateString();
  if (key !== todayKey) {
    todayKey = key;
    stepsToday = 0;
  }
}

// Fire-and-forget from startStepCounting. Adds (never assigns) the server's
// already-flushed total for today, so a slow response can't stomp on steps
// this session already counted locally while the request was in flight.
async function seedStepsToday(motherId) {
  try {
    const readings = await fetchReadings(motherId, 200);
    const todayStr = new Date().toDateString();
    const serverTotal = readings
      .filter((r) => r.source === 'phone_accelerometer' && r.steps != null
        && new Date(r.timestamp).toDateString() === todayStr)
      .reduce((sum, r) => sum + r.steps, 0);
    stepsToday += serverTotal;
  } catch (err) {
    console.warn('[stepTracking] seeding today\'s steps failed:', err.message);
  }
}

function commitStep(timestamp) {
  rolloverIfNewDay();
  stepsSinceFlush += 1;
  stepsToday += 1;
  lastConfirmedAt = timestamp;
}

// Gates a detected candidate through the rhythm lock. See RHYTHM_LOCK_STEPS
// above for why this exists instead of counting every candidate outright.
function registerStepCandidate(now) {
  if (rhythmLocked) {
    const gap = now - lastConfirmedAt;
    if (gap < STEP_INTERVAL_MIN_MS) return; // same footstrike re-triggering, not a new step
    if (gap <= STEP_INTERVAL_MAX_MS) {
      commitStep(now);
    } else {
      // Too long since the last step for this to still be the same walking
      // bout - drop the lock and start re-earning it from here.
      rhythmLocked = false;
      pendingStepTimes = [now];
    }
    return;
  }

  const prev = pendingStepTimes[pendingStepTimes.length - 1];
  const gap = prev != null ? now - prev : null;
  if (gap != null && gap < STEP_INTERVAL_MIN_MS) return; // same footstrike re-triggering

  if (gap == null || gap <= STEP_INTERVAL_MAX_MS) {
    pendingStepTimes.push(now);
  } else {
    pendingStepTimes = [now]; // gap too long to be the same run - restart it here
  }

  if (pendingStepTimes.length >= RHYTHM_LOCK_STEPS) {
    rhythmLocked = true;
    pendingStepTimes.forEach(commitStep);
    pendingStepTimes = [];
  }
}

function handleAccelerometerReading({ x, y, z }) {
  const rawMagnitude = Math.sqrt(x * x + y * y + z * z);
  filteredMagnitude = filteredMagnitude == null
    ? rawMagnitude
    : filteredMagnitude + LOW_PASS_ALPHA * (rawMagnitude - filteredMagnitude);
  if (filteredMagnitude > debugPeakMagnitude) debugPeakMagnitude = filteredMagnitude;
  const now = Date.now();

  if (filteredMagnitude > STEP_THRESHOLD_HIGH && !wasAboveThreshold) {
    wasAboveThreshold = true;
    registerStepCandidate(now);
  } else if (filteredMagnitude < STEP_THRESHOLD_LOW) {
    wasAboveThreshold = false;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function flushLoop(motherId) {
  flushLoopRunning = true;
  while (flushLoopRunning) {
    await sleep(FLUSH_INTERVAL_MS);
    if (stepsSinceFlush > 0) {
      const toSend = stepsSinceFlush;
      stepsSinceFlush = 0;
      try {
        await postSteps(motherId, toSend);
      } catch (err) {
        stepsSinceFlush += toSend; // retry on the next flush instead of losing them
        console.warn('[stepTracking] flush failed:', err.message);
      }
    }
  }
}

// Fire-and-forget: sets up the sensor subscription and its own flush loop,
// meant to be called (not awaited) from locationTracking's background task.
export function startStepCounting(motherId) {
  if (subscription) return;
  stepsToday = 0;
  todayKey = new Date().toDateString();
  filteredMagnitude = null;
  debugPeakMagnitude = 0;
  wasAboveThreshold = false;
  pendingStepTimes = [];
  rhythmLocked = false;
  lastConfirmedAt = 0;
  seedStepsToday(motherId);
  setUpdateIntervalForType(SensorTypes.accelerometer, 100); // 10Hz - plenty for walking cadence
  subscription = accelerometer.subscribe(handleAccelerometerReading, (err) => {
    subscribeError = err.message;
    console.warn('[stepTracking] accelerometer error:', err.message);
  });
  flushLoop(motherId).catch((err) => console.warn('[stepTracking] flush loop crashed:', err.message));
}

export function stopStepCounting() {
  flushLoopRunning = false;
  if (subscription) {
    subscription.unsubscribe();
    subscription = null;
  }
}
