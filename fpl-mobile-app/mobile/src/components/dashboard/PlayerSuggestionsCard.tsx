import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, LoadingSpinner, Button } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useWebSocketEvent } from '@/services/websocket';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentGameweek } from '@/store/slices/fplSlice';
import { monteCarloEngine, type PlayerMetrics, type ModelOutput } from '@/services/quantModels';
import { dataCache, realTimeStreamer } from '@/services/dataCache';

interface PlayerSuggestion {
  id: number;
  webName: string;
  fullName: string;
  team: {
    id: number;
    name: string;
    shortName: string;
  };
  position: 'GKP' | 'DEF' | 'MID' | 'FWD';
  price: number;
  points: number;
  form: number;
  selectedBy: number;
  ppg: number; // Points per game
  roi: number; // Return on investment
  upcomingFixtures: {
    opponent: string;
    difficulty: 1 | 2 | 3 | 4 | 5;
    isHome: boolean;
  }[];
  aiScore: number;
  aiReason: string;
  priceChange: number;
  transfersIn: number;
  transfersOut: number;
  recommendation: 'buy' | 'sell' | 'hold';
}

interface PlayerSuggestionsCardProps {
  onPress?: () => void;
  onPlayerPress?: (player: PlayerSuggestion) => void;
  style?: any;
}

