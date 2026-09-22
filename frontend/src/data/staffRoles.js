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
// deliberately not here. `location` says what to collect in place of the
// generic `details` list: 'facility' roles work out of a Level 5/6 hospital,
// the 'community' role (CHW) works a county/sub-county instead and has no
// hospital field at all - StaffSignup.js renders each differently.
// `details` are the extra fields each 'facility' role must give - they
// become required fields on that role's roster record when an admin approves
// (backend/services/staffRoles.js owns the same list of roles and detail
// fields). Nobody picks a password at signup any more, nurse included - see
// StaffSignup.js's submitted-state message and User.hasPassword on the
// backend for why (Carl: a nurse only sets one once approved).
export const STAFF_ROLES = [
  { value: "nurse", label: "Nurse", location: "facility", details: [] },
  { value: "chw", label: "Community Health Worker", location: "community", details: [] },
  {
    value: "doctor",
    label: "Doctor",
    location: "facility",
    details: [
      { key: "specialty", label: "Specialty", options: SPECIALTIES },
      { key: "department", label: "Department", options: CLINICIAN_DEPARTMENTS },
    ],
  },
  {
    value: "lab_scientist",
    label: "Lab scientist",
    location: "facility",
    details: [
      { key: "qualification", label: "Qualification", options: LAB_QUALIFICATIONS },
      { key: "department", label: "Department", options: LAB_DEPARTMENTS },
    ],
  },
  {
    value: "radiologist",
    label: "Radiologist",
    location: "facility",
    details: [{ key: "qualification", label: "Qualification", options: RADIOLOGY_QUALIFICATIONS }],
  },
];

export const roleLabel = (value) => STAFF_ROLES.find((r) => r.value === value)?.label || value;
