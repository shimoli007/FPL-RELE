import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '@/hooks/useTheme';

// Screens
import HomeScreen from '@/screens/home/HomeScreen';
import GameweekLiveScreen from '@/screens/home/GameweekLiveScreen';
import PriceChangesScreen from '@/screens/home/PriceChangesScreen';
import MarketWatchScreen from '@/screens/home/MarketWatchScreen';

import { HomeStackParamList } from '../types';

const HomeStack = createNativeStackNavigator<HomeStackParamList>();

const HomeStackNavigator: React.FC = () => {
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
    <HomeStack.Navigator
      initialRouteName="Home"
      screenOptions={screenOptions}
    >
      <HomeStack.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'FPL Hub',
          headerShown: false, // Custom header in component
        }}
      />
      <HomeStack.Screen
        name="GameweekLive"
        component={GameweekLiveScreen}
        options={({ route }) => ({
          title: `Gameweek ${route.params.gameweek} Live`,
          headerBackTitleVisible: false,
        })}
      />
      <HomeStack.Screen
        name="PriceChanges"
        component={PriceChangesScreen}
        options={{
          title: 'Price Changes',
          headerBackTitleVisible: false,
        }}
      />
      <HomeStack.Screen
        name="MarketWatch"
        component={MarketWatchScreen}
        options={{
          title: 'Market Watch',
          headerBackTitleVisible: false,
        }}
      />
    </HomeStack.Navigator>
  );
};

export default HomeStackNavigator;