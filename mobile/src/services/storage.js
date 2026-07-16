import AsyncStorage from '@react-native-async-storage/async-storage';

export const getToken = () => AsyncStorage.getItem('token');
export const setToken = (t) => AsyncStorage.setItem('token', t);
export const clearToken = () => AsyncStorage.removeItem('token');

// Remembers the last-used login identifiers (not the password-equivalent
// device ID) so returning to the login screen - e.g. after a token expires -
// doesn't mean retyping everything. Groundwork for an OTP step later: OTP
// would replace re-entering these, not duplicate storing them.
const CREDENTIALS_KEY = 'lastLoginCredentials';

export async function getSavedCredentials() {
  const raw = await AsyncStorage.getItem(CREDENTIALS_KEY);
  return raw ? JSON.parse(raw) : null;
}

export const setSavedCredentials = (creds) => AsyncStorage.setItem(CREDENTIALS_KEY, JSON.stringify(creds));
