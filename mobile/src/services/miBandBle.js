// Xiaomi Mi Band 4 vitals device over Bluetooth Low Energy.
//
// Protocol reverse-engineered from Gadgetbridge (codeberg.org/Freeyourgadget/Gadgetbridge):
//   service/devices/huami/HuamiService.java              - UUIDs, auth command bytes
//   service/devices/huami/operations/init/InitOperation.java - the AES auth handshake
//   service/devices/huami/HuamiSupport.java               - HR control-point commands
//   devices/huami/miband4/MiBand4Support.java              - confirms cryptFlags = 0x80
//   devices/huami/HuamiBatteryInfo.java                    - battery byte layout
//
// Mi Band 4 (unlike Mi Band 1/2) will not accept a key we invent on the spot - it only
// accepts a key that was already bound to it via the official Mi Fit / Zepp app and
// pushed to Huami's servers. That key must be extracted once outside this app (e.g. via
// https://github.com/argrento/huami-token) and entered as a 32-hex-char "pairing key".
// The band has no SpO2 sensor (that's Mi Band 6+), so only heart rate + battery are read.

import { useCallback, useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager } from 'react-native-ble-plx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import aesjs from 'aes-js';
import api from './api';

const PAIRING_KEY_STORAGE_KEY = 'miband4_pairing_key';

const SERVICE_MIBAND = '0000fee0-0000-1000-8000-00805f9b34fb';
const SERVICE_MIBAND2 = '0000fee1-0000-1000-8000-00805f9b34fb';
const SERVICE_HEART_RATE = '0000180d-0000-1000-8000-00805f9b34fb';

const CHAR_AUTH = '00000009-0000-3512-2118-0009af100700';
const CHAR_BATTERY = '00000006-0000-3512-2118-0009af100700';
const CHAR_HR_MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb';
const CHAR_HR_CONTROL_POINT = '00002a39-0000-1000-8000-00805f9b34fb';

const AUTH_FLAGS = 0x08;
const CRYPT_FLAGS = 0x80; // Mi Band 3/4/5/6 - see MiBand4Support.getCryptFlags()

const AUTH_REQUEST_RANDOM = new Uint8Array([CRYPT_FLAGS | 0x02, AUTH_FLAGS, 0x02, 0x01, 0x00]);
const HR_STOP_MANUAL = new Uint8Array([0x15, 0x02, 0x00]);
const HR_START_CONTINUOUS = new Uint8Array([0x15, 0x01, 0x01]);
const HR_STOP_CONTINUOUS = new Uint8Array([0x15, 0x01, 0x00]);

const SCAN_TIMEOUT_MS = 15_000;
const AUTH_TIMEOUT_MS = 10_000;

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

function hexToBytes(hex) {
  const clean = hex.trim().replace(/^0x/i, '');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return bytes;
}

export async function getPairingKey() {
  return AsyncStorage.getItem(PAIRING_KEY_STORAGE_KEY);
}

export async function setPairingKey(hexKey) {
  const clean = hexKey.trim().replace(/^0x/i, '');
  if (clean.length !== 32 || /[^0-9a-f]/i.test(clean)) {
    throw new Error('Pairing key must be 32 hex characters (16 bytes).');
  }
  await AsyncStorage.setItem(PAIRING_KEY_STORAGE_KEY, clean);
}

async function clearPairingKey() {
  await AsyncStorage.removeItem(PAIRING_KEY_STORAGE_KEY);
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

// Turns a notify characteristic into a simple "await the next matching message" queue,
// since the auth handshake is a strict request/response sequence over the same characteristic.
function createNotificationWaiter(device, serviceUUID, characteristicUUID) {
  let pending = null; // { resolve, reject, timer }

  const subscription = device.monitorCharacteristicForService(
    serviceUUID,
    characteristicUUID,
    (error, characteristic) => {
      if (!pending) return;
      const { resolve, reject, timer } = pending;
      pending = null;
      clearTimeout(timer);
      if (error) {
        reject(error);
        return;
      }
      resolve(base64ToBytes(characteristic?.value));
    }
  );

  function next(timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending = null;
        reject(new Error('Timed out waiting for device response.'));
      }, timeoutMs);
      pending = { resolve, reject, timer };
    });
  }

  return { next, stop: () => subscription.remove() };
}

