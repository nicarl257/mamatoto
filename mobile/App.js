import React, { useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { restoreSession, logout } from './src/services/api';
import { startLocationTracking, stopLocationTracking } from './src/services/locationTracking';
import { colors } from './src/theme';
import CustomTabBar from './src/components/CustomTabBar';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import ExploreScreen from './src/screens/ExploreScreen';
import FitProSyncScreen from './src/screens/FitProSyncScreen';
import AlertsScreen from './src/screens/AlertsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import MedicationScreen from './src/screens/MedicationScreen';
import HistoryScreen from './src/screens/HistoryScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function renderTabBar(props) {
  return <CustomTabBar {...props} />;
}

function MotherTabs({ onLogout }) {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={renderTabBar}>
      <Tab.Screen name="Home">
        {(props) => <DashboardScreen {...props} onLogout={onLogout} />}
      </Tab.Screen>
      <Tab.Screen name="Explore" component={ExploreScreen} />
      <Tab.Screen name="Device" component={FitProSyncScreen} />
      <Tab.Screen name="Alerts" component={AlertsScreen} />
      <Tab.Screen name="Profile">
        {(props) => <ProfileScreen {...props} onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

export default function App() {
  const [token, setToken] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    restoreSession().then((session) => {
      setToken(session.token);
      setChecking(false);
    });
  }, []);

  // Background location + step tracking runs for as long as she's signed
  // in, independent of which screen/tab is open.
  useEffect(() => {
    if (token) {
      startLocationTracking().catch((err) => console.warn('startLocationTracking failed:', err.message));
    } else {
      stopLocationTracking();
    }
  }, [token]);

  if (checking) return null;

  function handleLogin({ token: newToken }) {
    setToken(newToken);
  }

  async function handleLogout() {
    await stopLocationTracking();
    await logout();
    setToken(null);
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!token ? (
            <Stack.Screen name="Login">
              {(props) => <LoginScreen {...props} onLogin={handleLogin} />}
            </Stack.Screen>
          ) : (
            <Stack.Screen name="MotherMain">
              {() => (
                <Stack.Navigator screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="MotherTabs">
                    {() => <MotherTabs onLogout={handleLogout} />}
                  </Stack.Screen>
                  <Stack.Screen
                    name="Medication"
                    component={MedicationScreen}
                    options={{ presentation: 'modal' }}
                  />
                  <Stack.Screen name="History" component={HistoryScreen} />
                </Stack.Navigator>
              )}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
