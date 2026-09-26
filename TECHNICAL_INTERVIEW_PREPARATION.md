# MamaToto Link - Technical Interview Preparation

## Interview details

- **Programme:** Kenya AI Accelerator Programme technical assessment
- **Interview:** Monday, 28 September 2026, 11:30-12:15 p.m. (45 minutes)
- **Format:** Virtual
- **Primary goal:** Show that MamaToto Link is a technically credible maternal-health monitoring product, explain what is already working, and present a realistic plan for responsible AI development during the Accelerator.

## The central message

MamaToto Link is a maternal-health monitoring and care-coordination platform for Kenyan community health facilities. It connects a pregnant mother, a low-cost wearable, community health workers, nurses, clinicians, laboratories, and referral workflows through one system.

The system is designed to help care teams identify concerning changes earlier and follow up reliably. It is **not a replacement for a clinician** and it does not claim that a wearable or an AI model can diagnose a mother autonomously.

The strongest way to describe the current product is:

> "We have a working clinical workflow and monitoring prototype. The current system collects maternal vitals from a BLE wearable, stores them securely in a role-based backend, displays trends to care teams, raises tiered alerts, supports SOS escalation and SMS follow-up, and includes a published maternal-factors pre-eclampsia risk-screening model. The Accelerator opportunity is to validate the workflow with real users and data, strengthen the data and governance layer, and evaluate an AI-assisted early-warning model without automating clinical decisions."

## 60-second opening answer

"MamaToto Link addresses a practical gap in antenatal care: a mother may be seen at a facility periodically, but concerning changes or missed follow-up can happen between visits. Our mobile app connects to an affordable BLE vitals band and sends heart rate, blood pressure, oxygen saturation and battery data to a Node.js and MongoDB backend. Staff see role-specific dashboards, trend data, SOS emergencies, device-offline alerts and missed-visit alerts. The platform also supports ANC visits, labs, prescriptions, locations and SMS follow-up through Africa's Talking.

We deliberately separate three things: clinician diagnosis based on observed clinical data, first-trimester pre-eclampsia risk screening using a published maternal-factors model, and future AI research for early warning and workflow assistance. The current AI assistant is local and human-reviewed: it structures free-text visit notes and answers questions over deterministic dashboard summaries. During the Accelerator, we would focus on data governance, prospective validation, fairness and calibration, interoperability, and a safe pilot that keeps the clinician in control."

## What exists today

### Demonstrable product capabilities

- Mother registration and pregnancy profile management.
- React Native Android app for mothers.
- BLE connection to the current FitPro-compatible wrist band.
- Capture and upload of heart rate, blood pressure, SpO2 and battery data.
- Vitals history and trend charts.
- Staff, nurse and doctor portals with role-based access.
- ANC visit records, symptoms, preventive care, labs, radiology and prescriptions.
- SOS from the mother app to connected staff.
- SMS through Africa's Talking for selected alerts and visit reminders.
- Device-offline monitoring after 30 minutes of silence.
- Missed-visit monitoring after the recommended next visit is more than 5 days overdue.
- First-trimester maternal-factors pre-eclampsia risk screening.
- Local AI-assisted visit-note structuring and dashboard Q&A, when Ollama is available.

### What is not yet a production claim

- The wearable is not a clinically validated blood-pressure device.
- The pre-eclampsia risk calculator is a screening aid, not a diagnosis and not a locally validated deployment model.
- The current local AI assistant is not a diagnostic model.
- There is no evidence yet of prospective clinical impact, sensitivity, specificity, calibration or subgroup fairness in a Kenyan deployment.
- The current BLE setup is optimized for one known device and Android; iOS is scaffolded but not shipped.
- Referral tracking, billing and a complete onboarding flow for new bands are not built.

## Architecture to explain