// Mi Band 3/4/5/6 auth handshake (InitOperation.java): request a random number, encrypt it
// with the pre-shared key using AES-128/ECB/NoPadding, send it back.
async function authenticate(device, keyBytes) {
  const waiter = createNotificationWaiter(device, SERVICE_MIBAND2, CHAR_AUTH);
  try {
    await device.writeCharacteristicWithResponseForService(
      SERVICE_MIBAND2, CHAR_AUTH, bytesToBase64(AUTH_REQUEST_RANDOM)
    );

    const randomResponse = await waiter.next(AUTH_TIMEOUT_MS);
    if (randomResponse[0] !== 0x10 || (randomResponse[1] & 0x0f) !== 0x02 || randomResponse[2] !== 0x01) {
      throw new Error('AUTH_FAILED');
    }
    const randomNumber = randomResponse.slice(3, 19);

    const aesEcb = new aesjs.ModeOfOperation.ecb(keyBytes);
    const encrypted = aesEcb.encrypt(randomNumber);

    const sendEncrypted = new Uint8Array(2 + encrypted.length);
    sendEncrypted[0] = CRYPT_FLAGS | 0x03;
    sendEncrypted[1] = AUTH_FLAGS;
    sendEncrypted.set(encrypted, 2);

    await device.writeCharacteristicWithResponseForService(
      SERVICE_MIBAND2, CHAR_AUTH, bytesToBase64(sendEncrypted)
    );

    const finalResponse = await waiter.next(AUTH_TIMEOUT_MS);
    if (finalResponse[0] !== 0x10 || (finalResponse[1] & 0x0f) !== 0x03 || finalResponse[2] !== 0x01) {
      throw new Error('AUTH_FAILED');
    }
  } finally {
    waiter.stop();
  }
}

