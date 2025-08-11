import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import PlayerFormChart from './PlayerFormChart';
import FixtureDifficultyHeatmap from './FixtureDifficultyHeatmap';
import ExpectedStatsRadar from './ExpectedStatsRadar';
import ComparisonChart from './ComparisonChart';

const AnalyticsTestScreen: React.FC = () => {
  const { theme } = useTheme();
  const [selectedChart, setSelectedChart] = useState<string>('all');

  const charts = [
    { key: 'form', label: 'Player Form Chart', component: PlayerFormChart },
    { key: 'heatmap', label: 'Fixture Difficulty Heatmap', component: FixtureDifficultyHeatmap },
    { key: 'radar', label: 'Expected Stats Radar', component: ExpectedStatsRadar },
    { key: 'comparison', label: 'Comparison Chart', component: ComparisonChart },
  ];

  const renderChartSelector = () => (
    <View style={styles.selectorContainer}>
      <TouchableOpacity
        style={[
          styles.selectorButton,
          {
            backgroundColor: selectedChart === 'all' ? theme.colors.primary : 'transparent',
            borderColor: theme.colors.primary,
          },
        ]}
        onPress={() => setSelectedChart('all')}
      >
        <Text
          style={[
            styles.selectorText,
            {
              color: selectedChart === 'all' ? theme.colors.background : theme.colors.primary,
            },
          ]}
        >
          All Charts
        </Text>
      </TouchableOpacity>
      
      {charts.map(chart => (
        <TouchableOpacity
          key={chart.key}
          style={[
            styles.selectorButton,
            {
              backgroundColor: selectedChart === chart.key ? theme.colors.primary : 'transparent',
              borderColor: theme.colors.primary,
            },
          ]}
          onPress={() => setSelectedChart(chart.key)}
        >
          <Text
            style={[
              styles.selectorText,
              {
                color: selectedChart === chart.key ? theme.colors.background : theme.colors.primary,
              },
            ]}
          >
            {chart.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderChart = (ChartComponent: React.ComponentType<any>, key: string) => {
    if (selectedChart !== 'all' && selectedChart !== key) return null;
    
    return <ChartComponent key={key} style={styles.chartContainer} />;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.header}>
        <Text variant="h5" style={{ color: theme.colors.text }}>
          Analytics Components Test
        </Text>
        <Text variant="caption" color="textSecondary">
          Testing all chart components with interactivity and animations
        </Text>
      </View>

      {renderChartSelector()}

      <ScrollView 
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        {renderChart(PlayerFormChart, 'form')}
        {renderChart(FixtureDifficultyHeatmap, 'heatmap')}
        {renderChart(ExpectedStatsRadar, 'radar')}
        {renderChart(ComparisonChart, 'comparison')}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 16,
    alignItems: 'center',
  },
  selectorContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  selectorButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  selectorText: {
    fontSize: 12,
    fontWeight: '500',
  },
  scrollView: {
    flex: 1,
  },
  chartContainer: {
    marginVertical: 8,
  },
});

export default AnalyticsTestScreen;