```text
Pregnant mother
    |
    | React Native Android app
    | - BLE wearable sync
    | - trends, alerts, medication, SOS, location
    v
FitPro-compatible BLE band ---- HTTPS ----> Node.js + Express API
                                               |
                                               +--> MongoDB Atlas
                                               |    mothers, readings, visits,
                                               |    alerts, staff, labs, locations
                                               |
                                               +--> Rule-based alert services
                                               |    thresholds, device silence,
                                               |    missed visits
                                               |
                                               +--> Socket.io
                                               |    SOS and staff notifications
                                               |
                                               +--> Africa's Talking
                                               |    CHW / next-of-kin SMS
                                               |
                                               +--> Optional local Ollama model
                                                    note structuring and dashboard Q&A

Staff web portals: admin | nurse | doctor | lab | radiology | mother web portal
React + Vite, role-based routes, Axios, Recharts, Socket.io client
```

### End-to-end reading flow

1. The mother opens the Device tab and the app connects to the BLE band.
2. The band reports a measurement packet over Nordic UART Service.
3. `fitProProtocol.js` parses and acknowledges the packet. This protocol layer has tests using captured device packets.
4. The app posts the reading to `POST /api/health`.
5. The backend stores the reading in MongoDB and computes alert flags.
6. Persisted alerts are shown in the staff notification bell; high-severity and selected medium-severity events can trigger SMS.
7. Staff review the mother record, acknowledge the alert, contact the mother or CHW, and make the clinical decision.

## The AI story: be precise

### AI feature 1: first-trimester risk screening

This is the most important clinical-model feature, but describe it accurately:

- It is a published Fetal Medicine Foundation competing-risks maternal-factors model.
- It estimates risk of pre-eclampsia requiring delivery before selected gestational ages.
- Inputs include maternal characteristics and medical history captured at booking.
- The current implementation deliberately excludes biomarkers such as PAPP-A, PlGF and uterine artery PI because the exact parameters are not available and the assays may not be available at participating facilities.
- The model returns a risk estimate and screening guidance; it does not diagnose current pre-eclampsia.
- Diagnosis is a separate clinician-facing workflow using observed blood pressure, symptoms and laboratory/visit findings.
- The result must be validated in the target Kenyan population before being used to change care pathways.

A good answer if asked, "Is this AI?":

> "It is an algorithmic clinical risk model rather than a newly trained generative AI model. We use it because it is published and interpretable, but we will validate calibration and clinical utility locally before treating it as evidence for deployment. The AI opportunity is broader: safe early-warning, workflow support and data quality improvement around the clinical model."

### AI feature 2: local visit-note structuring

- A clinician can enter free text and receive structured vitals, symptoms and preventive-care fields.
- The current implementation calls a locally running Ollama model, with `llama3.2:3b` as the default.
- Raw clinical text is not sent to a third-party AI API in this design.
- The model output is parsed, range-checked and enum-checked before it reaches the form.
- The clinician reviews the result and saves it through the normal visit workflow.
- Nothing from the AI endpoint is persisted directly.
- If the model is unavailable, the clinician can continue with manual entry.

### AI feature 3: dashboard Q&A

- The backend computes counts and statuses deterministically from MongoDB first.
- The model only turns that verified snapshot into a short natural-language answer.
- The model is not allowed to write MongoDB queries or independently count raw records.
- The question is limited to authorized facility dashboard data.
- This is an operational assistant, not a clinical decision-maker.

### Proposed Accelerator AI direction

Do not promise an impressive model before there is evidence. Propose a staged approach:

1. **Data and label definition:** define the prediction target with clinicians, for example escalation-worthy deterioration or a clinician-confirmed hypertensive disorder within a defined time window.
2. **Data quality audit:** assess missingness, timestamp quality, duplicate readings, device provenance, measurement intervals, outcome completeness and selection bias.
3. **Baseline first:** compare simple rules and interpretable statistical models with more complex models. A baseline may be clinically safer and easier to validate.
4. **Temporal validation:** train on earlier periods and test on later periods, avoiding leakage from future visits or repeated readings from the same mother.
5. **Clinical review:** assess whether predictions lead to an actionable workflow rather than alert fatigue.
6. **Silent pilot:** run predictions without changing care, measure performance and workload, then review with clinicians.
7. **Supervised pilot:** show explanations and confidence bands, require clinician acknowledgement, and monitor safety events.

