import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, LoadingSpinner } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';

interface RadarDataPoint {
  label: string;
  value: number;
  maxValue: number;
  color: string;
  description: string;
}

interface PlayerRadarData {
  playerId: number;
  playerName: string;
  position: string;
  teamColor: string;
  metrics: RadarDataPoint[];
  overallRating: number;
}

interface ExpectedStatsRadarProps {
  playerId?: number;
  playerData?: PlayerRadarData;
  comparisonPlayer?: PlayerRadarData;
  showInteractivity?: boolean;
  size?: number;
  style?: any;
}

const { width } = Dimensions.get('window');
const DEFAULT_SIZE = Math.min(width - 64, 300);

const ExpectedStatsRadar: React.FC<ExpectedStatsRadarProps> = ({
  playerId = 1,
  playerData,
  comparisonPlayer,
  showInteractivity = true,
  size = DEFAULT_SIZE,
  style,
}) => {
  const { theme } = useTheme();
  
  const [data, setData] = useState<PlayerRadarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState<RadarDataPoint | null>(null);
  const [animationProgress, setAnimationProgress] = useState(new Animated.Value(0));
  const [rotationAnimation] = useState(new Animated.Value(0));

  const center = size / 2;
  const radius = size * 0.35;
  const maxRadius = size * 0.4;

  useEffect(() => {
    loadRadarData();
  }, [playerId, playerData]);

  const loadRadarData = async () => {
    setLoading(true);
    
    try {
      // Use provided data or mock data
      const radarData = playerData || {
        playerId: 1,
        playerName: 'Erling Haaland',
        position: 'FWD',
        teamColor: '#6CABDD',
        overallRating: 92,
        metrics: [
          { label: 'xG', value: 19.8, maxValue: 25, color: '#FF6B6B', description: 'Expected Goals' },
          { label: 'xA', value: 4.2, maxValue: 15, color: '#4ECDC4', description: 'Expected Assists' },
          { label: 'xGI', value: 24.0, maxValue: 30, color: '#45B7D1', description: 'Expected Goal Involvements' },
          { label: 'Shots', value: 95, maxValue: 120, color: '#96CEB4', description: 'Total Shots' },
          { label: 'SoT', value: 58, maxValue: 80, color: '#FECA57', description: 'Shots on Target' },
          { label: 'BigChance', value: 32, maxValue: 50, color: '#FF9FF3', description: 'Big Chances' },
          { label: 'KeyPasses', value: 18, maxValue: 60, color: '#54A0FF', description: 'Key Passes' },
          { label: 'xCS', value: 0, maxValue: 20, color: '#5F27CD', description: 'Expected Clean Sheets' },
        ],
      };

      setData(radarData);
      
      // Animate radar chart
      Animated.sequence([
        Animated.timing(animationProgress, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.loop(
          Animated.timing(rotationAnimation, {
            toValue: 1,
            duration: 20000,
            useNativeDriver: true,
          })
        ),
      ]).start();
      
    } catch (error) {
      console.error('Failed to load radar data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getAngle = (index: number, total: number) => {
    return (index * 2 * Math.PI) / total - Math.PI / 2; // Start from top
  };

  const getPoint = (angle: number, distance: number) => {
    return {
      x: center + distance * Math.cos(angle),
      y: center + distance * Math.sin(angle),
    };
  };

  const createRadarPath = (values: number[], maxValues: number[]) => {
    if (!data) return '';
    
    const points = values.map((value, index) => {
      const angle = getAngle(index, values.length);
      const normalizedValue = value / maxValues[index];
      const distance = radius * normalizedValue;
      return getPoint(angle, distance);
    });

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      path += ` L ${points[i].x} ${points[i].y}`;
    }
    path += ' Z';
    
    return path;
  };

  const renderRadarBackground = () => {
    const levels = [0.2, 0.4, 0.6, 0.8, 1.0];
    
    return (
      <View style={styles.radarBackground}>
        {/* Grid circles */}
        {levels.map((level, index) => {
          const levelRadius = radius * level;
          return (
            <View
              key={index}
              style={[
                styles.radarCircle,
                {
                  width: levelRadius * 2,
                  height: levelRadius * 2,
                  borderRadius: levelRadius,
                  borderColor: theme.colors.border,
                  top: center - levelRadius,
                  left: center - levelRadius,
                },
              ]}
            />
          );
        })}
        
        {/* Grid lines */}
        {data && data.metrics.map((_, index) => {
          const angle = getAngle(index, data.metrics.length);
          const endPoint = getPoint(angle, radius);
          
          return (
            <View
              key={index}
              style={[
                styles.radarLine,
                {
                  position: 'absolute',
                  left: center,
                  top: center,
                  width: radius,
                  height: 1,
                  backgroundColor: theme.colors.border,
                  transformOrigin: '0 0',
                  transform: [
                    { translateX: 0 },
                    { translateY: -0.5 },
                    { rotate: `${(angle * 180) / Math.PI}deg` },
                  ],
                },
              ]}
            />
          );
        })}
      </View>
    );
  };

  const renderRadarChart = () => {
    if (!data) return null;

    const values = data.metrics.map(m => m.value);
    const maxValues = data.metrics.map(m => m.maxValue);
    const radarPath = createRadarPath(values, maxValues);

    return (
      <View style={styles.radarChart}>
        {/* Main radar shape */}
        <Animated.View
          style={[
            styles.radarShape,
            {
              opacity: animationProgress,
              transform: [
                {
                  scale: animationProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.3, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.radarFill,
              {
                // This would be an SVG path in a real implementation
                // For React Native, we'll use positioned dots instead
              },
            ]}
          />
        </Animated.View>

        {/* Data points */}
        {data.metrics.map((metric, index) => {
          const angle = getAngle(index, data.metrics.length);
          const normalizedValue = metric.value / metric.maxValue;
          const distance = radius * normalizedValue;
          const point = getPoint(angle, distance);
          
          return (
            <TouchableOpacity
              key={index}
              style={[
                styles.dataPoint,
                {
                  left: point.x - 6,
                  top: point.y - 6,
                  backgroundColor: metric.color,
                },
              ]}
              onPress={() => showInteractivity && handleMetricPress(metric)}
              activeOpacity={0.7}
            >
              <Animated.View
                style={[
                  styles.dataPointInner,
                  {
                    opacity: animationProgress,
                    transform: [
                      {
                        scale: animationProgress.interpolate({
                          inputRange: [0, 0.5, 1],
                          outputRange: [0, 1.5, 1],
                        }),
                      },
                    ],
                  },
                ]}
              />
            </TouchableOpacity>
          );
        })}

        {/* Comparison player data (if provided) */}
        {comparisonPlayer && comparisonPlayer.metrics.map((metric, index) => {
          const angle = getAngle(index, comparisonPlayer.metrics.length);
          const normalizedValue = metric.value / metric.maxValue;
          const distance = radius * normalizedValue;
          const point = getPoint(angle, distance);
          
          return (
            <View
              key={`comparison-${index}`}
              style={[
                styles.comparisonPoint,
                {
                  left: point.x - 4,
                  top: point.y - 4,
                  borderColor: theme.colors.warning,
                },
              ]}
            />
          );
        })}
      </View>
    );
  };

  const renderMetricLabels = () => {
    if (!data) return null;

    return data.metrics.map((metric, index) => {
      const angle = getAngle(index, data.metrics.length);
      const labelDistance = radius + 25;
      const point = getPoint(angle, labelDistance);
      
      // Adjust text alignment based on position
      const textAlign = point.x < center ? 'right' : point.x > center ? 'left' : 'center';
      const adjustedX = textAlign === 'right' ? point.x - 30 : 
                       textAlign === 'left' ? point.x + 30 : point.x;

      return (
        <TouchableOpacity
          key={index}
          style={[
            styles.metricLabel,
            {
              left: adjustedX - 20,
              top: point.y - 10,
              width: 40,
            },
          ]}
          onPress={() => showInteractivity && handleMetricPress(metric)}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.metricLabelText,
              {
                color: selectedMetric?.label === metric.label ? metric.color : theme.colors.text,
                textAlign: textAlign,
                fontSize: 11,
                fontWeight: selectedMetric?.label === metric.label ? 'bold' : '500',
              },
            ]}
          >
            {metric.label}
          </Text>
          <Text
            style={[
              styles.metricValue,
              {
                color: theme.colors.textSecondary,
                textAlign: textAlign,
                fontSize: 9,
              },
            ]}
          >
            {metric.value.toFixed(1)}
          </Text>
        </TouchableOpacity>
      );
    });
  };

  const handleMetricPress = (metric: RadarDataPoint) => {
    setSelectedMetric(metric);
  };

  const renderDetailPanel = () => {
    if (!selectedMetric || !showInteractivity) return null;

    const percentage = ((selectedMetric.value / selectedMetric.maxValue) * 100).toFixed(1);
    
    return (
      <Animated.View 
        style={[
          styles.detailPanel, 
          { 
            backgroundColor: theme.colors.surface,
            borderColor: selectedMetric.color,
          }
        ]}
      >
        <View style={styles.detailHeader}>
          <View style={styles.detailMetricInfo}>
            <Text style={[styles.detailMetricName, { color: selectedMetric.color }]}>
              {selectedMetric.description}
            </Text>
            <Text style={[styles.detailMetricLabel, { color: theme.colors.textSecondary }]}>
              {selectedMetric.label}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setSelectedMetric(null)}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.detailStats}>
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: selectedMetric.color }]}>
              {selectedMetric.value.toFixed(1)}
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Current Value
            </Text>
          </View>
          
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: theme.colors.text }]}>
              {selectedMetric.maxValue}
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Maximum
            </Text>
          </View>
          
          <View style={styles.detailStat}>
            <Text style={[styles.detailStatValue, { color: theme.colors.text }]}>
              {percentage}%
            </Text>
            <Text style={[styles.detailStatLabel, { color: theme.colors.textSecondary }]}>
              Percentile
            </Text>
          </View>
        </View>

        {/* Progress bar */}
        <View style={styles.progressContainer}>
          <View style={[styles.progressBar, { backgroundColor: theme.colors.border }]}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  width: `${percentage}%`,
                  backgroundColor: selectedMetric.color,
                },
              ]}
            />
          </View>
        </View>
      </Animated.View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="radio" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Expected Stats Radar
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
          <Ionicons name="radio" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Expected Stats Radar
          </Text>
        </View>
        <View style={styles.noData}>
          <Ionicons name="radio" size={32} color={theme.colors.textSecondary} />
          <Text style={[styles.noDataText, { color: theme.colors.textSecondary }]}>
            No radar data available
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="radio" size={20} color={theme.colors.primary} />
          <View style={styles.titleInfo}>
            <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
              {data.playerName}
            </Text>
            <Text variant="caption" style={{ color: theme.colors.textSecondary, marginLeft: 8 }}>
              Expected Stats Analysis
            </Text>
          </View>
        </View>
        
        <View style={styles.overallRating}>
          <Text style={[styles.ratingValue, { color: data.teamColor }]}>
            {data.overallRating}
          </Text>
          <Text style={[styles.ratingLabel, { color: theme.colors.textSecondary }]}>
            Rating
          </Text>
        </View>
      </View>

      <View style={[styles.radarContainer, { width: size, height: size }]}>
        {renderRadarBackground()}
        {renderRadarChart()}
        {renderMetricLabels()}
      </View>

      {renderDetailPanel()}

      {comparisonPlayer && (
        <View style={styles.comparisonLegend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: data.teamColor }]} />
            <Text variant="caption" color="textSecondary">{data.playerName}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendRing, { borderColor: theme.colors.warning }]} />
            <Text variant="caption" color="textSecondary">{comparisonPlayer.playerName}</Text>
          </View>
        </View>
      )}

      <Text variant="caption" color="textSecondary" style={styles.instructions}>
        Tap metrics for detailed breakdown
      </Text>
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
  overallRating: {
    alignItems: 'center',
  },
  ratingValue: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  ratingLabel: {
    fontSize: 10,
    marginTop: 2,
  },
  radarContainer: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 16,
  },
  radarBackground: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  radarCircle: {
    position: 'absolute',
    borderWidth: 1,
  },
  radarLine: {
    position: 'absolute',
  },
  radarChart: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  radarShape: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  radarFill: {
    // Would be SVG path in real implementation
  },
  dataPoint: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    zIndex: 10,
  },
  dataPointInner: {
    width: '100%',
    height: '100%',
  },
  comparisonPoint: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    backgroundColor: 'transparent',
    zIndex: 9,
  },
  metricLabel: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 5,
  },
  metricLabelText: {
    fontWeight: '600',
    textAlign: 'center',
  },
  metricValue: {
    marginTop: 1,
  },
  detailPanel: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    marginBottom: 16,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailMetricInfo: {
    flex: 1,
  },
  detailMetricName: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  detailMetricLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    padding: 4,
  },
  detailStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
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
  progressContainer: {
    marginTop: 8,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  comparisonLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 8,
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
  legendRing: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  instructions: {
    textAlign: 'center',
    fontStyle: 'italic',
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

export default ExpectedStatsRadar;