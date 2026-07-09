import AsyncStorage from '@react-native-async-storage/async-storage';

export const getToken = () => AsyncStorage.getItem('token');
export const setToken = (t) => AsyncStorage.setItem('token', t);
export const clearToken = () => AsyncStorage.removeItem('token');

export const getRole = () => AsyncStorage.getItem('role');
export const setRole = (r) => AsyncStorage.setItem('role', r ?? 'staff');
export const clearRole = () => AsyncStorage.removeItem('role');

export const getMyProfileId = () => AsyncStorage.getItem('myProfileId');
export const setMyProfileId = (id) => AsyncStorage.setItem('myProfileId', id);
export const clearMyProfileId = () => AsyncStorage.removeItem('myProfileId');

export const getLastSync = (motherId) =>
  AsyncStorage.getItem(`lastSync_${motherId}`);

export const setLastSync = (motherId, iso) =>
  AsyncStorage.setItem(`lastSync_${motherId}`, iso);
