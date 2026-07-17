// Background GPS pings - every 2h normally, every 3min while emergencyMode
// is on (set by DashboardScreen when a vitals reading crosses the same
// thresholds utils/pregnancy.getRiskStatus already uses for alerts).
//
// Uses react-native-background-actions to run this loop inside a foreground
// service, so it keeps going even if the app is swiped away - Android kills
// plain JS timers the moment the app isn't in the foreground otherwise.
import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import BackgroundService from 'react-native-background-actions';
import Geolocation from '@react-native-community/geolocation';
import { getMotherMe, postLocation } from './api';
import { startStepCounting, stopStepCounting } from './stepTracking';

const NORMAL_INTERVAL_MS = 2 * 60 * 60 * 1000;
const EMERGENCY_INTERVAL_MS = 3 * 60 * 1000;

let emergencyMode = false;
let lastPingAt = null;
let lastPingError = null;

export function setLocationEmergencyMode(on) {
  emergencyMode = !!on;
}

// So the Explore screen can show real status instead of a hardcoded "Active".
export function getTrackingStatus() {
  return { isRunning: BackgroundService.isRunning(), lastPingAt, lastPingError };
}

// Only foreground (fine/coarse) location gates starting the tracker. A
// running foreground service - which is what actually keeps this alive
// once the app is closed - is allowed to read location on just that grant;
// Android treats "has a visible foreground-service notification" as active
// use. ACCESS_BACKGROUND_LOCATION only matters for reading location from a
// context with no such notification, which doesn't apply here.
//
// It's also not something a normal dialog can grant past Android 10 - the
// OS routes straight to the Settings screen in the screenshot Carl sent,
// and requesting it blocks on the user manually returning from there. So
// it's requested best-effort, without ever gating step tracking or the
// foreground service on its result.
async function requestLocationPermissions() {
  if (Platform.OS !== 'android') return true;
  const fgResult = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
  ]);
  const fineResult = fgResult['android.permission.ACCESS_FINE_LOCATION'];
  if (fineResult === PermissionsAndroid.RESULTS.GRANTED) {
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION)
      .then((bgResult) => console.log('[locationTracking] background location:', bgResult))
      .catch(() => {});
    return true;
  }

  // After a denial (or two), Android stops showing the prompt at all -
  // requestMultiple resolves 'never_ask_again' instantly with no dialog,
  // forever, no matter which option the user picks next time. Only the
  // app's own system Settings screen can undo that, so point her straight
  // at it instead of silently doing nothing on every future launch.
  if (fineResult === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    Alert.alert(
      'Location permission needed',
      'MamaToto Link needs Location access so your care team can reach you in an emergency. Please turn it on in Settings.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ],
    );
  }
  return false;
}

// enableHighAccuracy forces a GPS-only fix, which needs a clear sky view and
// can take well over 20s (or never resolve at all) indoors or with no prior
// fix cached. Falling back to a network-based fix trades precision for
// actually getting a location in those cases - worth it here, since "some
// location" beats "no location" for reaching a mother in an emergency.
function getPosition() {
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      resolve,
      () => {
        Geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 60000,
        });
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function trackingTask(motherId) {
  // Runs its own internal loop concurrently - doesn't block the location
  // loop below, both live inside this same kept-alive foreground service.
  startStepCounting(motherId);

  // react-native-background-actions expects the task to keep running via
  // its own loop - returning ends the foreground service.
  // eslint-disable-next-line no-constant-condition
  while (BackgroundService.isRunning()) {
    try {
      const position = await getPosition();
      await postLocation(
        position.coords.latitude,
        position.coords.longitude,
        position.coords.accuracy,
        emergencyMode,
      );
      lastPingAt = new Date();
      lastPingError = null;
    } catch (err) {
      lastPingError = err.message;
      console.warn('[locationTracking] ping failed:', err.message);
    }
    await sleep(emergencyMode ? EMERGENCY_INTERVAL_MS : NORMAL_INTERVAL_MS);
  }
}

export async function startLocationTracking() {
  if (BackgroundService.isRunning()) return;
  const granted = await requestLocationPermissions();
  if (!granted) {
    console.warn('[locationTracking] location permission denied - tracking not started');
    return;
  }

  const mother = await getMotherMe();

  await BackgroundService.start(() => trackingTask(mother._id), {
    taskName: 'MamaToto Link',
    taskTitle: 'MamaToto Link is monitoring your location',
    taskDesc: 'Keeps your care team able to reach you in an emergency.',
    taskIcon: { name: 'ic_launcher', type: 'mipmap' },
    color: '#0f766e',
    linkingURI: 'mamatotolink://',
    // Must match android:foregroundServiceType="location" in AndroidManifest.xml
    // - without this, Android 14+ throws at service start (the crash-on-open
    // Carl hit), since the manifest declares a type the runtime call never requested.
    foregroundServiceType: ['location'],
    parameters: {},
  });
}

export async function stopLocationTracking() {
  stopStepCounting();
  if (BackgroundService.isRunning()) await BackgroundService.stop();
}