const PlayerSuggestionsCard: React.FC<PlayerSuggestionsCardProps> = ({
  onPress,
  onPlayerPress,
  style,
}) => {
  const { theme } = useTheme();
  const currentGameweek = useAppSelector(selectCurrentGameweek);
  
  const [suggestions, setSuggestions] = useState<PlayerSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pulseAnimation] = useState(new Animated.Value(1));

  // WebSocket listener for AI recommendations
  useWebSocketEvent('ai_recommendations', (data: PlayerSuggestion[]) => {
    setSuggestions(data);
    setLoading(false);
    setRefreshing(false);
    
    // Trigger pulse animation
    Animated.sequence([
      Animated.timing(pulseAnimation, {
        toValue: 1.05,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(pulseAnimation, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  });

  // Enhanced data loading with caching and real-time updates
  useEffect(() => {
    loadSuggestionsWithCache();
    
    // Subscribe to real-time updates
    const subscriptionId = realTimeStreamer.subscribe(
      ['ai_recommendations', 'player_points_update', 'price_change'],
      (update) => {
        if (update.type === 'ai_recommendations') {
          setSuggestions(update.data);
          setLoading(false);
          setRefreshing(false);
        }
      },
      { maxUpdatesPerSecond: 5, priority: 'high' }
    );
    
    return () => {
      realTimeStreamer.unsubscribe(subscriptionId);
    };
  }, []);
  
  const loadSuggestionsWithCache = async () => {
    const cacheKey = 'player_suggestions_enhanced';
    
    const cachedSuggestions = await dataCache.get<PlayerSuggestion[]>(
      cacheKey,
      async () => await generateEnhancedSuggestions(),
      { ttl: 2 * 60 * 1000, priority: 'high' } // 2 minute cache
    );
    
    if (cachedSuggestions) {
      setSuggestions(cachedSuggestions);
      setLoading(false);
    }
  };
  
  const generateEnhancedSuggestions = async (): Promise<PlayerSuggestion[]> => {
    // Mock data enhanced with quantitative models
    const mockSuggestions: PlayerSuggestion[] = [
      {
        id: 1,
        webName: 'Haaland',
        fullName: 'Erling Haaland',
        team: { id: 1, name: 'Manchester City', shortName: 'MCI' },
        position: 'FWD',
        price: 14.2,
        points: 156,
        form: 8.4,
        selectedBy: 62.3,
        ppg: 6.5,
        roi: 11.0,
        upcomingFixtures: [
          { opponent: 'BUR', difficulty: 2, isHome: true },
          { opponent: 'ARS', difficulty: 4, isHome: false },
          { opponent: 'LIV', difficulty: 5, isHome: true },
        ],
        aiScore: 9.2,
        aiReason: 'Excellent form with easy fixtures coming up. Price rise expected.',
        priceChange: 0.1,
        transfersIn: 45000,
        transfersOut: 12000,
        recommendation: 'buy',
      },
      {
        id: 2,
        webName: 'Palmer',
        fullName: 'Cole Palmer',
        team: { id: 2, name: 'Chelsea', shortName: 'CHE' },
        position: 'MID',
        price: 6.1,
        points: 89,
        form: 7.2,
        selectedBy: 24.8,
        ppg: 4.2,
        roi: 14.6,
        upcomingFixtures: [
          { opponent: 'SHU', difficulty: 2, isHome: true },
          { opponent: 'BUR', difficulty: 2, isHome: false },
          { opponent: 'NEW', difficulty: 3, isHome: true },
        ],
        aiScore: 8.7,
        aiReason: 'Great value pick with consistent returns and favorable fixtures.',
        priceChange: 0.0,
        transfersIn: 32000,
        transfersOut: 8000,
        recommendation: 'buy',
      },
      {
        id: 3,
        webName: 'Richarlison',
        fullName: 'Richarlison',
        team: { id: 3, name: 'Tottenham', shortName: 'TOT' },
        position: 'FWD',
        price: 7.8,
        points: 45,
        form: 2.1,
        selectedBy: 8.4,
        ppg: 2.3,
        roi: 5.8,
        upcomingFixtures: [
          { opponent: 'MCI', difficulty: 5, isHome: false },
          { opponent: 'ARS', difficulty: 4, isHome: true },
          { opponent: 'LIV', difficulty: 5, isHome: false },
        ],
        aiScore: 3.2,
        aiReason: 'Poor form with difficult fixtures ahead. Consider selling.',
        priceChange: -0.1,
        transfersIn: 5000,
        transfersOut: 28000,
        recommendation: 'sell',
      },
    ];

    // Enhance suggestions with quantitative models
    const enhancedSuggestions = await Promise.all(
      mockSuggestions.map(async (player) => {
        try {
          // Convert to PlayerMetrics format for quantitative analysis
          const playerMetrics: PlayerMetrics = {
            id: player.id,
            webName: player.webName,
            position: player.position,
            price: player.price,
            points: player.points,
            form: player.form,
            minutes: 2280, // Mock minutes
            goals: player.position === 'FWD' ? 21 : 8,
            assists: 5,
            cleanSheets: player.position === 'DEF' || player.position === 'GKP' ? 12 : 0,
            saves: player.position === 'GKP' ? 85 : 0,
            selectedBy: player.selectedBy,
            transfersIn: player.transfersIn,
            transfersOut: player.transfersOut,
            influence: 800,
            creativity: 600,
            threat: 900,
            ictIndex: 2300,
            expectedGoals: player.upcomingFixtures.length * 0.3,
            expectedAssists: player.upcomingFixtures.length * 0.2,
            expectedGoalInvolvements: player.upcomingFixtures.length * 0.5,
          };
          
          // Run Monte Carlo simulation
          const modelOutput = monteCarloEngine.simulatePlayerPerformance(
            playerMetrics,
            player.upcomingFixtures.map(fixture => ({
              gameweek: 23,
              opponent: fixture.opponent,
              isHome: fixture.isHome,
              difficulty: fixture.difficulty,
              strength: 6 - fixture.difficulty,
            })),
            { volatility: 0.2, meanReversion: 0.1 }
          );
          
          // Update AI score based on quantitative model
          const enhancedAIScore = Math.min(Math.max(
            (modelOutput.expectedPoints * 0.4) + 
            (modelOutput.sharpeRatio * 2) + 
            ((1 - modelOutput.variance) * 3),
            1.0
          ), 10.0);
          
          return {
            ...player,
            aiScore: enhancedAIScore,
            expectedPoints: modelOutput.expectedPoints,
            aiReason: `${player.aiReason} (Confidence: ${(modelOutput.confidence * 100).toFixed(0)}%, Sharpe: ${modelOutput.sharpeRatio.toFixed(2)})`,
          };
        } catch (error) {
          console.warn('Failed to enhance player with quant models:', error);
          return player;
        }
      })
    );

    return enhancedSuggestions;
  };

  // Handle refresh with cache invalidation
  const handleRefresh = async () => {
    setRefreshing(true);
    
    // Invalidate cache
    dataCache.invalidate('player_suggestions');
    
    // Reload with fresh data
    await loadSuggestionsWithCache();
  };

  const getPositionColor = (position: PlayerSuggestion['position']) => {
    switch (position) {
      case 'GKP':
        return theme.colors.fpl.goalkeeper;
      case 'DEF':
        return theme.colors.fpl.defender;
      case 'MID':
        return theme.colors.fpl.midfielder;
      case 'FWD':
        return theme.colors.fpl.forward;
      default:
        return theme.colors.textSecondary;
    }
  };

  const getRecommendationColor = (recommendation: PlayerSuggestion['recommendation']) => {
    switch (recommendation) {
      case 'buy':
        return theme.colors.success;
      case 'sell':
        return theme.colors.error;
      case 'hold':
        return theme.colors.warning;
      default:
        return theme.colors.textSecondary;
    }
  };

  const getRecommendationIcon = (recommendation: PlayerSuggestion['recommendation']) => {
    switch (recommendation) {
      case 'buy':
        return 'arrow-up-circle';
      case 'sell':
        return 'arrow-down-circle';
      case 'hold':
        return 'pause-circle';
      default:
        return 'help-circle';
    }
  };

  const getDifficultyColor = (difficulty: number) => {
    if (difficulty <= 2) return theme.colors.success;
    if (difficulty <= 3) return theme.colors.warning;
    return theme.colors.error;
  };


  const renderAIBadge = () => (
    <Animated.View
      style={[
        styles.aiBadge,
        { backgroundColor: theme.colors.primary },
        { transform: [{ scale: pulseAnimation }] },
      ]}
    >
      <Ionicons name="sparkles" size={12} color={theme.colors.background} />
      <Text style={[styles.aiText, { color: theme.colors.background }]}>
        AI
      </Text>
    </Animated.View>
  );

  const renderPlayerSuggestion = (player: PlayerSuggestion, index: number) => (
    <TouchableOpacity
      key={player.id}
      style={[
        styles.playerContainer,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
      onPress={() => onPlayerPress?.(player)}
    >
      <View style={styles.playerHeader}>
        <View style={styles.playerInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.playerName, { color: theme.colors.text }]} numberOfLines={1}>
              {player.webName}
            </Text>
            <View style={[styles.positionBadge, { backgroundColor: getPositionColor(player.position) }]}>
              <Text style={[styles.positionText, { color: theme.colors.background }]}>
                {player.position}
              </Text>
            </View>
          </View>
          <Text style={[styles.teamName, { color: theme.colors.textSecondary }]}>
            {player.team.shortName} • £{player.price}m
          </Text>
        </View>
        
        <View style={styles.recommendationContainer}>
          <Ionicons
            name={getRecommendationIcon(player.recommendation)}
            size={24}
            color={getRecommendationColor(player.recommendation)}
          />
          <Text
            style={[
              styles.recommendationText,
              { color: getRecommendationColor(player.recommendation) },
            ]}
          >
            {player.recommendation.toUpperCase()}
          </Text>
        </View>
      </View>
      
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {player.points}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Points
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {player.form.toFixed(1)}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Form
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {player.ppg.toFixed(1)}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            PPG
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.success }]}>
            {player.aiScore.toFixed(1)}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            AI Score
          </Text>
        </View>
      </View>
      
      <View style={styles.fixturesContainer}>
        <Text style={[styles.fixturesLabel, { color: theme.colors.textSecondary }]}>
          Next 3 fixtures:
        </Text>
        <View style={styles.fixtures}>
          {player.upcomingFixtures.slice(0, 3).map((fixture, idx) => (
            <View key={idx} style={styles.fixture}>
              <Text style={[styles.fixtureText, { color: theme.colors.text }]}>
                {fixture.isHome ? 'vs' : '@'} {fixture.opponent}
              </Text>
              <View style={[
                styles.difficultyBadge,
                { backgroundColor: getDifficultyColor(fixture.difficulty) }
              ]}>
                <Text style={[styles.difficultyText, { color: theme.colors.background }]}>
                  {fixture.difficulty}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      
      <View style={styles.aiReasonContainer}>
        <Text style={[styles.aiReason, { color: theme.colors.textSecondary }]} numberOfLines={2}>
          💡 {player.aiReason}
        </Text>
      </View>
      
      {player.priceChange !== 0 && (
        <View style={styles.priceChangeContainer}>
          <Ionicons
            name={player.priceChange > 0 ? 'trending-up' : 'trending-down'}
            size={16}
            color={player.priceChange > 0 ? theme.colors.success : theme.colors.error}
          />
          <Text style={[
            styles.priceChangeText,
            { color: player.priceChange > 0 ? theme.colors.success : theme.colors.error }
          ]}>
            £{player.priceChange > 0 ? '+' : ''}{player.priceChange}m expected
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons
            name="bulb"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            AI Player Suggestions
          </Text>
          {renderAIBadge()}
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons
            name="bulb"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            AI Player Suggestions
          </Text>
          {renderAIBadge()}
        </View>
        
        <TouchableOpacity onPress={handleRefresh} disabled={refreshing}>
          <Ionicons
            name="refresh"
            size={20}
            color={refreshing ? theme.colors.textSecondary : theme.colors.primary}
          />
        </TouchableOpacity>
      </View>

      {currentGameweek && (
        <Text variant="caption" color="textSecondary" style={styles.gameweekText}>
          Recommendations for {currentGameweek.name}
        </Text>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.suggestionsContainer}
      >
        {suggestions.map(renderPlayerSuggestion)}
      </ScrollView>

      {suggestions.length > 0 && (
        <View style={styles.footer}>
          <Button
            title="View All Suggestions"
            variant="outline"
            size="small"
            onPress={onPress}
            style={styles.viewAllButton}
          />
        </View>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 12,
    marginLeft: 8,
  },
  aiText: {
    fontSize: 10,
    fontWeight: 'bold',
    marginLeft: 2,
  },
  gameweekText: {
    marginBottom: 12,
  },
  suggestionsContainer: {
    paddingRight: 16,
  },
  playerContainer: {
    width: 280,
    marginRight: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  playerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  playerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  playerName: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  positionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  positionText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  teamName: {
    fontSize: 12,
  },
  recommendationContainer: {
    alignItems: 'center',
    marginLeft: 12,
  },
  recommendationText: {
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 2,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  statLabel: {
    fontSize: 10,
    marginTop: 2,
  },
  fixturesContainer: {
    marginBottom: 12,
  },
  fixturesLabel: {
    fontSize: 12,
    marginBottom: 6,
  },
  fixtures: {
    flexDirection: 'row',
    gap: 8,
  },
  fixture: {
    alignItems: 'center',
    flex: 1,
  },
  fixtureText: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 4,
  },
  difficultyBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  aiReasonContainer: {
    marginBottom: 8,
  },
  aiReason: {
    fontSize: 12,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  priceChangeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  priceChangeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  loading: {
    paddingVertical: 40,
  },
  footer: {
    marginTop: 12,
    alignItems: 'center',
  },
  viewAllButton: {
    minWidth: 150,
  },
});

export default PlayerSuggestionsCard;