import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, LoadingSpinner, Button, Input } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useWebSocketEvent } from '@/services/websocket';

interface DifferentialPlayer {
  id: number;
  webName: string;
  fullName: string;
  team: {
    id: number;
    name: string;
    shortName: string;
    color: string;
  };
  position: 'GKP' | 'DEF' | 'MID' | 'FWD';
  price: number;
  points: number;
  form: number;
  selectedBy: number; // Ownership percentage
  ppg: number;
  expectedPoints: number;
  transfersIn: number;
  transfersOut: number;
  priceChange: number;
  differentialScore: number; // 0-100 quantitative score
  rarity: 'common' | 'rare' | 'legendary'; // Based on ownership + performance
  fixtures: {
    opponent: string;
    difficulty: 1 | 2 | 3 | 4 | 5;
    isHome: boolean;
    gameweek: number;
  }[];
  analytics: {
    xG: number; // Expected Goals
    xA: number; // Expected Assists
    xGI: number; // Expected Goal Involvements
    roi: number; // Return on Investment
    sharpeRatio: number; // Risk-adjusted returns
    beta: number; // Price volatility vs market
    momentum: number; // Recent performance trend
    efficiency: number; // Points per minute
  };
}

interface DifferentialFinderProps {
  maxOwnership?: number;
  minPrice?: number;
  maxPrice?: number;
  positions?: string[];
  onPlayerPress?: (player: DifferentialPlayer) => void;
  style?: any;
}

const { width } = Dimensions.get('window');

