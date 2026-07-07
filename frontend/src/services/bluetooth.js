import { useCallback, useEffect, useRef, useState } from 'react';
import api from './api';

// Standard BLE GATT service/characteristic UUIDs
const HEART_RATE_SERVICE       = 0x180D;
const HEART_RATE_MEASUREMENT   = 0x2A37;
const HEALTH_THERMO_SERVICE    = 0x1809;
const TEMP_MEASUREMENT         = 0x2A1C;
const PULSE_OX_SERVICE         = 0x1822;
const PLX_CONTINUOUS           = 0x2A5F;
const BATTERY_SERVICE          = 0x180F;
const BATTERY_LEVEL            = 0x2A19;

// Heart Rate Measurement: flag byte controls whether HR is uint8 or uint16
function parseHeartRate(dataView) {
  const is16bit = dataView.getUint8(0) & 0x01;
  return is16bit ? dataView.getUint16(1, true) : dataView.getUint8(1);
}

// Health Thermometer uses IEEE-11073 32-bit float (exponent in top byte, mantissa in lower 3)
function parseIEEE11073Float(dataView, offset) {
  const raw = dataView.getInt32(offset, true);
  const exponent = raw >> 24;
  const mantissa = raw & 0x00FFFFFF;
  if (mantissa === 0x7FFFFF) return null; // NaN sentinel
  return mantissa * Math.pow(10, exponent);
}

function parseTemperature(dataView) {
  const flags = dataView.getUint8(0);
  const celsius = parseIEEE11073Float(dataView, 1);
  const isFahrenheit = flags & 0x01;
  if (celsius === null) return null;
  return isFahrenheit ? (celsius - 32) * 5 / 9 : celsius;
}

// PLX Continuous Measurement: SpO2 and pulse rate as SFLOAT (4-bit exponent + 12-bit mantissa)
function parseSFLOAT(raw) {
  const exp = raw >> 12;
  const mantissa = raw & 0x0FFF;
  const signedExp = exp > 7 ? exp - 16 : exp;
  return mantissa * Math.pow(10, signedExp);
}

function parseSpO2(dataView) {
  // byte 0-1 = flags, byte 2-3 = SpO2 SFLOAT, byte 4-5 = PR SFLOAT
  const spo2 = parseSFLOAT(dataView.getUint16(2, true));
  return Math.round(spo2);
}

