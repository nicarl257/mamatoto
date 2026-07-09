import React, { useEffect, useState } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { restoreSession, logout } from './src/services/api';
import LoginScreen from './src/screens/LoginScreen';
import PatientListScreen from './src/screens/PatientListScreen';
import PatientDetailScreen from './src/screens/PatientDetailScreen';
import PatientMyVitalsScreen from './src/screens/PatientMyVitalsScreen';
import SyncTab from './src/screens/SyncTab';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// ── Staff side ────────────────────────────────────────────────────────────────

function PatientsStack({ onLogout }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="PatientList">
        {(props) => <PatientListScreen {...props} onLogout={onLogout} />}
      </Stack.Screen>
      <Stack.Screen
        name="PatientDetail"
        component={PatientDetailScreen}
        options={({ route }) => ({
          headerShown: true,
          title: route.params?.mother?.name ?? 'Patient',
          headerStyle: { backgroundColor: '#0f766e' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
        })}
      />
    </Stack.Navigator>
  );
}

function StaffTabs({ onLogout }) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#0f766e',
        tabBarInactiveTintColor: '#94a3b8',
        tabBarStyle: { borderTopColor: '#e2e8f0' },
      }}
    >
      <Tab.Screen
        name="Patients"
        options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>👩‍⚕️</Text>, tabBarLabel: 'Patients' }}
      >
        {() => <PatientsStack onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

// ── Patient side ──────────────────────────────────────────────────────────────

function PatientTabs({ onLogout }) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#0f766e',
        tabBarInactiveTintColor: '#94a3b8',
        tabBarStyle: { borderTopColor: '#e2e8f0' },
      }}
    >
      <Tab.Screen
        name="MyVitals"
        component={PatientMyVitalsScreen}
        options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>💓</Text>, tabBarLabel: 'My Vitals' }}
      />
      <Tab.Screen
        name="WatchSync"
        component={SyncTab}
        options={{ tabBarIcon: () => <Text style={{ fontSize: 20 }}>⌚</Text>, tabBarLabel: 'Watch Sync' }}
      />
    </Tab.Navigator>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [session, setSession] = useState({ token: null, role: null });
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    restoreSession().then(({ token, role }) => {
      setSession({ token, role });
      setChecking(false);
    });
  }, []);

  if (checking) return null;

  function handleLogin({ token, role }) {
    setSession({ token, role });
  }

  async function handleLogout() {
    await logout();
    setSession({ token: null, role: null });
  }

  const { token, role } = session;

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor="#0f766e" />
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!token ? (
            <Stack.Screen name="Login">
              {(props) => <LoginScreen {...props} onLogin={handleLogin} />}
            </Stack.Screen>
          ) : role === 'patient' ? (
            <Stack.Screen name="PatientMain">
              {() => <PatientTabs onLogout={handleLogout} />}
            </Stack.Screen>
          ) : (
            <Stack.Screen name="StaffMain">
              {() => <StaffTabs onLogout={handleLogout} />}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}
