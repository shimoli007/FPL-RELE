import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '@/hooks/useTheme';

// Screens
import TransferHubScreen from '@/screens/transfers/TransferHubScreen';
import TransferSuggestionsScreen from '@/screens/transfers/TransferSuggestionsScreen';
import PlayerSearchScreen from '@/screens/transfers/PlayerSearchScreen';
import PlayerComparisonScreen from '@/screens/transfers/PlayerComparisonScreen';
import TransferPlannerScreen from '@/screens/transfers/TransferPlannerScreen';
import WildcardPlannerScreen from '@/screens/transfers/WildcardPlannerScreen';
import MarketWatchScreen from '@/screens/transfers/MarketWatchScreen';
import PricePredictorScreen from '@/screens/transfers/PricePredictorScreen';

import { TransfersStackParamList } from '../types';

const TransfersStack = createNativeStackNavigator<TransfersStackParamList>();

const TransfersStackNavigator: React.FC = () => {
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
    <TransfersStack.Navigator
      initialRouteName="TransferHub"
      screenOptions={screenOptions}
    >
      <TransfersStack.Screen
        name="TransferHub"
        component={TransferHubScreen}
        options={{
          title: 'Transfers',
          headerShown: false, // Custom header in component
        }}
      />
      <TransfersStack.Screen
        name="TransferSuggestions"
        component={TransferSuggestionsScreen}
        options={{
          title: 'AI Suggestions',
          headerBackTitleVisible: false,
        }}
      />
      <TransfersStack.Screen
        name="PlayerSearch"
        component={PlayerSearchScreen}
        options={{
          title: 'Player Search',
          headerBackTitleVisible: false,
        }}
      />
      <TransfersStack.Screen
        name="PlayerComparison"
        component={PlayerComparisonScreen}
        options={{
          title: 'Compare Players',
          headerBackTitleVisible: false,
        }}
      />
      <TransfersStack.Screen
        name="TransferPlanner"
        component={TransferPlannerScreen}
        options={{
          title: 'Transfer Planner',
          headerBackTitleVisible: false,
        }}
      />
      <TransfersStack.Screen
        name="WildcardPlanner"
        component={WildcardPlannerScreen}
        options={{
          title: 'Wildcard Planner',
          headerBackTitleVisible: false,
        }}
      />
      <TransfersStack.Screen
        name="MarketWatch"
        component={MarketWatchScreen}
        options={{
          title: 'Market Watch',
          headerBackTitleVisible: false,
        }}
      />
      <TransfersStack.Screen
        name="PricePredictor"
        component={PricePredictorScreen}
        options={{
          title: 'Price Predictor',
          headerBackTitleVisible: false,
        }}
      />
    </TransfersStack.Navigator>
  );
};

export default TransfersStackNavigator;