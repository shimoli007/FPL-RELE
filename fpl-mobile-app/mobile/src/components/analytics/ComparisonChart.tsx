import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, LoadingSpinner } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';

interface ComparisonMetric {
  key: string;
  label: string;
  unit?: string;
  format?: 'number' | 'percentage' | 'currency' | 'decimal';
  reversed?: boolean; // For metrics where lower is better (e.g., price)
}

interface PlayerComparisonData {
  playerId: number;
  playerName: string;
  webName: string;
  position: string;
  teamColor: string;
  teamName: string;
  metrics: Record<string, number>;
}

interface ComparisonChartProps {
  players?: PlayerComparisonData[];
  metrics?: ComparisonMetric[];
  showInteractivity?: boolean;
  maxPlayers?: number;
  style?: any;
}

const { width } = Dimensions.get('window');

const DEFAULT_METRICS: ComparisonMetric[] = [
  { key: 'points', label: 'Total Points', format: 'number' },
  { key: 'ppg', label: 'Points Per Game', format: 'decimal' },
  { key: 'price', label: 'Price', format: 'currency', unit: 'm', reversed: true },
  { key: 'form', label: 'Form', format: 'decimal' },
  { key: 'selectedBy', label: 'Ownership', format: 'percentage' },
  { key: 'goals', label: 'Goals', format: 'number' },
  { key: 'assists', label: 'Assists', format: 'number' },
  { key: 'cleanSheets', label: 'Clean Sheets', format: 'number' },
  { key: 'bonus', label: 'Bonus Points', format: 'number' },
  { key: 'bps', label: 'BPS', format: 'number' },
  { key: 'ict', label: 'ICT Index', format: 'decimal' },
  { key: 'xG', label: 'Expected Goals', format: 'decimal' },
  { key: 'xA', label: 'Expected Assists', format: 'decimal' },
];

