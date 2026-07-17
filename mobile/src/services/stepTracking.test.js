// Exercises the rhythm-lock step detector through the same public API the
// app uses (startStepCounting + the accelerometer subscription callback),
// since that's the only way to verify sensor-timing logic without a real
// device: feed synthetic readings at controlled timestamps and check the
// resulting count, instead of trusting the algorithm by inspection alone.
import { startStepCounting, stopStepCounting, getStepTrackingStatus } from './stepTracking';

let sensorCallback = null;

jest.mock('react-native-sensors', () => ({
  SensorTypes: { accelerometer: 'accelerometer' },
  setUpdateIntervalForType: jest.fn(),
  accelerometer: {
    subscribe: (cb) => {
      sensorCallback = cb;
      return { unsubscribe: jest.fn() };
    },
  },
}));

jest.mock('./api', () => ({
  fetchReadings: jest.fn().mockResolvedValue([]),
  postSteps: jest.fn().mockResolvedValue({}),
}));

const BASE_TIME = 1_700_000_000_000;
const HIGH = 30; // comfortably above STEP_THRESHOLD_HIGH even from a low-baseline EMA jump
const LOW = 1; // comfortably below STEP_THRESHOLD_LOW once the EMA has a couple of samples to settle

function feed(magnitude, atMs) {
  jest.setSystemTime(BASE_TIME + atMs);
  sensorCallback({ x: magnitude, y: 0, z: 0 });
}

// One footstep-shaped candidate: a rise past HIGH, then enough samples below
// LOW to fully re-arm before the next swing. Two low samples (not one) are
// needed because the EMA doesn't drop below the LOW threshold in a single
// step down from a HIGH peak at LOW_PASS_ALPHA=0.5.
function feedSwing(atMs) {
  feed(HIGH, atMs);
  feed(LOW, atMs + 30);
  feed(LOW, atMs + 60);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(BASE_TIME);
  sensorCallback = null;
  stopStepCounting();
});

afterEach(() => {
  stopStepCounting();
  jest.useRealTimers();
});

test('a brief jostle under a second registers zero steps', async () => {
  startStepCounting('mother1');
  await Promise.resolve();

  // Three evenly-paced candidates spanning ~700ms - short of the 4-candidate
  // rhythm lock, so none of them should ever be confirmed.
  feedSwing(0);
  feedSwing(350);
  feedSwing(700);

  expect(getStepTrackingStatus().stepsToday).toBe(0);
});

test('an irregular jostle registers zero steps even if it runs longer', async () => {
  startStepCounting('mother1');
  await Promise.resolve();

  // Random-ish gaps, the way an incidental jostle (not a deliberate fake
  // walk) actually moves: never four in a row at a consistent cadence.
  feedSwing(0);
  feedSwing(320);    // in-cadence with the first - pending run reaches 2
  feedSwing(2820);   // 2500ms later - too slow, breaks the run
  feedSwing(3070);   // 250ms later - too fast, ignored as a same-strike echo
  feedSwing(5420);   // 2350ms later - too slow again, breaks the run

  expect(getStepTrackingStatus().stepsToday).toBe(0);
});

test('a sustained walking cadence locks in and counts every step', async () => {
  startStepCounting('mother1');
  await Promise.resolve();

  const STEP_GAP_MS = 500; // comfortably inside the walking cadence band
  const STEP_COUNT = 20;
  for (let i = 0; i < STEP_COUNT; i++) {
    feedSwing(i * STEP_GAP_MS);
  }

  expect(getStepTrackingStatus().stepsToday).toBe(STEP_COUNT);
});

test('a long pause mid-walk drops the lock until the rhythm re-earns it', async () => {
  startStepCounting('mother1');
  await Promise.resolve();

  feedSwing(0);
  feedSwing(500);
  feedSwing(1000);
  feedSwing(1500); // 4th candidate locks the rhythm - all 4 confirmed at once

  expect(getStepTrackingStatus().stepsToday).toBe(4);

  feedSwing(1500 + 5000); // long pause - breaks the rhythm; starts a new run (1 of 4)
  expect(getStepTrackingStatus().stepsToday).toBe(4);

  // Walking resumes: needs a fresh run of 4 before counting again.
  const resumeAt = 1500 + 5000;
  feedSwing(resumeAt + 500);  // 2 of 4
  feedSwing(resumeAt + 1000); // 3 of 4
  expect(getStepTrackingStatus().stepsToday).toBe(4); // still short of a fresh lock

  feedSwing(resumeAt + 1500); // 4 of 4 - re-locks and confirms the new run
  expect(getStepTrackingStatus().stepsToday).toBe(8);
});
