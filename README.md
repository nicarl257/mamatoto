# MamaToto Link — Pregnancy Health Monitoring System

A web-based clinical dashboard for monitoring pregnant mothers, built for community health facilities in Kenya. Medical staff register mothers, track vital signs transmitted from an Arduino sensor device, and receive real-time alerts when readings fall outside safe thresholds.

---

## System Architecture

```text
[Arduino Device]
(Heart rate, SpO2, temperature, stress sensors)
        │ WiFi or BLE
        ▼
[Mobile / Companion App]
        │ HTTP POST every 5–10 s
        ▼
[Node.js + Express + MongoDB Backend]
        │ Socket.io
        ▼
[React Staff Dashboard]
```

The Arduino device reads biometric sensors and connects to a companion app on the mother's phone via WiFi or BLE (Bluetooth Low Energy). The app relays readings to the backend every 5–10 seconds. Staff see live vitals and alerts on the dashboard without needing to be physically present.

---

## Project Structure

```text
mamacare/
├── backend/                        # Node.js + Express + MongoDB
│   ├── models/
│   │   ├── Mother.js               # Full mother profile (demographics, clinical)
│   │   ├── HealthReading.js        # Vitals readings + alert events
│   │   └── User.js                 # Medical staff accounts (JWT auth)
│   ├── routes/
│   │   ├── auth.js
│   │   ├── mothers.js
│   │   ├── health.js
│   │   └── chw.js                  # Community Health Workers
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── motherController.js
│   │   └── healthController.js
│   ├── middleware/auth.js           # JWT protect middleware
│   ├── services/sms.js             # Africa's Talking SMS alerts
│   ├── config/db.js                # MongoDB connection
│   └── server.js                   # Express + Socket.io entry point
│
├── frontend/                       # React + Vite staff dashboard
│   └── src/
│       ├── components/
│       │   ├── AppShell.js         # Sidebar navigation layout
│       │   ├── DashboardHome.js    # Overview stats, due-soon list
│       │   ├── StaffDashboard.js   # Mothers registry table
│       │   ├── MotherDetails.js    # Individual mother profile + vitals + edit modal
│       │   └── MotherPortal.js     # Mother self-service view
│       ├── pages/                  # Login / signup pages
│       └── services/
│           ├── api.js              # Axios client (JWT injected)
│           └── socket.js           # Socket.io client
│
└── mobile/                         # Companion app (Arduino bridge)
    └── src/
        ├── config.js               # API base URL + sync interval
        └── [Arduino WiFi/BLE bridge — in development]
```

---

## Getting Started

### Backend

```bash
cd backend
cp .env.example .env      # fill in MONGO_URI and JWT_SECRET
npm install
npm run dev               # nodemon on port 5000
```

### Frontend

```bash
cd frontend
npm install
npm run dev               # Vite on http://localhost:3000
```

> Local frontend proxies all `/api` and `/socket.io` requests to the backend automatically — no manual URL changes needed.

### Mobile / Companion App

See `mobile/` — set `API_BASE_URL` in `src/config.js` to your backend URL. The app receives readings from the Arduino device over WiFi or BLE and forwards them to `/api/health` every 5–10 seconds.

---

## Environment Variables

**Backend** (`backend/.env`):

| Variable | Description |
|----------|-------------|
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Secret key for signing tokens |
| `CLIENT_URL` | Deployed frontend URL (for CORS) |
| `AT_API_KEY` | Africa's Talking API key (SMS alerts) |
| `AT_USERNAME` | Africa's Talking username |

**Frontend** (`frontend/.env`):

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | Backend URL (used by Socket.io in production) |

---

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | — | Register a staff account |
| POST | `/api/auth/login` | — | Login, returns JWT |
| GET | `/api/auth/me` | Staff | Get current user |
| GET | `/api/mothers` | Staff | List all active mothers |
| POST | `/api/mothers` | Staff | Register a new mother |
| GET | `/api/mothers/:id` | Staff | Get mother profile |
| PUT | `/api/mothers/:id` | Staff | Update mother profile |
| POST | `/api/mothers/:id/notify` | Staff | Send manual SMS alert |
| POST | `/api/health` | — | Ingest vitals reading (from companion app) |
| GET | `/api/health/:motherId` | Staff | Get reading history |
| GET | `/api/health/:motherId/latest` | Staff | Get latest reading |
| GET | `/api/chw` | Staff | List Community Health Workers |
| POST | `/api/chw` | Staff | Register a CHW |
| GET | `/api/ping` | — | Health check + schema version |

---

## Alert Thresholds

| Metric | Condition | Severity |
|--------|-----------|----------|
| Heart Rate | > 100 bpm | High |
| Heart Rate | < 50 bpm | Medium |
| Blood Oxygen (SpO2) | < 95% | High |
| Stress Level | > 70 / 100 | Medium |
| Body Temperature | > 37.8 °C | High (fever) |
| Body Temperature | < 36.1 °C | Medium |

High-severity alerts trigger an automatic SMS to the mother and next of kin, with a 30-minute cooldown per patient to prevent spam.

---

## Deployment

Backend is deployed on **Render** at `https://mamatoto.onrender.com`.

Render settings:

- Root Directory: `backend`
- Build Command: `npm install`
- Start Command: `node server.js`
- Environment variables: `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, `AT_API_KEY`, `AT_USERNAME`

---

## Planned Features

- [ ] Arduino firmware + WiFi/BLE pairing guide
- [ ] Laboratory results tab
- [ ] Billing / payment records
- [ ] Referral tracking
- [ ] CHW management screen
- [ ] Push notifications (in addition to SMS)
- [ ] Africa's Talking live SMS (requires production API key)