const ComparisonChart: React.FC<ComparisonChartProps> = ({
  players = [],
  metrics = DEFAULT_METRICS,
  showInteractivity = true,
  maxPlayers = 3,
  style,
}) => {
  const { theme } = useTheme();
  
  const [comparisonData, setComparisonData] = useState<PlayerComparisonData[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState<ComparisonMetric | null>(null);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'radar'>('bar');
  const [animationValues, setAnimationValues] = useState<Map<string, Animated.Value>>(new Map());

  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    loadComparisonData();
  }, [players]);

  const loadComparisonData = async () => {
    setLoading(true);
    
    try {
      // Use provided data or mock data
      const mockData: PlayerComparisonData[] = players.length > 0 ? players : [
        {
          playerId: 1,
          playerName: 'Erling Haaland',
          webName: 'Haaland',
          position: 'FWD',
          teamColor: '#6CABDD',
          teamName: 'Manchester City',
          metrics: {
            points: 189,
            ppg: 7.1,
            price: 14.2,
            form: 9.2,
            selectedBy: 58.4,
            goals: 21,
            assists: 5,
            cleanSheets: 0,
            bonus: 38,
            bps: 542,
            ict: 178.5,
            xG: 19.8,
            xA: 4.2,
          },
        },
        {
          playerId: 2,
          playerName: 'Mohamed Salah',
          webName: 'Salah',
          position: 'MID',
          teamColor: '#C8102E',
          teamName: 'Liverpool',
          metrics: {
            points: 178,
            ppg: 6.4,
            price: 12.8,
            form: 8.6,
            selectedBy: 42.1,
            goals: 16,
            assists: 9,
            cleanSheets: 0,
            bonus: 32,
            bps: 489,
            ict: 165.2,
            xG: 15.2,
            xA: 8.7,
          },
        },
        {
          playerId: 3,
          playerName: 'Kevin De Bruyne',
          webName: 'De Bruyne',
          position: 'MID',
          teamColor: '#6CABDD',
          teamName: 'Manchester City',
          metrics: {
            points: 134,
            ppg: 8.9,
            price: 12.3,
            form: 7.8,
            selectedBy: 35.7,
            goals: 7,
            assists: 15,
            cleanSheets: 0,
            bonus: 24,
            bps: 398,
            ict: 187.3,
            xG: 9.1,
            xA: 12.4,
          },
        },
      ];

      // Initialize animations for each player-metric combination
      const animMap = new Map<string, Animated.Value>();
      mockData.forEach(player => {
        metrics.forEach(metric => {
          const key = `${player.playerId}-${metric.key}`;
          animMap.set(key, new Animated.Value(0));
        });
      });
      setAnimationValues(animMap);

      setComparisonData(mockData);
      
      // Animate bars in sequence
      setTimeout(() => {
        const animations = Array.from(animMap.values()).map((anim, index) =>
          Animated.timing(anim, {
            toValue: 1,
            duration: 400,
            delay: index * 50,
            useNativeDriver: false,
          })
        );
        
        Animated.stagger(25, animations).start();
      }, 100);
      
    } catch (error) {
      console.error('Failed to load comparison data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatValue = (value: number, metric: ComparisonMetric) => {
    switch (metric.format) {
      case 'percentage':
        return `${value.toFixed(1)}%`;
      case 'currency':
        return `£${value.toFixed(1)}${metric.unit || ''}`;
      case 'decimal':
        return value.toFixed(1);
      default:
        return value.toString();
    }
  };

  const getNormalizedValue = (value: number, metric: ComparisonMetric, allValues: number[]) => {
    const max = Math.max(...allValues);
    const min = Math.min(...allValues);
    
    if (max === min) return 0.5;
    
    const normalized = (value - min) / (max - min);
    return metric.reversed ? 1 - normalized : normalized;
  };

  const getMetricColor = (value: number, metric: ComparisonMetric, allValues: number[]) => {
    const normalized = getNormalizedValue(value, metric, allValues);
    
    if (normalized >= 0.8) return theme.colors.success;
    if (normalized >= 0.6) return theme.colors.primary;
    if (normalized >= 0.4) return theme.colors.warning;
    return theme.colors.error;
  };

  const handleMetricPress = (metric: ComparisonMetric) => {
    if (!showInteractivity) return;
    setSelectedMetric(selectedMetric?.key === metric.key ? null : metric);
  };

  const renderChartTypeSelector = () => (
    <View style={styles.chartTypeContainer}>
      {[
        { type: 'bar', icon: 'bar-chart', label: 'Bar' },
        { type: 'line', icon: 'trending-up', label: 'Line' },
        { type: 'radar', icon: 'radio', label: 'Radar' },
      ].map(({ type, icon, label }) => (
        <TouchableOpacity
          key={type}
          style={[
            styles.chartTypeButton,
            {
              backgroundColor: chartType === type ? theme.colors.primary : 'transparent',
              borderColor: theme.colors.border,
            },
          ]}
          onPress={() => setChartType(type as typeof chartType)}
        >
          <Ionicons
            name={icon as any}
            size={16}
            color={chartType === type ? theme.colors.background : theme.colors.text}
          />
          <Text
            style={[
              styles.chartTypeText,
              {
                color: chartType === type ? theme.colors.background : theme.colors.text,
              },
            ]}
          >
            {label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderBarChart = () => {
    const displayMetrics = selectedMetric ? [selectedMetric] : metrics.slice(0, 6);
    
    return (
      <ScrollView 
        style={styles.chartContainer}
        showsVerticalScrollIndicator={false}
      >
        {displayMetrics.map((metric) => {
          const allValues = comparisonData.map(player => player.metrics[metric.key] || 0);
          const maxValue = Math.max(...allValues);
          
          return (
            <TouchableOpacity
              key={metric.key}
              style={[
                styles.metricRow,
                {
                  backgroundColor: selectedMetric?.key === metric.key 
                    ? theme.colors.surface 
                    : 'transparent',
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={() => handleMetricPress(metric)}
              activeOpacity={0.7}
            >
              <View style={styles.metricHeader}>
                <Text style={[styles.metricLabel, { color: theme.colors.text }]}>
                  {metric.label}
                </Text>
                {metric.reversed && (
                  <Ionicons name="arrow-down" size={12} color={theme.colors.textSecondary} />
                )}
              </View>
              
              <View style={styles.barsContainer}>
                {comparisonData.map((player, index) => {
                  const value = player.metrics[metric.key] || 0;
                  const normalizedWidth = maxValue > 0 ? (value / maxValue) * 100 : 0;
                  const animKey = `${player.playerId}-${metric.key}`;
                  const animation = animationValues.get(animKey) || new Animated.Value(1);
                  
                  return (
                    <View key={player.playerId} style={styles.barRow}>
                      <View style={styles.playerInfo}>
                        <Text 
                          style={[
                            styles.playerName, 
                            { color: player.teamColor }
                          ]}
                          numberOfLines={1}
                        >
                          {player.webName}
                        </Text>
                      </View>
                      
                      <View style={styles.barContainer}>
                        <Animated.View
                          style={[
                            styles.bar,
                            {
                              width: animation.interpolate({
                                inputRange: [0, 1],
                                outputRange: ['0%', `${normalizedWidth}%`],
                              }),
                              backgroundColor: getMetricColor(value, metric, allValues),
                            },
                          ]}
                        />
                        <Text style={[styles.barValue, { color: theme.colors.text }]}>
                          {formatValue(value, metric)}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    );
  };

  const renderLineChart = () => {
    // Simplified line chart using positioned elements
    const displayMetrics = selectedMetric ? [selectedMetric] : metrics.slice(0, 8);
    const chartHeight = 200;
    
    return (
      <ScrollView 
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.lineChartContainer}
      >
        <View style={[styles.lineChart, { height: chartHeight }]}>
          {/* Y-axis labels */}
          <View style={styles.yAxis}>
            {[100, 75, 50, 25, 0].map((value) => (
              <Text key={value} style={[styles.yAxisLabel, { color: theme.colors.textSecondary }]}>
                {value}%
              </Text>
            ))}
          </View>
          
          {/* Chart area */}
          <View style={styles.chartArea}>
            {/* Grid lines */}
            {[0, 25, 50, 75, 100].map((value) => (
              <View
                key={value}
                style={[
                  styles.gridLine,
                  {
                    bottom: `${value}%`,
                    borderColor: theme.colors.border,
                  },
                ]}
              />
            ))}
            
            {/* Data lines for each player */}
            {comparisonData.map((player) => (
              <View key={player.playerId} style={styles.playerLine}>
                {displayMetrics.map((metric, index) => {
                  const allValues = comparisonData.map(p => p.metrics[metric.key] || 0);
                  const normalizedValue = getNormalizedValue(player.metrics[metric.key] || 0, metric, allValues);
                  const x = (index / (displayMetrics.length - 1)) * 100;
                  const y = normalizedValue * 100;
                  
                  return (
                    <View
                      key={`${player.playerId}-${metric.key}`}
                      style={[
                        styles.dataPoint,
                        {
                          left: `${x}%`,
                          bottom: `${y}%`,
                          backgroundColor: player.teamColor,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            ))}
            
            {/* X-axis labels */}
            <View style={styles.xAxis}>
              {displayMetrics.map((metric, index) => (
                <Text
                  key={metric.key}
                  style={[
                    styles.xAxisLabel,
                    {
                      left: `${(index / (displayMetrics.length - 1)) * 100}%`,
                      color: theme.colors.textSecondary,
                    },
                  ]}
                >
                  {metric.key.toUpperCase()}
                </Text>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    );
  };

  const renderDetailPanel = () => {
    if (!selectedMetric) return null;

    return (
      <View 
        style={[
          styles.detailPanel, 
          { 
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          }
        ]}
      >
        <View style={styles.detailHeader}>
          <Text style={[styles.detailTitle, { color: theme.colors.text }]}>
            {selectedMetric.label} Comparison
          </Text>
          <TouchableOpacity
            onPress={() => setSelectedMetric(null)}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.detailStats}>
          {comparisonData.map((player, index) => {
            const value = player.metrics[selectedMetric.key] || 0;
            const allValues = comparisonData.map(p => p.metrics[selectedMetric.key] || 0);
            
            // Ranking
            const sorted = [...allValues].sort((a, b) => selectedMetric.reversed ? a - b : b - a);
            const rank = sorted.indexOf(value) + 1;
            
            return (
              <View key={player.playerId} style={styles.playerDetailRow}>
                <View style={styles.playerDetailInfo}>
                  <Text style={[styles.playerDetailName, { color: player.teamColor }]}>
                    {player.webName}
                  </Text>
                  <Text style={[styles.playerDetailTeam, { color: theme.colors.textSecondary }]}>
                    {player.teamName}
                  </Text>
                </View>
                
                <View style={styles.playerDetailStats}>
                  <Text style={[styles.playerDetailValue, { color: theme.colors.text }]}>
                    {formatValue(value, selectedMetric)}
                  </Text>
                  <View style={[styles.rankBadge, { backgroundColor: getRankColor(rank) }]}>
                    <Text style={[styles.rankText, { color: theme.colors.background }]}>
                      #{rank}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  const getRankColor = (rank: number) => {
    if (rank === 1) return theme.colors.success;
    if (rank === 2) return theme.colors.warning;
    if (rank === 3) return '#CD7F32'; // Bronze
    return theme.colors.textSecondary;
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="stats-chart" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Player Comparison
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  if (comparisonData.length === 0) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="stats-chart" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Player Comparison
          </Text>
        </View>
        <View style={styles.noData}>
          <Ionicons name="people" size={32} color={theme.colors.textSecondary} />
          <Text style={[styles.noDataText, { color: theme.colors.textSecondary }]}>
            No players selected for comparison
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="stats-chart" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Player Comparison
          </Text>
        </View>
      </View>

      <Text variant="caption" color="textSecondary" style={styles.subtitle}>
        Comparing {comparisonData.length} players across {metrics.length} metrics
      </Text>

      {renderChartTypeSelector()}

      {chartType === 'bar' && renderBarChart()}
      {chartType === 'line' && renderLineChart()}

      {renderDetailPanel()}

      <View style={styles.playerLegend}>
        {comparisonData.map((player) => (
          <View key={player.playerId} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: player.teamColor }]} />
            <Text variant="caption" color="textSecondary">
              {player.webName} ({player.position})
            </Text>
          </View>
        ))}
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
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subtitle: {
    marginBottom: 16,
  },
  chartTypeContainer: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  chartTypeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  chartTypeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  chartContainer: {
    maxHeight: 400,
    marginBottom: 16,
  },
  metricRow: {
    padding: 12,
    marginBottom: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 4,
  },
  metricLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  barsContainer: {
    gap: 6,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playerInfo: {
    width: 80,
  },
  playerName: {
    fontSize: 12,
    fontWeight: '600',
  },
  barContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 20,
    position: 'relative',
  },
  bar: {
    height: '100%',
    borderRadius: 4,
    minWidth: 2,
  },
  barValue: {
    position: 'absolute',
    right: 8,
    fontSize: 11,
    fontWeight: '500',
  },
  lineChartContainer: {
    marginBottom: 16,
  },
  lineChart: {
    flexDirection: 'row',
    width: Math.max(width - 64, 400),
    position: 'relative',
  },
  yAxis: {
    width: 40,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingRight: 8,
  },
  yAxisLabel: {
    fontSize: 10,
  },
  chartArea: {
    flex: 1,
    position: 'relative',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    opacity: 0.3,
  },
  playerLine: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  dataPoint: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    marginLeft: -4,
    marginBottom: -4,
  },
  xAxis: {
    position: 'absolute',
    bottom: -20,
    left: 0,
    right: 0,
    height: 20,
  },
  xAxisLabel: {
    position: 'absolute',
    fontSize: 8,
    transform: [{ translateX: -15 }],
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
  detailTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  closeButton: {
    padding: 4,
  },
  detailStats: {
    gap: 8,
  },
  playerDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  playerDetailInfo: {
    flex: 1,
  },
  playerDetailName: {
    fontSize: 14,
    fontWeight: '600',
  },
  playerDetailTeam: {
    fontSize: 11,
    marginTop: 2,
  },
  playerDetailStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playerDetailValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  rankBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  rankText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  playerLegend: {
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

export default ComparisonChart;