## Data readiness answer

### Data currently represented

- Mother demographics, pregnancy week, estimated delivery date, county/sub-county and next-of-kin details.
- Assigned CHW and clinician.
- Wearable readings: heart rate, systolic/diastolic BP, SpO2, steps and source.
- Clinician-entered ANC, emergency and postnatal visits.
- Symptoms, preventive care, labs, radiology and prescriptions.
- SOS events and location pings.
- Device and missed-visit alerts.
- Staff approval and login events.

### Current data sources

- Mother and staff forms.
- FitPro-compatible BLE band through the mobile app.
- Phone sensors for steps and location.
- Clinician-entered clinical records.
- Laboratory and radiology workflows.

### Honest readiness assessment

The product has a useful schema and an end-to-end prototype, but a model-training dataset is not yet established. Before training or claiming performance, we need:

- A de-identified data dictionary and data inventory.
- Data-volume and completeness statistics by facility, county, trimester and device.
- A defined ground-truth process based on clinician-confirmed outcomes.
- Consent and permission review for secondary model development.
- A retention and deletion policy.
- A data quality process for implausible values, duplicate readings and device errors.
- A plan for linking wearable readings to visits without leakage.
- Representation analysis so the model does not work only for one facility or subgroup.

### Permissions and governance to mention

- Obtain facility and institutional approvals before using patient data for research or model training.
- Use informed consent or another legally and ethically approved basis for collection and secondary use.
- De-identify data for development; keep the re-identification key separate and access-controlled.
- Minimize collection and restrict access by role and care relationship.
- Establish data-sharing agreements with facilities and implementation partners.
- Maintain an audit trail for access, changes and clinical overrides.
- Follow applicable Kenyan health-data, privacy and research-ethics requirements, with formal legal/ethics review rather than assuming compliance.

## Model performance and evaluation

The panel will expect more than accuracy. Say that performance will be evaluated at both model and workflow level.

### Clinical prediction metrics

- Sensitivity and specificity at clinically agreed thresholds.
- Positive predictive value and negative predictive value at the expected prevalence.
- AUROC and, especially for rare outcomes, area under the precision-recall curve.
- Calibration curve, calibration slope/intercept and Brier score.
- Lead time before the confirmed event.
- False alerts per mother-week and alert burden per CHW.
- Performance by county, facility, age group, parity, gestational age, comorbidity, device and missing-data pattern.

### Evaluation design

- Freeze a test set before model tuning.
- Use patient-level and time-based splits so readings from one mother do not appear in both train and test sets.
- Prefer an external or later-facility validation set.
- Compare against current clinical rules and the existing published risk model.
- Document the intended use, exclusion criteria, missing-data behavior, version and threshold.
- Conduct a silent prospective evaluation before changing care.
- Monitor drift after deployment and define a rollback process.

### Workflow and safety metrics

- Time from alert to acknowledgement.
- Time from alert to contact or review.
- Percentage of alerts judged useful by clinicians.
- Missed-alert and override review.
- Change in missed ANC follow-up.
- Maternal outcomes only with an appropriate study design, not by casual before/after comparison.
- Alert fatigue and workload impact on CHWs and clinicians.

## Infrastructure and deployment

### Current deployment

- Backend and Socket.io: Railway.
- Database: MongoDB Atlas, currently hosted in Cape Town region.
- Frontend: Vercel with Vite SPA rewrites.
- Mobile: signed Android release APK; iOS is scaffolded but not shipped.
- SMS: Africa's Talking.
- Optional AI: Ollama on local or controlled infrastructure.

### Current requirements

