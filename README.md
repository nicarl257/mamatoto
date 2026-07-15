# MamaToto Link — Maternal Health Monitoring Platform

A multi-portal clinical platform for monitoring pregnant mothers, built for community health facilities in Kenya. It connects a wearable vitals device (Oraimo Nova 2, over Bluetooth Low Energy) to a mother's phone, and surfaces live vitals, alerts, and SOS emergencies to staff, doctors, and lab scientists — each through their own dedicated portal.

---

## Feature Overview

### Staff Dashboard (admin / super_admin / nurse) — `frontend`

- **Mothers registry** — register, search, and edit mother profiles (demographics, pregnancy week, due date, next of kin).
- **Mother detail view** — live vitals (heart rate, blood oxygen, blood pressure, steps), heart rate history chart, demographics, active alerts, laboratory visits, ANC visit tracking (recommended vs. completed visits against a preeclampsia-risk-based target, with a progress-dot timeline), prescriptions, and a template-generated clinical summary.
- **Staff management** — four rosters under one "Staff" section:
  - **Nurses** — self-signup with National ID + phone, held as `pending` until an admin/super_admin approves or rejects them from a detail page (with a confirmation warning before either action).
  - **Community Health Workers**, **Clinicians**, **Lab Scientists** — admin-managed rosters.
- **Live emergency notifications** — a notification bell fed by Socket.io; when a mother presses the SOS button in the mobile app, staff see it appear instantly (no refresh needed) and can click **Watch Mother** to jump straight to her detail page while the alert is acknowledged.
- **Facility switcher** — super admins can change the facility name/county shown in the header from a searchable list of Kenyan hospitals (or enter one manually).
- **Collapsible sidebar** — toggles between full and icon-only, remembered across reloads.
- **SMS alerts** — high-severity vital alerts and upcoming-visit reminders are texted to the mother (and next of kin, for alerts) via Africa's Talking.

### Doctor (Clinician) Portal — `/doctor`

- Separate login: National ID + phone number (no password), shared "HW" tab on the login screen.
- Dashboard of assigned mothers and a per-mother clinical view.

### Lab Scientist Portal — `/lab`

- Same ID + phone login flow as the doctor portal.
- Dashboard for fulfilling ordered lab tests and recording results against a mother's visit.

### Mother-Facing Experience

- **Web portal** (`/mother/register`, `/mother/portal`) — self-registration and a lightweight dashboard.
- **React Native mobile app** (Android/iOS) — the primary mother-facing experience:
  - Home dashboard with a personalized greeting, pregnancy progress (clinical fetal weight/length by week, not fruit comparisons), and quick stats.
  - **Device sync** — pairs with the Oraimo Nova 2 wearable over BLE and pushes heart rate, SpO2, blood pressure, steps, sleep, and stress readings to the backend.
  - Background step and location tracking.
  - Alerts, medication reminders, and profile screens.
  - **SOS button** — one tap broadcasts an emergency straight to every connected staff member.

### Real-Time Layer (Socket.io)

- Staff clients join a `mother_<id>` room via `watch_mother` to receive that mother's live readings.
- `alert` — broadcast when an ingested reading crosses a threshold.
- `emergency` — broadcast the moment a mother triggers the SOS button; acknowledged via the staff dashboard.

---

## System Architecture

