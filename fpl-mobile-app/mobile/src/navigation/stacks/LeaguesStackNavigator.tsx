import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '@/hooks/useTheme';

// Screens
import MyLeaguesScreen from '@/screens/leagues/MyLeaguesScreen';
import LeagueDetailsScreen from '@/screens/leagues/LeagueDetailsScreen';
import LeagueStandingsScreen from '@/screens/leagues/LeagueStandingsScreen';
import CreateLeagueScreen from '@/screens/leagues/CreateLeagueScreen';
import JoinLeagueScreen from '@/screens/leagues/JoinLeagueScreen';
import PublicLeaguesScreen from '@/screens/leagues/PublicLeaguesScreen';

import { LeaguesStackParamList } from '../types';

const LeaguesStack = createNativeStackNavigator<LeaguesStackParamList>();

const LeaguesStackNavigator: React.FC = () => {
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
    <LeaguesStack.Navigator
      initialRouteName="MyLeagues"
      screenOptions={screenOptions}
    >
      <LeaguesStack.Screen
        name="MyLeagues"
        component={MyLeaguesScreen}
        options={{
          title: 'My Leagues',
          headerShown: false, // Custom header in component
        }}
      />
      <LeaguesStack.Screen
        name="LeagueDetails"
        component={LeagueDetailsScreen}
        options={({ route }) => ({
          title: route.params.leagueName,
          headerBackTitleVisible: false,
        })}
      />
      <LeaguesStack.Screen
        name="LeagueStandings"
        component={LeagueStandingsScreen}
        options={{
          title: 'Standings',
          headerBackTitleVisible: false,
        }}
      />
      <LeaguesStack.Screen
        name="CreateLeague"
        component={CreateLeagueScreen}
        options={{
          title: 'Create League',
          headerBackTitleVisible: false,
        }}
      />
      <LeaguesStack.Screen
        name="JoinLeague"
        component={JoinLeagueScreen}
        options={{
          title: 'Join League',
          headerBackTitleVisible: false,
        }}
      />
      <LeaguesStack.Screen
        name="PublicLeagues"
        component={PublicLeaguesScreen}
        options={{
          title: 'Public Leagues',
          headerBackTitleVisible: false,
        }}
      />
    </LeaguesStack.Navigator>
  );
};

export default LeaguesStackNavigator;