import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Home, Compass, Heart, Bell, User } from 'lucide-react-native';
import { colors } from '../theme';

// Device has no BLE-specific icon in Lucide's set worth inventing one for —
// reusing Heart per the reference design.
const TAB_ITEMS = [
  { name: 'Home', Icon: Home },
  { name: 'Explore', Icon: Compass },
  { name: 'Device', Icon: Heart },
  { name: 'Alerts', Icon: Bell },
  { name: 'Profile', Icon: User },
];

const INACTIVE_TINT = '#1A1A1A';

export default function CustomTabBar({ state, navigation, insets }) {
  const bottomInset = insets?.bottom ?? 0;

  function isFocused(routeName) {
    return state.routes[state.index]?.name === routeName;
  }

  function handlePress(routeName) {
    const route = state.routes.find((r) => r.name === routeName);
    if (!route) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!isFocused(routeName) && !event.defaultPrevented) {
      navigation.navigate(routeName);
    }
  }

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(bottomInset, 14) }]}>
      <View style={styles.bar}>
        {TAB_ITEMS.map(({ name, Icon }) => {
          const focused = isFocused(name);
          const tint = focused ? colors.navy : INACTIVE_TINT;
          return (
            <TouchableOpacity key={name} style={styles.item} activeOpacity={0.7} onPress={() => handlePress(name)}>
              <Icon color={tint} size={24} strokeWidth={2} />
              <View style={[styles.dot, focused && styles.dotActive]} />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 32,
    paddingVertical: 18,
    paddingHorizontal: 6,
    width: '92%',
    justifyContent: 'space-between',
    // No `elevation` here on purpose — Android renders elevation's shadow
    // assuming an opaque surface, which shows up as a hard white edge
    // through a translucent backgroundColor. shadowColor/shadowOpacity/etc
    // are iOS-only (theme.js's cardShadow comment) and safely no-op on
    // Android, so the bar just reads as flat translucent there instead.
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 7,
    backgroundColor: 'transparent',
  },
  dotActive: {
    backgroundColor: colors.navy,
  },
});