- Android phone with BLE support for the mother app.
- FitPro-compatible band.
- Internet connectivity for uploading readings and receiving staff updates.
- Node.js backend and MongoDB Atlas.
- Secure environment variables for database, JWT and SMS credentials.
- Socket.io for connected real-time notifications; normal HTTP endpoints remain the source of persisted data.
- Sufficient CPU/RAM if the local Ollama model is enabled. The AI assistant must fail safely when unavailable.

### Scale-up plan

- Move rate limiting and scheduled-job state to shared infrastructure before running multiple backend instances.
- Add monitoring, structured logs, error tracking, backups and restore tests.
- Use queues for SMS and longer-running AI jobs so clinical requests are not blocked.
- Add database indexes and pagination as mothers/readings grow.
- Keep regional hosting and data-residency requirements under review.
- Introduce device provisioning, pairing and fleet management instead of one hardcoded device address.
- Add API versioning and interoperability planning, ideally mapping future integrations to standards such as FHIR where appropriate.
- Separate development, test and production data and credentials.

## Privacy, security and Responsible AI

### Existing controls to demonstrate

- JWT authentication for staff and portal users.
- Role-based middleware and separate portal scopes.
- Password hashing for password-based accounts.
- Pending staff approval before access is granted.
- Rate limiting around authentication and approval endpoints.
- Input length and schema/range validation on AI-assisted note extraction.
- Local model option to avoid sending clinical notes to a third party.
- Clinician review before AI-structured data is saved.
- No autonomous treatment, diagnosis or referral decision.
- Alert cooldowns to reduce SMS and notification spam.

### Gaps to acknowledge without defensiveness

- The current BLE transport has no pairing key or encryption in the device protocol, so the device threat model needs hardening.
- The current band address is hardcoded for single-device testing; production needs secure provisioning and mother-device association.
- A formal audit log, incident-response process, key rotation policy, penetration test and threat model should be completed before broad deployment.
- Access control must be reviewed carefully for location data, next-of-kin data and cross-facility access.
- AI prompts and logs must not expose more personal data than necessary.

### Responsible AI principles

- Human-in-the-loop for every clinical action.
- Explain what data influenced a risk or alert.
- Show uncertainty and missingness instead of inventing values.
- Use conservative thresholds and allow manual override.
- Monitor subgroup performance and unequal access to devices/connectivity.
- Keep an audit trail of model version, output, clinician action and override.
- Provide a manual workflow when the model, network or device fails.
- Validate locally with clinicians and affected communities before scale.

## Demo plan for a 45-minute interview

Aim to demo for 7-10 minutes and spend the rest on architecture, evidence and questions. Have screenshots or a recorded fallback ready.

1. **Start with the mother journey:** show the mother profile and pregnancy context.
2. **Show the mobile app:** open Device, explain BLE sync and show the latest vitals/history.
3. **Show the staff dashboard:** open the same mother and explain the trend view.
4. **Trigger or show a seeded orange alert:** explain the difference between a moderate wearable BP alert and a clinician-confirmed severe BP diagnosis.
5. **Show SOS and acknowledgement:** mother SOS, staff notification, acknowledgement and mother record.
6. **Show missed visit/device-offline cards:** explain the scheduled sweeps and escalation path.
7. **Show the risk calculator:** explain that it is first-trimester screening, based on a published maternal-factors model, and not diagnosis.
8. **Show AI assistance only if Ollama is already warm:** enter a short synthetic visit note, review the structured output, and manually confirm it. Never use identifiable patient text for the interview demo.

### Demo discipline

- Use synthetic or fully anonymized records.
- Do not reveal API keys, JWT secrets, phone numbers, national IDs or real locations.
- Keep one prepared mother record with known readings and one known alert.
- Have a screen recording or screenshots in case BLE, SMS, Socket.io or Ollama fails.
- State clearly which steps are live and which are prepared evidence.
- Do not spend interview time debugging the wearable.

## Difficult questions and strong answers

### "What exactly is the AI?"