const DifferentialFinder: React.FC<DifferentialFinderProps> = ({
  maxOwnership = 15.0,
  minPrice = 4.0,
  maxPrice = 15.0,
  positions = ['GKP', 'DEF', 'MID', 'FWD'],
  onPlayerPress,
  style,
}) => {
  const { theme } = useTheme();
  
  const [players, setPlayers] = useState<DifferentialPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filters, setFilters] = useState({
    maxOwnership,
    minPrice,
    maxPrice,
    positions,
    minDifferentialScore: 60,
  });
  
  const [sortBy, setSortBy] = useState<'differentialScore' | 'expectedPoints' | 'roi' | 'sharpeRatio'>('differentialScore');
  const [searchQuery, setSearchQuery] = useState('');
  
  const pulseAnimation = React.useRef(new Animated.Value(1)).current;

  // WebSocket listener for real-time differential updates
  useWebSocketEvent('differential_update', useCallback((data: DifferentialPlayer[]) => {
    setPlayers(data);
    setLoading(false);
    setRefreshing(false);
    
    // Animate update
    Animated.sequence([
      Animated.timing(pulseAnimation, {
        toValue: 1.05,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(pulseAnimation, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  }, []));

  // Load differential players with quantitative analysis
  useEffect(() => {
    loadDifferentialPlayers();
  }, [filters]);

  const loadDifferentialPlayers = async () => {
    setLoading(true);
    
    try {
      // Mock data with advanced quantitative metrics
      const mockPlayers: DifferentialPlayer[] = [
        {
          id: 1,
          webName: 'Mitoma',
          fullName: 'Kaoru Mitoma',
          team: { id: 1, name: 'Brighton', shortName: 'BHA', color: '#0057B8' },
          position: 'MID',
          price: 6.8,
          points: 89,
          form: 7.2,
          selectedBy: 8.4, // Low ownership = differential
          ppg: 4.8,
          expectedPoints: 6.2,
          transfersIn: 12000,
          transfersOut: 5000,
          priceChange: 0.1,
          differentialScore: 87.3,
          rarity: 'legendary',
          fixtures: [
            { opponent: 'SHU', difficulty: 2, isHome: true, gameweek: 23 },
            { opponent: 'EVE', difficulty: 3, isHome: false, gameweek: 24 },
            { opponent: 'MUN', difficulty: 4, isHome: true, gameweek: 25 },
          ],
          analytics: {
            xG: 0.31,
            xA: 0.42,
            xGI: 0.73,
            roi: 13.1,
            sharpeRatio: 1.84,
            beta: 0.92,
            momentum: 8.4,
            efficiency: 0.038,
          },
        },
        {
          id: 2,
          webName: 'Areola',
          fullName: 'Alphonse Areola',
          team: { id: 2, name: 'West Ham', shortName: 'WHU', color: '#7A263A' },
          position: 'GKP',
          price: 4.6,
          points: 78,
          form: 5.8,
          selectedBy: 3.2, // Ultra-low ownership
          ppg: 3.9,
          expectedPoints: 4.5,
          transfersIn: 8000,
          transfersOut: 3000,
          priceChange: 0.0,
          differentialScore: 76.8,
          rarity: 'rare',
          fixtures: [
            { opponent: 'BUR', difficulty: 2, isHome: true, gameweek: 23 },
            { opponent: 'ARS', difficulty: 5, isHome: false, gameweek: 24 },
            { opponent: 'BRE', difficulty: 3, isHome: true, gameweek: 25 },
          ],
          analytics: {
            xG: 0.0,
            xA: 0.02,
            xGI: 0.02,
            roi: 17.0,
            sharpeRatio: 2.12,
            beta: 0.68,
            momentum: 6.2,
            efficiency: 0.041,
          },
        },
        {
          id: 3,
          webName: 'Bowen',
          fullName: 'Jarrod Bowen',
          team: { id: 2, name: 'West Ham', shortName: 'WHU', color: '#7A263A' },
          position: 'MID',
          price: 7.9,
          points: 94,
          form: 6.8,
          selectedBy: 12.1,
          ppg: 4.4,
          expectedPoints: 5.8,
          transfersIn: 15000,
          transfersOut: 8000,
          priceChange: 0.0,
          differentialScore: 71.5,
          rarity: 'rare',
          fixtures: [
            { opponent: 'BUR', difficulty: 2, isHome: true, gameweek: 23 },
            { opponent: 'ARS', difficulty: 5, isHome: false, gameweek: 24 },
            { opponent: 'BRE', difficulty: 3, isHome: true, gameweek: 25 },
          ],
          analytics: {
            xG: 0.28,
            xA: 0.35,
            xGI: 0.63,
            roi: 11.9,
            sharpeRatio: 1.67,
            beta: 1.12,
            momentum: 7.1,
            efficiency: 0.035,
          },
        },
      ];

      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 800));
      setPlayers(mockPlayers);
    } catch (error) {
      console.error('Failed to load differential players:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Memoized filtered and sorted players for performance
  const filteredPlayers = useMemo(() => {
    let filtered = players.filter(player => {
      const matchesOwnership = player.selectedBy <= filters.maxOwnership;
      const matchesPrice = player.price >= filters.minPrice && player.price <= filters.maxPrice;
      const matchesPosition = filters.positions.includes(player.position);
      const matchesScore = player.differentialScore >= filters.minDifferentialScore;
      const matchesSearch = searchQuery === '' || 
        player.webName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        player.team.shortName.toLowerCase().includes(searchQuery.toLowerCase());
      
      return matchesOwnership && matchesPrice && matchesPosition && matchesScore && matchesSearch;
    });

    // Sort by selected metric
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'differentialScore':
          return b.differentialScore - a.differentialScore;
        case 'expectedPoints':
          return b.expectedPoints - a.expectedPoints;
        case 'roi':
          return b.analytics.roi - a.analytics.roi;
        case 'sharpeRatio':
          return b.analytics.sharpeRatio - a.analytics.sharpeRatio;
        default:
          return b.differentialScore - a.differentialScore;
      }
    });

    return filtered;
  }, [players, filters, sortBy, searchQuery]);

  const getPositionColor = useCallback((position: DifferentialPlayer['position']) => {
    switch (position) {
      case 'GKP':
        return theme.colors.fpl?.goalkeeper || '#FFB800';
      case 'DEF':
        return theme.colors.fpl?.defender || '#00FF87';
      case 'MID':
        return theme.colors.fpl?.midfielder || '#00D9FF';
      case 'FWD':
        return theme.colors.fpl?.forward || '#FF004F';
      default:
        return theme.colors.textSecondary;
    }
  }, [theme]);

  const getRarityColor = useCallback((rarity: DifferentialPlayer['rarity']) => {
    switch (rarity) {
      case 'legendary':
        return '#FFD700';
      case 'rare':
        return '#9C27B0';
      case 'common':
        return '#607D8B';
      default:
        return theme.colors.textSecondary;
    }
  }, [theme]);

  const getDifficultyColor = useCallback((difficulty: number) => {
    if (difficulty <= 2) return theme.colors.success;
    if (difficulty <= 3) return theme.colors.warning;
    return theme.colors.error;
  }, [theme]);

  const renderSortOptions = () => (
    <View style={styles.sortContainer}>
      <Text style={[styles.sortLabel, { color: theme.colors.textSecondary }]}>
        Sort by:
      </Text>
      <View style={styles.sortButtons}>
        {[
          { key: 'differentialScore', label: 'Diff Score' },
          { key: 'expectedPoints', label: 'xPoints' },
          { key: 'roi', label: 'ROI' },
          { key: 'sharpeRatio', label: 'Sharpe' },
        ].map((option) => (
          <TouchableOpacity
            key={option.key}
            style={[
              styles.sortButton,
              {
                backgroundColor: sortBy === option.key ? theme.colors.primary : theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => setSortBy(option.key as typeof sortBy)}
          >
            <Text
              style={[
                styles.sortButtonText,
                {
                  color: sortBy === option.key ? theme.colors.background : theme.colors.text,
                  fontWeight: sortBy === option.key ? '600' : '400',
                },
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderPlayerCard = ({ item: player }: { item: DifferentialPlayer }) => (
    <Animated.View style={{ transform: [{ scale: pulseAnimation }] }}>
      <TouchableOpacity
        style={[
          styles.playerCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: getRarityColor(player.rarity),
            borderWidth: player.rarity === 'legendary' ? 2 : 1,
          },
        ]}
        onPress={() => onPlayerPress?.(player)}
      >
        <View style={styles.cardHeader}>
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
          
          <View style={styles.scoreContainer}>
            <Text style={[styles.differentialScore, { color: getRarityColor(player.rarity) }]}>
              {player.differentialScore.toFixed(1)}
            </Text>
            <Text style={[styles.scoreLabel, { color: theme.colors.textSecondary }]}>
              DIFF SCORE
            </Text>
          </View>
        </View>

        <View style={styles.metricsGrid}>
          <View style={styles.metricItem}>
            <Text style={[styles.metricValue, { color: theme.colors.text }]}>
              {player.selectedBy.toFixed(1)}%
            </Text>
            <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
              Owned
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricValue, { color: theme.colors.primary }]}>
              {player.expectedPoints.toFixed(1)}
            </Text>
            <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
              xPts
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricValue, { color: theme.colors.success }]}>
              {player.analytics.roi.toFixed(1)}%
            </Text>
            <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
              ROI
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricValue, { color: theme.colors.warning }]}>
              {player.analytics.sharpeRatio.toFixed(2)}
            </Text>
            <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
              Sharpe
            </Text>
          </View>
        </View>

        <View style={styles.analyticsContainer}>
          <View style={styles.analyticsRow}>
            <Text style={[styles.analyticsLabel, { color: theme.colors.textSecondary }]}>
              xG/xA: {player.analytics.xG.toFixed(2)}/{player.analytics.xA.toFixed(2)}
            </Text>
            <Text style={[styles.analyticsLabel, { color: theme.colors.textSecondary }]}>
              β: {player.analytics.beta.toFixed(2)}
            </Text>
          </View>
        </View>

        <View style={styles.fixturesContainer}>
          <Text style={[styles.fixturesLabel, { color: theme.colors.textSecondary }]}>
            Next 3:
          </Text>
          <View style={styles.fixtures}>
            {player.fixtures.slice(0, 3).map((fixture, idx) => (
              <View key={idx} style={styles.fixture}>
                <Text style={[styles.fixtureText, { color: theme.colors.text }]} numberOfLines={1}>
                  {fixture.isHome ? 'vs' : '@'}{fixture.opponent}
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

        <View style={[styles.rarityBadge, { backgroundColor: getRarityColor(player.rarity) }]}>
          <Ionicons 
            name={player.rarity === 'legendary' ? 'diamond' : player.rarity === 'rare' ? 'star' : 'ellipse'}
            size={12} 
            color={theme.colors.background} 
          />
          <Text style={[styles.rarityText, { color: theme.colors.background }]}>
            {player.rarity.toUpperCase()}
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="diamond" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Differential Finder
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="diamond" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Differential Finder
          </Text>
          <View style={[styles.badge, { backgroundColor: theme.colors.warning }]}>
            <Text style={[styles.badgeText, { color: theme.colors.background }]}>
              BETA
            </Text>
          </View>
        </View>
        
        <TouchableOpacity onPress={() => setRefreshing(true)} disabled={refreshing}>
          <Ionicons
            name="refresh"
            size={20}
            color={refreshing ? theme.colors.textSecondary : theme.colors.primary}
          />
        </TouchableOpacity>
      </View>

      <Input
        placeholder="Search players or teams..."
        value={searchQuery}
        onChangeText={setSearchQuery}
        style={styles.searchInput}
        icon={<Ionicons name="search" size={16} color={theme.colors.textSecondary} />}
      />

      {renderSortOptions()}

      <Text variant="caption" color="textSecondary" style={styles.resultsText}>
        Found {filteredPlayers.length} differential players (≤{filters.maxOwnership}% owned)
      </Text>

      <FlatList
        data={filteredPlayers}
        renderItem={renderPlayerCard}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={loadDifferentialPlayers}
        contentContainerStyle={styles.listContainer}
        numColumns={2}
        columnWrapperStyle={styles.row}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        getItemLayout={(data, index) => ({
          length: 180,
          offset: 180 * Math.floor(index / 2),
          index,
        })}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        windowSize={21}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 16,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginLeft: 8,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  searchInput: {
    marginBottom: 16,
  },
  sortContainer: {
    marginBottom: 16,
  },
  sortLabel: {
    fontSize: 12,
    marginBottom: 8,
  },
  sortButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  sortButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  sortButtonText: {
    fontSize: 11,
  },
  resultsText: {
    marginBottom: 12,
  },
  listContainer: {
    paddingBottom: 20,
  },
  row: {
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  separator: {
    height: 12,
  },
  playerCard: {
    width: (width - 64) / 2,
    padding: 12,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  cardHeader: {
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
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  positionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 6,
  },
  positionText: {
    fontSize: 8,
    fontWeight: 'bold',
  },
  teamName: {
    fontSize: 11,
  },
  scoreContainer: {
    alignItems: 'center',
    marginLeft: 8,
  },
  differentialScore: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  scoreLabel: {
    fontSize: 8,
    fontWeight: '600',
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricLabel: {
    fontSize: 8,
    marginTop: 1,
  },
  analyticsContainer: {
    marginBottom: 12,
  },
  analyticsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  analyticsLabel: {
    fontSize: 10,
  },
  fixturesContainer: {
    marginBottom: 12,
  },
  fixturesLabel: {
    fontSize: 10,
    marginBottom: 4,
  },
  fixtures: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fixture: {
    alignItems: 'center',
    flex: 1,
  },
  fixtureText: {
    fontSize: 9,
    fontWeight: '500',
    marginBottom: 2,
  },
  difficultyBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyText: {
    fontSize: 8,
    fontWeight: 'bold',
  },
  rarityBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 8,
  },
  rarityText: {
    fontSize: 7,
    fontWeight: 'bold',
    marginLeft: 2,
  },
  loading: {
    paddingVertical: 40,
  },
});

export default DifferentialFinder;