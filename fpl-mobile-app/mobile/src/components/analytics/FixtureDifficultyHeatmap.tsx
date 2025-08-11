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

interface TeamFixture {
  teamId: number;
  teamName: string;
  teamShortName: string;
  teamColor: string;
  fixtures: {
    gameweek: number;
    opponent: string;
    opponentShortName: string;
    isHome: boolean;
    difficulty: 1 | 2 | 3 | 4 | 5;
    kickoffTime: string;
  }[];
}

interface FixtureDifficultyHeatmapProps {
  gameweekRange?: number;
  selectedTeams?: number[];
  showInteractivity?: boolean;
  style?: any;
}

const { width } = Dimensions.get('window');

const FixtureDifficultyHeatmap: React.FC<FixtureDifficultyHeatmapProps> = ({
  gameweekRange = 6,
  selectedTeams = [],
  showInteractivity = true,
  style,
}) => {
  const { theme } = useTheme();
  
  const [fixtureData, setFixtureData] = useState<TeamFixture[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFixture, setSelectedFixture] = useState<{team: string; gameweek: number; fixture: any} | null>(null);
  const [filterDifficulty, setFilterDifficulty] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [animationValues, setAnimationValues] = useState<Map<string, Animated.Value>>(new Map());

  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    loadFixtureData();
  }, [gameweekRange, selectedTeams]);

  const loadFixtureData = async () => {
    setLoading(true);
    
    try {
      // Mock fixture data for demonstration
      const mockData: TeamFixture[] = [
        {
          teamId: 1,
          teamName: 'Manchester City',
          teamShortName: 'MCI',
          teamColor: '#6CABDD',
          fixtures: [
            { gameweek: 22, opponent: 'Burnley', opponentShortName: 'BUR', isHome: true, difficulty: 2, kickoffTime: '2024-01-20T15:00:00Z' },
            { gameweek: 23, opponent: 'Everton', opponentShortName: 'EVE', isHome: false, difficulty: 2, kickoffTime: '2024-01-27T15:00:00Z' },
            { gameweek: 24, opponent: 'Chelsea', opponentShortName: 'CHE', isHome: true, difficulty: 3, kickoffTime: '2024-02-03T15:00:00Z' },
            { gameweek: 25, opponent: 'Liverpool', opponentShortName: 'LIV', isHome: false, difficulty: 4, kickoffTime: '2024-02-10T16:30:00Z' },
            { gameweek: 26, opponent: 'Arsenal', opponentShortName: 'ARS', isHome: true, difficulty: 4, kickoffTime: '2024-02-17T16:30:00Z' },
            { gameweek: 27, opponent: 'Brighton', opponentShortName: 'BHA', isHome: false, difficulty: 3, kickoffTime: '2024-02-24T15:00:00Z' },
          ],
        },
        {
          teamId: 2,
          teamName: 'Arsenal',
          teamShortName: 'ARS',
          teamColor: '#EF0107',
          fixtures: [
            { gameweek: 22, opponent: 'Liverpool', opponentShortName: 'LIV', isHome: false, difficulty: 5, kickoffTime: '2024-01-20T16:30:00Z' },
            { gameweek: 23, opponent: 'Crystal Palace', opponentShortName: 'CRY', isHome: true, difficulty: 2, kickoffTime: '2024-01-27T15:00:00Z' },
            { gameweek: 24, opponent: 'Newcastle', opponentShortName: 'NEW', isHome: false, difficulty: 3, kickoffTime: '2024-02-03T15:00:00Z' },
            { gameweek: 25, opponent: 'Sheffield United', opponentShortName: 'SHU', isHome: true, difficulty: 1, kickoffTime: '2024-02-10T15:00:00Z' },
            { gameweek: 26, opponent: 'Manchester City', opponentShortName: 'MCI', isHome: false, difficulty: 5, kickoffTime: '2024-02-17T16:30:00Z' },
            { gameweek: 27, opponent: 'Tottenham', opponentShortName: 'TOT', isHome: true, difficulty: 4, kickoffTime: '2024-02-24T16:30:00Z' },
          ],
        },
        {
          teamId: 3,
          teamName: 'Liverpool',
          teamShortName: 'LIV',
          teamColor: '#C8102E',
          fixtures: [
            { gameweek: 22, opponent: 'Arsenal', opponentShortName: 'ARS', isHome: true, difficulty: 4, kickoffTime: '2024-01-20T16:30:00Z' },
            { gameweek: 23, opponent: 'Bournemouth', opponentShortName: 'BOU', isHome: false, difficulty: 2, kickoffTime: '2024-01-27T15:00:00Z' },
            { gameweek: 24, opponent: 'Luton Town', opponentShortName: 'LUT', isHome: true, difficulty: 1, kickoffTime: '2024-02-03T15:00:00Z' },
            { gameweek: 25, opponent: 'Manchester City', opponentShortName: 'MCI', isHome: true, difficulty: 5, kickoffTime: '2024-02-10T16:30:00Z' },
            { gameweek: 26, opponent: 'Chelsea', opponentShortName: 'CHE', isHome: false, difficulty: 3, kickoffTime: '2024-02-17T15:00:00Z' },
            { gameweek: 27, opponent: 'Nottingham Forest', opponentShortName: 'NFO', isHome: true, difficulty: 2, kickoffTime: '2024-02-24T15:00:00Z' },
          ],
        },
        {
          teamId: 4,
          teamName: 'Chelsea',
          teamShortName: 'CHE',
          teamColor: '#034694',
          fixtures: [
            { gameweek: 22, opponent: 'Sheffield United', opponentShortName: 'SHU', isHome: true, difficulty: 1, kickoffTime: '2024-01-20T15:00:00Z' },
            { gameweek: 23, opponent: 'Wolves', opponentShortName: 'WOL', isHome: false, difficulty: 3, kickoffTime: '2024-01-27T15:00:00Z' },
            { gameweek: 24, opponent: 'Manchester City', opponentShortName: 'MCI', isHome: false, difficulty: 5, kickoffTime: '2024-02-03T15:00:00Z' },
            { gameweek: 25, opponent: 'Brentford', opponentShortName: 'BRE', isHome: true, difficulty: 2, kickoffTime: '2024-02-10T15:00:00Z' },
            { gameweek: 26, opponent: 'Liverpool', opponentShortName: 'LIV', isHome: true, difficulty: 4, kickoffTime: '2024-02-17T15:00:00Z' },
            { gameweek: 27, opponent: 'West Ham', opponentShortName: 'WHU', isHome: false, difficulty: 3, kickoffTime: '2024-02-24T15:00:00Z' },
          ],
        },
        {
          teamId: 5,
          teamName: 'Tottenham',
          teamShortName: 'TOT',
          teamColor: '#132257',
          fixtures: [
            { gameweek: 22, opponent: 'Brentford', opponentShortName: 'BRE', isHome: false, difficulty: 3, kickoffTime: '2024-01-20T15:00:00Z' },
            { gameweek: 23, opponent: 'Brighton', opponentShortName: 'BHA', isHome: true, difficulty: 2, kickoffTime: '2024-01-27T15:00:00Z' },
            { gameweek: 24, opponent: 'Fulham', opponentShortName: 'FUL', isHome: false, difficulty: 2, kickoffTime: '2024-02-03T15:00:00Z' },
            { gameweek: 25, opponent: 'West Ham', opponentShortName: 'WHU', isHome: true, difficulty: 3, kickoffTime: '2024-02-10T15:00:00Z' },
            { gameweek: 26, opponent: 'Newcastle', opponentShortName: 'NEW', isHome: false, difficulty: 4, kickoffTime: '2024-02-17T15:00:00Z' },
            { gameweek: 27, opponent: 'Arsenal', opponentShortName: 'ARS', isHome: false, difficulty: 5, kickoffTime: '2024-02-24T16:30:00Z' },
          ],
        },
        {
          teamId: 6,
          teamName: 'Newcastle',
          teamShortName: 'NEW',
          teamColor: '#241F20',
          fixtures: [
            { gameweek: 22, opponent: 'Aston Villa', opponentShortName: 'AVL', isHome: true, difficulty: 3, kickoffTime: '2024-01-20T15:00:00Z' },
            { gameweek: 23, opponent: 'Luton Town', opponentShortName: 'LUT', isHome: false, difficulty: 1, kickoffTime: '2024-01-27T15:00:00Z' },
            { gameweek: 24, opponent: 'Arsenal', opponentShortName: 'ARS', isHome: true, difficulty: 4, kickoffTime: '2024-02-03T15:00:00Z' },
            { gameweek: 25, opponent: 'Crystal Palace', opponentShortName: 'CRY', isHome: false, difficulty: 2, kickoffTime: '2024-02-10T15:00:00Z' },
            { gameweek: 26, opponent: 'Tottenham', opponentShortName: 'TOT', isHome: true, difficulty: 3, kickoffTime: '2024-02-17T15:00:00Z' },
            { gameweek: 27, opponent: 'West Ham', opponentShortName: 'WHU', isHome: false, difficulty: 3, kickoffTime: '2024-02-24T15:00:00Z' },
          ],
        },
      ];

      // Initialize animation values for each fixture
      const animMap = new Map<string, Animated.Value>();
      mockData.forEach(team => {
        team.fixtures.forEach(fixture => {
          const key = `${team.teamId}-${fixture.gameweek}`;
          animMap.set(key, new Animated.Value(0));
        });
      });
      setAnimationValues(animMap);

      setFixtureData(mockData);
      
      // Animate fixtures in
      setTimeout(() => {
        const animations = Array.from(animMap.values()).map((anim, index) =>
          Animated.timing(anim, {
            toValue: 1,
            duration: 300,
            delay: index * 50,
            useNativeDriver: true,
          })
        );
        
        Animated.stagger(25, animations).start();
      }, 100);
      
    } catch (error) {
      console.error('Failed to load fixture data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getDifficultyColor = (difficulty: number) => {
    switch (difficulty) {
      case 1: return '#00FF87'; // Easy - bright green
      case 2: return '#4CAF50'; // Easy-medium - green
      case 3: return '#FFC107'; // Medium - yellow
      case 4: return '#FF5722'; // Hard - orange
      case 5: return '#F44336'; // Very hard - red
      default: return theme.colors.textSecondary;
    }
  };

  const getDifficultyLabel = (difficulty: number) => {
    switch (difficulty) {
      case 1: return 'Very Easy';
      case 2: return 'Easy';
      case 3: return 'Medium';
      case 4: return 'Hard';
      case 5: return 'Very Hard';
      default: return 'Unknown';
    }
  };

  const getGameweeks = () => {
    if (fixtureData.length === 0) return [];
    return fixtureData[0].fixtures.map(f => f.gameweek).sort((a, b) => a - b);
  };

  const getFilteredTeams = () => {
    if (selectedTeams.length > 0) {
      return fixtureData.filter(team => selectedTeams.includes(team.teamId));
    }
    return fixtureData;
  };

  const shouldShowFixture = (difficulty: number) => {
    if (filterDifficulty === 'all') return true;
    if (filterDifficulty === 'easy') return difficulty <= 2;
    if (filterDifficulty === 'medium') return difficulty === 3;
    if (filterDifficulty === 'hard') return difficulty >= 4;
    return true;
  };

  const handleFixturePress = (team: TeamFixture, fixture: any) => {
    if (!showInteractivity) return;
    
    setSelectedFixture({
      team: team.teamName,
      gameweek: fixture.gameweek,
      fixture: fixture,
    });

    // Animate the pressed fixture
    const key = `${team.teamId}-${fixture.gameweek}`;
    const animation = animationValues.get(key);
    if (animation) {
      Animated.sequence([
        Animated.timing(animation, {
          toValue: 1.2,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(animation, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  };

  const getTeamAverageDifficulty = (team: TeamFixture) => {
    const total = team.fixtures.reduce((sum, f) => sum + f.difficulty, 0);
    return (total / team.fixtures.length).toFixed(1);
  };

  const renderFilterButtons = () => (
    <View style={styles.filterContainer}>
      {[
        { key: 'all', label: 'All' },
        { key: 'easy', label: 'Easy' },
        { key: 'medium', label: 'Medium' },
        { key: 'hard', label: 'Hard' },
      ].map(filter => (
        <TouchableOpacity
          key={filter.key}
          style={[
            styles.filterButton,
            {
              backgroundColor: filterDifficulty === filter.key 
                ? theme.colors.primary 
                : 'transparent',
              borderColor: theme.colors.primary,
            },
          ]}
          onPress={() => setFilterDifficulty(filter.key as typeof filterDifficulty)}
        >
          <Text
            style={[
              styles.filterText,
              {
                color: filterDifficulty === filter.key 
                  ? theme.colors.background 
                  : theme.colors.primary,
              },
            ]}
          >
            {filter.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderHeatmapGrid = () => {
    const gameweeks = getGameweeks();
    const teams = getFilteredTeams();
    
    if (teams.length === 0) return null;

    return (
      <ScrollView 
        ref={scrollRef}
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gridContainer}
      >
        <View style={styles.heatmapGrid}>
          {/* Header row with gameweeks */}
          <View style={styles.headerRow}>
            <View style={[styles.headerCell, styles.teamNameCell]}>
              <Text style={[styles.headerText, { color: theme.colors.text }]}>
                Team
              </Text>
            </View>
            {gameweeks.map(gw => (
              <View key={gw} style={styles.headerCell}>
                <Text style={[styles.headerText, { color: theme.colors.text }]}>
                  GW{gw}
                </Text>
              </View>
            ))}
            <View style={styles.headerCell}>
              <Text style={[styles.headerText, { color: theme.colors.text }]}>
                Avg
              </Text>
            </View>
          </View>

          {/* Team rows */}
          {teams.map(team => (
            <View key={team.teamId} style={styles.teamRow}>
              <View style={[styles.teamCell, { backgroundColor: theme.colors.surface }]}>
                <Text 
                  style={[
                    styles.teamName, 
                    { color: team.teamColor || theme.colors.text }
                  ]} 
                  numberOfLines={1}
                >
                  {team.teamShortName}
                </Text>
              </View>
              
              {gameweeks.map(gw => {
                const fixture = team.fixtures.find(f => f.gameweek === gw);
                const key = `${team.teamId}-${gw}`;
                const animValue = animationValues.get(key) || new Animated.Value(1);
                
                if (!fixture) {
                  return (
                    <View key={gw} style={[styles.fixtureCell, styles.emptyCell]}>
                      <Text style={[styles.emptyCellText, { color: theme.colors.textSecondary }]}>
                        -
                      </Text>
                    </View>
                  );
                }

                if (!shouldShowFixture(fixture.difficulty)) {
                  return (
                    <View key={gw} style={[styles.fixtureCell, styles.hiddenCell]}>
                      <Text style={[styles.hiddenCellText, { color: theme.colors.textSecondary }]}>
                        ·
                      </Text>
                    </View>
                  );
                }

                return (
                  <TouchableOpacity
                    key={gw}
                    style={styles.fixtureCell}
                    onPress={() => handleFixturePress(team, fixture)}
                    activeOpacity={0.7}
                  >
                    <Animated.View
                      style={[
                        styles.fixtureContent,
                        {
                          backgroundColor: getDifficultyColor(fixture.difficulty),
                          transform: [{ scale: animValue }],
                          opacity: animValue,
                        },
                      ]}
                    >
                      <Text style={[styles.opponentText, { color: '#FFFFFF' }]}>
                        {fixture.opponentShortName}
                      </Text>
                      <Text style={[styles.venueText, { color: '#FFFFFF' }]}>
                        {fixture.isHome ? 'H' : 'A'}
                      </Text>
                      <Text style={[styles.difficultyText, { color: '#FFFFFF' }]}>
                        {fixture.difficulty}
                      </Text>
                    </Animated.View>
                  </TouchableOpacity>
                );
              })}
              
              {/* Average difficulty */}
              <View style={[styles.fixtureCell, styles.avgCell]}>
                <Text style={[styles.avgText, { color: theme.colors.text }]}>
                  {getTeamAverageDifficulty(team)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  };

  const renderDetailPanel = () => {
    if (!selectedFixture || !showInteractivity) return null;

    const fixture = selectedFixture.fixture;
    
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
          <View style={styles.detailTeamInfo}>
            <Text style={[styles.detailTeamName, { color: theme.colors.text }]}>
              {selectedFixture.team}
            </Text>
            <Text style={[styles.detailGameweek, { color: theme.colors.textSecondary }]}>
              Gameweek {selectedFixture.gameweek}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setSelectedFixture(null)}
            style={styles.closeButton}
          >
            <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.detailFixture}>
          <View style={[styles.difficultyBadge, { backgroundColor: getDifficultyColor(fixture.difficulty) }]}>
            <Text style={[styles.difficultyBadgeText, { color: '#FFFFFF' }]}>
              {fixture.difficulty}
            </Text>
          </View>
          
          <View style={styles.fixtureInfo}>
            <Text style={[styles.fixtureMatchup, { color: theme.colors.text }]}>
              {fixture.isHome ? 'vs' : '@'} {fixture.opponent}
            </Text>
            <Text style={[styles.fixtureDifficultyLabel, { color: theme.colors.textSecondary }]}>
              {getDifficultyLabel(fixture.difficulty)}
            </Text>
            <Text style={[styles.fixtureTime, { color: theme.colors.textSecondary }]}>
              {new Date(fixture.kickoffTime).toLocaleDateString('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </Text>
          </View>
        </View>
      </Animated.View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="grid" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Fixture Difficulty Heatmap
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
          <Ionicons name="grid" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Fixture Difficulty Heatmap
          </Text>
        </View>
      </View>

      <Text variant="caption" color="textSecondary" style={styles.subtitle}>
        Next {gameweekRange} gameweeks • Tap fixtures for details
      </Text>

      {renderFilterButtons()}
      {renderHeatmapGrid()}
      {renderDetailPanel()}

      <View style={styles.legend}>
        {[1, 2, 3, 4, 5].map(difficulty => (
          <View key={difficulty} style={styles.legendItem}>
            <View 
              style={[
                styles.legendSquare, 
                { backgroundColor: getDifficultyColor(difficulty) }
              ]} 
            />
            <Text variant="caption" color="textSecondary">
              {difficulty}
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
    marginBottom: 12,
  },
  filterContainer: {
    flexDirection: 'row',
    marginBottom: 16,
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
  gridContainer: {
    paddingRight: 16,
  },
  heatmapGrid: {
    minWidth: width - 32,
  },
  headerRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  headerCell: {
    width: 50,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamNameCell: {
    width: 60,
  },
  headerText: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  teamRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  teamCell: {
    width: 60,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    marginRight: 4,
  },
  teamName: {
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  fixtureCell: {
    width: 50,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  fixtureContent: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  opponentText: {
    fontSize: 9,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  venueText: {
    fontSize: 8,
    textAlign: 'center',
    opacity: 0.9,
  },
  difficultyText: {
    fontSize: 10,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  emptyCell: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 6,
  },
  emptyCellText: {
    fontSize: 12,
  },
  hiddenCell: {
    backgroundColor: 'transparent',
  },
  hiddenCellText: {
    fontSize: 16,
    opacity: 0.3,
  },
  avgCell: {
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 6,
  },
  avgText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  detailPanel: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 16,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailTeamInfo: {
    flex: 1,
  },
  detailTeamName: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  detailGameweek: {
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    padding: 4,
  },
  detailFixture: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  difficultyBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyBadgeText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  fixtureInfo: {
    flex: 1,
  },
  fixtureMatchup: {
    fontSize: 16,
    fontWeight: '600',
  },
  fixtureDifficultyLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  fixtureTime: {
    fontSize: 11,
    marginTop: 2,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
    gap: 12,
  },
  legendItem: {
    alignItems: 'center',
    gap: 4,
  },
  legendSquare: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  loading: {
    paddingVertical: 60,
  },
});

export default FixtureDifficultyHeatmap;