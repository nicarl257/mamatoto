import React, { useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { restoreSession, logout } from './src/services/api';
import { colors } from './src/theme';
import CustomTabBar from './src/components/CustomTabBar';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import ArduinoSyncScreen from './src/screens/ArduinoSyncScreen';
import AlertsScreen from './src/screens/AlertsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import MedicationScreen from './src/screens/MedicationScreen';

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
      <Tab.Screen name="Explore" component={HistoryScreen} />
      <Tab.Screen name="Device" component={ArduinoSyncScreen} />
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

  if (checking) return null;

  function handleLogin({ token: newToken }) {
    setToken(newToken);
  }

  async function handleLogout() {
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
                </Stack.Navigator>
              )}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
