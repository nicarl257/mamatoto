// Option lists for the staff registration forms (the admin roster forms in
// Clinicians / LabScientists / Radiology, and the public Create account page).

export const SPECIALTIES = [
  "Obstetrician",
  "OB-GYN",
  "Gynecologist",
  "General Practitioner",
  "Pediatrician",
  "Family Physician",
  "Anesthesiologist",
  "Radiologist",
];

export const CLINICIAN_DEPARTMENTS = ["ANC", "Maternity", "Emergency", "Postnatal", "Laboratory", "Outpatient", "General"];

export const LAB_QUALIFICATIONS = [
  "Medical Lab Scientist",
  "Lab Technologist",
  "Lab Technician",
  "Phlebotomist",
  "Lab Assistant",
];

export const LAB_DEPARTMENTS = ["Hematology", "Chemistry", "Microbiology", "Serology", "Blood Bank", "General"];

export const RADIOLOGY_QUALIFICATIONS = [
  "Radiologist",
  "Sonographer",
  "Radiographer",
  "Imaging Technician",
];

// Roles someone can pick when creating an account. Admin and super admin are
// deliberately not here. `details` are the extra fields each role must give -
// they become required fields on that role's roster record when an admin
// approves (backend/services/staffRoles.js owns the same list of roles and
// detail fields). `usesPassword` marks roles that sign in with email +
// password; the others sign in on the HW tab with National ID + phone only.
export const STAFF_ROLES = [
  { value: "nurse", label: "Nurse", usesPassword: true, details: [] },
  {
    value: "doctor",
    label: "Doctor",
    details: [
      { key: "specialty", label: "Specialty", options: SPECIALTIES },
      { key: "department", label: "Department", options: CLINICIAN_DEPARTMENTS },
    ],
  },
  {
    value: "lab_scientist",
    label: "Lab scientist",
    details: [
      { key: "qualification", label: "Qualification", options: LAB_QUALIFICATIONS },
      { key: "department", label: "Department", options: LAB_DEPARTMENTS },
    ],
  },
  {
    value: "radiologist",
    label: "Radiologist",
    details: [{ key: "qualification", label: "Qualification", options: RADIOLOGY_QUALIFICATIONS }],
  },
];

export const roleLabel = (value) => STAFF_ROLES.find((r) => r.value === value)?.label || value;
