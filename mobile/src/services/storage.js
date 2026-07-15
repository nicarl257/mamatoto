import AsyncStorage from '@react-native-async-storage/async-storage';

export const getToken = () => AsyncStorage.getItem('token');
export const setToken = (t) => AsyncStorage.setItem('token', t);
export const clearToken = () => AsyncStorage.removeItem('token');
