import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  StatusBar,
  SafeAreaView,
  Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { Text } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { selectCurrentGameweek, selectUser } from '@/store/slices/fplSlice';
import { useWebSocketConnection } from '@/services/websocket';

// Dashboard components
import LiveScoreCard from '@/components/dashboard/LiveScoreCard';
import PromotionRelegationCard from '@/components/dashboard/PromotionRelegationCard';
import PlayerSuggestionsCard from '@/components/dashboard/PlayerSuggestionsCard';
import TeamOverviewCard from '@/components/dashboard/TeamOverviewCard';
import FixtureAnalysisCard from '@/components/dashboard/FixtureAnalysisCard';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MainStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<MainStackParamList, 'Dashboard'>;

const DashboardScreen: React.FC<Props> = ({ navigation }) => {
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const currentGameweek = useAppSelector(selectCurrentGameweek);
  const user = useAppSelector(selectUser);
  
  const [refreshing, setRefreshing] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(0));
  const [slideAnim] = useState(new Animated.Value(50));

  // WebSocket connection
  const { isConnected, connectionError } = useWebSocketConnection();

  // Screen focus effect
  useFocusEffect(
    useCallback(() => {
      // Animate screen entrance
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
        }),
      ]).start();

      return () => {
        // Reset animations when screen loses focus
        fadeAnim.setValue(0);
        slideAnim.setValue(50);
      };
    }, [fadeAnim, slideAnim])
  );

  // Pull to refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    
    try {
      // Simulate refresh - in real app, dispatch actions to refresh data
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error) {
      console.error('Error refreshing dashboard:', error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Navigation handlers
  const handleLiveScoresPress = () => {
    navigation.navigate('LiveScores');
  };

  const handlePromotionRelegationPress = () => {
    navigation.navigate('Table');
  };

  const handlePlayerSuggestionsPress = () => {
    navigation.navigate('PlayerSuggestions');
  };

  const handleTeamOverviewPress = () => {
    navigation.navigate('MyTeam');
  };

  const handleFixtureAnalysisPress = () => {
    navigation.navigate('FixtureAnalysis');
  };

  const handlePlayerPress = (player: any) => {
    navigation.navigate('PlayerDetails', { playerId: player.id });
  };

  const handleFixturePress = (fixture: any) => {
    navigation.navigate('FixtureDetails', { fixtureId: fixture.id });
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const renderHeader = () => (
    <Animated.View
      style={[
        styles.header,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.greetingContainer}>
        <Text variant="h4" style={{ color: theme.colors.text }}>
          {getGreeting()}
        </Text>
        {user && (
          <Text variant="body1" color="textSecondary" style={styles.userName}>
            {user.firstName || 'Manager'}
          </Text>
        )}
      </View>
      
      {currentGameweek && (
        <View style={styles.gameweekContainer}>
          <View style={[styles.gameweekBadge, { backgroundColor: theme.colors.primary }]}>
            <Text variant="caption" style={{ color: theme.colors.background }}>
              {currentGameweek.name}
            </Text>
          </View>
          {currentGameweek.deadline && (
            <Text variant="caption" color="textSecondary" style={styles.deadline}>
              Deadline: {new Date(currentGameweek.deadline).toLocaleDateString('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          )}
        </View>
      )}
    </Animated.View>
  );

  const renderConnectionStatus = () => {
    if (!connectionError && isConnected) return null;
    
    return (
      <View style={[styles.connectionStatus, {
        backgroundColor: connectionError ? theme.colors.error : theme.colors.warning,
      }]}>
        <Text variant="caption" style={{ color: theme.colors.background }}>
          {connectionError ? 'Connection lost' : 'Connecting...'}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <StatusBar
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.background}
      />
      
      {renderConnectionStatus()}
      
      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary]}
              progressBackgroundColor={theme.colors.background}
            />
          }
        >
          {renderHeader()}
          
          {/* Live Scores Card */}
          <Animated.View
            style={[
              styles.cardContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <LiveScoreCard
              onPress={handleLiveScoresPress}
              style={styles.card}
            />
          </Animated.View>
          
          {/* Team Overview Card */}
          <Animated.View
            style={[
              styles.cardContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim.interpolate({
                  inputRange: [0, 50],
                  outputRange: [0, 50],
                  extrapolate: 'clamp',
                }) }],
              },
            ]}
          >
            <TeamOverviewCard
              onPress={handleTeamOverviewPress}
              onPlayerPress={handlePlayerPress}
              style={styles.card}
            />
          </Animated.View>
          
          {/* Player Suggestions Card */}
          <Animated.View
            style={[
              styles.cardContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim.interpolate({
                  inputRange: [0, 50],
                  outputRange: [0, 75],
                  extrapolate: 'clamp',
                }) }],
              },
            ]}
          >
            <PlayerSuggestionsCard
              onPress={handlePlayerSuggestionsPress}
              onPlayerPress={handlePlayerPress}
              style={styles.card}
            />
          </Animated.View>
          
          {/* Fixture Analysis Card */}
          <Animated.View
            style={[
              styles.cardContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim.interpolate({
                  inputRange: [0, 50],
                  outputRange: [0, 100],
                  extrapolate: 'clamp',
                }) }],
              },
            ]}
          >
            <FixtureAnalysisCard
              onPress={handleFixtureAnalysisPress}
              onFixturePress={handleFixturePress}
              style={styles.card}
            />
          </Animated.View>
          
          {/* Promotion/Relegation Card */}
          <Animated.View
            style={[
              styles.cardContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim.interpolate({
                  inputRange: [0, 50],
                  outputRange: [0, 125],
                  extrapolate: 'clamp',
                }) }],
              },
            ]}
          >
            <PromotionRelegationCard
              onPress={handlePromotionRelegationPress}
              style={styles.card}
            />
          </Animated.View>
          
          {/* Bottom spacer for better scrolling */}
          <View style={styles.bottomSpacer} />
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  connectionStatus: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  greetingContainer: {
    flex: 1,
  },
  userName: {
    marginTop: 4,
  },
  gameweekContainer: {
    alignItems: 'flex-end',
  },
  gameweekBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 4,
  },
  deadline: {
    fontSize: 11,
  },
  cardContainer: {
    marginBottom: 4,
  },
  card: {
    marginHorizontal: 0, // Override default margin since we're using cardContainer
  },
  bottomSpacer: {
    height: 20,
  },
});

export default DashboardScreen;