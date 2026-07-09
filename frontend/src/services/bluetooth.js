import { useCallback, useEffect, useRef, useState } from 'react';
import api from './api';

// ── Standard GATT ────────────────────────────────────────────────────────────
const BATTERY_SERVICE = '0000180f-0000-1000-8000-00805f9b34fb';
const BATTERY_LEVEL   = '00002a19-0000-1000-8000-00805f9b34fb';

// ── Oraimo Nova 2 — FFD0 service (actual mapping discovered via BT inspector) ─
//   ffd1 = WRITE   (browser → watch, send commands here)
//   ffd2 = NOTIFY  (watch → browser, subscribe here)
//   ffd3 = WRITE + NOTIFY (bidirectional)
const FFD0_SERVICE = '0000ffd0-0000-1000-8000-00805f9b34fb';
const FFD1_WRITE   = '0000ffd1-0000-1000-8000-00805f9b34fb';
const FFD2_NOTIFY  = '0000ffd2-0000-1000-8000-00805f9b34fb';
const FFD3_BIDIR   = '0000ffd3-0000-1000-8000-00805f9b34fb';

// ── Oraimo Nova 2 — 55FF service ─────────────────────────────────────────────
const SVC_55FF    = '000055ff-0000-1000-8000-00805f9b34fb';
const CHR_33F1    = '000033f1-0000-1000-8000-00805f9b34fb'; // read + write
const CHR_33F2    = '000033f2-0000-1000-8000-00805f9b34fb'; // notify

// ── Oraimo Nova 2 — 56FF service ─────────────────────────────────────────────
const SVC_56FF    = '000056ff-0000-1000-8000-00805f9b34fb';
const CHR_34F1    = '000034f1-0000-1000-8000-00805f9b34fb'; // read + writeWithoutResponse
const CHR_34F2    = '000034f2-0000-1000-8000-00805f9b34fb'; // notify

// ── Oraimo Nova 2 — e49a services (may carry richer health data) ──────────────
const SVC_E49A_A      = 'e49a25f8-f69a-11e8-8eb2-f2801f1b9fd1';
const CHR_E49A_A_WRITE  = 'e49a25e0-f69a-11e8-8eb2-f2801f1b9fd1';
const CHR_E49A_A_NOTIFY = 'e49a28e1-f69a-11e8-8eb2-f2801f1b9fd1';

const SVC_E49A_B      = 'e49a3001-f69a-11e8-8eb2-f2801f1b9fd1';
const CHR_E49A_B_WRITE  = 'e49a3002-f69a-11e8-8eb2-f2801f1b9fd1';
const CHR_E49A_B_NOTIFY = 'e49a3003-f69a-11e8-8eb2-f2801f1b9fd1';

const ALL_OPTIONAL_SERVICES = [
  BATTERY_SERVICE,
  FFD0_SERVICE, FFD1_WRITE, FFD2_NOTIFY, FFD3_BIDIR,
  SVC_55FF, CHR_33F1, CHR_33F2,
  SVC_56FF, CHR_34F1, CHR_34F2,
  SVC_E49A_A, CHR_E49A_A_WRITE, CHR_E49A_A_NOTIFY,
  SVC_E49A_B, CHR_E49A_B_WRITE, CHR_E49A_B_NOTIFY,
];

// ── Commands (sent to ffd1) ───────────────────────────────────────────────────
const CMD_HR_START = new Uint8Array([0xAB, 0x00, 0x04, 0xFF, 0x31, 0x01, 0x00, 0x00]);
const CMD_HR_STOP  = new Uint8Array([0xAB, 0x00, 0x04, 0xFF, 0x31, 0x00, 0x00, 0x00]);
const CMD_SPO2     = new Uint8Array([0xAB, 0x00, 0x04, 0xFF, 0x3F, 0x01, 0x00, 0x00]);

function buildTimeSyncCmd() {
  const now = new Date();
  return new Uint8Array([
    0xAB, 0x00, 0x08, 0xFF, 0x01,
    now.getFullYear() - 2000,
    now.getMonth() + 1,
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    0x00,
  ]);
}

