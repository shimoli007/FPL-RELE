import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Text, Button, LoadingSpinner, Input } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useWebSocketEvent } from '@/services/websocket';

interface ComparisonPlayer {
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
  selectedBy: number;
  ppg: number;
  minutes: number;
  
  // Advanced Analytics
  performance: {
    goals: number;
    assists: number;
    cleanSheets: number;
    saves: number;
    bonus: number;
    bps: number; // Bonus Points System
  };
  
  expected: {
    xG: number;
    xA: number;
    xGI: number; // Expected Goal Involvements
    xCS: number; // Expected Clean Sheets
    xSaves: number;
  };
  
  efficiency: {
    pointsPerPrice: number;
    pointsPerMinute: number;
    transferEfficiency: number;
    consistency: number; // Coefficient of variation
  };
  
  risk: {
    injuryProneness: number;
    rotationRisk: number;
    priceVolatility: number;
    suspensionRisk: number;
  };
  
  fixtures: {
    next5FDR: number; // Fixture Difficulty Rating
    home: number;
    away: number;
    blanks: number;
    doubles: number;
  };
  
  trends: {
    momentum: number;
    formTrend: number[];
    ownership: number[];
    priceChanges: number[];
  };
}

interface RadarChartData {
  metrics: string[];
  player1: number[];
  player2: number[];
  player3?: number[];
}

const { width, height } = Dimensions.get('window');

