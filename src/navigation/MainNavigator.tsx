import React, { useEffect, useRef } from 'react';
import { Text, StyleSheet, Animated } from 'react-native';
import { spring } from '../utils/motion';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from '../types';
import HomeScreen from '../screens/HomeScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ExerciseListScreen from '../screens/exercises/ExerciseListScreen';
import AnalyticsScreen from '../screens/AnalyticsScreen';
import { Colors, FontSize, FontWeight, Radius, Shadow } from '../constants/theme';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<keyof MainTabParamList, string> = {
  Home: '🏠',
  Exercises: '🎯',
  Progress: '📈',
  Profile: '👤',
};

// Pure presentational icon, no Touchable. The bottom-tab button owns the press;
// wrapping this in TouchableOpacity swallows the tap on iOS and breaks navigation.
function TabIcon({ routeName, focused }: { routeName: keyof MainTabParamList; focused: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!focused) return;
    Animated.sequence([
      spring(scale, { toValue: 1.2, tension: 150, friction: 4, useNativeDriver: true }),
      spring(scale, { toValue: 1, tension: 150, friction: 6, useNativeDriver: true }),
    ]).start();
  }, [focused, scale]);

  return (
    <Animated.View style={{ transform: [{ scale }], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>
        {TAB_ICONS[routeName]}
      </Text>
    </Animated.View>
  );
}

export default function MainNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: Colors.primaryText,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarIcon: ({ focused }) => (
          <TabIcon routeName={route.name as keyof MainTabParamList} focused={focused} />
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="Exercises" component={ExerciseListScreen} options={{ title: 'Train' }} />
      <Tab.Screen name="Progress" component={AnalyticsScreen} options={{ title: 'Analytics' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    backgroundColor: Colors.surface,
    borderTopWidth: 0,
    borderRadius: Radius.xl,
    marginHorizontal: 16,
    marginBottom: 16,
    paddingBottom: 8,
    paddingTop: 8,
    height: 72,
    ...Shadow.lg,
  },
  tabLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    marginTop: 2,
  },
});