```text
[Oraimo Nova 2 wearable]
 (heart rate, SpO2, BP, steps, sleep, stress)
        │ Bluetooth Low Energy
        ▼
[React Native Mobile App]  ── SOS button, step/location tracking
        │ HTTPS (readings, SOS, location)
        ▼
[Node.js + Express + MongoDB Atlas Backend]
        │ Socket.io (live vitals, alerts, SOS)          │ Africa's Talking (SMS)
        ▼                                               ▼
┌───────────────────────────────────────────────┐   Mother / next of kin
│  Staff Dashboard   Doctor Portal   Lab Portal  │
│      (React, one codebase, role-based routes)  │
└───────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Stack |
| --- | --- |
| Backend | Node.js, Express, MongoDB (Mongoose), Socket.io, JWT auth, node-cron, Africa's Talking SDK |
| Frontend | React (Vite), React Router, Recharts, Axios, Socket.io-client |
| Mobile | React Native, React Navigation, react-native-ble-plx, react-native-sensors, react-native-background-actions, lucide-react-native |

---

## Project Structure

```text
mamacare/
├── backend/                          # Node.js + Express + MongoDB
│   ├── models/
│   │   ├── Mother.js                 # Mother profile (demographics, clinical, assignments)
│   │   ├── HealthReading.js          # Vitals readings + computed alert flags
│   │   ├── User.js                   # Staff accounts (admin/super_admin/nurse), approval status
│   │   ├── Clinician.js              # Doctor roster (ID+phone login)
│   │   ├── LabScientist.js           # Lab scientist roster (ID+phone login)
│   │   ├── CommunityHealthWorker.js  # CHW roster
│   │   ├── Visit.js                  # ANC/Emergency/Postnatal visits (vitals, preventive care)
│   │   ├── LabVisit.js               # Lab test results per visit
│   │   ├── Prescription.js           # Medicines prescribed per visit
│   │   ├── Emergency.js              # Mother-triggered SOS records
│   │   └── LocationPing.js           # Mobile app location pings
│   ├── routes/ + controllers/        # One pair per resource/portal (see API Reference)
│   ├── middleware/                   # auth.js, motherAuth.js, clinicianAuth.js, labScientistAuth.js
│   ├── services/
│   │   ├── sms.js                    # Africa's Talking SMS alerts
│   │   └── visitReminders.js         # Daily cron: texts mothers about upcoming visits
│   ├── config/db.js                  # MongoDB connection
│   └── server.js                     # Express + Socket.io entry point
│
├── frontend/                         # React + Vite — staff/doctor/lab/mother web app
│   └── src/
│       ├── components/
│       │   ├── AppShell.js           # Staff shell: sidebar, header, notification bell
│       │   ├── DashboardHome.js      # Overview stats
│       │   ├── StaffDashboard.js     # Mothers registry table
│       │   ├── MotherDetails.js      # Mother profile + vitals + visits + labs + prescriptions
│       │   ├── StaffLayout.js        # Nurses / CHWs / Clinicians / Lab Scientists tabs
│       │   ├── Nurses.js / NurseDetails.js       # Nurse roster + approve/reject flow
│       │   ├── Clinicians.js / ClinicianDetails.js
│       │   ├── CommunityWorkers.js
│       │   └── LabScientists.js / Laboratory.js
│       ├── pages/
│       │   ├── StaffLogin.js / StaffSignup.js    # Staff + "HW" (ID+phone) login tabs
│       │   ├── MotherRegister.js / MotherShell.js / MotherDashboard.js
│       │   ├── DoctorShell.js / DoctorDashboard.js / DoctorMotherView.js
│       │   └── LabShell.js / LabDashboard.js
│       └── services/
│           ├── api.js (+ api_mother.js, api_clinician.js, api_labscientist.js, api_healthworker.js)
│           ├── socket.js             # Singleton Socket.io client
│           ├── cache.js              # Short-TTL client-side cache for list endpoints
│           └── bluetooth.js          # Web Bluetooth (browser-side device probing)
│
└── mobile/                           # React Native — mother-facing app
    └── src/
        ├── screens/                 # Dashboard, Explore, ArduinoSync (BLE device), Alerts,
        │                            # Medication, Profile, Login
        ├── services/
        │   ├── arduinoBle.js        # BLE pairing + reading parser (Oraimo Nova 2)
        │   ├── stepTracking.js / locationTracking.js
        │   └── api.js / storage.js
        ├── components/              # CustomTabBar, etc.
        ├── data/                    # babyDevelopment.js (clinical fetal weight/length by week)
        └── theme.js
