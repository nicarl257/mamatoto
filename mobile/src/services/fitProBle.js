// Generic "FitPro" BLE vitals band (shows up in Gadgetbridge as "716"/HW LT716) -
// heart rate + blood pressure + SpO2 + battery.
//
// The protocol itself (packet framing, command bytes, response parsing) lives in
// fitProProtocol.js and is unit-tested there against real captured example packets
// from Gadgetbridge's source. This file is just the RN/BLE glue: scanning, connecting,
// and pumping bytes in/out via react-native-ble-plx.
//
// Unlike the Xiaomi devices tried earlier this session, this protocol has no auth
// handshake and no encryption at all - it's plain BLE GATT (Nordic UART Service), so
// there's no pairing-key step here.

import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager } from 'react-native-ble-plx';
import api from './api';
import { buildHeartRateMeasurementTrigger, parseIncomingPacket } from './fitProProtocol';

const SERVICE_UART = '6e400001-b5a3-f393-e0a9-e50e24dcca9d';
const CHAR_TX = '6e400002-b5a3-f393-e0a9-e50e24dcca9d'; // write (phone -> band)
const CHAR_RX = '6e400003-b5a3-f393-e0a9-e50e24dcca9d'; // notify (band -> phone)

const SERVICE_BATTERY = '0000180f-0000-1000-8000-00805f9b34fb';
const CHAR_BATTERY_LEVEL = '00002a19-0000-1000-8000-00805f9b34fb';

// Once this band has been paired once (Android Settings > Bluetooth, or Gadgetbridge),
// it's bonded at the OS level and stops sending general-discovery advertisements -
// it just waits for a direct connection instead. That means a normal startDeviceScan()
// will never see it again, no matter the filter. So we connect straight to the known,
// stable MAC address first, and only fall back to scanning (e.g. a different/unbonded
// band) if that fails.
const KNOWN_DEVICE_ID = 'FF:FF:00:00:B7:F7';
const DIRECT_CONNECT_TIMEOUT_MS = 8_000;

const SCAN_TIMEOUT_MS = 15_000;

// A measurement cycle on the band itself takes ~15s to settle before it reports
// HR/BP/SpO2 back. Re-triggering on a fixed timer shorter than that restarts the
// sensor mid-reading, so the next request is paced off the previous *result*
// rather than off the clock. The timeout is only a fallback for a cycle that
// never reports back at all.
const MEASUREMENT_REST_MS = 3_000;
const MEASUREMENT_TIMEOUT_MS = 30_000;

// Cheap clone bands like this one drop the GATT link on transient RF noise even
// when both sides are otherwise fine - retry a few times with backoff before
// giving up and asking the user to reconnect manually.
const RECONNECT_BACKOFF_MS = [1_000, 3_000, 6_000];

