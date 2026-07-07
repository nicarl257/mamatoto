# 🤱 MamaToto Link — Pregnancy Health Monitoring System

Monitor pregnant mothers' vitals in real-time via the **Oraimo Nova 2** smartwatch.
Staff view a live web dashboard showing heart rate, SpO2, stress, temperature, and alerts.

---

## System Architecture

```
[Oraimo Nova 2 Watch]
        │ Bluetooth
        ▼
[Oraimo Health App on Android]
        │ Auto-sync
        ▼
[Google Health Connect]
        │ Read via react-native-health-connect
        ▼
[MamaToto Link Mobile Bridge App]  ──── POST every 5 min ────►  [Node.js + MongoDB Backend]
                                                                       │ Socket.io
                                                                       ▼
                                                          [React Staff Dashboard]
```

---

## Project Structure

```
mamacare/
├── backend/                  # Node.js + Express + MongoDB
│   ├── models/
│   │   ├── Mother.js         # Pregnant mother profile
│   │   ├── HealthReading.js  # Vitals data + alerts
│   │   └── User.js           # Medical staff accounts
│   ├── routes/               # API endpoints
│   ├── controllers/          # Business logic + alert detection
│   ├── middleware/           # JWT auth
│   ├── config/db.js          # MongoDB connection
│   └── server.js             # Express + Socket.io entry point
│
├── frontend/                 # React staff dashboard
│   └── src/
│       ├── components/
│       │   ├── dashboard/    # Mother cards, overview
│       │   ├── charts/       # Vitals charts (Recharts)
│       │   └── alerts/       # Alert notifications
│       ├── pages/            # Login, Dashboard, Mother Detail
│       ├── services/
│       │   ├── api.js        # Axios API calls
│       │   └── socket.js     # Real-time Socket.io client
│       └── hooks/            # useHealth, useSocket hooks
│
└── mobile-bridge/            # React Native Android app
    ├── HealthBridge.js       # Reads Google Health Connect
    └── README.md             # Setup instructions
```

---

## Quick Start

### 1. Backend
```bash
cd backend
cp .env.example .env        # Edit MONGO_URI and JWT_SECRET
npm install
npm run dev                 # Starts on http://localhost:5000
```

### 2. Frontend
```bash
cd frontend
npm install
npm start                   # Starts on http://localhost:3000
```

### 3. Mobile Bridge
Follow `mobile-bridge/README.md` to set up the React Native app on Android.

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register staff account |
| POST | `/api/auth/login` | Login, returns JWT |
| GET | `/api/mothers` | List all active mothers |
| POST | `/api/mothers` | Register a new mother |
| POST | `/api/health` | Ingest reading from mobile bridge |
| GET | `/api/health/:motherId` | Get readings history |
| GET | `/api/health/:motherId/latest` | Get most recent reading |

---

## Alert Thresholds (Pregnancy-Safe)

| Metric | Alert Condition | Severity |
|--------|----------------|----------|
| Heart Rate | > 100 bpm | 🔴 High |
| Heart Rate | < 50 bpm | 🟡 Medium |
| Blood Oxygen (SpO2) | < 95% | 🔴 High |
| Stress Level | > 70/100 | 🟡 Medium |
| Body Temperature | > 37.8°C | 🔴 High (Fever) |
| Body Temperature | < 36.1°C | 🟡 Medium |

---

## Next Steps
- [ ] Build React dashboard UI components
- [ ] Add mother registration form
- [ ] Set up Android Studio + React Native for mobile bridge
- [ ] Deploy backend to a cloud server (e.g. Railway, Render, or VPS)
- [ ] Add push notifications for high-severity alerts
