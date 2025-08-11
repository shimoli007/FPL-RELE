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

interface TeamFixture {
  id: number;
  team: {
    id: number;
    name: string;
    shortName: string;
    strength: number;
    form: number;
  };
  opponent: {
    id: number;
    name: string;
    shortName: string;
    strength: number;
    form: number;
  };
  isHome: boolean;
  kickoffTime: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  gameweek: number;
  fixtureRating: {
    attack: number;
    defense: number;
    overall: number;
    confidence: number;
  };
  predictions: {
    cleanSheetProbability: number;
    expectedGoals: number;
    winProbability: number;
    scorePrediction: string;
  };
  keyPlayers: {
    id: number;
    name: string;
    position: string;
    ownership: number;
    projectedPoints: number;
  }[];
}

interface FixtureAnalysisCardProps {
  onPress?: () => void;
  onFixturePress?: (fixture: TeamFixture) => void;
  style?: any;
}

const FixtureAnalysisCard: React.FC<FixtureAnalysisCardProps> = ({
  onPress,
  onFixturePress,
  style,
}) => {
  const { theme } = useTheme();
  const currentGameweek = useAppSelector(selectCurrentGameweek);
  
  const [fixtures, setFixtures] = useState<TeamFixture[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [difficultyAnimation] = useState(new Animated.Value(1));

  // WebSocket listener for fixture updates
  useWebSocketEvent('fixture_analysis', (data: TeamFixture[]) => {
    setFixtures(data);
    setLoading(false);
    
    // Animate difficulty indicators
    Animated.sequence([
      Animated.timing(difficultyAnimation, {
        toValue: 1.2,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(difficultyAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  });

  // Mock data for development
  useEffect(() => {
    const mockFixtures: TeamFixture[] = [
      {
        id: 1,
        team: {
          id: 1,
          name: 'Manchester City',
          shortName: 'MCI',
          strength: 95,
          form: 8.5,
        },
        opponent: {
          id: 2,
          name: 'Burnley',
          shortName: 'BUR',
          strength: 45,
          form: 2.1,
        },
        isHome: true,
        kickoffTime: '2024-01-20T15:00:00Z',
        difficulty: 2,
        gameweek: 22,
        fixtureRating: {
          attack: 9.2,
          defense: 8.8,
          overall: 9.0,
          confidence: 0.92,
        },
        predictions: {
          cleanSheetProbability: 0.78,
          expectedGoals: 2.8,
          winProbability: 0.89,
          scorePrediction: '3-0',
        },
        keyPlayers: [
          {
            id: 1,
            name: 'Haaland',
            position: 'FWD',
            ownership: 62.3,
            projectedPoints: 12.5,
          },
          {
            id: 2,
            name: 'De Bruyne',
            position: 'MID',
            ownership: 45.2,
            projectedPoints: 9.8,
          },
        ],
      },
      {
        id: 2,
        team: {
          id: 3,
          name: 'Arsenal',
          shortName: 'ARS',
          strength: 88,
          form: 7.8,
        },
        opponent: {
          id: 4,
          name: 'Liverpool',
          shortName: 'LIV',
          strength: 90,
          form: 8.2,
        },
        isHome: false,
        kickoffTime: '2024-01-21T16:30:00Z',
        difficulty: 5,
        gameweek: 22,
        fixtureRating: {
          attack: 6.5,
          defense: 5.8,
          overall: 6.2,
          confidence: 0.65,
        },
        predictions: {
          cleanSheetProbability: 0.25,
          expectedGoals: 1.2,
          winProbability: 0.32,
          scorePrediction: '1-2',
        },
        keyPlayers: [
          {
            id: 3,
            name: 'Saka',
            position: 'MID',
            ownership: 38.7,
            projectedPoints: 6.2,
          },
          {
            id: 4,
            name: 'Jesus',
            position: 'FWD',
            ownership: 15.4,
            projectedPoints: 5.8,
          },
        ],
      },
      {
        id: 3,
        team: {
          id: 5,
          name: 'Chelsea',
          shortName: 'CHE',
          strength: 75,
          form: 6.5,
        },
        opponent: {
          id: 6,
          name: 'Sheffield United',
          shortName: 'SHU',
          strength: 35,
          form: 1.8,
        },
        isHome: true,
        kickoffTime: '2024-01-22T14:00:00Z',
        difficulty: 2,
        gameweek: 22,
        fixtureRating: {
          attack: 8.5,
          defense: 7.8,
          overall: 8.2,
          confidence: 0.85,
        },
        predictions: {
          cleanSheetProbability: 0.68,
          expectedGoals: 2.4,
          winProbability: 0.82,
          scorePrediction: '2-0',
        },
        keyPlayers: [
          {
            id: 5,
            name: 'Palmer',
            position: 'MID',
            ownership: 24.8,
            projectedPoints: 8.9,
          },
        ],
      },
    ];

    setTimeout(() => {
      setFixtures(mockFixtures);
      setLoading(false);
    }, 1000);
  }, []);

  const getDifficultyColor = (difficulty: number) => {
    if (difficulty <= 2) return theme.colors.fpl.difficulty.easy;
    if (difficulty === 3) return theme.colors.fpl.difficulty.medium;
    return theme.colors.fpl.difficulty.hard;
  };

  const getDifficultyText = (difficulty: number) => {
    if (difficulty <= 2) return 'Easy';
    if (difficulty === 3) return 'Medium';
    return 'Hard';
  };

  const getRatingColor = (rating: number) => {
    if (rating >= 8) return theme.colors.success;
    if (rating >= 6) return theme.colors.warning;
    return theme.colors.error;
  };

  const formatTime = (kickoffTime: string) => {
    const date = new Date(kickoffTime);
    return date.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  };

  const getFilteredFixtures = () => {
    if (selectedFilter === 'all') return fixtures;
    if (selectedFilter === 'easy') return fixtures.filter(f => f.difficulty <= 2);
    if (selectedFilter === 'medium') return fixtures.filter(f => f.difficulty === 3);
    if (selectedFilter === 'hard') return fixtures.filter(f => f.difficulty >= 4);
    return fixtures;
  };

  const renderFilterButton = (filter: typeof selectedFilter, label: string) => (
    <TouchableOpacity
      style={[
        styles.filterButton,
        {
          backgroundColor: selectedFilter === filter ? theme.colors.primary : 'transparent',
          borderColor: theme.colors.primary,
        },
      ]}
      onPress={() => setSelectedFilter(filter)}
    >
      <Text
        style={[
          styles.filterText,
          {
            color: selectedFilter === filter ? theme.colors.background : theme.colors.primary,
          },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderFixture = (fixture: TeamFixture, index: number) => (
    <TouchableOpacity
      key={fixture.id}
      style={[
        styles.fixtureContainer,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
      onPress={() => onFixturePress?.(fixture)}
    >
      <View style={styles.fixtureHeader}>
        <View style={styles.matchInfo}>
          <Text style={[styles.teamName, { color: theme.colors.text }]}>
            {fixture.team.shortName}
          </Text>
          <Text style={[styles.vsText, { color: theme.colors.textSecondary }]}>
            {fixture.isHome ? 'vs' : '@'}
          </Text>
          <Text style={[styles.teamName, { color: theme.colors.text }]}>
            {fixture.opponent.shortName}
          </Text>
        </View>
        
        <View style={styles.difficultyContainer}>
          <Animated.View
            style={[
              styles.difficultyBadge,
              {
                backgroundColor: getDifficultyColor(fixture.difficulty),
                transform: [{ scale: difficultyAnimation }],
              },
            ]}
          >
            <Text style={[styles.difficultyText, { color: theme.colors.background }]}>
              {fixture.difficulty}
            </Text>
          </Animated.View>
          <Text style={[styles.difficultyLabel, { color: theme.colors.textSecondary }]}>
            {getDifficultyText(fixture.difficulty)}
          </Text>
        </View>
      </View>
      
      <Text style={[styles.matchDate, { color: theme.colors.textSecondary }]}>
        {formatTime(fixture.kickoffTime)}
      </Text>
      
      <View style={styles.ratingsContainer}>
        <View style={styles.ratingItem}>
          <Text style={[styles.ratingValue, { color: getRatingColor(fixture.fixtureRating.attack) }]}>
            {fixture.fixtureRating.attack.toFixed(1)}
          </Text>
          <Text style={[styles.ratingLabel, { color: theme.colors.textSecondary }]}>
            Attack
          </Text>
        </View>
        <View style={styles.ratingItem}>
          <Text style={[styles.ratingValue, { color: getRatingColor(fixture.fixtureRating.defense) }]}>
            {fixture.fixtureRating.defense.toFixed(1)}
          </Text>
          <Text style={[styles.ratingLabel, { color: theme.colors.textSecondary }]}>
            Defense
          </Text>
        </View>
        <View style={styles.ratingItem}>
          <Text style={[styles.ratingValue, { color: getRatingColor(fixture.fixtureRating.overall) }]}>
            {fixture.fixtureRating.overall.toFixed(1)}
          </Text>
          <Text style={[styles.ratingLabel, { color: theme.colors.textSecondary }]}>
            Overall
          </Text>
        </View>
      </View>
      
      <View style={styles.predictionsContainer}>
        <View style={styles.predictionItem}>
          <Ionicons name="shield-checkmark" size={14} color={theme.colors.success} />
          <Text style={[styles.predictionText, { color: theme.colors.textSecondary }]}>
            CS: {(fixture.predictions.cleanSheetProbability * 100).toFixed(0)}%
          </Text>
        </View>
        <View style={styles.predictionItem}>
          <Ionicons name="football" size={14} color={theme.colors.primary} />
          <Text style={[styles.predictionText, { color: theme.colors.textSecondary }]}>
            xG: {fixture.predictions.expectedGoals.toFixed(1)}
          </Text>
        </View>
        <View style={styles.predictionItem}>
          <Ionicons name="trophy" size={14} color={theme.colors.warning} />
          <Text style={[styles.predictionText, { color: theme.colors.textSecondary }]}>
            Win: {(fixture.predictions.winProbability * 100).toFixed(0)}%
          </Text>
        </View>
      </View>
      
      <Text style={[styles.scorePrediction, { color: theme.colors.text }]}>
        Predicted: {fixture.predictions.scorePrediction}
      </Text>
      
      {fixture.keyPlayers.length > 0 && (
        <View style={styles.keyPlayersContainer}>
          <Text style={[styles.keyPlayersLabel, { color: theme.colors.textSecondary }]}>
            Key players:
          </Text>
          <View style={styles.keyPlayers}>
            {fixture.keyPlayers.slice(0, 2).map((player, idx) => (
              <View key={player.id} style={styles.keyPlayer}>
                <Text style={[styles.keyPlayerName, { color: theme.colors.text }]}>
                  {player.name}
                </Text>
                <Text style={[styles.keyPlayerProj, { color: theme.colors.primary }]}>
                  {player.projectedPoints.toFixed(1)}pts
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons
            name="analytics"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Fixture Analysis
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  const filteredFixtures = getFilteredFixtures();

  return (
    <Card style={[styles.card, style]} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons
            name="analytics"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Fixture Analysis
          </Text>
        </View>
      </View>

      {currentGameweek && (
        <Text variant="caption" color="textSecondary" style={styles.gameweekText}>
          {currentGameweek.name} fixtures with AI difficulty ratings
        </Text>
      )}

      <View style={styles.filtersContainer}>
        {renderFilterButton('all', 'All')}
        {renderFilterButton('easy', 'Easy')}
        {renderFilterButton('medium', 'Medium')}
        {renderFilterButton('hard', 'Hard')}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.fpl.difficulty.easy }]} />
          <Text variant="caption" color="textSecondary">Easy (1-2)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.fpl.difficulty.medium }]} />
          <Text variant="caption" color="textSecondary">Medium (3)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.fpl.difficulty.hard }]} />
          <Text variant="caption" color="textSecondary">Hard (4-5)</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.fixturesContainer}
      >
        {filteredFixtures.map(renderFixture)}
      </ScrollView>

      {filteredFixtures.length === 0 && (
        <View style={styles.noFixtures}>
          <Ionicons
            name="calendar-outline"
            size={32}
            color={theme.colors.textSecondary}
          />
          <Text variant="body2" color="textSecondary" style={styles.noFixturesText}>
            No fixtures match your filter
          </Text>
        </View>
      )}

      {filteredFixtures.length > 0 && (
        <View style={styles.footer}>
          <Button
            title="View Full Analysis"
            variant="outline"
            size="small"
            onPress={onPress}
            style={styles.viewAnalysisButton}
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
  gameweekText: {
    marginBottom: 12,
  },
  filtersContainer: {
    flexDirection: 'row',
    marginBottom: 12,
    gap: 8,
  },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '500',
  },
  legend: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 16,
    flexWrap: 'wrap',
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
  fixturesContainer: {
    paddingRight: 16,
  },
  fixtureContainer: {
    width: 280,
    marginRight: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  fixtureHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  matchInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  teamName: {
    fontSize: 14,
    fontWeight: '600',
  },
  vsText: {
    fontSize: 12,
  },
  difficultyContainer: {
    alignItems: 'center',
    gap: 2,
  },
  difficultyBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  difficultyLabel: {
    fontSize: 10,
  },
  matchDate: {
    fontSize: 12,
    marginBottom: 12,
  },
  ratingsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  ratingItem: {
    alignItems: 'center',
  },
  ratingValue: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  ratingLabel: {
    fontSize: 10,
    marginTop: 2,
  },
  predictionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  predictionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  predictionText: {
    fontSize: 11,
  },
  scorePrediction: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  keyPlayersContainer: {
    marginTop: 8,
  },
  keyPlayersLabel: {
    fontSize: 11,
    marginBottom: 6,
  },
  keyPlayers: {
    flexDirection: 'row',
    gap: 12,
  },
  keyPlayer: {
    flex: 1,
  },
  keyPlayerName: {
    fontSize: 12,
    fontWeight: '500',
  },
  keyPlayerProj: {
    fontSize: 11,
    marginTop: 2,
  },
  loading: {
    paddingVertical: 40,
  },
  noFixtures: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  noFixturesText: {
    marginTop: 8,
  },
  footer: {
    alignItems: 'center',
    marginTop: 16,
  },
  viewAnalysisButton: {
    minWidth: 150,
  },
});

export default FixtureAnalysisCard;