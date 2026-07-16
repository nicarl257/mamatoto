// Shared design tokens for the mother-facing app - light, teal-led,
// medical-but-warm. Keep new screens pulling from here instead of
// hardcoding hex values so the palette stays consistent as it grows.

export const colors = {
  // Matches the web app's teal exactly (frontend/src/styles.css, MotherRegister.css)
  // - this app should look like the same product, not a reinterpretation.
  primary: '#0f766e',
  primaryDark: '#0f4c40',
  primaryLight: '#E3F1EF',

  mint: '#D9F2EC',
  softBlue: '#EAF2FE',
  softBlueText: '#3B6FD6',
  coral: '#FF6B5E',
  coralLight: '#FFECEA',
  amber: '#F0A93A',
  amberLight: '#FEF3E2',

  white: '#FFFFFF',
  background: '#F6FAF9',
  card: '#FFFFFF',
  border: '#EAF1EF',

  // Web app's navy (frontend/src/pages/StaffLogin.css .sl-left) - used for
  // full-bleed shell backgrounds, not general UI chrome.
  navy: '#0D1F3C',

  textPrimary: '#16211F',
  textSecondary: '#66716F',
  textMuted: '#9AAAA8',
};

// Vital-state → color mapping, used by VitalCard and anything else that
// needs to badge a reading as normal/high/low.
export const vitalStateColors = {
  normal:  { bg: colors.primaryLight, border: '#BFE6DF', text: colors.primaryDark, label: 'Normal' },
  warning: { bg: colors.amberLight,   border: '#F6D9A6', text: '#A9701C',          label: 'Low' },
  danger:  { bg: colors.coralLight,   border: '#FFC9C3', text: '#C43A2D',          label: 'High' },
  empty:   { bg: '#F5F7F6',           border: '#E7ECEB', text: colors.textMuted,   label: '--' },
};

export const radius = { sm: 12, md: 18, lg: 24 };

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

// React Native's shadow* props are iOS-only; elevation covers Android.
export const cardShadow = {
  shadowColor: '#0f4c40',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};