const PlayerComparisonScreen: React.FC = () => {
  const { theme } = useTheme();
  
  const [selectedPlayers, setSelectedPlayers] = useState<ComparisonPlayer[]>([]);
  const [allPlayers, setAllPlayers] = useState<ComparisonPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'advanced' | 'radar' | 'trends'>('overview');
  
  const fadeAnimation = React.useRef(new Animated.Value(1)).current;

  // WebSocket for real-time updates
  useWebSocketEvent('player_comparison_update', useCallback((data: ComparisonPlayer[]) => {
    setAllPlayers(data);
    setLoading(false);
  }, []));

  useEffect(() => {
    loadPlayersData();
  }, []);

  const loadPlayersData = async () => {
    setLoading(true);
    
    try {
      // Mock advanced player data
      const mockPlayers: ComparisonPlayer[] = [
        {
          id: 1,
          webName: 'Haaland',
          fullName: 'Erling Haaland',
          team: { id: 1, name: 'Manchester City', shortName: 'MCI', color: '#6CABDD' },
          position: 'FWD',
          price: 14.2,
          points: 189,
          form: 9.2,
          selectedBy: 58.4,
          ppg: 7.1,
          minutes: 2280,
          performance: {
            goals: 21,
            assists: 5,
            cleanSheets: 0,
            saves: 0,
            bonus: 38,
            bps: 542,
          },
          expected: {
            xG: 19.8,
            xA: 4.2,
            xGI: 24.0,
            xCS: 0,
            xSaves: 0,
          },
          efficiency: {
            pointsPerPrice: 13.31,
            pointsPerMinute: 0.083,
            transferEfficiency: 95.2,
            consistency: 0.34,
          },
          risk: {
            injuryProneness: 3.2,
            rotationRisk: 1.8,
            priceVolatility: 2.1,
            suspensionRisk: 2.5,
          },
          fixtures: {
            next5FDR: 2.8,
            home: 14,
            away: 12,
            blanks: 1,
            doubles: 2,
          },
          trends: {
            momentum: 8.7,
            formTrend: [6, 8, 9, 10, 9, 8, 11],
            ownership: [45, 48, 52, 55, 58],
            priceChanges: [0, 0.1, 0.1, 0.2, 0],
          },
        },
        {
          id: 2,
          webName: 'Salah',
          fullName: 'Mohamed Salah',
          team: { id: 2, name: 'Liverpool', shortName: 'LIV', color: '#C8102E' },
          position: 'MID',
          price: 12.8,
          points: 178,
          form: 8.6,
          selectedBy: 42.1,
          ppg: 6.4,
          minutes: 2520,
          performance: {
            goals: 16,
            assists: 9,
            cleanSheets: 0,
            saves: 0,
            bonus: 32,
            bps: 489,
          },
          expected: {
            xG: 15.2,
            xA: 8.7,
            xGI: 23.9,
            xCS: 0,
            xSaves: 0,
          },
          efficiency: {
            pointsPerPrice: 13.91,
            pointsPerMinute: 0.071,
            transferEfficiency: 89.4,
            consistency: 0.41,
          },
          risk: {
            injuryProneness: 2.8,
            rotationRisk: 1.2,
            priceVolatility: 1.8,
            suspensionRisk: 3.1,
          },
          fixtures: {
            next5FDR: 3.2,
            home: 13,
            away: 13,
            blanks: 0,
            doubles: 1,
          },
          trends: {
            momentum: 8.1,
            formTrend: [7, 9, 8, 7, 9, 10, 8],
            ownership: [38, 39, 41, 42, 42],
            priceChanges: [0, 0, -0.1, 0, 0.1],
          },
        },
      ];

      await new Promise(resolve => setTimeout(resolve, 1000));
      setAllPlayers(mockPlayers);
    } catch (error) {
      console.error('Failed to load players:', error);
    } finally {
      setLoading(false);
    }
  };

  // Memoized filtered players for search performance
  const filteredPlayers = useMemo(() => {
    if (!searchQuery.trim()) return allPlayers.slice(0, 20); // Limit for performance
    
    return allPlayers.filter(player =>
      player.webName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      player.team.shortName.toLowerCase().includes(searchQuery.toLowerCase())
    ).slice(0, 10);
  }, [allPlayers, searchQuery]);

  const addPlayerToComparison = useCallback((player: ComparisonPlayer) => {
    if (selectedPlayers.length >= 3) return; // Max 3 players
    if (selectedPlayers.find(p => p.id === player.id)) return; // Already selected
    
    setSelectedPlayers(prev => [...prev, player]);
    setSearchQuery('');
    
    // Animate addition
    Animated.sequence([
      Animated.timing(fadeAnimation, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnimation, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  }, [selectedPlayers, fadeAnimation]);

  const removePlayer = useCallback((playerId: number) => {
    setSelectedPlayers(prev => prev.filter(p => p.id !== playerId));
  }, []);

  const getPositionColor = useCallback((position: string) => {
    switch (position) {
      case 'GKP': return theme.colors.fpl?.goalkeeper || '#FFB800';
      case 'DEF': return theme.colors.fpl?.defender || '#00FF87';
      case 'MID': return theme.colors.fpl?.midfielder || '#00D9FF';
      case 'FWD': return theme.colors.fpl?.forward || '#FF004F';
      default: return theme.colors.textSecondary;
    }
  }, [theme]);

  const getMetricColor = useCallback((value: number, max: number, reverse = false) => {
    const normalized = value / max;
    if (reverse) {
      return normalized > 0.7 ? theme.colors.error : 
             normalized > 0.4 ? theme.colors.warning : theme.colors.success;
    }
    return normalized > 0.7 ? theme.colors.success : 
           normalized > 0.4 ? theme.colors.warning : theme.colors.error;
  }, [theme]);

  const renderPlayerSelector = () => (
    <Card style={styles.selectorCard}>
      <Text variant="h6" style={[styles.sectionTitle, { color: theme.colors.text }]}>
        Select Players to Compare (Max 3)
      </Text>
      
      <Input
        placeholder="Search players..."
        value={searchQuery}
        onChangeText={setSearchQuery}
        icon={<Ionicons name="search" size={16} color={theme.colors.textSecondary} />}
        style={styles.searchInput}
      />
      
      {searchQuery && (
        <ScrollView style={styles.searchResults} showsVerticalScrollIndicator={false}>
          {filteredPlayers.map(player => (
            <TouchableOpacity
              key={player.id}
              style={[styles.playerOption, { borderColor: theme.colors.border }]}
              onPress={() => addPlayerToComparison(player)}
            >
              <View style={styles.playerOptionInfo}>
                <Text style={[styles.playerOptionName, { color: theme.colors.text }]}>
                  {player.webName}
                </Text>
                <Text style={[styles.playerOptionDetails, { color: theme.colors.textSecondary }]}>
                  {player.team.shortName} • £{player.price}m • {player.points} pts
                </Text>
              </View>
              <View style={[styles.positionBadge, { backgroundColor: getPositionColor(player.position) }]}>
                <Text style={[styles.positionText, { color: theme.colors.background }]}>
                  {player.position}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </Card>
  );

  const renderSelectedPlayers = () => (
    <View style={styles.selectedPlayersContainer}>
      {selectedPlayers.map((player, index) => (
        <Animated.View key={player.id} style={[styles.selectedPlayer, { opacity: fadeAnimation }]}>
          <Card style={[styles.selectedPlayerCard, { borderColor: getPositionColor(player.position) }]}>
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => removePlayer(player.id)}
            >
              <Ionicons name="close" size={16} color={theme.colors.error} />
            </TouchableOpacity>
            
            <View style={styles.selectedPlayerHeader}>
              <Text style={[styles.selectedPlayerName, { color: theme.colors.text }]} numberOfLines={1}>
                {player.webName}
              </Text>
              <View style={[styles.positionBadge, { backgroundColor: getPositionColor(player.position) }]}>
                <Text style={[styles.positionText, { color: theme.colors.background }]}>
                  {player.position}
                </Text>
              </View>
            </View>
            
            <Text style={[styles.selectedPlayerTeam, { color: theme.colors.textSecondary }]}>
              {player.team.shortName} • £{player.price}m
            </Text>
            
            <View style={styles.quickStats}>
              <Text style={[styles.quickStat, { color: theme.colors.text }]}>
                {player.points} pts
              </Text>
              <Text style={[styles.quickStat, { color: theme.colors.primary }]}>
                {player.ppg.toFixed(1)} ppg
              </Text>
            </View>
          </Card>
        </Animated.View>
      ))}
    </View>
  );

  const renderTabBar = () => (
    <View style={styles.tabBar}>
      {[
        { key: 'overview', label: 'Overview', icon: 'stats-chart' },
        { key: 'advanced', label: 'Advanced', icon: 'analytics' },
        { key: 'radar', label: 'Radar', icon: 'radio' },
        { key: 'trends', label: 'Trends', icon: 'trending-up' },
      ].map(tab => (
        <TouchableOpacity
          key={tab.key}
          style={[
            styles.tab,
            {
              backgroundColor: activeTab === tab.key ? theme.colors.primary : 'transparent',
              borderColor: theme.colors.border,
            },
          ]}
          onPress={() => setActiveTab(tab.key as typeof activeTab)}
        >
          <Ionicons
            name={tab.icon as any}
            size={16}
            color={activeTab === tab.key ? theme.colors.background : theme.colors.text}
          />
          <Text
            style={[
              styles.tabText,
              {
                color: activeTab === tab.key ? theme.colors.background : theme.colors.text,
                fontWeight: activeTab === tab.key ? '600' : '400',
              },
            ]}
          >
            {tab.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderOverviewComparison = () => (
    <Card style={styles.comparisonCard}>
      <Text variant="h6" style={[styles.sectionTitle, { color: theme.colors.text }]}>
        Performance Overview
      </Text>
      
      <View style={styles.metricsTable}>
        <View style={styles.tableHeader}>
          <View style={styles.metricNameColumn}>
            <Text style={[styles.tableHeaderText, { color: theme.colors.textSecondary }]}>
              Metric
            </Text>
          </View>
          {selectedPlayers.map(player => (
            <View key={player.id} style={styles.playerColumn}>
              <Text style={[styles.tableHeaderText, { color: getPositionColor(player.position) }]} numberOfLines={1}>
                {player.webName}
              </Text>
            </View>
          ))}
        </View>
        
        {[
          { key: 'points', label: 'Total Points', getValue: (p: ComparisonPlayer) => p.points },
          { key: 'ppg', label: 'Points/Game', getValue: (p: ComparisonPlayer) => p.ppg.toFixed(1) },
          { key: 'price', label: 'Price', getValue: (p: ComparisonPlayer) => `£${p.price}m` },
          { key: 'form', label: 'Form', getValue: (p: ComparisonPlayer) => p.form.toFixed(1) },
          { key: 'selected', label: 'Ownership', getValue: (p: ComparisonPlayer) => `${p.selectedBy.toFixed(1)}%` },
          { key: 'efficiency', label: 'Pts/£', getValue: (p: ComparisonPlayer) => p.efficiency.pointsPerPrice.toFixed(2) },
        ].map(metric => (
          <View key={metric.key} style={styles.tableRow}>
            <View style={styles.metricNameColumn}>
              <Text style={[styles.metricName, { color: theme.colors.text }]}>
                {metric.label}
              </Text>
            </View>
            {selectedPlayers.map(player => {
              const value = metric.getValue(player);
              const isNumeric = typeof value === 'number' || !isNaN(parseFloat(value.toString()));
              
              return (
                <View key={player.id} style={styles.playerColumn}>
                  <Text
                    style={[
                      styles.metricValue,
                      {
                        color: isNumeric && metric.key === 'points' 
                          ? theme.colors.success 
                          : theme.colors.text,
                        fontWeight: '600',
                      },
                    ]}
                  >
                    {value}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </Card>
  );

  const renderAdvancedComparison = () => (
    <Card style={styles.comparisonCard}>
      <Text variant="h6" style={[styles.sectionTitle, { color: theme.colors.text }]}>
        Advanced Analytics
      </Text>
      
      <View style={styles.advancedGrid}>
        {selectedPlayers.map(player => (
          <View key={player.id} style={styles.advancedPlayerCard}>
            <Text style={[styles.advancedPlayerName, { color: getPositionColor(player.position) }]}>
              {player.webName}
            </Text>
            
            <View style={styles.advancedMetrics}>
              <View style={styles.metricGroup}>
                <Text style={[styles.metricGroupTitle, { color: theme.colors.text }]}>Expected</Text>
                <Text style={[styles.advancedMetric, { color: theme.colors.textSecondary }]}>
                  xG: {player.expected.xG.toFixed(1)}
                </Text>
                <Text style={[styles.advancedMetric, { color: theme.colors.textSecondary }]}>
                  xA: {player.expected.xA.toFixed(1)}
                </Text>
                <Text style={[styles.advancedMetric, { color: theme.colors.textSecondary }]}>
                  xGI: {player.expected.xGI.toFixed(1)}
                </Text>
              </View>
              
              <View style={styles.metricGroup}>
                <Text style={[styles.metricGroupTitle, { color: theme.colors.text }]}>Risk</Text>
                <Text style={[styles.advancedMetric, { color: theme.colors.textSecondary }]}>
                  Injury: {player.risk.injuryProneness.toFixed(1)}/10
                </Text>
                <Text style={[styles.advancedMetric, { color: theme.colors.textSecondary }]}>
                  Rotation: {player.risk.rotationRisk.toFixed(1)}/10
                </Text>
                <Text style={[styles.advancedMetric, { color: theme.colors.textSecondary }]}>
                  Volatility: {player.risk.priceVolatility.toFixed(1)}/10
                </Text>
              </View>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <LoadingSpinner size="large" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
        {renderPlayerSelector()}
        
        {selectedPlayers.length > 0 && (
          <>
            {renderSelectedPlayers()}
            {renderTabBar()}
            
            {selectedPlayers.length >= 2 && (
              <>
                {activeTab === 'overview' && renderOverviewComparison()}
                {activeTab === 'advanced' && renderAdvancedComparison()}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  selectorCard: {
    margin: 16,
    padding: 16,
  },
  sectionTitle: {
    marginBottom: 16,
    fontSize: 18,
    fontWeight: '600',
  },
  searchInput: {
    marginBottom: 16,
  },
  searchResults: {
    maxHeight: 200,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  playerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderBottomWidth: 1,
  },
  playerOptionInfo: {
    flex: 1,
  },
  playerOptionName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  playerOptionDetails: {
    fontSize: 12,
  },
  positionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  positionText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  selectedPlayersContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
  },
  selectedPlayer: {
    flex: 1,
  },
  selectedPlayerCard: {
    padding: 12,
    borderWidth: 2,
    position: 'relative',
  },
  removeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 1,
  },
  selectedPlayerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  selectedPlayerName: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  selectedPlayerTeam: {
    fontSize: 12,
    marginBottom: 8,
  },
  quickStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  quickStat: {
    fontSize: 12,
    fontWeight: '500',
  },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: 'transparent',
    borderRadius: 8,
    gap: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  tabText: {
    fontSize: 11,
  },
  comparisonCard: {
    margin: 16,
    padding: 16,
  },
  metricsTable: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f8f9fa',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  metricNameColumn: {
    flex: 2,
    justifyContent: 'center',
  },
  playerColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  metricName: {
    fontSize: 13,
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 13,
    textAlign: 'center',
  },
  advancedGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  advancedPlayerCard: {
    flex: 1,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
  },
  advancedPlayerName: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  advancedMetrics: {
    gap: 12,
  },
  metricGroup: {
    alignItems: 'center',
  },
  metricGroupTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  advancedMetric: {
    fontSize: 11,
    textAlign: 'center',
  },
});

export default PlayerComparisonScreen;