"Today, the clinical risk feature is a published, interpretable statistical model, not a black-box model. We also have a local AI assistant for note structuring and deterministic dashboard Q&A. Our proposed Accelerator work is to validate whether an early-warning model adds value, with clinician-defined labels, temporal validation, subgroup analysis and human review."

### "Can the band diagnose pre-eclampsia?"

"No. It supports monitoring and escalation. Optical wrist blood-pressure measurements are not reliable enough to make an autonomous diagnosis. Severe wearable BP is therefore not sent down the urgent automatic SMS path. Clinician-recorded observations, symptoms and laboratory findings remain the basis for diagnosis."

### "How much data do you have?"

"We have an implemented data model and end-to-end collection workflow, but we should not claim a validated training cohort until we complete an inventory and data-quality audit. The first Accelerator milestone is to quantify volume, completeness, outcomes and permissions, then decide whether the data supports a model or whether we need a prospective collection phase."

### "Why not use a cloud LLM?"

"Clinical notes are sensitive. The current assistant can run through Ollama on controlled infrastructure, which keeps text within our environment. We still need to complete threat modelling, access controls, retention rules and operational testing before treating it as a production clinical service."

### "What happens when there is no internet?"

"The current online workflow needs connectivity to upload readings and notify staff. The mobile design should be extended with an encrypted local queue, clear sync status, retry and duplicate protection. Safety-critical SOS behavior should have an explicit fallback plan, such as phone/SMS escalation, because the backend cannot deliver a real-time alert while the phone has no network."

### "How do you prevent alert fatigue?"

"We use severity tiers, separate device and missed-visit alerts, cooldowns for SMS, persistence for alerts that occur while staff are offline, and acknowledgement workflows. In validation we will measure alerts per mother-week, useful-alert rate, acknowledgement time and clinician overrides."

### "What is the biggest technical risk?"

"The largest risks are data quality and device reliability, not choosing a more complicated model. We need clinically trustworthy labels, reliable timestamps, validated measurement sources, secure device provisioning and a workflow that staff can sustain. Those are the first engineering and evaluation priorities."

### "What can you realistically build during the Accelerator?"

"A realistic outcome is a validated pilot slice: a governed dataset, a documented baseline model or ruleset, an evaluated silent pilot, a clinician-reviewed dashboard workflow, security hardening and deployment monitoring. We should not promise autonomous diagnosis or a nationwide production rollout within the Accelerator period."

## 30/60/90-day implementation answer

### First 30 days: establish the evidence base

- Confirm clinical use case, target outcome and decision threshold.
- Map stakeholders: mothers, CHWs, nurses, clinicians, facilities and administrators.
- Complete data inventory, data dictionary, permission review and threat model.
- Measure missingness, device coverage, latency, duplicate readings and outcome availability.
- Test the current workflow with clinicians and CHWs.

### Days 31-60: build and evaluate safely

- Create de-identified research dataset and reproducible data pipeline.
- Establish a deterministic clinical baseline.
- Train only models justified by data volume and labels.
- Use temporal, patient-level validation and subgroup analysis.
- Add model cards, audit events, confidence/missingness indicators and clinician feedback capture.
- Improve offline sync, device provisioning and operational monitoring.

### Days 61-90: silent pilot and decision gate

- Run the model silently alongside normal care.
- Review false positives, false negatives, alert burden and equity metrics.
- Conduct a clinical safety review and update thresholds.
- Demonstrate a controlled supervised workflow with rollback.
- Produce a go/no-go recommendation for a larger pilot, based on evidence rather than enthusiasm.

## Team and dependency answer

### Current technical capabilities

- JavaScript/Node.js backend development.
- React web portals and React Native mobile development.
- MongoDB/Mongoose data modelling.
- BLE protocol parsing and mobile integration.
- Real-time notifications with Socket.io.
- SMS integration and scheduled monitoring jobs.
- Clinical workflow implementation and testable rule-based logic.

### Key dependencies

