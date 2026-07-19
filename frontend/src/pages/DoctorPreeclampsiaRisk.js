import PreeclampsiaRiskCalculator from '../components/PreeclampsiaRiskCalculator';
import { calculatePreeclampsiaRisk, getMyMothers, saveMotherPreeclampsiaScreening } from '../services/api_clinician';

// Doctors authenticate against the clinician token, and only see the mothers
// assigned to them - hence its own loader rather than the staff one.
export default function DoctorPreeclampsiaRisk() {
  return (
    <PreeclampsiaRiskCalculator
      calculate={calculatePreeclampsiaRisk}
      loadMothers={getMyMothers}
      saveScreening={saveMotherPreeclampsiaScreening}
    />
  );
}
