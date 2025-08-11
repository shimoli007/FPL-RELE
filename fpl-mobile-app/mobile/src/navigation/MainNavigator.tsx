import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/useTheme';
import { MainTabParamList } from './types';

// Stack Navigators
import HomeStackNavigator from './stacks/HomeStackNavigator';
import TeamStackNavigator from './stacks/TeamStackNavigator';
import TransfersStackNavigator from './stacks/TransfersStackNavigator';
import LeaguesStackNavigator from './stacks/LeaguesStackNavigator';
import ProfileStackNavigator from './stacks/ProfileStackNavigator';

const MainTab = createBottomTabNavigator<MainTabParamList>();

const MainNavigator: React.FC = () => {
  const { theme } = useTheme();

  const getTabBarIcon = (routeName: keyof MainTabParamList, focused: boolean) => {
    let iconName: keyof typeof Ionicons.glyphMap;
    
    switch (routeName) {
      case 'HomeTab':
        iconName = focused ? 'home' : 'home-outline';
        break;
      case 'TeamTab':
        iconName = focused ? 'people' : 'people-outline';
        break;
      case 'TransfersTab':
        iconName = focused ? 'swap-horizontal' : 'swap-horizontal-outline';
        break;
      case 'LeaguesTab':
        iconName = focused ? 'trophy' : 'trophy-outline';
        break;
      case 'ProfileTab':
        iconName = focused ? 'person' : 'person-outline';
        break;
      default:
        iconName = 'help-outline';
    }

    return (
      <Ionicons
        name={iconName}
        size={Platform.OS === 'ios' ? 24 : 20}
        color={focused ? theme.colors.primary : theme.colors.textSecondary}
      />
    );
  };

  const screenOptions = ({ route }: { route: { name: keyof MainTabParamList } }) => ({
    tabBarIcon: ({ focused }: { focused: boolean }) => 
      getTabBarIcon(route.name, focused),
    tabBarActiveTintColor: theme.colors.primary,
    tabBarInactiveTintColor: theme.colors.textSecondary,
    tabBarStyle: {
      backgroundColor: theme.colors.surface,
      borderTopColor: theme.colors.border,
      borderTopWidth: 1,
      paddingTop: Platform.OS === 'android' ? 8 : 0,
      height: Platform.OS === 'ios' ? 88 : 64,
    },
    tabBarLabelStyle: {
      fontSize: 12,
      fontWeight: '500',
      marginBottom: Platform.OS === 'ios' ? 0 : 8,
    },
    headerShown: false,
  });

  return (
    <MainTab.Navigator
      initialRouteName="HomeTab"
      screenOptions={screenOptions}
    >
      <MainTab.Screen
        name="HomeTab"
        component={HomeStackNavigator}
        options={{
          tabBarLabel: 'Home',
        }}
      />
      <MainTab.Screen
        name="TeamTab"
        component={TeamStackNavigator}
        options={{
          tabBarLabel: 'Team',
        }}
      />
      <MainTab.Screen
        name="TransfersTab"
        component={TransfersStackNavigator}
        options={{
          tabBarLabel: 'Transfers',
        }}
      />
      <MainTab.Screen
        name="LeaguesTab"
        component={LeaguesStackNavigator}
        options={{
          tabBarLabel: 'Leagues',
        }}
      />
      <MainTab.Screen
        name="ProfileTab"
        component={ProfileStackNavigator}
        options={{
          tabBarLabel: 'Profile',
        }}
      />
    </MainTab.Navigator>
  );
};

export default MainNavigator;