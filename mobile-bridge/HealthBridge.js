/**
 * MamaToto Link Mobile Bridge - Health Data Reader
 * Reads from Google Health Connect (Android) and pushes to MamaToto Link backend
 * 
 * Install: npm install react-native-health-connect axios react-native-background-fetch
 */

import { initialize, requestPermission, readRecords } from 'react-native-health-connect';
import axios from 'axios';

const BACKEND_URL = 'http://YOUR_SERVER_IP:5000/api/health'; // Update this

export async function initHealthConnect() {
  const isInitialized = await initialize();
  if (!isInitialized) throw new Error('Health Connect not available on this device');

  await requestPermission([
    { accessType: 'read', recordType: 'HeartRate' },
    { accessType: 'read', recordType: 'OxygenSaturation' },
    { accessType: 'read', recordType: 'Steps' },
    { accessType: 'read', recordType: 'SleepSession' },
    { accessType: 'read', recordType: 'BodyTemperature' },
    { accessType: 'read', recordType: 'StressLevel' },
  ]);
}

export async function syncHealthData(motherId) {
  const timeRangeFilter = {
    operator: 'between',
    startTime: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // last 10 min
    endTime: new Date().toISOString(),
  };

  // Read each metric
  const [heartRateRes, spo2Res, stepsRes, tempRes] = await Promise.allSettled([
    readRecords('HeartRate',         { timeRangeFilter }),
    readRecords('OxygenSaturation',  { timeRangeFilter }),
    readRecords('Steps',             { timeRangeFilter }),
    readRecords('BodyTemperature',   { timeRangeFilter }),
  ]);

  const latest = (res) => res.status === 'fulfilled' && res.value.records?.at(-1);

  const payload = {
    motherId,
    heartRate:       latest(heartRateRes)?.samples?.at(-1)?.beatsPerMinute,
    bloodOxygen:     latest(spo2Res)?.percentage,
    steps:           latest(stepsRes)?.count,
    bodyTemperature: latest(tempRes)?.temperature?.inCelsius,
    timestamp:       new Date().toISOString(),
  };

  // Remove undefined fields
  Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

  const response = await axios.post(BACKEND_URL, payload);
  console.log('[MamaCare Bridge] Sync successful:', response.data);
  return response.data;
}