export function useMiBandDevice(motherId) {
  const [status, setStatus] = useState('idle'); // idle | scanning | connecting | authenticating | connected | error
  const [error, setError] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [liveVitals, setLiveVitals] = useState({});
  const [lastSync, setLastSync] = useState(null);
  const [hasPairingKey, setHasPairingKey] = useState(false);

  const managerRef = useRef(null);
  const deviceRef = useRef(null);
  const motherIdRef = useRef(motherId);

  useEffect(() => { motherIdRef.current = motherId; }, [motherId]);

  useEffect(() => {
    managerRef.current = new BleManager();
    getPairingKey().then((key) => setHasPairingKey(!!key));
    return () => {
      managerRef.current?.stopDeviceScan();
      deviceRef.current?.cancelConnection().catch(() => {});
      managerRef.current?.destroy();
    };
  }, []);

  const postVitals = useCallback(async (vitals) => {
    const currentMotherId = motherIdRef.current;
    setLiveVitals((prev) => ({ ...prev, ...vitals }));
    if (!currentMotherId || vitals.heartRate === undefined) return;
    try {
      await api.post('/health', { motherId: currentMotherId, source: 'miband4_ble', heartRate: vitals.heartRate });
      setLastSync(new Date());
    } catch (err) {
      console.warn('[MiBandBLE] POST /health failed:', err.message);
    }
  }, []);

  const savePairingKey = useCallback(async (hexKey) => {
    await setPairingKey(hexKey);
    setHasPairingKey(true);
  }, []);

  const forgetPairingKey = useCallback(async () => {
    await clearPairingKey();
    setHasPairingKey(false);
  }, []);

  const disconnect = useCallback(async () => {
    const device = deviceRef.current;
    deviceRef.current = null;
    if (device) {
      try {
        await device.writeCharacteristicWithResponseForService(
          SERVICE_HEART_RATE, CHAR_HR_CONTROL_POINT, bytesToBase64(HR_STOP_CONTINUOUS)
        );
      } catch {
        // best-effort - device may already be disconnecting
      }
      device.cancelConnection().catch(() => {});
    }
    managerRef.current?.stopDeviceScan();
    setStatus('idle');
    setDeviceName('');
    setLiveVitals({});
  }, []);

  const connect = useCallback(async () => {
    setError('');

    const pairingKeyHex = await getPairingKey();
    if (!pairingKeyHex) {
      setError('Enter your pairing key first.');
      setStatus('error');
      return;
    }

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
        setError('No device found. Make sure the band is powered on and nearby.');
      }
    }, SCAN_TIMEOUT_MS);

    manager.startDeviceScan([SERVICE_MIBAND], { allowDuplicates: false }, async (scanError, device) => {
      if (scanError) {
        clearTimeout(scanTimer);
        setError(scanError.message || 'Scan failed.');
        setStatus('error');
        return;
      }
      if (found || !device) return;

      found = true;
      clearTimeout(scanTimer);
      manager.stopDeviceScan();
      setStatus('connecting');

      try {
        const connected = await device.connect();
        await connected.discoverAllServicesAndCharacteristics();
        deviceRef.current = connected;
        setDeviceName(connected.name || 'Mi Band 4');

        connected.onDisconnected(() => {
          setStatus('idle');
          setDeviceName('');
          deviceRef.current = null;
        });

        setStatus('authenticating');
        try {
          await authenticate(connected, hexToBytes(pairingKeyHex));
        } catch (authErr) {
          await connected.cancelConnection().catch(() => {});
          deviceRef.current = null;
          setStatus('error');
          setError(
            authErr.message === 'AUTH_FAILED'
              ? 'Authentication failed - check your pairing key.'
              : (authErr.message || 'Authentication failed.')
          );
          return;
        }

        connected.monitorCharacteristicForService(
          SERVICE_HEART_RATE,
          CHAR_HR_MEASUREMENT,
          (notifyError, characteristic) => {
            if (notifyError) {
              console.warn('[MiBandBLE] HR notify error:', notifyError.message);
              return;
            }
            const bytes = base64ToBytes(characteristic?.value);
            if (bytes.length === 2 && bytes[0] === 0) {
              postVitals({ heartRate: bytes[1] });
            }
          }
        );

        connected.monitorCharacteristicForService(
          SERVICE_MIBAND,
          CHAR_BATTERY,
          (notifyError, characteristic) => {
            if (notifyError) return;
            const bytes = base64ToBytes(characteristic?.value);
            if (bytes.length >= 2) {
              setLiveVitals((prev) => ({
                ...prev,
                battery: bytes[1],
                charging: bytes.length >= 3 && bytes[2] === 1,
              }));
            }
          }
        );

        try {
          const batteryChar = await connected.readCharacteristicForService(SERVICE_MIBAND, CHAR_BATTERY);
          const bytes = base64ToBytes(batteryChar?.value);
          if (bytes.length >= 2) {
            setLiveVitals((prev) => ({ ...prev, battery: bytes[1], charging: bytes.length >= 3 && bytes[2] === 1 }));
          }
        } catch {
          // not fatal - we'll get a value from the notify subscription eventually
        }

        await connected.writeCharacteristicWithResponseForService(
          SERVICE_HEART_RATE, CHAR_HR_CONTROL_POINT, bytesToBase64(HR_STOP_MANUAL)
        );
        await connected.writeCharacteristicWithResponseForService(
          SERVICE_HEART_RATE, CHAR_HR_CONTROL_POINT, bytesToBase64(HR_START_CONTINUOUS)
        );

        setStatus('connected');
      } catch (err) {
        setError(err.message || 'Failed to connect.');
        setStatus('error');
      }
    });
  }, [postVitals]);

  return {
    status, error, deviceName, liveVitals, lastSync, hasPairingKey,
    connect, disconnect, savePairingKey, forgetPairingKey,
  };
}
