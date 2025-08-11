import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, LoadingSpinner } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';

interface FormDataPoint {
  gameweek: number;
  points: number;
  opponent: string;
  isHome: boolean;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  bonus: number;
}

interface PlayerFormData {
  playerId: number;
  playerName: string;
  position: string;
  teamColor: string;
  formData: FormDataPoint[];
  averagePoints: number;
  trendDirection: 'up' | 'down' | 'stable';
}

interface PlayerFormChartProps {
  playerId?: number;
  playerData?: PlayerFormData;
  showInteractivity?: boolean;
  height?: number;
  style?: any;
}

const { width } = Dimensions.get('window');
const CHART_WIDTH = width - 32;
const DEFAULT_HEIGHT = 280;

const PlayerFormChart: React.FC<PlayerFormChartProps> = ({
  playerId = 1,
  playerData,
  showInteractivity = true,
  height = DEFAULT_HEIGHT,
  style,
}) => {
  const { theme } = useTheme();
  
  const [data, setData] = useState<PlayerFormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPoint, setSelectedPoint] = useState<FormDataPoint | null>(null);
  const [chartAnimations, setChartAnimations] = useState<Animated.Value[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  const scrollViewRef = useRef<ScrollView>(null);

  useEffect(() => {
    loadFormData();
  }, [playerId, playerData]);

  const loadFormData = async () => {
    setLoading(true);
    
    try {
      // Use provided data or mock data
      const formData = playerData || {
        playerId: 1,
        playerName: 'Erling Haaland',
        position: 'FWD',
        teamColor: '#6CABDD',
        averagePoints: 7.2,
        trendDirection: 'up' as const,
        formData: [
          { gameweek: 15, points: 2, opponent: 'CRY', isHome: true, minutes: 90, goals: 0, assists: 0, cleanSheets: 0, bonus: 2 },
          { gameweek: 16, points: 6, opponent: 'BHA', isHome: false, minutes: 85, goals: 1, assists: 0, cleanSheets: 0, bonus: 1 },
          { gameweek: 17, points: 12, opponent: 'EVE', isHome: true, minutes: 90, goals: 2, assists: 1, cleanSheets: 0, bonus: 3 },
          { gameweek: 18, points: 8, opponent: 'CHE', isHome: false, minutes: 78, minutes: 78, goals: 1, assists: 0, cleanSheets: 0, bonus: 2 },
          { gameweek: 19, points: 14, opponent: 'BRE', isHome: true, minutes: 90, goals: 3, assists: 0, cleanSheets: 0, bonus: 3 },
          { gameweek: 20, points: 3, opponent: 'WOL', isHome: false, minutes: 65, goals: 0, assists: 1, cleanSheets: 0, bonus: 0 },
          { gameweek: 21, points: 9, opponent: 'ARS', isHome: true, minutes: 90, goals: 1, assists: 1, cleanSheets: 0, bonus: 2 },
          { gameweek: 22, points: 11, opponent: 'BUR', isHome: false, minutes: 82, goals: 2, assists: 0, cleanSheets: 0, bonus: 1 },
        ],
      };

      // Initialize animations for each data point
      const animations = formData.formData.map(() => new Animated.Value(0));
      setChartAnimations(animations);
      setData(formData);
      
      // Animate chart bars in sequence
      const animationSequence = animations.map((anim, index) =>
        Animated.timing(anim, {
          toValue: 1,
          duration: 300,
          delay: index * 100,
          useNativeDriver: true,
        })
      );
      
      Animated.stagger(50, animationSequence).start();
      
    } catch (error) {
      console.error('Failed to load form data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getPointColor = (points: number) => {
    if (points >= 10) return theme.colors.success;
    if (points >= 6) return theme.colors.warning;
    if (points >= 3) return theme.colors.primary;
    return theme.colors.error;
  };

  const getMaxPoints = () => {
    if (!data) return 15;
    return Math.max(...data.formData.map(d => d.points), 10);
  };

  const getBarHeight = (points: number) => {
    const maxPoints = getMaxPoints();
    const chartHeight = height - 120; // Account for labels and padding
    return Math.max((points / maxPoints) * chartHeight, 4);
  };

  const handlePointPress = (point: FormDataPoint, index: number) => {
    if (!showInteractivity) return;
    
    setSelectedPoint(point);
    setSelectedIndex(index);
    
    // Animate selection
    Animated.sequence([
      Animated.timing(chartAnimations[index], {
        toValue: 1.2,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(chartAnimations[index], {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const getTrendIcon = () => {
    if (!data) return 'trending-up';
    switch (data.trendDirection) {
      case 'up': return 'trending-up';
      case 'down': return 'trending-down';
      default: return 'remove';
    }
  };

  const getTrendColor = () => {
    if (!data) return theme.colors.success;
    switch (data.trendDirection) {
      case 'up': return theme.colors.success;
      case 'down': return theme.colors.error;
      default: return theme.colors.textSecondary;
    }
  };

  const renderDetailPanel = () => {
    if (!selectedPoint || !showInteractivity) return null;

    return (
      <Animated.View 
        style={[
          styles.detailPanel, 
          { 
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          }
        ]}
      >
        <View style={styles.detailHeader}>
          <View>
            <Text style={[styles.detailGameweek, { color: theme.colors.text }]}>
              GW{selectedPoint.gameweek}
            </Text>
            <Text style={[styles.detailOpponent, { color: theme.colors.textSecondary }]}>
              {selectedPoint.isHome ? 'vs' : '@'} {selectedPoint.opponent}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setSelectedPoint(null)}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.detailStats}>
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: getPointColor(selectedPoint.points) }]}>
              {selectedPoint.points}
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Points
            </Text>
          </View>
          
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: theme.colors.text }]}>
              {selectedPoint.minutes}'
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Minutes
            </Text>
          </View>
          
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: theme.colors.text }]}>
              {selectedPoint.goals}
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Goals
            </Text>
          </View>
          
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: theme.colors.text }]}>
              {selectedPoint.assists}
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Assists
            </Text>
          </View>
        </View>
      </Animated.View>
    );
  };

  const renderChart = () => {
    if (!data || chartAnimations.length === 0) return null;

    const maxPoints = getMaxPoints();
    const chartHeight = height - 120;

    return (
      <View style={[styles.chartContainer, { height: chartHeight }]}>
        {/* Y-axis labels */}
        <View style={styles.yAxis}>
          {[0, Math.floor(maxPoints * 0.33), Math.floor(maxPoints * 0.66), maxPoints].map((value, index) => (
            <View key={index} style={[styles.yAxisLabel, { top: chartHeight - (value / maxPoints) * chartHeight - 10 }]}>
              <Text style={[styles.yAxisText, { color: theme.colors.textSecondary }]}>
                {value}
              </Text>
            </View>
          ))}
        </View>

        {/* Chart bars */}
        <ScrollView 
          ref={scrollViewRef}
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chartScrollContent}
        >
          <View style={styles.barsContainer}>
            {data.formData.map((point, index) => (
              <TouchableOpacity
                key={`${point.gameweek}-${index}`}
                style={styles.barContainer}
                onPress={() => handlePointPress(point, index)}
                activeOpacity={0.7}
              >
                <Animated.View
                  style={[
                    styles.bar,
                    {
                      height: getBarHeight(point.points),
                      backgroundColor: selectedIndex === index 
                        ? theme.colors.primary 
                        : getPointColor(point.points),
                      transform: [{
                        scaleY: chartAnimations[index] || new Animated.Value(1)
                      }],
                      opacity: chartAnimations[index] || new Animated.Value(1),
                    },
                  ]}
                />
                
                {/* Point value on top of bar */}
                <Animated.Text
                  style={[
                    styles.pointValue,
                    {
                      color: theme.colors.text,
                      opacity: chartAnimations[index] || new Animated.Value(1),
                    },
                  ]}
                >
                  {point.points}
                </Animated.Text>
                
                {/* Gameweek label */}
                <Text style={[styles.gameweekLabel, { color: theme.colors.textSecondary }]}>
                  {point.gameweek}
                </Text>
                
                {/* Opponent label */}
                <Text style={[styles.opponentLabel, { color: theme.colors.textSecondary }]}>
                  {point.isHome ? 'vs' : '@'}{point.opponent}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="analytics" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Player Form Chart
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  if (!data) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="analytics" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Player Form Chart
          </Text>
        </View>
        <View style={styles.noData}>
          <Ionicons name="bar-chart" size={32} color={theme.colors.textSecondary} />
          <Text style={[styles.noDataText, { color: theme.colors.textSecondary }]}>
            No form data available
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="analytics" size={20} color={theme.colors.primary} />
          <View style={styles.titleInfo}>
            <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
              {data.playerName} Form
            </Text>
            <Text variant="caption" style={{ color: theme.colors.textSecondary, marginLeft: 8 }}>
              Last {data.formData.length} gameweeks
            </Text>
          </View>
        </View>
        
        <View style={styles.trendIndicator}>
          <Ionicons 
            name={getTrendIcon()} 
            size={16} 
            color={getTrendColor()} 
          />
          <Text style={[styles.averagePoints, { color: theme.colors.text }]}>
            {data.averagePoints.toFixed(1)} avg
          </Text>
        </View>
      </View>

      {renderChart()}
      {renderDetailPanel()}

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.success }]} />
          <Text variant="caption" color="textSecondary">Excellent (10+)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.warning }]} />
          <Text variant="caption" color="textSecondary">Good (6-9)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.primary }]} />
          <Text variant="caption" color="textSecondary">Average (3-5)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.error }]} />
          <Text variant="caption" color="textSecondary">Poor (0-2)</Text>
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 8,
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
    flex: 1,
  },
  titleInfo: {
    flexDirection: 'column',
  },
  trendIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  averagePoints: {
    fontSize: 12,
    fontWeight: '600',
  },
  chartContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  yAxis: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 30,
    zIndex: 1,
  },
  yAxisLabel: {
    position: 'absolute',
    left: 0,
    alignItems: 'center',
  },
  yAxisText: {
    fontSize: 10,
    fontWeight: '500',
  },
  chartScrollContent: {
    paddingLeft: 35,
    paddingRight: 20,
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: '100%',
  },
  barContainer: {
    alignItems: 'center',
    marginHorizontal: 6,
    minWidth: 32,
  },
  bar: {
    width: 28,
    borderRadius: 4,
    marginBottom: 4,
    transformOrigin: 'bottom',
  },
  pointValue: {
    fontSize: 10,
    fontWeight: 'bold',
    marginBottom: 2,
    textAlign: 'center',
  },
  gameweekLabel: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 4,
    textAlign: 'center',
  },
  opponentLabel: {
    fontSize: 8,
    marginTop: 2,
    textAlign: 'center',
  },
  detailPanel: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 16,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailGameweek: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  detailOpponent: {
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    padding: 4,
  },
  detailStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  detailStat: {
    alignItems: 'center',
  },
  detailStatValue: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  detailStatLabel: {
    fontSize: 10,
    marginTop: 2,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  loading: {
    paddingVertical: 60,
  },
  noData: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  noDataText: {
    marginTop: 8,
    fontSize: 14,
  },
});

export default PlayerFormChart;