// Minimal base64 <-> byte array helpers (no extra dependency needed)
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(b64) {
  if (!b64) return new Uint8Array(0);
  const clean = b64.replace(/=+$/, '');
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const val = B64_CHARS.indexOf(clean[i]);
    if (val === -1) continue;
    buffer = (buffer << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function bytesToBase64(bytes) {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;
    result += B64_CHARS[b0 >> 2];
    result += B64_CHARS[((b0 & 0x03) << 4) | (b1 === undefined ? 0 : b1 >> 4)];
    result += b1 === undefined ? '=' : B64_CHARS[((b1 & 0x0f) << 2) | (b2 === undefined ? 0 : b2 >> 6)];
    result += b2 === undefined ? '=' : B64_CHARS[b2 & 0x3f];
  }
  return result;
}

async function requestAndroidBlePermissions() {
  if (Platform.OS !== 'android') return true;

  const permissions =
    Platform.Version >= 31
      ? [
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

  const results = await PermissionsAndroid.requestMultiple(permissions);
  return Object.values(results).every((r) => r === PermissionsAndroid.RESULTS.GRANTED);
}

export function useFitProDevice(motherId) {
  const [status, setStatus] = useState('idle'); // idle | scanning | connecting | connected | error
  const [error, setError] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [liveVitals, setLiveVitals] = useState({});
  const [lastSync, setLastSync] = useState(null);

  const managerRef = useRef(null);
  const deviceRef = useRef(null);
  const measurementTimerRef = useRef(null);
  const motherIdRef = useRef(motherId);

  // connectingRef guards against overlapping connect() runs (e.g. a fast double-tap
  // on "Connect" during the permission prompt, before status flips out of 'idle').
  const connectingRef = useRef(false);
  // Set right before a deliberate disconnect (user tap or unmount) so onDisconnected
  // can tell that apart from an unexpected drop and skip auto-reconnect.
  const intentionalDisconnectRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const mountedRef = useRef(true);
  // Lets onDisconnected call the latest connect() for auto-reconnect without making
  // setupConnectedDevice depend on connect (which would create a circular useCallback).
  const connectRef = useRef(() => {});

  useEffect(() => { motherIdRef.current = motherId; }, [motherId]);

  useEffect(() => {
    managerRef.current = new BleManager();
    return () => {
      mountedRef.current = false;
      intentionalDisconnectRef.current = true;
      clearTimeout(measurementTimerRef.current);
      clearTimeout(reconnectTimerRef.current);
      managerRef.current?.stopDeviceScan();
      deviceRef.current?.cancelConnection().catch(() => {});
      managerRef.current?.destroy();
    };
  }, []);

  const postVitals = useCallback(async (vitals) => {
    setLiveVitals((prev) => ({ ...prev, ...vitals }));
    const currentMotherId = motherIdRef.current;
    if (!currentMotherId || vitals.heartRate === undefined) return;
    try {
      await api.post('/health', {
        motherId: currentMotherId,
        source: 'fitpro_ble',
        heartRate: vitals.heartRate,
        bloodPressureSystolic: vitals.bloodPressureSystolic,
        bloodPressureDiastolic: vitals.bloodPressureDiastolic,
        bloodOxygen: vitals.bloodOxygen,
      });
      setLastSync(new Date());
    } catch (err) {
      console.warn('[FitProBLE] POST /health failed:', err.message);
    }
  }, []);

  const disconnect = useCallback(() => {
    intentionalDisconnectRef.current = true;
    connectingRef.current = false;
    reconnectAttemptsRef.current = 0;
    clearTimeout(reconnectTimerRef.current);
    clearTimeout(measurementTimerRef.current);
    measurementTimerRef.current = null;
    if (deviceRef.current) {
      deviceRef.current.cancelConnection().catch(() => {});
      deviceRef.current = null;
    }
    managerRef.current?.stopDeviceScan();
    setStatus('idle');
    setDeviceName('');
    setLiveVitals({});
  }, []);

  const setupConnectedDevice = useCallback(async (connected) => {
    await connected.discoverAllServicesAndCharacteristics();
    deviceRef.current = connected;
    setDeviceName(connected.name || 'Vitals band');
    // A fresh, working connection - reset attempt counters for the next time it drops.
    reconnectAttemptsRef.current = 0;
    connectingRef.current = false;

    connected.onDisconnected(() => {
      clearTimeout(measurementTimerRef.current);
      measurementTimerRef.current = null;
      deviceRef.current = null;
      if (!mountedRef.current) return;

      if (intentionalDisconnectRef.current) {
        intentionalDisconnectRef.current = false;
        setStatus('idle');
        setDeviceName('');
        return;
      }

      if (reconnectAttemptsRef.current < RECONNECT_BACKOFF_MS.length) {
        const attempt = reconnectAttemptsRef.current + 1;
        reconnectAttemptsRef.current = attempt;
        setStatus('connecting');
        setError(`Connection dropped, reconnecting (attempt ${attempt}/${RECONNECT_BACKOFF_MS.length})...`);
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          if (!mountedRef.current) return;
          connectingRef.current = false; // let connect() run again for this attempt
          connectRef.current();
        }, RECONNECT_BACKOFF_MS[attempt - 1]);
      } else {
        reconnectAttemptsRef.current = 0;
        setStatus('error');
        setError('Connection dropped and reconnect attempts failed. Tap Connect to retry.');
        setDeviceName('');
      }
    });

    const scheduleNextMeasurement = (delayMs) => {
      clearTimeout(measurementTimerRef.current);
      measurementTimerRef.current = setTimeout(() => requestMeasurement(), delayMs);
    };

    const requestMeasurement = () => {
      connected.writeCharacteristicWithResponseForService(
        SERVICE_UART, CHAR_TX, bytesToBase64(buildHeartRateMeasurementTrigger())
      ).catch((err) => console.warn('[FitProBLE] Failed to trigger measurement:', err.message));
      // Fallback only: if this cycle never reports back, start a fresh one rather
      // than sitting idle forever. A real result reschedules well before this.
      scheduleNextMeasurement(MEASUREMENT_TIMEOUT_MS);
    };

    connected.monitorCharacteristicForService(
      SERVICE_UART,
      CHAR_RX,
      (notifyError, characteristic) => {
        if (notifyError) {
          console.warn('[FitProBLE] RX notify error:', notifyError.message);
          return;
        }
        const value = base64ToBytes(characteristic?.value);
        const result = parseIncomingPacket(value);
        if (!result) return;

        if (result.ack) {
          connected.writeCharacteristicWithResponseForService(
            SERVICE_UART, CHAR_TX, bytesToBase64(result.ack)
          ).catch((err) => console.warn('[FitProBLE] Failed to send ack:', err.message));
        }
        if (result.vitals) {
          postVitals(result.vitals);
        }
        // The cycle has reported (even if the reading was discarded as invalid),
        // so the sensor is free - let it rest briefly, then measure again.
        if (result.type === 'measurement') {
          scheduleNextMeasurement(MEASUREMENT_REST_MS);
        }
      }
    );

    connected.monitorCharacteristicForService(
      SERVICE_BATTERY,
      CHAR_BATTERY_LEVEL,
      (notifyError, characteristic) => {
        if (notifyError) return;
        const value = base64ToBytes(characteristic?.value);
        if (value.length >= 1) {
          setLiveVitals((prev) => ({ ...prev, battery: value[0] }));
        }
      }
    );
    try {
      const batteryChar = await connected.readCharacteristicForService(SERVICE_BATTERY, CHAR_BATTERY_LEVEL);
      const value = base64ToBytes(batteryChar?.value);
      if (value.length >= 1) setLiveVitals((prev) => ({ ...prev, battery: value[0] }));
    } catch {
      // not fatal - we'll get a value from the notify subscription eventually
    }

    requestMeasurement();

    setStatus('connected');
  }, [postVitals]);

  const connectViaScan = useCallback((manager, directConnectErrorMessage) => {
    setStatus('scanning');
    let found = false;

    const scanTimer = setTimeout(() => {
      if (!found) {
        manager.stopDeviceScan();
        setStatus('error');
        setError(
          `No device found. Direct connect: ${directConnectErrorMessage || 'n/a'}. Make sure it is powered on and nearby.`
        );
        connectingRef.current = false;
      }
    }, SCAN_TIMEOUT_MS);

    manager.startDeviceScan([SERVICE_UART], { allowDuplicates: false }, async (scanError, device) => {
      if (scanError) {
        clearTimeout(scanTimer);
        setError(scanError.message || 'Scan failed.');
        setStatus('error');
        connectingRef.current = false;
        return;
      }
      if (found || !device) return;

      found = true;
      clearTimeout(scanTimer);
      manager.stopDeviceScan();
      setStatus('connecting');

      try {
        const connected = await device.connect();
        await setupConnectedDevice(connected);
      } catch (err) {
        setError(err.message || 'Failed to connect.');
        setStatus('error');
        connectingRef.current = false;
      }
    });
  }, [setupConnectedDevice]);

  const connect = useCallback(async () => {
    // Guards against a fast double-tap firing two overlapping connection attempts
    // that race each other's state (this is what caused the flickering).
    if (connectingRef.current) return;
    connectingRef.current = true;
    intentionalDisconnectRef.current = false;
    setError('');

    const granted = await requestAndroidBlePermissions();
    if (!granted) {
      setError('Bluetooth permission was denied.');
      setStatus('error');
      connectingRef.current = false;
      return;
    }

    const manager = managerRef.current;

    // The band is bonded at the OS level once paired, so it stops sending general
    // advertisements and a scan would never find it. Try a direct connect by its
    // known, stable MAC first.
    setStatus('connecting');
    let directConnectErrorMessage = null;
    try {
      const device = await Promise.race([
        manager.connectToDevice(KNOWN_DEVICE_ID),
        new Promise((_, reject) => setTimeout(() => reject(new Error('direct connect timed out')), DIRECT_CONNECT_TIMEOUT_MS)),
      ]);
      await setupConnectedDevice(device);
      return;
    } catch (err) {
      directConnectErrorMessage = (err && (err.message || String(err))) || 'unknown error';
      console.warn('[FitProBLE] Direct connect failed, falling back to scan:', directConnectErrorMessage);
      // The race's loser is still connecting natively - cancel it so it can't
      // succeed later and fight the scan-fallback connection over the same GATT link.
      manager.cancelDeviceConnection(KNOWN_DEVICE_ID).catch(() => {});
    }

    connectViaScan(manager, directConnectErrorMessage);
  }, [connectViaScan, setupConnectedDevice]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  return { status, error, deviceName, liveVitals, lastSync, connect, disconnect };
}
