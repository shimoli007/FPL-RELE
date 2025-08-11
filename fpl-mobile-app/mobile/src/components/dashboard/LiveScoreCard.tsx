import React, { useState, useEffect } from 'react';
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
import { useAppSelector } from '@/store/hooks';
import { selectCurrentGameweek } from '@/store/slices/fplSlice';

interface LiveScore {
  matchId: number;
  homeTeam: {
    id: number;
    name: string;
    shortName: string;
    score: number;
  };
  awayTeam: {
    id: number;
    name: string;
    shortName: string;
    score: number;
  };
  status: 'scheduled' | 'live' | 'halftime' | 'finished';
  minute: number;
  kickoffTime: string;
}

interface LiveScoreCardProps {
  onPress?: () => void;
  style?: any;
}

const { width } = Dimensions.get('window');

const LiveScoreCard: React.FC<LiveScoreCardProps> = ({ onPress, style }) => {
  const { theme } = useTheme();
  const currentGameweek = useAppSelector(selectCurrentGameweek);
  
  const [liveScores, setLiveScores] = useState<LiveScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [pulseAnimation] = useState(new Animated.Value(1));
  const [slideAnimation] = useState(new Animated.Value(0));

  // WebSocket listener for live score updates
  useWebSocketEvent('live_scores', (data: LiveScore[]) => {
    setLiveScores(data);
    setLoading(false);
    
    // Trigger pulse animation on score update
    Animated.sequence([
      Animated.timing(pulseAnimation, {
        toValue: 1.1,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(pulseAnimation, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  });

  // Slide animation for match changes
  useEffect(() => {
    Animated.timing(slideAnimation, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [liveScores]);

  // Mock data for development
  useEffect(() => {
    const mockData: LiveScore[] = [
      {
        matchId: 1,
        homeTeam: { id: 1, name: 'Arsenal', shortName: 'ARS', score: 2 },
        awayTeam: { id: 2, name: 'Chelsea', shortName: 'CHE', score: 1 },
        status: 'live',
        minute: 67,
        kickoffTime: '2024-01-15T15:00:00Z',
      },
      {
        matchId: 2,
        homeTeam: { id: 3, name: 'Liverpool', shortName: 'LIV', score: 1 },
        awayTeam: { id: 4, name: 'Manchester City', shortName: 'MCI', score: 1 },
        status: 'halftime',
        minute: 45,
        kickoffTime: '2024-01-15T17:30:00Z',
      },
    ];
    
    setTimeout(() => {
      setLiveScores(mockData);
      setLoading(false);
    }, 1000);
  }, []);

  const getStatusColor = (status: LiveScore['status']) => {
    switch (status) {
      case 'live':
        return theme.colors.error;
      case 'halftime':
        return theme.colors.warning;
      case 'finished':
        return theme.colors.success;
      default:
        return theme.colors.textSecondary;
    }
  };

  const getStatusText = (status: LiveScore['status'], minute: number) => {
    switch (status) {
      case 'live':
        return `${minute}'`;
      case 'halftime':
        return 'HT';
      case 'finished':
        return 'FT';
      default:
        return 'Scheduled';
    }
  };

  const renderLiveIndicator = () => (
    <Animated.View
      style={[
        styles.liveIndicator,
        { backgroundColor: theme.colors.error },
        { transform: [{ scale: pulseAnimation }] },
      ]}
    >
      <Text style={[styles.liveText, { color: theme.colors.background }]}>
        LIVE
      </Text>
    </Animated.View>
  );

  const renderMatchScore = (match: LiveScore, index: number) => (
    <Animated.View
      key={match.matchId}
      style={[
        styles.matchContainer,
        { 
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          transform: [
            {
              translateX: slideAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: [width, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.teamsContainer}>
        <View style={styles.teamRow}>
          <Text style={[styles.teamName, { color: theme.colors.text }]}>
            {match.homeTeam.shortName}
          </Text>
          <Text style={[styles.score, { color: theme.colors.text }]}>
            {match.homeTeam.score}
          </Text>
        </View>
        
        <View style={styles.matchInfo}>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: getStatusColor(match.status) },
            ]}
          >
            <Text style={[styles.statusText, { color: theme.colors.background }]}>
              {getStatusText(match.status, match.minute)}
            </Text>
          </View>
        </View>
        
        <View style={styles.teamRow}>
          <Text style={[styles.teamName, { color: theme.colors.text }]}>
            {match.awayTeam.shortName}
          </Text>
          <Text style={[styles.score, { color: theme.colors.text }]}>
            {match.awayTeam.score}
          </Text>
        </View>
      </View>
    </Animated.View>
  );

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons
            name="football"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Live Scores
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons
            name="football"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Live Scores
          </Text>
          {liveScores.some(match => match.status === 'live') && renderLiveIndicator()}
        </View>
        
        {currentGameweek && (
          <Text variant="caption" color="textSecondary">
            {currentGameweek.name}
          </Text>
        )}
      </View>

      <View style={styles.scoresContainer}>
        {liveScores.length > 0 ? (
          liveScores.slice(0, 3).map((match, index) => renderMatchScore(match, index))
        ) : (
          <View style={styles.noMatches}>
            <Ionicons
              name="calendar-outline"
              size={32}
              color={theme.colors.textSecondary}
            />
            <Text variant="body2" color="textSecondary" style={styles.noMatchesText}>
              No live matches
            </Text>
          </View>
        )}
      </View>

      {liveScores.length > 3 && (
        <TouchableOpacity style={styles.viewMoreButton} onPress={onPress}>
          <Text variant="caption" color="primary">
            View all matches ({liveScores.length})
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
  liveIndicator: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  liveText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  scoresContainer: {
    gap: 8,
  },
  matchContainer: {
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
  },
  teamsContainer: {
    flexDirection: 'column',
    gap: 8,
  },
  teamRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  teamName: {
    fontSize: 14,
    fontWeight: '600',
  },
  score: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  matchInfo: {
    alignItems: 'center',
    marginVertical: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    minWidth: 40,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  loading: {
    paddingVertical: 20,
  },
  noMatches: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  noMatchesText: {
    marginTop: 8,
  },
  viewMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
});

export default LiveScoreCard;