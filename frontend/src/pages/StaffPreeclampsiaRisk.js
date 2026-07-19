import PreeclampsiaRiskCalculator from '../components/PreeclampsiaRiskCalculator';
import { calculatePreeclampsiaRisk, getMothers, saveMotherPreeclampsiaScreening } from '../services/api';

// Staff and nurses share the same API client (its interceptor picks up
// whichever of the two tokens is present), so this page serves both portals.
export default function StaffPreeclampsiaRisk() {
  return (
    <PreeclampsiaRiskCalculator
      calculate={calculatePreeclampsiaRisk}
      loadMothers={getMothers}
      saveScreening={saveMotherPreeclampsiaScreening}
    />
  );
}
