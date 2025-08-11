import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '@/hooks/useTheme';

// Screens
import TeamOverviewScreen from '@/screens/team/TeamOverviewScreen';
import PlayerDetailsScreen from '@/screens/team/PlayerDetailsScreen';
import TeamSelectionScreen from '@/screens/team/TeamSelectionScreen';
import FormationViewScreen from '@/screens/team/FormationViewScreen';
import PlayerStatsScreen from '@/screens/team/PlayerStatsScreen';
import PlayerComparisonScreen from '@/screens/team/PlayerComparisonScreen';

import { TeamStackParamList } from '../types';

const TeamStack = createNativeStackNavigator<TeamStackParamList>();

const TeamStackNavigator: React.FC = () => {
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
    <TeamStack.Navigator
      initialRouteName="TeamOverview"
      screenOptions={screenOptions}
    >
      <TeamStack.Screen
        name="TeamOverview"
        component={TeamOverviewScreen}
        options={{
          title: 'My Team',
          headerShown: false, // Custom header in component
        }}
      />
      <TeamStack.Screen
        name="PlayerDetails"
        component={PlayerDetailsScreen}
        options={({ route }) => ({
          title: route.params.playerName || 'Player Details',
          headerBackTitleVisible: false,
        })}
      />
      <TeamStack.Screen
        name="TeamSelection"
        component={TeamSelectionScreen}
        options={{
          title: 'Team Selection',
          headerBackTitleVisible: false,
        }}
      />
      <TeamStack.Screen
        name="FormationView"
        component={FormationViewScreen}
        options={{
          title: 'Formation',
          headerBackTitleVisible: false,
        }}
      />
      <TeamStack.Screen
        name="PlayerStats"
        component={PlayerStatsScreen}
        options={{
          title: 'Player Statistics',
          headerBackTitleVisible: false,
        }}
      />
      <TeamStack.Screen
        name="PlayerComparison"
        component={PlayerComparisonScreen}
        options={{
          title: 'Compare Players',
          headerBackTitleVisible: false,
        }}
      />
    </TeamStack.Navigator>
  );
};

export default TeamStackNavigator;