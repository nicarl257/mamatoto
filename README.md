# MamaToto Link: Maternal Health Monitoring Platform

A multi-portal clinical platform for monitoring pregnant mothers, built for community health facilities in Kenya. It pairs a wrist-worn vitals band to a mother's phone over Bluetooth Low Energy, and surfaces live vitals, alerts, pre-eclampsia risk, and SOS emergencies to staff, nurses, doctors, and lab scientists, each through their own dedicated portal.

## Feature Overview

### Staff Dashboard (admin / super_admin) - `frontend`

- **Mothers registry**: register, search, and edit mother profiles (demographics, pregnancy week, due date, next of kin).
- **Mother detail view**: live vitals (heart rate, blood oxygen, blood pressure, steps), a switchable vitals trend chart (Blood Pressure / Heart Rate / Blood Oxygen, blood pressure shown by default with systolic/diastolic plotted together) with a color-coded BP status badge (green/orange/red, matching the color code printed on the wearable band itself), demographics, active alerts, laboratory visits, ANC visit tracking (recommended vs. completed visits against a preeclampsia-risk-based target, with a progress-dot timeline), prescriptions, last known location, and a template-generated clinical summary.
- **Pre-eclampsia risk screening** (`/dashboard/preeclampsia-risk`): first-trimester risk calculator, see [Pre-eclampsia](#pre-eclampsia-two-separate-features) below.
- **Staff management**: four rosters under one "Staff" section:
  - **Nurses**: self-signup with National ID + phone, held as `pending` until an admin/super_admin approves or rejects them from a detail page (with a confirmation warning before either action).
  - **Community Health Workers, Clinicians, Lab Scientists**: admin-managed rosters.
- **Staff self-signup + Approve Staff** (`/dashboard/approve-staff`, admin/super_admin only, listed under Referrals): anyone except admins can create an account from the sign-in page's **Create account** link, choosing their **role** (nurse, doctor, lab scientist, radiologist) and their **hospital** (the Level 5 and Level 6 referral hospitals in `frontend/src/data/kenyaHospitals.js`). Doctors, lab scientists and radiologists also give the details their roster record requires (specialty / qualification / department). Nothing takes effect until an admin approves: nurses become an approved `User`; the other roles are held in a `StaffRequest` and only become a Clinician / Lab Scientist / Radiologist record (so they can sign in on the **HW** tab with National ID + phone) when approved. Only nurses set a password, since they are the only role that can sign in with email + password. The queue has Pending / Approved / Rejected tabs.
- **Live emergency notifications**: a notification bell fed by Socket.io, with distinct sections for SOS emergencies, urgent vitals alerts, orange-tier elevated-BP alerts, device-offline alerts, and missed-visit alerts (see [Alert Thresholds](#alert-thresholds) below for what raises each one). Clicking **Watch Mother** on any of them jumps straight to that mother's detail page while the alert is acknowledged.
- **Facility switcher**: super admins can change the facility name/county shown in the header from a searchable list of Kenyan hospitals (or enter one manually).
- **Collapsible sidebar**: toggles between full and icon-only, remembered across reloads.
- **SMS alerts**: high-severity vital alerts, orange-tier elevated-BP alerts, device-offline escalations, and upcoming-visit reminders are texted to the mother's assigned CHW (and next of kin, for the higher-severity tiers) via Africa's Talking.

### Nurse Portal - `/nurse`

Login is the shared **"HW" tab** (National ID + phone, no password), the same entry point doctors and lab scientists use. A nurse self-signs-up, stays `pending` until an admin/super_admin approves them, and then signs in to their own shell: a dashboard of mothers (with a **Missed Visits** card flagging mothers overdue on their recommended follow-up, same 5-day rule as the staff bell), a per-mother clinical view (`/nurse/mothers/:id`), and the pre-eclampsia risk calculator.

Under the hood nurses are `User` accounts rather than a separate roster, so they reuse the standard staff auth instead of a parallel portal backend - but they land in `/nurse`, never the admin Staff Dashboard, and their session is held under its own `mamatoto_nurse_token`.

### Doctor (Clinician) Portal - `/doctor`

Separate login: National ID + phone number (no password), shared "HW" tab on the login screen. Dashboard of assigned mothers (with the same **Missed Visits** card as the Nurse Portal, scoped to only this clinician's own patients), a per-mother clinical view, and the pre-eclampsia risk calculator (`/doctor/preeclampsia-risk`).

### Lab Scientist Portal - `/lab`

Same ID + phone login flow as the doctor portal. Dashboard for fulfilling ordered lab tests and recording results against a mother's visit.

### Mother-Facing Experience

- **Web portal** (`/mother/register`, `/mother/portal`): self-registration and a lightweight dashboard.
- **React Native mobile app** (Android; iOS scaffolded but not built/shipped): the primary mother-facing experience.
  - **Home dashboard**: personalized greeting, pregnancy progress (clinical fetal weight/length by week, not fruit comparisons), Latest Vitals cards, and a **vitals trend graph** (heart rate / SpO2 / blood pressure, switchable; BP plots systolic and diastolic as a pair). Refreshes on focus and polls while open, so readings synced on the Device tab appear without a manual pull-to-refresh.
  - **Device sync** (`Device` tab): connects to the vitals band over BLE and pushes **heart rate, blood pressure, SpO2, and battery** to the backend. See [Vitals Band](#vitals-band-ble) below.
  - **History** (`Quick Actions -> History`): every synced reading, grouped by day, with labelled vitals rows, a source badge distinguishing band readings from phone-sensor ones, and any alerts raised by that reading.
  - Background step and location tracking (phone sensors, independent of the vitals band).
  - Alerts, medication reminders, and profile screens.
  - **SOS button**: one tap broadcasts an emergency straight to every connected staff member.

### Pre-eclampsia (two separate features)

These answer different clinical questions and are deliberately kept as separate modules - don't conflate them:

| | **Diagnosis** (`backend/services/preeclampsia.js`) | **Risk screening** (`backend/services/preeclampsiaRisk.js`) |
| --- | --- | --- |
| Question | "Does this mother have pre-eclampsia *right now*?" | "How likely is she to *develop* it later this pregnancy?" |
| Inputs | Observed BP, labs, symptoms from visits | Maternal characteristics captured at booking |
| Basis | Severity features (severe hypertension, proteinuria, thrombocytopenia, HELLP markers, IUGR...) | Fetal Medicine Foundation competing-risks model (Wright et al., *AJOG* 2015;213:62.e1-10), maternal-factors regression |
| Surfaced in | Mother detail view, alerts, SMS | `preeclampsia-risk` page in the staff, nurse, and doctor portals |

Risk screening is first-trimester **prediction** only; the published biomarker terms (PAPP-A, PlGF, uterine artery PI) are deliberately omitted since those assays aren't available at these facilities, so it runs on maternal factors alone.

### Vitals Band (BLE)

The mother's vitals come from a generic BLE fitness band (the "FitPro" protocol family - a large range of inexpensive OEM bands sold under many brand names; this deployment's unit reports as `716`/HW `LT716`). It replaced an earlier custom Arduino + MAX30102 prototype.

- **Transport**: plain BLE GATT over the Nordic UART Service - no authentication, no encryption, no pairing key.
- **Captured**: heart rate, blood pressure (systolic/diastolic), SpO2, and battery. HR/BP/SpO2 all arrive together in a single notification per measurement.
- **Cadence**: measurements are paced off the *previous result*, not a fixed timer - the band needs ~15s to complete a cycle, and re-triggering sooner restarts the sensor before it reports. Effective cadence is ~18s per reading.
- **Protocol logic** lives in `mobile/src/services/fitProProtocol.js` and is unit-tested (`fitProProtocol.test.js`) against real captured device packets, separately from the React Native/BLE glue in `fitProBle.js`.

> **Blood pressure caveat**: optical wrist sensors are not clinically accurate for BP, so severe (red-band) readings are deliberately **not** wired into the urgent automatic alert/SMS system. Orange-band (moderate) readings *are* now alerted, on a lighter CHW-only path - see [Alert Thresholds](#alert-thresholds).

### Real-Time Layer (Socket.io)

- `watch_mother` / `new_reading`: the socket plumbing exists (a client can join a `mother_<id>` room and receive that mother's readings as they're ingested), but no frontend component currently calls `watchMother()` or subscribes to `new_reading` - see [Known Limitations](#known-limitations) for how the mother-detail page actually stays fresh instead.
- `alert`: broadcast (unscoped) when an ingested reading crosses any threshold, high or medium severity. No frontend component currently subscribes to this raw channel either - the bell instead renders the persisted, higher-signal alert types below.
- `emergency` / acknowledge via dashboard: broadcast the moment a mother triggers the SOS button.
- `vitals_alert` / `vitals_alert_updated`: a high-severity reading (or orange-band BP - see [Alert Thresholds](#alert-thresholds)) raises or refreshes a persisted `VitalsAlert`, so it's visible on the bell even if no one had a socket open when it fired.
- `device_alert` / `device_alert_resolved` / `device_alert_escalated`: raised by the scheduled sweep in `services/deviceMonitor.js` when a band goes silent for 30+ minutes, resolved when it reports again, escalated once silence crosses 12h and the one-time CHW/next-of-kin SMS goes out.
- `missed_visit_alert` / `missed_visit_alert_resolved`: raised by the scheduled sweep in `services/missedVisitMonitor.js` when a mother's latest visit's recommended next-visit date goes more than 5 days overdue with no newer visit logged, resolved once one is.

## Mother's Journey

A walkthrough of what actually happens end-to-end, tying the pieces above together. Written to match the code exactly - nothing here is aspirational or AI-driven; every step names the real mechanism behind it.

1. **Registration.** A clinician registers her at a facility visit (Staff Dashboard, Nurse Portal, or Doctor Portal), or she self-registers through the mother web portal (`/mother/register`) or the mobile app. Demographics, pregnancy week, due date, next of kin, and pre-eclampsia risk-factor history are captured on her `Mother` record.
2. **First-trimester risk screening (11-13 weeks).** A clinician - not the mother - runs the pre-eclampsia risk calculator on her behalf, using her maternal history and risk factors. This is a maternal-factors regression model (the Fetal Medicine Foundation competing-risks model), not AI, and it deliberately excludes biomarkers unavailable at these facilities. The result (a risk percentage and category) can be saved to her record. This questionnaire lives on the staff/nurse/doctor portals only - it is not a mobile app feature.
3. **Getting the wearable.** She's issued a low-cost BLE vitals band (a generic "FitPro"-protocol device, not custom hardware) and pairs it in the mobile app's Device tab.
4. **Daily monitoring.** Opening the Device tab syncs heart rate, blood pressure, SpO2, and battery from the band (~18s per reading while open). Readings land on her mobile home dashboard (trend graph), her History tab, and the staff-side vitals cards and trend chart.
5. **Green tier (normal readings).** Nothing beyond being recorded and visible on both sides.
6. **Orange tier (elevated BP, 140/90-159/109 mmHg).** A moderate alert appears on the staff/nurse/doctor dashboard bell under "Elevated Blood Pressure" ("repeat measurement, review within 24h"), and her assigned CHW - only the CHW, not next of kin - gets an SMS to check in.
7. **Red tier / high-severity (HR, SpO2, or temperature past threshold; or a clinician-confirmed severe BP from an ANC visit).** An urgent, bell-visible alert is raised, and both her assigned CHW (full clinical detail + her last known location) and next of kin (a lighter "care team notified" message) are texted. A severe BP reading *from the band alone* does **not** trigger this tier - only a clinician-recorded one does, since the band's optical sensor isn't trusted for an urgent escalation on its own.
8. **Device goes quiet.** If the band stops reporting for 30+ minutes, a device-offline alert appears on the bell. Past 12 hours of continued silence it escalates with a one-time SMS to her CHW and next of kin, asking someone to check that she's okay and the band is charged/worn.
9. **Antenatal visits.** At each ANC visit, a clinician logs vitals, symptoms, labs, ultrasound findings, and prescriptions, and sets her recommended next-visit date.
10. **Missing a visit.** If that date passes by more than 5 days with no new visit logged, she's flagged on the staff bell and on the Nurse/Doctor dashboards' "Missed Visits" card, so someone follows up.
11. **Emergency (SOS).** At any point she can press the SOS button in the mobile app. This broadcasts instantly (no cooldown, no polling delay) to every connected staff member's bell; staff acknowledge and click **Watch Mother** to jump straight to her live vitals, contacts, and location.
12. **Lab and radiology.** Ordered tests and ultrasounds move through the Lab and Radiology portals and appear on her record once resulted.
13. **Staying reachable.** A daily reminder SMS goes out ahead of her next visit, and her live GPS location (from mobile background tracking) is visible to staff with a one-tap driving-directions link, for the moments someone needs to physically reach her.

What this journey deliberately does **not** include, because it isn't built: distance-to-facility or transport access influencing her risk score or alert urgency, an automated referral workflow, or a mobile-app-side risk questionnaire. See [Not Yet Built](#not-yet-built).

## System Architecture

```text
[FitPro BLE vitals band]
 (heart rate, blood pressure, SpO2, battery)
        |  Bluetooth Low Energy (Nordic UART Service)
        v
[React Native Mobile App]  -- SOS button, step/location tracking
        |  HTTPS (readings, SOS, location)
        v
[Node.js + Express + MongoDB Atlas Backend]
        |  Socket.io (live vitals, alerts, SOS)          |  Africa's Talking (SMS)
        v                                                v
[ Staff   Nurse   Doctor   Lab   Mother portals ]    Mother / next of kin
     (React, one codebase, role-based routes)
```

## Tech Stack

| Layer | Stack |
| --- | --- |
| Backend | Node.js, Express, MongoDB (Mongoose), Socket.io, JWT auth, node-cron, Africa's Talking SDK |
| Frontend | React (Vite), React Router, Recharts, Axios, Socket.io-client |
| Mobile | React Native, React Navigation, react-native-ble-plx, react-native-svg (vitals charts), react-native-sensors, react-native-background-actions, lucide-react-native |

## Project Structure

```text
mamacare/
|-- backend/                          # Node.js + Express + MongoDB
|   |-- models/
|   |   |-- Mother.js                 # Mother profile (demographics, clinical, assignments)
|   |   |-- HealthReading.js          # Vitals readings + computed alert flags
|   |   |-- User.js                   # Staff accounts (admin/super_admin/nurse), approval status
|   |   |-- Clinician.js              # Doctor roster (ID+phone login)
|   |   |-- LabScientist.js           # Lab scientist roster (ID+phone login)
|   |   |-- StaffRequest.js           # Pending doctor/lab/radiologist self-signups (become roster records on approval)
|   |   |-- CommunityHealthWorker.js  # CHW roster
|   |   |-- Visit.js                  # ANC/Emergency/Postnatal visits (vitals, preventive care)
|   |   |-- LabVisit.js               # Lab test results per visit
|   |   |-- Prescription.js           # Medicines prescribed per visit
|   |   |-- Emergency.js              # Mother-triggered SOS records
|   |   `-- LocationPing.js           # Mobile app location pings
|   |-- routes/ + controllers/        # One pair per resource/portal (see API Reference)
|   |-- middleware/                   # auth.js, motherAuth.js, clinicianAuth.js, labScientistAuth.js
|   |-- services/
|   |   |-- sms.js                    # Africa's Talking SMS alerts
|   |   |-- preeclampsia.js           # Pre-eclampsia DIAGNOSIS (severity features, alerts)
|   |   |-- preeclampsiaRisk.js       # Pre-eclampsia RISK PREDICTION (FMF competing-risks model)
|   |   `-- visitReminders.js         # Daily cron: texts mothers about upcoming visits
|   |-- config/db.js                  # MongoDB connection
|   `-- server.js                     # Express + Socket.io entry point
|
|-- frontend/                         # React + Vite, staff/doctor/lab/mother web app
|   `-- src/
|       |-- components/
|       |   |-- AppShell.js           # Staff shell: sidebar, header, notification bell
|       |   |-- DashboardHome.js      # Overview stats
|       |   |-- StaffDashboard.js     # Mothers registry table
|       |   |-- MotherDetails.js      # Mother profile + vitals + visits + labs + prescriptions
|       |   |-- StaffLayout.js        # Nurses / CHWs / Clinicians / Lab Scientists tabs
|       |   |-- Nurses.js / NurseDetails.js       # Nurse roster + approve/reject flow
|       |   |-- StaffApprovals.js                 # Approve Staff queue (all self-signups; admin/super_admin)
|       |   |-- Clinicians.js / ClinicianDetails.js
|       |   |-- CommunityWorkers.js
|       |   |-- PreeclampsiaRiskCalculator.js     # Shared FMF risk-screening form/result
|       |   `-- LabScientists.js / Laboratory.js
|       |-- pages/
|       |   |-- StaffLogin.js / StaffSignup.js    # Staff + "HW" (ID+phone) login tabs
|       |   |-- MotherRegister.js / MotherShell.js / MotherDashboard.js
|       |   |-- NurseShell.js / NurseDashboard.js / NurseMotherView.js
|       |   |-- DoctorShell.js / DoctorDashboard.js / DoctorMotherView.js
|       |   |-- StaffPreeclampsiaRisk.js / DoctorPreeclampsiaRisk.js
|       |   `-- LabShell.js / LabDashboard.js
|       `-- services/
|           |-- api.js (+ api_mother.js, api_clinician.js, api_labscientist.js, api_healthworker.js)
|           |-- socket.js             # Singleton Socket.io client
|           `-- cache.js              # Short-TTL client-side cache for list endpoints
|
`-- mobile/                           # React Native, mother-facing app
    `-- src/
        |-- screens/                 # Dashboard, Explore, FitProSync (BLE band), History,
        |                            # Alerts, Medication, Profile, Login
        |-- services/
        |   |-- fitProProtocol.js    # Pure BLE packet framing/parsing (unit-tested)
        |   |-- fitProBle.js         # React Native/BLE glue: scan, connect, pace, post
        |   |-- stepTracking.js / locationTracking.js
        |   `-- api.js / storage.js
        |-- components/              # CustomTabBar, VitalsChart (SVG trend graph), etc.
        |-- data/                    # babyDevelopment.js (clinical fetal weight/length by week)
        `-- theme.js
```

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

In dev, `vite.config.js` proxies `/api` and `/socket.io` straight to the deployed backend, so no local backend is required unless you're changing backend code too.

### Mobile

```bash
cd mobile
npm install
npx react-native run-android   # or run-ios
```

`src/config.js` points at the deployed backend by default; point it at your machine's LAN IP for local backend testing.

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

## API Reference

Grouped by portal. All non-public routes require `Authorization: Bearer <token>`; each portal issues its own token type.

### Staff auth & core

Covers `/api/auth`, `/api/mothers`, `/api/health`, `/api/visits`, `/api/labs`, `/api/prescriptions`, `/api/emergencies`.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Self-signup for nurse / doctor / lab scientist / radiologist (never admin); needs a Level 5/6 `facility`, starts `pending` |
| GET | `/api/staff-approvals` | Every self-signup with its status (admin/super_admin) |
| PUT | `/api/staff-approvals/:kind/:id/approve`, `/reject` | Decide a pending signup; `kind` is `user` (nurse) or `request` (everyone else). Approving a `request` creates the roster record |
| POST | `/api/auth/login` | Staff login |
| GET | `/api/auth/me` | Current user |
| PUT | `/api/auth/facility` | Update facility (super admin) |
| GET/POST/PUT | `/api/mothers` | List / register / update mothers |
| POST | `/api/mothers/:id/notify` | Manual SMS to a mother |
| POST | `/api/health` | Ingest a vitals reading (from mobile app): `heartRate`, `bloodPressureSystolic`, `bloodPressureDiastolic`, `bloodOxygen`, `steps`, `source` |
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
| GET | `/api/clinician-portal/missed-visits` | Missed-visit alerts scoped to this clinician's own assigned mothers |
| POST | `/api/mother-auth/*` | Mother login/register |
| GET/POST | `/api/mother-portal/*` | Mother's own readings/labs/visits/prescriptions, `POST /emergency` (SOS), `POST /location` |
| POST | `/api/preeclampsia-risk` | First-trimester pre-eclampsia risk (FMF model) |
| GET | `/api/login-events` | Recent staff login events (super admin notifications) |
| GET | `/api/ping` | Health check + current Mother schema fields |

### Alerts (staff + nurse - shared `protect` auth)

Each of these follows the same shape: `GET /` lists open (unresolved/unacknowledged) alerts newest-first, `PUT /:id/acknowledge` dismisses one. The doctor-scoped equivalent is `GET /api/clinician-portal/missed-visits` above, not this group.

| Endpoint | Raised by | Cleared by |
| --- | --- | --- |
| `/api/vitals-alerts` | A reading crossing a high-severity threshold, or landing in the orange BP band | Staff acknowledging it |
| `/api/device-alerts` | A band going silent for 30+ minutes (`services/deviceMonitor.js`, every 5 min) | The band reporting again, or staff acknowledging it |
| `/api/missed-visit-alerts` | A recommended next-visit date passing 5+ days overdue (`services/missedVisitMonitor.js`, every 6h) | A new visit being logged, or staff acknowledging it |

## Alert Thresholds

| Metric | Condition | Severity | Auto-SMS |
| --- | --- | --- | --- |
| Heart Rate | > 100 bpm | High | CHW + next of kin |
| Heart Rate | < 50 bpm | Medium | - |
| Blood Oxygen (SpO2) | < 95% | High | CHW + next of kin |
| Stress Level | > 70 / 100 | Medium | - |
| Body Temperature | > 37.8 C | High (fever) | CHW + next of kin |
| Body Temperature | < 36.1 C | Medium | - |
| Blood Pressure (band) | 140/90 - 159/109 mmHg (orange) | Medium | CHW only |
| Blood Pressure (band) | >= 160/110 mmHg (red) | *(not auto-alerted - see below)* | - |

Blood pressure from the band is captured, stored, and displayed at all three tiers, matching the color code printed on the wearable itself (green/orange/red). **Orange-band** readings raise a bell-visible alert and text the assigned CHW only (no next of kin) - a deliberately lighter path than the high-severity one, on its own 30-minute cooldown (`Mother.lastBPAlertNotifiedAt`) so it never blocks, or gets blocked by, the urgent cooldown below. **Red-band (severe) readings from the wearable are still intentionally excluded from automatic SMS** - optical wrist sensors are not reliable enough for BP, and a false *urgent* alarm sent to a CHW/next-of-kin off a single low-confidence reading is worse than none. Pre-eclampsia diagnosis (`services/preeclampsia.js`) does act on severe blood pressure, but only on **clinician-recorded** readings from `Visit` records, not band readings.

> Note the two models name BP differently: `HealthReading` uses `bloodPressureSystolic`/`bloodPressureDiastolic` (band readings), while `Visit` uses `systolicBP`/`diastolicBP` (clinician-recorded). Neither has a single combined `bloodPressure` field - reading one silently renders blank.

High-severity alerts trigger an automatic SMS to the mother's assigned CHW and next of kin, with a 30-minute cooldown per mother to prevent spam (`Mother.lastAlertNotifiedAt`). A daily 08:00 cron job also texts mothers whose next visit date is coming up, and every 6 hours a separate sweep (`services/missedVisitMonitor.js`) flags mothers whose recommended next-visit date has passed by more than 5 days with no newer visit logged - see [Real-Time Layer](#real-time-layer-socketio) for how each of these reaches the dashboard.

## Deployment

| Service | Host | Notes |
| --- | --- | --- |
| Backend + Socket.io | Railway (`eu-west`, Amsterdam) | `npm start` -> `node server.js` |
| Database | MongoDB Atlas (`af-south-1`, Cape Town) | |
| Frontend | Vercel | SPA rewrites configured in `frontend/vercel.json` |
| Mobile | Distributed as a signed release APK | `assembleRelease`, not a debug/Metro build |

Backend and database are in different regions (Amsterdam and Cape Town). Cross-region latency is a known tradeoff, mitigated on the frontend with short-TTL client-side caching (`frontend/src/services/cache.js`) to avoid redundant round-trips.

## Known Limitations

- **The vitals band's Bluetooth address is hardcoded** (`KNOWN_DEVICE_ID` in `mobile/src/services/fitProBle.js`). This is a deliberate interim choice for single-device testing: the app connects to one specific physical band and will not work with any other unit. Productionising it needs a pair-once-and-remember flow, because a bonded BLE band stops advertising and can only be reached by address (a scan will never find it again). The address would belong on the `Mother` record, not in local storage - clearing app data would otherwise wipe it while the OS-level bond survives, leaving the band unreachable. Note `Mother.deviceId` is *not* available for this: it is a human-typed clinic asset tag (`MTL-NS-3`).
- **SpO2 offset differs from Gadgetbridge on purpose.** Gadgetbridge's `handleHR()` reads SpO2 from a byte that is actually part of the packet's timestamp, so it can only ever return 0 or 1. This project reads the correct offset. Don't "fix" it back to match upstream.
- **The web dashboard does not live-update on new readings.** The backend emits `new_reading` over Socket.io, but no web client subscribes to it. The mother detail page instead polls `GET /latest` every 10 seconds for the vitals cards; the trend chart itself only refreshes on navigation/reload. SOS emergencies and the alert types in [Real-Time Layer](#real-time-layer-socketio) *do* arrive live, since those go through their own dedicated socket events.
- **iOS is scaffolded but unbuilt.** Only Android release APKs are produced. BLE reconnection-by-address is also Android-specific: iOS exposes opaque per-app UUIDs rather than MAC addresses.

## Not Yet Built

- [ ] Billing / payment records
- [ ] Referral tracking
- [ ] BLE pairing guide for facility staff onboarding a new band to a mother
