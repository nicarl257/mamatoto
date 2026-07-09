import { initialize, requestPermission, readRecords } from 'react-native-health-connect';

export const PERMISSIONS = [
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'BloodPressure' },
  { accessType: 'read', recordType: 'OxygenSaturation' },
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'HeartRateVariabilitySdnn' },
];

export async function setupHealthConnect() {
  let available = false;
  try {
    available = await initialize();
  } catch (err) {
    throw new Error('Health Connect could not start: ' + (err?.message ?? String(err)));
  }
  if (!available) {
    throw new Error('Health Connect is not available.\nInstall the Health Connect app from the Play Store.');
  }
  try {
    const granted = await requestPermission(PERMISSIONS);
    return granted;
  } catch (err) {
    console.warn('[HC] requestPermission failed:', err?.message ?? String(err));
    return [];
  }
}

export async function readHealthData(since) {
  const timeRangeFilter = {
    operator: 'between',
    startTime: since.toISOString(),
    endTime: new Date().toISOString(),
  };

  const [hrRes, bpRes, spo2Res, stepsRes, sleepRes, hrvRes] = await Promise.allSettled([
    readRecords('HeartRate', { timeRangeFilter }),
    readRecords('BloodPressure', { timeRangeFilter }),
    readRecords('OxygenSaturation', { timeRangeFilter }),
    readRecords('Steps', { timeRangeFilter }),
    readRecords('SleepSession', { timeRangeFilter }),
    readRecords('HeartRateVariabilitySdnn', { timeRangeFilter }),
  ]);

  const byTime = {};
  const add = (timestamp, data) => {
    const key = new Date(timestamp).toISOString();
    byTime[key] = { timestamp: key, ...byTime[key], ...data };
  };

  if (hrRes.status === 'fulfilled')
    for (const r of hrRes.value.records)
      for (const s of r.samples) add(s.time, { heartRate: s.beatsPerMinute });

  if (bpRes.status === 'fulfilled')
    for (const r of bpRes.value.records) {
      const sys = Math.round(r.systolic.inMillimetersOfMercury);
      const dia = Math.round(r.diastolic.inMillimetersOfMercury);
      add(r.time, { bloodPressure: `${sys}/${dia}` });
    }

  if (spo2Res.status === 'fulfilled')
    for (const r of spo2Res.value.records)
      add(r.time, { bloodOxygen: Math.round(r.percentage.value) });

  if (stepsRes.status === 'fulfilled' && stepsRes.value.records.length > 0) {
    const total = stepsRes.value.records.reduce((sum, r) => sum + r.count, 0);
    add(new Date().toISOString(), { steps: total });
  }

  if (sleepRes.status === 'fulfilled' && sleepRes.value.records.length > 0) {
    const latest = sleepRes.value.records[sleepRes.value.records.length - 1];
    const hours = (new Date(latest.endTime) - new Date(latest.startTime)) / (1000 * 60 * 60);
    add(latest.endTime, { sleepHours: Math.round(hours * 10) / 10 });
  }

  if (hrvRes.status === 'fulfilled')
    for (const r of hrvRes.value.records) {
      const stress = Math.max(0, Math.min(100, Math.round(100 - (r.heartRateVariabilityMillis / 80) * 100)));
      add(r.time, { stressLevel: stress });
    }

  return Object.values(byTime);
}
