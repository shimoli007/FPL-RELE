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
import { useWebSocketEvent } from '@/services/websocket';

interface TeamStanding {
  id: number;
  name: string;
  shortName: string;
  position: number;
  points: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalDifference: number;
  form: string[];
  zone: 'promotion' | 'relegation' | 'safe';
  positionChange: number; // +1 for up, -1 for down, 0 for no change
}

interface PromotionRelegationCardProps {
  onPress?: () => void;
  style?: any;
}

const { width } = Dimensions.get('window');

const PromotionRelegationCard: React.FC<PromotionRelegationCardProps> = ({
  onPress,
  style,
}) => {
  const { theme } = useTheme();
  
  const [standings, setStandings] = useState<TeamStanding[]>([]);
  const [loading, setLoading] = useState(true);
  const [focusedTeam, setFocusedTeam] = useState<number | null>(null);
  
  const animatedValues = useRef<{ [key: number]: Animated.Value }>({});
  const positionAnimations = useRef<{ [key: number]: Animated.Value }>({});

  // WebSocket listener for standings updates
  useWebSocketEvent('standings_update', (data: TeamStanding[]) => {
    const sortedStandings = data.sort((a, b) => a.position - b.position);
    
    // Animate position changes
    sortedStandings.forEach(team => {
      if (!positionAnimations.current[team.id]) {
        positionAnimations.current[team.id] = new Animated.Value(0);
      }
      
      if (team.positionChange !== 0) {
        Animated.sequence([
          Animated.timing(positionAnimations.current[team.id], {
            toValue: team.positionChange > 0 ? -10 : 10,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.timing(positionAnimations.current[team.id], {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
          }),
        ]).start();
      }
    });
    
    setStandings(sortedStandings);
    setLoading(false);
  });

  // Initialize animated values for each team
  useEffect(() => {
    standings.forEach(team => {
      if (!animatedValues.current[team.id]) {
        animatedValues.current[team.id] = new Animated.Value(1);
      }
      if (!positionAnimations.current[team.id]) {
        positionAnimations.current[team.id] = new Animated.Value(0);
      }
    });
  }, [standings]);

  // Mock data for development
  useEffect(() => {
    const mockStandings: TeamStanding[] = [
      {
        id: 1,
        name: 'Manchester City',
        shortName: 'MCI',
        position: 1,
        points: 68,
        played: 26,
        won: 21,
        drawn: 5,
        lost: 0,
        goalDifference: 45,
        form: ['W', 'W', 'D', 'W', 'W'],
        zone: 'safe',
        positionChange: 0,
      },
      {
        id: 2,
        name: 'Arsenal',
        shortName: 'ARS',
        position: 2,
        points: 65,
        played: 26,
        won: 20,
        drawn: 5,
        lost: 1,
        goalDifference: 38,
        form: ['W', 'W', 'W', 'L', 'W'],
        zone: 'safe',
        positionChange: 1,
      },
      {
        id: 18,
        name: 'Luton Town',
        shortName: 'LUT',
        position: 18,
        points: 19,
        played: 26,
        won: 4,
        drawn: 7,
        lost: 15,
        goalDifference: -28,
        form: ['L', 'L', 'D', 'L', 'L'],
        zone: 'relegation',
        positionChange: -1,
      },
      {
        id: 19,
        name: 'Burnley',
        shortName: 'BUR',
        position: 19,
        points: 16,
        played: 26,
        won: 3,
        drawn: 7,
        lost: 16,
        goalDifference: -32,
        form: ['L', 'L', 'L', 'D', 'L'],
        zone: 'relegation',
        positionChange: 0,
      },
      {
        id: 20,
        name: 'Sheffield United',
        shortName: 'SHU',
        position: 20,
        points: 13,
        played: 26,
        won: 3,
        drawn: 4,
        lost: 19,
        goalDifference: -45,
        form: ['L', 'L', 'L', 'L', 'L'],
        zone: 'relegation',
        positionChange: 0,
      },
    ];

    setTimeout(() => {
      setStandings(mockStandings);
      setLoading(false);
    }, 1000);
  }, []);

  const getZoneColor = (zone: TeamStanding['zone']) => {
    switch (zone) {
      case 'promotion':
        return theme.colors.success;
      case 'relegation':
        return theme.colors.error;
      default:
        return theme.colors.textSecondary;
    }
  };

  const getZoneText = (zone: TeamStanding['zone']) => {
    switch (zone) {
      case 'promotion':
        return 'PROM';
      case 'relegation':
        return 'REL';
      default:
        return '';
    }
  };

  const getFormColor = (result: string) => {
    switch (result) {
      case 'W':
        return theme.colors.success;
      case 'D':
        return theme.colors.warning;
      case 'L':
        return theme.colors.error;
      default:
        return theme.colors.textSecondary;
    }
  };

  const handleTeamPress = (teamId: number) => {
    setFocusedTeam(teamId);
    
    if (animatedValues.current[teamId]) {
      Animated.sequence([
        Animated.timing(animatedValues.current[teamId], {
          toValue: 0.95,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValues.current[teamId], {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ]).start();
    }
    
    setTimeout(() => setFocusedTeam(null), 200);
  };

  const renderPositionChange = (change: number) => {
    if (change === 0) return null;
    
    return (
      <View style={[styles.changeIndicator, { backgroundColor: change > 0 ? theme.colors.success : theme.colors.error }]}>
        <Ionicons
          name={change > 0 ? 'arrow-up' : 'arrow-down'}
          size={10}
          color={theme.colors.background}
        />
      </View>
    );
  };

  const renderTeamRow = (team: TeamStanding) => {
    const animatedValue = animatedValues.current[team.id] || new Animated.Value(1);
    const positionAnimation = positionAnimations.current[team.id] || new Animated.Value(0);
    
    return (
      <Animated.View
        key={team.id}
        style={[
          {
            transform: [
              { scale: animatedValue },
              { translateY: positionAnimation },
            ],
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.teamRow,
            {
              backgroundColor: focusedTeam === team.id ? theme.colors.surface : 'transparent',
              borderColor: theme.colors.border,
            },
          ]}
          onPress={() => handleTeamPress(team.id)}
        >
          <View style={styles.positionContainer}>
            <Text style={[styles.position, { color: theme.colors.text }]}>
              {team.position}
            </Text>
            {renderPositionChange(team.positionChange)}
          </View>
          
          <View style={[styles.zoneIndicator, { backgroundColor: getZoneColor(team.zone) }]}>
            <Text style={[styles.zoneText, { color: theme.colors.background }]}>
              {getZoneText(team.zone)}
            </Text>
          </View>
          
          <View style={styles.teamInfo}>
            <Text style={[styles.teamName, { color: theme.colors.text }]} numberOfLines={1}>
              {team.shortName}
            </Text>
            <Text style={[styles.teamStats, { color: theme.colors.textSecondary }]}>
              {team.points}pts
            </Text>
          </View>
          
          <View style={styles.formContainer}>
            {team.form.slice(-3).map((result, index) => (
              <View
                key={index}
                style={[
                  styles.formBadge,
                  { backgroundColor: getFormColor(result) },
                ]}
              >
                <Text style={[styles.formText, { color: theme.colors.background }]}>
                  {result}
                </Text>
              </View>
            ))}
          </View>
          
          <View style={styles.statsContainer}>
            <Text style={[styles.goalDiff, { color: theme.colors.text }]}>
              {team.goalDifference > 0 ? '+' : ''}{team.goalDifference}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons
            name="trophy"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Promotion/Relegation Zone
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  const promotionTeams = standings.filter(team => team.zone === 'promotion');
  const relegationTeams = standings.filter(team => team.zone === 'relegation');
  const displayTeams = [...promotionTeams, ...relegationTeams].sort((a, b) => a.position - b.position);

  return (
    <Card style={[styles.card, style]} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons
            name="trophy"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Promotion/Relegation Zone
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.success }]} />
          <Text variant="caption" color="textSecondary">Promotion</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.error }]} />
          <Text variant="caption" color="textSecondary">Relegation</Text>
        </View>
      </View>

      <View style={styles.tableContainer}>
        {displayTeams.map(renderTeamRow)}
      </View>

      {displayTeams.length > 0 && (
        <TouchableOpacity style={styles.viewMoreButton} onPress={onPress}>
          <Text variant="caption" color="primary">
            View full table
          </Text>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={theme.colors.primary}
          />
        </TouchableOpacity>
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
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legend: {
    flexDirection: 'row',
    marginBottom: 12,
    gap: 16,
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
  tableContainer: {
    gap: 2,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginVertical: 1,
  },
  positionContainer: {
    width: 30,
    flexDirection: 'row',
    alignItems: 'center',
  },
  position: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    minWidth: 20,
  },
  changeIndicator: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  zoneIndicator: {
    width: 4,
    height: 24,
    borderRadius: 2,
    marginHorizontal: 8,
  },
  zoneText: {
    fontSize: 8,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  teamInfo: {
    flex: 1,
    marginLeft: 8,
  },
  teamName: {
    fontSize: 14,
    fontWeight: '600',
  },
  teamStats: {
    fontSize: 12,
    marginTop: 1,
  },
  formContainer: {
    flexDirection: 'row',
    gap: 2,
    marginRight: 12,
  },
  formBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  statsContainer: {
    alignItems: 'flex-end',
    minWidth: 30,
  },
  goalDiff: {
    fontSize: 12,
    fontWeight: '500',
  },
  loading: {
    paddingVertical: 20,
  },
  viewMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
});

export default PromotionRelegationCard;