export function useOraimoWatch(motherId) {
  const [status, setStatus]       = useState('disconnected'); // disconnected | connecting | connected | error
  const [error, setError]         = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [battery, setBattery]     = useState(null);
  const [lastSync, setLastSync]   = useState(null);

  const deviceRef    = useRef(null);
  const serverRef    = useRef(null);
  const hrCharRef    = useRef(null);
  const vitalsRef    = useRef({});
  const motherIdRef  = useRef(motherId);

  // Keep motherId ref current so sync always posts to the selected mother
  useEffect(() => { motherIdRef.current = motherId; }, [motherId]);

  // Core sync: reads available characteristics, posts to backend
  const doSync = useCallback(async () => {
    const server = serverRef.current;
    const currentMotherId = motherIdRef.current;
    if (!server || !currentMotherId) return;

    const vitals = { ...vitalsRef.current };

    // Try reading a fresh HR value directly (in case notifications haven't fired yet)
    if (hrCharRef.current) {
      try {
        const val = await hrCharRef.current.readValue();
        vitals.heartRate = parseHeartRate(val);
      } catch {}
    }

    // Try Health Thermometer
    try {
      const svc = await server.getPrimaryService(HEALTH_THERMO_SERVICE);
      const chr = await svc.getCharacteristic(TEMP_MEASUREMENT);
      const val = await chr.readValue();
      const temp = parseTemperature(val);
      if (temp !== null && temp > 30 && temp < 45) {
        vitals.bodyTemperature = Math.round(temp * 10) / 10;
      }
    } catch {}

    // Try Pulse Oximeter (SpO2)
    try {
      const svc = await server.getPrimaryService(PULSE_OX_SERVICE);
      const chr = await svc.getCharacteristic(PLX_CONTINUOUS);
      const val = await chr.readValue();
      const spo2 = parseSpO2(val);
      if (spo2 > 70 && spo2 <= 100) vitals.bloodOxygen = spo2;
    } catch {}

    // Only post if we have at least one vital reading
    if (Object.keys(vitals).length === 0) return;

    try {
      await api.post('/health', { motherId: currentMotherId, ...vitals });
      setLastSync(new Date());
    } catch (err) {
      console.error('[BLE] Failed to post reading:', err.message);
    }
  }, []);

  // Auto-sync every 30 seconds while connected
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(doSync, 30_000);
    return () => clearInterval(timer);
  }, [status, doSync]);

  const handleHeartRate = useCallback((event) => {
    vitalsRef.current.heartRate = parseHeartRate(event.target.value);
  }, []);

  const connect = useCallback(async () => {
    if (!navigator.bluetooth) {
      setError('Web Bluetooth is not supported. Use Chrome or Edge over HTTPS.');
      setStatus('error');
      return;
    }

    setStatus('connecting');
    setError('');

    try {
      const device = await navigator.bluetooth.requestDevice({
        // acceptAllDevices lets the user pick from all nearby BLE devices
        acceptAllDevices: true,
        optionalServices: [
          HEART_RATE_SERVICE,
          HEALTH_THERMO_SERVICE,
          PULSE_OX_SERVICE,
          BATTERY_SERVICE,
        ],
      });

      device.addEventListener('gattserverdisconnected', () => {
        setStatus('disconnected');
        setBattery(null);
        vitalsRef.current = {};
      });

      deviceRef.current = device;
      setDeviceName(device.name || 'Unknown device');

      const server = await device.gatt.connect();
      serverRef.current = server;

      // Subscribe to Heart Rate notifications (most watches support this)
      try {
        const hrSvc = await server.getPrimaryService(HEART_RATE_SERVICE);
        const hrChr = await hrSvc.getCharacteristic(HEART_RATE_MEASUREMENT);
        hrCharRef.current = hrChr;
        hrChr.addEventListener('characteristicvaluechanged', handleHeartRate);
        await hrChr.startNotifications();
      } catch {}

      // Read battery level
      try {
        const batSvc = await server.getPrimaryService(BATTERY_SERVICE);
        const batChr = await batSvc.getCharacteristic(BATTERY_LEVEL);
        const batVal = await batChr.readValue();
        setBattery(batVal.getUint8(0));
      } catch {}

      setStatus('connected');

      // Do an immediate sync on connect
      setTimeout(doSync, 500);
    } catch (err) {
      if (err.name === 'NotFoundError') {
        // User closed the device picker without selecting
        setStatus('disconnected');
      } else {
        setError(err.message || 'Bluetooth connection failed.');
        setStatus('error');
      }
    }
  }, [handleHeartRate, doSync]);

  const disconnect = useCallback(() => {
    if (hrCharRef.current) {
      hrCharRef.current.removeEventListener('characteristicvaluechanged', handleHeartRate);
      hrCharRef.current.stopNotifications().catch(() => {});
      hrCharRef.current = null;
    }
    if (deviceRef.current?.gatt?.connected) {
      deviceRef.current.gatt.disconnect();
    }
    deviceRef.current = null;
    serverRef.current = null;
    vitalsRef.current = {};
    setStatus('disconnected');
    setDeviceName('');
    setBattery(null);
  }, [handleHeartRate]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (deviceRef.current?.gatt?.connected) {
        deviceRef.current.gatt.disconnect();
      }
    };
  }, []);

  return { status, error, deviceName, battery, lastSync, connect, disconnect, sync: doSync };
}
