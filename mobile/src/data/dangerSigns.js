// WHO/ACOG-aligned obstetric danger signs, in plain language a mother can
// self-check against - not lab values she can't observe (e.g. "oliguria"
// becomes "peeing much less than usual"). Several of these map directly to
// the severe pre-eclampsia features the backend's diagnosis engine looks for
// (backend/services/preeclampsia.js SEVERE_FEATURE_LABELS), so this list is
// effectively "the same danger signs the app watches for from a wearable and
// lab results, in words she can act on herself, right now, from anywhere."
// Purely educational - not a diagnosis, and not a substitute for calling her
// CHW/clinician or the in-app SOS button in a true emergency.
export const DANGER_SIGNS = [
  {
    title: 'Severe or persistent headache',
    description: "A bad headache that won't go away, especially with other symptoms on this list.",
  },
  {
    title: 'Blurred vision or seeing spots',
    description: 'Flashing lights, blurred or double vision, or spots/floaters in your sight.',
  },
  {
    title: 'Severe pain below the ribs',
    description: 'Sharp pain on the right side, just under the ribs, or in the upper stomach area.',
  },
  {
    title: 'Sudden swelling',
    description: 'Sudden or severe swelling of the face, hands, or feet.',
  },
  {
    title: 'Vaginal bleeding',
    description: 'Any amount of bleeding from the vagina, at any point in pregnancy.',
  },
  {
    title: 'Fluid leaking or gushing',
    description: 'Fluid leaking or gushing from the vagina, especially before 37 weeks.',
  },
  {
    title: 'Reduced or no baby movement',
    description: "A noticeable drop in your baby's movements, or no movement felt for several hours.",
  },
  {
    title: 'Severe abdominal pain',
    description: 'Strong, constant pain in your belly that is not normal labor pain.',
  },
  {
    title: 'Convulsions or fits',
    description: 'A seizure, or feeling like one is about to happen.',
  },
  {
    title: 'High fever',
    description: 'A fever that feels high or will not come down, especially with chills.',
  },
  {
    title: 'Difficulty breathing or chest pain',
    description: 'Shortness of breath, chest pain, or a fast or pounding heartbeat.',
  },
  {
    title: 'Severe vomiting',
    description: 'Vomiting that will not stop, or you cannot keep any food or fluids down.',
  },
  {
    title: 'Fainting or severe dizziness',
    description: 'Feeling like you might pass out, or actually fainting.',
  },
];
