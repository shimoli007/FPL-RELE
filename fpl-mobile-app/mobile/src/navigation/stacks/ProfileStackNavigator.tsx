import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '@/hooks/useTheme';

// Screens
import ProfileScreen from '@/screens/profile/ProfileScreen';
import SettingsScreen from '@/screens/profile/SettingsScreen';
import NotificationSettingsScreen from '@/screens/profile/NotificationSettingsScreen';
import ThemeSettingsScreen from '@/screens/profile/ThemeSettingsScreen';
import AccountSettingsScreen from '@/screens/profile/AccountSettingsScreen';
import FPLTeamLinkScreen from '@/screens/profile/FPLTeamLinkScreen';
import StatisticsScreen from '@/screens/profile/StatisticsScreen';
import AboutScreen from '@/screens/profile/AboutScreen';
import HelpScreen from '@/screens/profile/HelpScreen';
import PrivacyPolicyScreen from '@/screens/profile/PrivacyPolicyScreen';
import TermsOfServiceScreen from '@/screens/profile/TermsOfServiceScreen';

import { ProfileStackParamList } from '../types';

const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();

const ProfileStackNavigator: React.FC = () => {
  const { theme } = useTheme();

  const screenOptions = {
    headerStyle: {
      backgroundColor: theme.colors.surface,
    },
    headerTintColor: theme.colors.text,
    headerTitleStyle: {
      fontWeight: '600' as const,
    },
    headerShadowVisible: false,
  };

  return (
    <ProfileStack.Navigator
      initialRouteName="Profile"
      screenOptions={screenOptions}
    >
      <ProfileStack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          headerShown: false, // Custom header in component
        }}
      />
      <ProfileStack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="NotificationSettings"
        component={NotificationSettingsScreen}
        options={{
          title: 'Notifications',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="ThemeSettings"
        component={ThemeSettingsScreen}
        options={{
          title: 'Theme',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="AccountSettings"
        component={AccountSettingsScreen}
        options={{
          title: 'Account',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="FPLTeamLink"
        component={FPLTeamLinkScreen}
        options={{
          title: 'Link FPL Team',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="Statistics"
        component={StatisticsScreen}
        options={{
          title: 'Statistics',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="About"
        component={AboutScreen}
        options={{
          title: 'About',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="Help"
        component={HelpScreen}
        options={{
          title: 'Help & Support',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="PrivacyPolicy"
        component={PrivacyPolicyScreen}
        options={{
          title: 'Privacy Policy',
          headerBackTitleVisible: false,
        }}
      />
      <ProfileStack.Screen
        name="TermsOfService"
        component={TermsOfServiceScreen}
        options={{
          title: 'Terms of Service',
          headerBackTitleVisible: false,
        }}
      />
    </ProfileStack.Navigator>
  );
};

export default ProfileStackNavigator;