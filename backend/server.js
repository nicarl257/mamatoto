require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const cron = require('node-cron');
const connectDB = require('./config/db');
const { sendDueVisitReminders } = require('./services/visitReminders');
const { sweepOfflineDevices } = require('./services/deviceMonitor');
const { sweepMissedVisits } = require('./services/missedVisitMonitor');

const app = express();
const server = http.createServer(app);

// Allow localhost in dev AND the deployed frontend in production
const envOrigins = [
  process.env.CLIENT_URL,
  process.env.CLIENT_URLS,
]
  .filter(Boolean)
  .flatMap((value) => value.split(','))
  .map((value) => value.trim())
  .filter(Boolean);

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'https://mamatoto-ecru.vercel.app',
  ...envOrigins,
];

const corsOrigin = (origin, cb) =>
  !origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)
    ? cb(null, true)
    : cb(new Error('CORS: ' + origin));

const io = new Server(server, {
  cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
});

// Store io on app for use in controllers
app.set('io', io);

connectDB();

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get('/', (req, res) => {
  res.json({
    status: 'MamaToto Link API running',
    health: '/api/ping',
  });
});

// Routes
app.use('/api/auth',    require('./routes/auth'));
app.use('/api/health',  require('./routes/health'));
app.use('/api/mothers', require('./routes/mothers'));
app.use('/api/chw',     require('./routes/chw'));
app.use('/api/labs',    require('./routes/labs'));
app.use('/api/visits',  require('./routes/visits'));
app.use('/api/clinicians', require('./routes/clinicians'));
app.use('/api/nurses', require('./routes/nurses'));
app.use('/api/staff-approvals', require('./routes/staffApprovals'));
app.use('/api/lab-scientists', require('./routes/labScientists'));
app.use('/api/prescriptions', require('./routes/prescriptions'));
app.use('/api/clinician-auth', require('./routes/clinicianAuth'));
app.use('/api/clinician-portal', require('./routes/clinicianPortal'));
app.use('/api/lab-scientist-auth', require('./routes/labScientistAuth'));
app.use('/api/lab-scientist-portal', require('./routes/labScientistPortal'));
app.use('/api/radiologists', require('./routes/radiologists'));
app.use('/api/radiology', require('./routes/radiology'));
app.use('/api/radiologist-auth', require('./routes/radiologistAuth'));
app.use('/api/radiologist-portal', require('./routes/radiologistPortal'));
app.use('/api/health-worker-auth', require('./routes/healthWorkerAuth'));
app.use('/api/mother-auth', require('./routes/motherAuth'));
app.use('/api/mother-portal', require('./routes/motherPortal'));
app.use('/api/preeclampsia-risk', require('./routes/preeclampsiaRisk'));
app.use('/api/emergencies', require('./routes/emergencies'));
app.use('/api/device-alerts', require('./routes/deviceAlerts'));
app.use('/api/missed-visit-alerts', require('./routes/missedVisitAlerts'));
app.use('/api/vitals-alerts', require('./routes/vitalsAlerts'));
app.use('/api/login-events', require('./routes/loginEvents'));
app.use('/api/ai',           require('./routes/aiAssist'));

// Socket.io: staff clients join a room per mother they're watching, and
// super_admins join a shared room for login-event notifications
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.on('watch_mother', (motherId) => socket.join(`mother_${motherId}`));
  socket.on('join_super_admin_room', () => socket.join('super_admins'));
  socket.on('disconnect', () => console.log('Client disconnected:', socket.id));
});

// Health check - schemaFields lets us verify the deployed Mother model version
app.get('/api/ping', (req, res) => {
  const Mother = require('./models/Mother');
  const schemaFields = Object.keys(Mother.schema.paths).filter((p) => !p.startsWith('_'));
  res.json({ status: 'MamaToto Link API running ✓', schemaFields });
});

// Daily at 08:00 server time - texts mothers whose doctor-set next visit
// date is coming up within visitReminders.REMINDER_WINDOW_DAYS.
cron.schedule('0 8 * * *', () => {
  sendDueVisitReminders()
    .then((sent) => sent && console.log(`Visit reminders: sent ${sent}`))
    .catch((err) => console.error('Visit reminder job failed:', err.message));
});

// Every 5 minutes - opens a DEVICE_OFFLINE alert for any monitored mother
// whose band has been silent past deviceMonitor.DEVICE_OFFLINE_AFTER_MS, and
// closes it again when readings resume. Runs on a schedule rather than on
// ingest because it fires on the ABSENCE of data, which no request handler
// is ever invoked for.
cron.schedule('*/5 * * * *', () => {
  sweepOfflineDevices({ io })
    .then(({ raised, resolved, smsSent }) => {
      if (raised || resolved || smsSent) console.log(`Device sweep: ${raised} raised, ${resolved} resolved, ${smsSent} SMS sent`);
    })
    .catch((err) => console.error('Device offline sweep failed:', err.message));
});

// Every 6 hours - opens a MISSED_VISIT alert for any mother whose latest
// visit's nextVisitDate is more than missedVisitMonitor.MISSED_VISIT_AFTER_MS
// (5 days) overdue with no newer visit logged, and closes it again once one
// is. Day-scale threshold, so this doesn't need the 5-minute cadence the
// device sweep runs on.
cron.schedule('0 */6 * * *', () => {
  sweepMissedVisits({ io })
    .then(({ raised, resolved }) => {
      if (raised || resolved) console.log(`Missed-visit sweep: ${raised} raised, ${resolved} resolved`);
    })
    .catch((err) => console.error('Missed-visit sweep failed:', err.message));
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`MamaToto Link server running on port ${PORT}`));

// Fire-and-forget warm-up: a cold Ollama model can take 30-40s to load into
// memory on CPU-only hardware, which is long enough to time out a
// clinician's first real AI-assist request. Paying that cost once at boot
// instead is silent no-op if Ollama isn't running (e.g. in production, where
// this feature is local-dev-only for now) - see backend/services/ollama.js.
require('./services/ollama')
  .generate({ system: 'ok', prompt: 'ok', temperature: 0, numCtx: 256 })
  .then(() => console.log('Ollama warmed up'))
  .catch(() => {});