```

---

## Getting Started

### Backend

```bash
cd backend
npm install
# create a .env file (see Environment Variables below)
npm run dev               # nodemon on port 5000 (or $PORT)
```

### Frontend

```bash
cd frontend
npm install
npm run dev               # Vite dev server (http://localhost:3000, falls back to next free port)
```

> In dev, `vite.config.js` proxies `/api` and `/socket.io` straight to the deployed backend — no local backend required unless you're changing backend code too.

### Mobile

```bash
cd mobile
npm install
npx react-native run-android   # or run-ios
```

`src/config.js` points at the deployed backend by default; point it at your machine's LAN IP for local backend testing.

---

## Environment Variables

**Backend** (`backend/.env`):

| Variable | Description |
| --- | --- |
| `PORT` | Server port (defaults to 5000) |
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Secret key for signing all JWTs (staff, mother, clinician, lab scientist tokens) |
| `CLIENT_URL` | Deployed frontend URL (CORS allow-list) |
| `AT_API_KEY` | Africa's Talking API key (SMS alerts) |
| `AT_USERNAME` | Africa's Talking username |

**Frontend** (`frontend/.env`):

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Backend URL used in production builds (dev uses the Vite proxy instead) |

---

## API Reference

Grouped by portal. All non-public routes require `Authorization: Bearer <token>`; each portal issues its own token type.

### Staff auth & core

Covers `/api/auth`, `/api/mothers`, `/api/health`, `/api/visits`, `/api/labs`, `/api/prescriptions`, `/api/emergencies`.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Self-signup (nurses only — starts `pending`) |
| POST | `/api/auth/login` | Staff login |
| GET | `/api/auth/me` | Current user |
| PUT | `/api/auth/facility` | Update facility (super admin) |
| GET/POST/PUT | `/api/mothers` | List / register / update mothers |
| POST | `/api/mothers/:id/notify` | Manual SMS to a mother |
| POST | `/api/health` | Ingest a vitals reading (from mobile app) |
| GET | `/api/health/:motherId`, `/latest`, `/latest-batch` | Reading history / latest / batch latest |
| GET/POST | `/api/visits/:motherId`, `/api/visits` | ANC/Emergency/Postnatal visit records |
| GET/POST/PUT | `/api/labs` | Lab visit results |
| GET/POST | `/api/prescriptions` | Prescriptions per visit |
| GET | `/api/emergencies` | Unacknowledged SOS list |
| PUT | `/api/emergencies/:id/acknowledge` | Acknowledge an SOS |

### Staff rosters

Covers `/api/chw`, `/api/clinicians`, `/api/nurses`, `/api/lab-scientists`.

| Method | Endpoint | Description |
| --- | --- | --- |
| GET/POST/PUT/DELETE | `/api/chw` | Community Health Workers |
| GET/POST/PUT | `/api/clinicians` | Doctor roster |
| GET/POST/PUT | `/api/lab-scientists` | Lab scientist roster |
| GET | `/api/nurses`, `/api/nurses/:id` | Nurse roster + detail |
| PUT | `/api/nurses/:id/approve`, `/reject` | Approve/reject a pending nurse (admin/super_admin) |

### Other portals

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/health-worker-auth/login` | Doctor/Lab Scientist login (National ID + phone) |
| POST | `/api/clinician-auth/login`, `/api/lab-scientist-auth/login` | Portal-specific logins |
| GET | `/api/clinician-portal/*`, `/api/lab-scientist-portal/*` | Assigned-mothers dashboards |
| POST | `/api/mother-auth/*` | Mother login/register |
| GET/POST | `/api/mother-portal/*` | Mother's own readings/labs/visits/prescriptions, `POST /emergency` (SOS), `POST /location` |
| GET | `/api/ping` | Health check + current Mother schema fields |

---

## Alert Thresholds

| Metric | Condition | Severity |
| --- | --- | --- |
| Heart Rate | > 100 bpm | High |
| Heart Rate | < 50 bpm | Medium |
| Blood Oxygen (SpO2) | < 95% | High |
| Stress Level | > 70 / 100 | Medium |
| Body Temperature | > 37.8 °C | High (fever) |
| Body Temperature | < 36.1 °C | Medium |

High-severity alerts trigger an automatic SMS to the mother and next of kin, with a 30-minute cooldown per mother to prevent spam. A daily 08:00 cron job also texts mothers whose next visit date is coming up.

---

## Deployment

| Service | Host | Notes |
| --- | --- | --- |
| Backend + Socket.io | Railway (`eu-west`, Amsterdam) | `npm start` → `node server.js` |
| Database | MongoDB Atlas (`af-south-1`, Cape Town) | |
| Frontend | Vercel | SPA rewrites configured in `frontend/vercel.json` |
| Mobile | Distributed as a signed release APK | `assembleRelease`, not a debug/Metro build |

Backend and database are in different regions (Amsterdam ↔ Cape Town) — cross-region latency is a known tradeoff, mitigated on the frontend with short-TTL client-side caching (`frontend/src/services/cache.js`) to avoid redundant round-trips.

---

## Not Yet Built

- [ ] Nurse dashboard + nurse login via the "HW" (ID+phone) tab — nurses currently log in with email/password like other staff once approved
- [ ] Billing / payment records
- [ ] Referral tracking
- [ ] Arduino/BLE pairing guide for facility staff onboarding a new device to a mother
