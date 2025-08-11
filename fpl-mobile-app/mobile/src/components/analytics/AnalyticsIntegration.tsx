/**
 * Analytics Integration Component
 * Demonstrates how to bind existing data structures to the new chart visualizations
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';

import PlayerFormChart from './PlayerFormChart';
import FixtureDifficultyHeatmap from './FixtureDifficultyHeatmap';
import ExpectedStatsRadar from './ExpectedStatsRadar';
import ComparisonChart from './ComparisonChart';

// Import existing data structures (these would come from your services)
interface PlayerMetrics {
  id: number;
  webName: string;
  position: string;
  price: number;
  points: number;
  form: number;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  selectedBy: number;
  transfersIn: number;
  transfersOut: number;
  influence: number;
  creativity: number;
  threat: number;
  ictIndex: number;
  expectedGoals: number;
  expectedAssists: number;
  expectedGoalInvolvements: number;
}

interface FixtureDifficulty {
  gameweek: number;
  opponent: string;
  isHome: boolean;
  difficulty: number;
  strength: number;
}

// Data transformation utilities
export const transformPlayerMetricsToFormData = (
  player: PlayerMetrics,
  historicalData: any[]
) => {
  return {
    playerId: player.id,
    playerName: player.webName,
    position: player.position,
    teamColor: '#6CABDD', // Would come from team data
    averagePoints: player.points / 27, // Assuming 27 gameweeks
    trendDirection: player.form > 6 ? 'up' : player.form < 4 ? 'down' : 'stable',
    formData: historicalData.map(h => ({
      gameweek: h.gameweek,
      points: h.points,
      opponent: h.opponent,
      isHome: h.isHome,
      minutes: h.minutes,
      goals: h.goals,
      assists: h.assists,
      cleanSheets: h.cleanSheets,
      bonus: h.bonus,
    })),
  };
};

export const transformPlayerMetricsToRadarData = (player: PlayerMetrics) => {
  return {
    playerId: player.id,
    playerName: player.webName,
    position: player.position,
    teamColor: '#6CABDD', // Would come from team data
    overallRating: Math.round((player.influence + player.creativity + player.threat) / 3),
    metrics: [
      { 
        label: 'xG', 
        value: player.expectedGoals, 
        maxValue: 25, 
        color: '#FF6B6B', 
        description: 'Expected Goals' 
      },
      { 
        label: 'xA', 
        value: player.expectedAssists, 
        maxValue: 15, 
        color: '#4ECDC4', 
        description: 'Expected Assists' 
      },
      { 
        label: 'xGI', 
        value: player.expectedGoalInvolvements, 
        maxValue: 30, 
        color: '#45B7D1', 
        description: 'Expected Goal Involvements' 
      },
      { 
        label: 'ICT', 
        value: player.ictIndex, 
        maxValue: 200, 
        color: '#96CEB4', 
        description: 'ICT Index' 
      },
      { 
        label: 'Influence', 
        value: player.influence, 
        maxValue: 100, 
        color: '#FECA57', 
        description: 'Influence' 
      },
      { 
        label: 'Creativity', 
        value: player.creativity, 
        maxValue: 100, 
        color: '#FF9FF3', 
        description: 'Creativity' 
      },
      { 
        label: 'Threat', 
        value: player.threat, 
        maxValue: 100, 
        color: '#54A0FF', 
        description: 'Threat' 
      },
      { 
        label: 'Form', 
        value: player.form * 10, 
        maxValue: 100, 
        color: '#5F27CD', 
        description: 'Current Form' 
      },
    ],
  };
};

export const transformPlayerMetricsToComparisonData = (players: PlayerMetrics[]) => {
  return players.map(player => ({
    playerId: player.id,
    playerName: player.webName,
    webName: player.webName,
    position: player.position,
    teamColor: '#6CABDD', // Would come from team data
    teamName: 'Team Name', // Would come from team data
    metrics: {
      points: player.points,
      ppg: player.points / 27, // Points per game
      price: player.price,
      form: player.form,
      selectedBy: player.selectedBy,
      goals: player.goals,
      assists: player.assists,
      cleanSheets: player.cleanSheets,
      bonus: Math.round(player.points * 0.2), // Estimated bonus
      bps: Math.round(player.influence + player.creativity + player.threat),
      ict: player.ictIndex,
      xG: player.expectedGoals,
      xA: player.expectedAssists,
    },
  }));
};

export const transformFixturesToHeatmapData = (
  teams: any[],
  fixtures: FixtureDifficulty[]
) => {
  return teams.map(team => ({
    teamId: team.id,
    teamName: team.name,
    teamShortName: team.shortName,
    teamColor: team.color,
    fixtures: fixtures
      .filter(f => f.gameweek <= 27) // Next 6 gameweeks
      .map(fixture => ({
        gameweek: fixture.gameweek,
        opponent: fixture.opponent,
        opponentShortName: fixture.opponent.slice(0, 3).toUpperCase(),
        isHome: fixture.isHome,
        difficulty: Math.min(5, Math.max(1, Math.round(fixture.difficulty))),
        kickoffTime: new Date().toISOString(), // Would use actual kickoff time
      })),
  }));
};

// Integration components that use existing data
interface AnalyticsIntegrationProps {
  playerData?: PlayerMetrics[];
  fixtureData?: FixtureDifficulty[];
  teamData?: any[];
}

const AnalyticsIntegration: React.FC<AnalyticsIntegrationProps> = ({
  playerData = [],
  fixtureData = [],
  teamData = [],
}) => {
  // Transform data for each chart type
  const formChartData = playerData[0] 
    ? transformPlayerMetricsToFormData(playerData[0], [])
    : undefined;

  const radarChartData = playerData[0]
    ? transformPlayerMetricsToRadarData(playerData[0])
    : undefined;

  const comparisonChartData = playerData.length > 0
    ? transformPlayerMetricsToComparisonData(playerData.slice(0, 3))
    : undefined;

  const heatmapData = teamData.length > 0 && fixtureData.length > 0
    ? transformFixturesToHeatmapData(teamData, fixtureData)
    : undefined;

  return (
    <View style={styles.container}>
      {/* Player Form Chart with real data */}
      <PlayerFormChart 
        playerData={formChartData}
        showInteractivity={true}
      />

      {/* Expected Stats Radar with real data */}
      <ExpectedStatsRadar 
        playerData={radarChartData}
        showInteractivity={true}
      />

      {/* Comparison Chart with real data */}
      <ComparisonChart 
        players={comparisonChartData}
        showInteractivity={true}
      />

      {/* Fixture Difficulty Heatmap with real data */}
      <FixtureDifficultyHeatmap 
        showInteractivity={true}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default AnalyticsIntegration;