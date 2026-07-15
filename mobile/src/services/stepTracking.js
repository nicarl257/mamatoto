// Phone-accelerometer step counting. The wearable has no accelerometer, so
// this is the only source of `steps` (routes/health.js, source:
// 'phone_accelerometer') — started from inside locationTracking's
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
const STEP_THRESHOLD_HIGH = 13; // m/s² — rising past this starts a step
const STEP_THRESHOLD_LOW = 9; // m/s² — must fall back below this to re-arm
const MIN_STEP_INTERVAL_MS = 300;

let stepsSinceFlush = 0;
let stepsToday = 0; // server-confirmed total (seeded on start) + everything counted locally since — survives the flush cycle, only clears at midnight or app restart
let todayKey = new Date().toDateString();
let lastStepAt = 0;
let wasAboveThreshold = false;
let subscription = null;
let flushLoopRunning = false;
let subscribeError = null;

// So the Dashboard and Explore screens can both show the exact same live
// number instead of each re-deriving their own from a snapshot of readings.
export function getStepTrackingStatus() {
  return { isCounting: !!subscription, unflushedSteps: stepsSinceFlush, stepsToday, subscribeError };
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

function handleAccelerometerReading({ x, y, z }) {
  const magnitude = Math.sqrt(x * x + y * y + z * z);
  const now = Date.now();

  if (magnitude > STEP_THRESHOLD_HIGH && !wasAboveThreshold && now - lastStepAt > MIN_STEP_INTERVAL_MS) {
    rolloverIfNewDay();
    stepsSinceFlush += 1;
    stepsToday += 1;
    lastStepAt = now;
    wasAboveThreshold = true;
  } else if (magnitude < STEP_THRESHOLD_LOW) {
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
  seedStepsToday(motherId);
  setUpdateIntervalForType(SensorTypes.accelerometer, 100); // 10Hz — plenty for walking cadence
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
