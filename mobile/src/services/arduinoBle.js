// ─────────────────────────────────────────────────────────────────────────────
// Arduino vitals device (MAX30102 — heart rate + SpO2) over Bluetooth Low Energy
// ─────────────────────────────────────────────────────────────────────────────
// The firmware for this device is being built separately and its exact GATT
// service/characteristic UUIDs and data frame format are NOT known yet. The
// placeholders below are the ONLY things you need to update once the firmware
// author shares those details — everything else (scanning, connecting,
// permissions, posting to the backend) is already wired up.
//
// To update once the firmware arrives:
//   1. Set SERVICE_UUID / CHARACTERISTIC_UUID to the real values.
//   2. Check parseVitalsFrame() below — it currently assumes the simplest
//      common encoding (2 raw bytes: [heartRate, spo2]) with a JSON fallback.
//      Adjust it to match whatever the firmware actually sends.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager } from 'react-native-ble-plx';
import api from './api';

// ── TODO: replace with the real UUIDs once the Arduino firmware is ready ──────
const DEVICE_NAME_PREFIX = 'MamaToto'; // used to filter scan results until we have a service UUID
const SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';        // placeholder
const CHARACTERISTIC_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb'; // placeholder (notify)

const SCAN_TIMEOUT_MS = 15_000;

// ── Minimal base64 → byte array decoder (no extra dependency needed) ─────────
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64ToBytes(b64) {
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
  return bytes;
}

// ── Frame parser — adjust once the real firmware format is confirmed ─────────
function parseVitalsFrame(base64Value) {
  if (!base64Value) return null;
  const bytes = base64ToBytes(base64Value);
  if (bytes.length === 0) return null;

  // Try JSON first, e.g. {"hr":72,"spo2":98} — common if the firmware uses
  // ArduinoJson to serialize before writing to the characteristic.
  try {
    const text = String.fromCharCode(...bytes);
    const parsed = JSON.parse(text);
    const vitals = {};
    if (typeof parsed.hr === 'number') vitals.heartRate = parsed.hr;
    if (typeof parsed.heartRate === 'number') vitals.heartRate = parsed.heartRate;
    if (typeof parsed.spo2 === 'number') vitals.bloodOxygen = parsed.spo2;
    if (typeof parsed.bloodOxygen === 'number') vitals.bloodOxygen = parsed.bloodOxygen;
    if (Object.keys(vitals).length > 0) return vitals;
  } catch {
    // Not JSON — fall through to raw byte parsing below.
  }

  // Fallback: assume the simplest raw encoding — byte[0] = heart rate (bpm),
  // byte[1] = SpO2 (%). Sanity-check ranges so garbage frames are dropped.
  const vitals = {};
  if (bytes[0] > 30 && bytes[0] < 220) vitals.heartRate = bytes[0];
  if (bytes.length > 1 && bytes[1] > 70 && bytes[1] <= 100) vitals.bloodOxygen = bytes[1];

  return Object.keys(vitals).length > 0 ? vitals : null;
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

export function useArduinoDevice(motherId) {
  const [status, setStatus] = useState('idle'); // idle | scanning | connecting | connected | error
  const [error, setError] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [liveVitals, setLiveVitals] = useState({});
  const [lastSync, setLastSync] = useState(null);

  const managerRef = useRef(null);
  const deviceRef = useRef(null);
  const motherIdRef = useRef(motherId);

  useEffect(() => { motherIdRef.current = motherId; }, [motherId]);

  useEffect(() => {
    managerRef.current = new BleManager();
    return () => {
      managerRef.current?.stopDeviceScan();
      deviceRef.current?.cancelConnection().catch(() => {});
      managerRef.current?.destroy();
    };
  }, []);

  const postVitals = useCallback(async (vitals) => {
    const currentMotherId = motherIdRef.current;
    if (!currentMotherId || Object.keys(vitals).length === 0) return;
    setLiveVitals((prev) => ({ ...prev, ...vitals }));
    try {
      await api.post('/health', { motherId: currentMotherId, source: 'arduino_ble', ...vitals });
      setLastSync(new Date());
    } catch (err) {
      console.warn('[ArduinoBLE] POST /health failed:', err.message);
    }
  }, []);

  const disconnect = useCallback(() => {
    if (deviceRef.current) {
      deviceRef.current.cancelConnection().catch(() => {});
      deviceRef.current = null;
    }
    managerRef.current?.stopDeviceScan();
    setStatus('idle');
    setDeviceName('');
    setLiveVitals({});
  }, []);

  const connect = useCallback(async () => {
    setError('');
    const granted = await requestAndroidBlePermissions();
    if (!granted) {
      setError('Bluetooth permission was denied.');
      setStatus('error');
      return;
    }

    setStatus('scanning');
    const manager = managerRef.current;
    let found = false;

    const scanTimer = setTimeout(() => {
      if (!found) {
        manager.stopDeviceScan();
        setStatus('error');
        setError('No device found. Make sure it is powered on and nearby.');
      }
    }, SCAN_TIMEOUT_MS);

    manager.startDeviceScan(null, { allowDuplicates: false }, async (scanError, device) => {
      if (scanError) {
        clearTimeout(scanTimer);
        setError(scanError.message || 'Scan failed.');
        setStatus('error');
        return;
      }
      if (found || !device?.name) return;
      if (!device.name.startsWith(DEVICE_NAME_PREFIX)) return;

      found = true;
      clearTimeout(scanTimer);
      manager.stopDeviceScan();
      setStatus('connecting');

      try {
        const connected = await device.connect();
        await connected.discoverAllServicesAndCharacteristics();
        deviceRef.current = connected;
        setDeviceName(connected.name || 'Vitals device');

        connected.onDisconnected(() => {
          setStatus('idle');
          setDeviceName('');
        });

        connected.monitorCharacteristicForService(
          SERVICE_UUID,
          CHARACTERISTIC_UUID,
          (notifyError, characteristic) => {
            if (notifyError) {
              console.warn('[ArduinoBLE] Notify error:', notifyError.message);
              return;
            }
            const vitals = parseVitalsFrame(characteristic?.value);
            if (vitals) postVitals(vitals);
          }
        );

        setStatus('connected');
      } catch (err) {
        setError(err.message || 'Failed to connect.');
        setStatus('error');
      }
    });
  }, [postVitals]);

  return { status, error, deviceName, liveVitals, lastSync, connect, disconnect };
}