- Clinical advisor or maternal-health subject-matter team.
- Participating facilities and CHWs.
- Ethics, privacy and institutional approvals.
- Reliable access to de-identified or consented data.
- Device supply, calibration/validation and field support.
- SMS and connectivity costs.
- Security, DevOps and data-science support for a larger pilot.

## Artifacts to prepare before the call

- One-page architecture diagram based on the diagram above.
- A 2-minute screen recording of the mother-to-staff journey.
- A synthetic data sample with a data dictionary.
- One screenshot of the risk calculator with the model limitation visible in your notes.
- One screenshot of an alert and its escalation path.
- A short table of current features, evidence and next hardening step.
- A simple evaluation plan with target outcome, baseline, metrics and validation split.
- A one-page security and Responsible AI checklist.
- Backup slides/screenshots in case the live demo fails.

## Phrases to use and avoid

### Use

- "clinical decision support"
- "risk screening"
- "human-in-the-loop"
- "published model, pending local validation"
- "working prototype with a defined hardening path"
- "deterministic computation before language-model phrasing"
- "silent pilot before supervised deployment"
- "clinician-confirmed ground truth"

### Avoid

- "The AI diagnoses pre-eclampsia."
- "The wearable gives accurate clinical blood pressure."
- "The model is accurate" without a measured test set.
- "The data is ready" unless volume, completeness and permissions have been checked.
- "It is fully secure" without a completed threat model and security assessment.
- "The LLM is always correct."
- "We can scale nationally immediately."

## Questions to ask the panel

1. What clinical outcome and deployment setting would the Accelerator prioritize for the first pilot?
2. What data-sharing, ethics and institutional approval pathway will be available?
3. Which facilities and user groups can participate in prospective validation?
4. What interoperability or government digital-health standards should we target?
5. What evidence would the panel require before a supervised pilot?
6. What technical support is available for security review, cloud infrastructure and evaluation design?

## Final preparation checklist

- [ ] Confirm the virtual meeting link and test audio/video.
- [ ] Rehearse the 60-second opening without reading it.
- [ ] Rehearse the demo in under 10 minutes.
- [ ] Prepare a synthetic mother record and known alert.
- [ ] Test the live deployment and have screenshots/recording ready.
- [ ] Start Ollama early only if demonstrating the local AI assistant.
- [ ] Remove or hide all secrets and real personal data from screens.
- [ ] Be ready to state current limitations in one sentence each.
- [ ] Memorize the three-part AI distinction: published risk model, local workflow assistant, future validated early-warning model.
- [ ] End with the realistic 90-day outcome: governed data, evaluated baseline, silent pilot and safe path to scale.

## Source code areas to know

- `backend/server.js`: API routes, Socket.io, cron jobs and deployment entry point.
- `backend/controllers/healthController.js`: vitals ingestion and alert behavior.
- `backend/services/preeclampsiaRisk.js`: published maternal-factors risk model.
- `backend/services/visitNotesAI.js`: prompt, schema validation and human-review workflow.
- `backend/services/dashboardAI.js`: deterministic snapshot before local model phrasing.
- `backend/services/ollama.js`: local model integration and timeout behavior.
- `mobile/src/services/fitProProtocol.js`: BLE packet framing/parsing.
- `mobile/src/services/fitProBle.js`: BLE device connection and upload flow.
- `backend/middleware/auth.js` and `backend/middleware/clinicalAuth.js`: authentication and role protection.
- `backend/services/deviceMonitor.js` and `backend/services/missedVisitMonitor.js`: scheduled safety follow-up.

## Closing answer

"MamaToto Link already demonstrates the complete workflow from a mother's device to a care team's response. Our next step is disciplined validation: governed data, clinically meaningful labels, reliable device and connectivity behavior, measurable model performance, security hardening and a silent pilot. We are deliberately keeping the clinician in control, because in maternal health a trustworthy and actionable system is more valuable than a complex model that cannot be explained or safely evaluated."