// ── Frame parser ──────────────────────────────────────────────────────────────
// Data frames observed on Oraimo Nova 2:
//   e5 00 00 HR            → heart rate at byte[3]
//   f7 03 07 YY YY MM DD HH MM HR  → datetime status + HR at last byte
//   Unknown frames logged for future analysis
function parseOraimoFrame(bytes, sourceUuid) {
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(' ');
  console.log(`[BLE] ${sourceUuid?.slice(-4) ?? '??'}: ${hex}`);

  const vitals = {};
  const type = bytes[0];

  // Heart rate frame: e5 00 00 HR
  if (type === 0xe5 && bytes.length >= 4) {
    const hr = bytes[3];
    if (hr > 30 && hr < 220) {
      vitals.heartRate = hr;
      console.log('[BLE] HR:', hr, 'bpm');
    }
  }

  // Datetime + status frame: f7 ... HR (last byte)
  if (type === 0xf7 && bytes.length >= 9) {
    const hr = bytes[bytes.length - 1];
    if (hr > 30 && hr < 220) {
      vitals.heartRate = hr;
      console.log('[BLE] HR (f7 frame):', hr, 'bpm');
    }
    // Also extract timestamp for reference
    const year = bytes[3] | (bytes[4] << 8);
    const month = bytes[5];
    const day = bytes[6];
    const hour = bytes[7];
    const min = bytes[8];
    if (year > 2020 && year < 2040) {
      console.log(`[BLE] Watch time: ${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')} ${String(hour).padStart(2,'0')}:${String(min).padStart(2,'0')}`);
    }
  }

  // SpO2 frame (probe — adjust cmd byte once confirmed)
  if (type === 0xe6 && bytes.length >= 4) {
    const spo2 = bytes[3];
    if (spo2 > 70 && spo2 <= 100) {
      vitals.bloodOxygen = spo2;
      console.log('[BLE] SpO2:', spo2, '%');
    }
  }

  // Temperature frame (probe — adjust once confirmed)
  if (type === 0xe7 && bytes.length >= 5) {
    const raw = (bytes[3] << 8) | bytes[4];
    const temp = raw / 10;
    if (temp > 30 && temp < 45) {
      vitals.bodyTemperature = temp;
      console.log('[BLE] Temp:', temp, '°C');
    }
  }

  // Steps frame (probe)
  if (type === 0xe4 && bytes.length >= 8) {
    const steps = (bytes[3] << 24) | (bytes[4] << 16) | (bytes[5] << 8) | bytes[6];
    if (steps >= 0) {
      vitals.steps = steps;
      console.log('[BLE] Steps:', steps);
    }
  }

  return Object.keys(vitals).length > 0 ? vitals : null;
}

