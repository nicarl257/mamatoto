import React from 'react';
import { AppRegistry, View } from 'react-native';
import CustomTabBar from '../src/components/CustomTabBar';
import { colors } from '../src/theme';

// DashboardScreen itself needs a logged-in mother's token + live network
// data to render past its loading/error state, which isn't available here -
// previewing the tab bar directly over the dashboard's background color
// instead, since that's the piece actually being iterated on right now.
const routes = ['Home', 'Explore', 'Device', 'Alerts', 'Profile'].map((name) => ({ key: name, name }));
const state = { index: 0, routes };
const navigation = { emit: () => ({ defaultPrevented: false }), navigate: () => {} };

function Preview() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <CustomTabBar state={state} navigation={navigation} insets={{ bottom: 12 }} />
    </View>
  );
}

AppRegistry.registerComponent('Preview', () => Preview);
AppRegistry.runApplication('Preview', { rootTag: document.getElementById('root') });
