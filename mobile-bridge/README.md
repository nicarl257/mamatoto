# MamaToto Link Mobile Bridge (React Native - Android)

This app runs in the background on a nurse/caregiver's Android phone.
It reads health data from Google Health Connect (synced by Oraimo Health app)
and pushes it to the MamaToto Link web backend every 5 minutes.

## Setup Requirements
- Android Studio (latest stable)
- React Native CLI: npm install -g react-native-cli
- Node.js 18+
- Android device/emulator running Android 14+ (for Health Connect)

## Installation Steps

1. Create the React Native project:
   npx react-native@latest init MamaCareBridge

2. Install Health Connect bridge:
   npm install react-native-health-connect

3. Install HTTP client:
   npm install axios

4. Android Permissions (add to AndroidManifest.xml):
   <uses-permission android:name="android.permission.health.READ_HEART_RATE"/>
   <uses-permission android:name="android.permission.health.READ_OXYGEN_SATURATION"/>
   <uses-permission android:name="android.permission.health.READ_STEPS"/>
   <uses-permission android:name="android.permission.health.READ_SLEEP"/>
   <uses-permission android:name="android.permission.health.READ_BODY_TEMPERATURE"/>
   <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>

## Key Files to Create

- src/HealthBridge.js  — reads Health Connect data
- src/ApiService.js    — POSTs data to your backend
- src/BackgroundSync.js — runs every 5 min using react-native-background-fetch

## Prerequisites on the Phone
1. Install Oraimo Health app
2. Pair Oraimo Nova 2 via Bluetooth
3. In Oraimo Health app → Settings → Connect to Health Connect → Enable
4. Install this bridge app and grant health permissions
5. Enter the mother's ID and backend server URL in the app settings