// ── Hook ──────────────────────────────────────────────────────────────────────
export function useOraimoWatch(motherId) {
  const [status, setStatus]         = useState('disconnected');
  const [error, setError]           = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [battery, setBattery]       = useState(null);
  const [lastSync, setLastSync]     = useState(null);
  const [liveVitals, setLiveVitals] = useState({});
  const [protocol, setProtocol]     = useState('');

  const deviceRef     = useRef(null);
  const serverRef     = useRef(null);
  const writeChrsRef  = useRef([]); // all writable channels — try them all
  const vitalsRef     = useRef({});
  const motherIdRef   = useRef(motherId);
  const notifyChrsRef = useRef([]);

  useEffect(() => { motherIdRef.current = motherId; }, [motherId]);

  const postVitals = useCallback(async (vitals) => {
    const currentMotherId = motherIdRef.current;
    if (!currentMotherId || Object.keys(vitals).length === 0) return;
    // Update UI immediately — don't wait for the backend
    setLiveVitals({ ...vitals });
    try {
      await api.post('/health', { motherId: currentMotherId, source: 'oraimo_ble', ...vitals });
      setLastSync(new Date());
    } catch (err) {
      console.error('[BLE] POST failed:', err.message);
    }
  }, []);

  const handleNotify = useCallback((event) => {
    const bytes = new Uint8Array(event.target.value.buffer);
    const parsed = parseOraimoFrame(bytes, event.target.uuid);
    if (parsed) {
      Object.assign(vitalsRef.current, parsed);
      postVitals({ ...vitalsRef.current });
    }
  }, [postVitals]);

  // Write a command to every writable channel — whichever one the watch listens on will respond
  const writeCmd = useCallback(async (cmd) => {
    const chrs = writeChrsRef.current;
    if (chrs.length === 0) { console.warn('[BLE] No write channels'); return; }
    for (const chr of chrs) {
      try {
        chr.properties.writeWithoutResponse
          ? await chr.writeValueWithoutResponse(cmd)
          : await chr.writeValue(cmd);
        console.log('[BLE] Wrote to', chr.uuid.slice(-4));
      } catch (e) {
        console.warn('[BLE] Write to', chr.uuid.slice(-4), 'failed:', e.message);
      }
    }
  }, []);

  const syncCountRef = useRef(0);

  const doSync = useCallback(async () => {
    syncCountRef.current += 1;
    await writeCmd(CMD_HR_START);
    // Request SpO2 every other cycle
    if (syncCountRef.current % 2 === 0) {
      await new Promise((r) => setTimeout(r, 300));
      await writeCmd(CMD_SPO2);
    }
  }, [writeCmd]);

  // Poll every 60 s while connected
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(doSync, 60_000);
    return () => clearInterval(timer);
  }, [status, doSync]);

  const subscribeNotify = useCallback(async (chr) => {
    try {
      chr.addEventListener('characteristicvaluechanged', handleNotify);
      await chr.startNotifications();
      notifyChrsRef.current.push(chr);
      console.log('[BLE] Subscribed:', chr.uuid);
    } catch (e) {
      console.warn('[BLE] Subscribe failed for', chr.uuid, e.message);
    }
  }, [handleNotify]);

  const connect = useCallback(async () => {
    if (!navigator.bluetooth) {
      setError('Web Bluetooth not supported. Use Chrome or Edge.');
      setStatus('error');
      return;
    }
    setStatus('connecting');
    setError('');
    setProtocol('');

    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ALL_OPTIONAL_SERVICES,
      });

      device.addEventListener('gattserverdisconnected', () => {
        setStatus('disconnected');
        setBattery(null);
        vitalsRef.current = {};
        notifyChrsRef.current = [];
        writeChrsRef.current = [];
      });

      deviceRef.current = device;
      setDeviceName(device.name || 'Unknown device');

      const server = await device.gatt.connect();
      serverRef.current = server;
      console.log('[BLE] Connected to', device.name);

      // ── Battery ────────────────────────────────────────────────────────────
      try {
        const svc = await server.getPrimaryService(BATTERY_SERVICE);
        const chr = await svc.getCharacteristic(BATTERY_LEVEL);
        const val = await chr.readValue();
        setBattery(val.getUint8(0));
      } catch {}

      const addWriteChr = (chr) => {
        if (chr && (chr.properties.write || chr.properties.writeWithoutResponse)) {
          writeChrsRef.current.push(chr);
          console.log('[BLE] Write channel registered:', chr.uuid.slice(-4));
        }
      };

      // ── FFD0 service ───────────────────────────────────────────────────────
      let hasFfd0 = false;
      try {
        const svc = await server.getPrimaryService(FFD0_SERVICE);

        // ffd1 — write
        try { addWriteChr(await svc.getCharacteristic(FFD1_WRITE)); } catch {}

        // ffd2 — notify (requires pairing on this device, skip gracefully)
        try { await subscribeNotify(await svc.getCharacteristic(FFD2_NOTIFY)); } catch {}

        // ffd3 — write + notify
        try {
          const chr = await svc.getCharacteristic(FFD3_BIDIR);
          addWriteChr(chr);
          await subscribeNotify(chr);
        } catch {}

        hasFfd0 = true;
      } catch (e) {
        console.warn('[BLE] FFD0 unavailable:', e.message);
      }

      // ── 55FF service ───────────────────────────────────────────────────────
      try {
        const svc = await server.getPrimaryService(SVC_55FF);
        try { addWriteChr(await svc.getCharacteristic(CHR_33F1)); } catch {}
        try { await subscribeNotify(await svc.getCharacteristic(CHR_33F2)); } catch {}
      } catch {}

      // ── 56FF service ───────────────────────────────────────────────────────
      try {
        const svc = await server.getPrimaryService(SVC_56FF);
        try { addWriteChr(await svc.getCharacteristic(CHR_34F1)); } catch {}
        try { await subscribeNotify(await svc.getCharacteristic(CHR_34F2)); } catch {}
      } catch {}

      // ── e49a services ──────────────────────────────────────────────────────
      try {
        const svc = await server.getPrimaryService(SVC_E49A_A);
        try { addWriteChr(await svc.getCharacteristic(CHR_E49A_A_WRITE)); } catch {}
        try { await subscribeNotify(await svc.getCharacteristic(CHR_E49A_A_NOTIFY)); } catch {}
      } catch {}

      try {
        const svc = await server.getPrimaryService(SVC_E49A_B);
        try { addWriteChr(await svc.getCharacteristic(CHR_E49A_B_WRITE)); } catch {}
        try { await subscribeNotify(await svc.getCharacteristic(CHR_E49A_B_NOTIFY)); } catch {}
      } catch {}

      console.log('[BLE] Write channels:', writeChrsRef.current.length, '| Notify subscriptions:', notifyChrsRef.current.length);

      setProtocol(hasFfd0 ? 'oraimo-ffd0' : 'oraimo');
      setStatus('connected');

      // Wake the watch: time sync first, then request health data
      await writeCmd(buildTimeSyncCmd());
      await new Promise((r) => setTimeout(r, 300));
      await writeCmd(CMD_HR_START);
      await new Promise((r) => setTimeout(r, 500));
      await writeCmd(CMD_SPO2);

    } catch (err) {
      if (err.name === 'NotFoundError') {
        setStatus('disconnected');
      } else {
        setError(err.message || 'Bluetooth connection failed.');
        setStatus('error');
      }
    }
  }, [subscribeNotify, writeCmd]);

  const disconnect = useCallback(() => {
    writeCmd(CMD_HR_STOP).catch(() => {});
    for (const chr of notifyChrsRef.current) {
      chr.removeEventListener('characteristicvaluechanged', handleNotify);
      chr.stopNotifications().catch(() => {});
    }
    notifyChrsRef.current = [];
    writeChrsRef.current = [];
    if (deviceRef.current?.gatt?.connected) deviceRef.current.gatt.disconnect();
    deviceRef.current = null;
    serverRef.current = null;
    vitalsRef.current = {};
    setStatus('disconnected');
    setDeviceName('');
    setBattery(null);
    setLiveVitals({});
    setProtocol('');
  }, [handleNotify, writeCmd]);

  useEffect(() => {
    return () => {
      if (deviceRef.current?.gatt?.connected) deviceRef.current.gatt.disconnect();
    };
  }, []);

  return { status, error, deviceName, battery, lastSync, liveVitals, protocol, connect, disconnect, sync: doSync };
}
