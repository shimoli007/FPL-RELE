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

interface TeamPlayer {
  id: number;
  webName: string;
  fullName: string;
  team: {
    id: number;
    name: string;
    shortName: string;
  };
  position: 'GKP' | 'DEF' | 'MID' | 'FWD';
  price: number;
  points: number;
  form: number;
  isPlaying: boolean;
  isCaptain: boolean;
  isViceCaptain: boolean;
  multiplier: number;
  projectedPoints: number;
  status: 'available' | 'injured' | 'suspended' | 'doubtful';
  minutes: number;
  transfers: {
    transfersIn: number;
    transfersOut: number;
    priceChange: number;
  };
}

interface TeamOverview {
  totalValue: number;
  bankBalance: number;
  totalPoints: number;
  gameweekPoints: number;
  rank: number;
  gameweekRank: number;
  projectedPoints: number;
  players: TeamPlayer[];
  formation: string;
  transfers: {
    used: number;
    available: number;
    cost: number;
  };
  chips: {
    available: string[];
    used: string[];
  };
}

interface TeamOverviewCardProps {
  onPress?: () => void;
  onPlayerPress?: (player: TeamPlayer) => void;
  style?: any;
}

const TeamOverviewCard: React.FC<TeamOverviewCardProps> = ({
  onPress,
  onPlayerPress,
  style,
}) => {
  const { theme } = useTheme();
  const currentGameweek = useAppSelector(selectCurrentGameweek);
  
  const [teamData, setTeamData] = useState<TeamOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [captainAnimation] = useState(new Animated.Value(1));

  // WebSocket listener for team updates
  useWebSocketEvent('team_update', (data: TeamOverview) => {
    setTeamData(data);
    setLoading(false);
    
    // Animate captain badge
    Animated.loop(
      Animated.sequence([
        Animated.timing(captainAnimation, {
          toValue: 1.1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(captainAnimation, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  });

  // Mock data for development
  useEffect(() => {
    const mockTeamData: TeamOverview = {
      totalValue: 99.8,
      bankBalance: 0.2,
      totalPoints: 1245,
      gameweekPoints: 67,
      rank: 1234567,
      gameweekRank: 345678,
      projectedPoints: 72,
      formation: '3-4-3',
      transfers: {
        used: 1,
        available: 1,
        cost: 0,
      },
      chips: {
        available: ['Triple Captain', 'Bench Boost', 'Free Hit'],
        used: ['Wildcard'],
      },
      players: [
        {
          id: 1,
          webName: 'Alisson',
          fullName: 'Alisson Becker',
          team: { id: 1, name: 'Liverpool', shortName: 'LIV' },
          position: 'GKP',
          price: 5.4,
          points: 89,
          form: 4.2,
          isPlaying: true,
          isCaptain: false,
          isViceCaptain: false,
          multiplier: 1,
          projectedPoints: 6,
          status: 'available',
          minutes: 2340,
          transfers: { transfersIn: 12000, transfersOut: 8000, priceChange: 0.1 },
        },
        {
          id: 2,
          webName: 'Salah',
          fullName: 'Mohamed Salah',
          team: { id: 1, name: 'Liverpool', shortName: 'LIV' },
          position: 'MID',
          price: 12.8,
          points: 178,
          form: 8.6,
          isPlaying: true,
          isCaptain: true,
          isViceCaptain: false,
          multiplier: 2,
          projectedPoints: 9,
          status: 'available',
          minutes: 2520,
          transfers: { transfersIn: 45000, transfersOut: 12000, priceChange: 0.0 },
        },
        {
          id: 3,
          webName: 'Haaland',
          fullName: 'Erling Haaland',
          team: { id: 2, name: 'Manchester City', shortName: 'MCI' },
          position: 'FWD',
          price: 14.2,
          points: 189,
          form: 9.2,
          isPlaying: true,
          isCaptain: false,
          isViceCaptain: true,
          multiplier: 1,
          projectedPoints: 12,
          status: 'available',
          minutes: 2280,
          transfers: { transfersIn: 67000, transfersOut: 15000, priceChange: 0.2 },
        },
        // Add bench players
        {
          id: 4,
          webName: 'Ward',
          fullName: 'Danny Ward',
          team: { id: 3, name: 'Leicester', shortName: 'LEI' },
          position: 'GKP',
          price: 4.0,
          points: 12,
          form: 1.2,
          isPlaying: false,
          isCaptain: false,
          isViceCaptain: false,
          multiplier: 0,
          projectedPoints: 2,
          status: 'available',
          minutes: 180,
          transfers: { transfersIn: 5000, transfersOut: 8000, priceChange: -0.1 },
        },
      ],
    };

    setTimeout(() => {
      setTeamData(mockTeamData);
      setLoading(false);
    }, 800);
  }, []);

  const getPositionColor = (position: TeamPlayer['position']) => {
    switch (position) {
      case 'GKP':
        return theme.colors.fpl.goalkeeper;
      case 'DEF':
        return theme.colors.fpl.defender;
      case 'MID':
        return theme.colors.fpl.midfielder;
      case 'FWD':
        return theme.colors.fpl.forward;
      default:
        return theme.colors.textSecondary;
    }
  };

  const getStatusColor = (status: TeamPlayer['status']) => {
    switch (status) {
      case 'injured':
        return theme.colors.error;
      case 'suspended':
        return theme.colors.error;
      case 'doubtful':
        return theme.colors.warning;
      default:
        return theme.colors.success;
    }
  };

  const getStatusIcon = (status: TeamPlayer['status']) => {
    switch (status) {
      case 'injured':
        return 'medical';
      case 'suspended':
        return 'ban';
      case 'doubtful':
        return 'help-circle';
      default:
        return 'checkmark-circle';
    }
  };

  const renderCaptainBadge = (player: TeamPlayer) => {
    if (!player.isCaptain && !player.isViceCaptain) return null;
    
    return (
      <Animated.View
        style={[
          styles.captainBadge,
          {
            backgroundColor: player.isCaptain ? theme.colors.primary : theme.colors.warning,
            transform: player.isCaptain ? [{ scale: captainAnimation }] : [],
          },
        ]}
      >
        <Text style={[styles.captainText, { color: theme.colors.background }]}>
          {player.isCaptain ? 'C' : 'VC'}
        </Text>
      </Animated.View>
    );
  };

  const renderPlayer = (player: TeamPlayer, index: number) => (
    <TouchableOpacity
      key={player.id}
      style={[
        styles.playerCard,
        {
          backgroundColor: player.isPlaying ? theme.colors.surface : theme.colors.background,
          borderColor: player.isPlaying ? theme.colors.primary : theme.colors.border,
          opacity: player.isPlaying ? 1 : 0.6,
        },
      ]}
      onPress={() => onPlayerPress?.(player)}
    >
      <View style={styles.playerHeader}>
        <View style={[styles.positionBadge, { backgroundColor: getPositionColor(player.position) }]}>
          <Text style={[styles.positionText, { color: theme.colors.background }]}>
            {player.position}
          </Text>
        </View>
        
        {renderCaptainBadge(player)}
        
        <View style={styles.statusContainer}>
          <Ionicons
            name={getStatusIcon(player.status)}
            size={12}
            color={getStatusColor(player.status)}
          />
        </View>
      </View>
      
      <Text style={[styles.playerName, { color: theme.colors.text }]} numberOfLines={1}>
        {player.webName}
      </Text>
      
      <Text style={[styles.teamName, { color: theme.colors.textSecondary }]}>
        {player.team.shortName}
      </Text>
      
      <View style={styles.playerStats}>
        <View style={styles.statRow}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {player.points}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Pts
          </Text>
        </View>
        
        <View style={styles.statRow}>
          <Text style={[styles.statValue, { color: theme.colors.primary }]}>
            {player.projectedPoints}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Proj
          </Text>
        </View>
      </View>
      
      <Text style={[styles.playerPrice, { color: theme.colors.textSecondary }]}>
        £{player.price}m
      </Text>
      
      {player.multiplier > 1 && (
        <View style={[styles.multiplierBadge, { backgroundColor: theme.colors.success }]}>
          <Text style={[styles.multiplierText, { color: theme.colors.background }]}>
            ×{player.multiplier}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );

  const renderTeamStats = () => {
    if (!teamData) return null;
    
    return (
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={[styles.statTitle, { color: theme.colors.text }]}>
            {teamData.gameweekPoints}
          </Text>
          <Text style={[styles.statSubtitle, { color: theme.colors.textSecondary }]}>
            GW Points
          </Text>
        </View>
        
        <View style={styles.statItem}>
          <Text style={[styles.statTitle, { color: theme.colors.text }]}>
            {teamData.totalPoints.toLocaleString()}
          </Text>
          <Text style={[styles.statSubtitle, { color: theme.colors.textSecondary }]}>
            Total Points
          </Text>
        </View>
        
        <View style={styles.statItem}>
          <Text style={[styles.statTitle, { color: theme.colors.text }]}>
            {teamData.rank.toLocaleString()}
          </Text>
          <Text style={[styles.statSubtitle, { color: theme.colors.textSecondary }]}>
            Overall Rank
          </Text>
        </View>
        
        <View style={styles.statItem}>
          <Text style={[styles.statTitle, { color: theme.colors.text }]}>
            £{teamData.totalValue}m
          </Text>
          <Text style={[styles.statSubtitle, { color: theme.colors.textSecondary }]}>
            Team Value
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons
            name="people"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            My Team
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  if (!teamData) return null;

  const startingPlayers = teamData.players.filter(p => p.isPlaying);
  const benchPlayers = teamData.players.filter(p => !p.isPlaying);

  return (
    <Card style={[styles.card, style]} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons
            name="people"
            size={20}
            color={theme.colors.primary}
          />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            My Team
          </Text>
          <View style={[styles.formationBadge, { backgroundColor: theme.colors.secondary }]}>
            <Text style={[styles.formationText, { color: theme.colors.background }]}>
              {teamData.formation}
            </Text>
          </View>
        </View>
        
        <TouchableOpacity onPress={onPress}>
          <Ionicons
            name="create-outline"
            size={20}
            color={theme.colors.primary}
          />
        </TouchableOpacity>
      </View>

      {currentGameweek && (
        <Text variant="caption" color="textSecondary" style={styles.gameweekText}>
          {currentGameweek.name} • Projected: {teamData.projectedPoints} points
        </Text>
      )}

      {renderTeamStats()}

      <View style={styles.transfersContainer}>
        <View style={styles.transferInfo}>
          <Text style={[styles.transferLabel, { color: theme.colors.textSecondary }]}>
            Free Transfers: {teamData.transfers.available}
          </Text>
          <Text style={[styles.transferLabel, { color: theme.colors.textSecondary }]}>
            Bank: £{teamData.bankBalance}m
          </Text>
        </View>
        
        {teamData.transfers.cost > 0 && (
          <View style={[styles.costBadge, { backgroundColor: theme.colors.error }]}>
            <Text style={[styles.costText, { color: theme.colors.background }]}>
              -{teamData.transfers.cost} pts
            </Text>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
          Starting XI
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.playersContainer}
        >
          {startingPlayers.map(renderPlayer)}
        </ScrollView>
      </View>

      {benchPlayers.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Bench
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.playersContainer}
          >
            {benchPlayers.map(renderPlayer)}
          </ScrollView>
        </View>
      )}

      <View style={styles.footer}>
        <Button
          title="View Full Team"
          variant="outline"
          size="small"
          onPress={onPress}
          style={styles.viewTeamButton}
        />
      </View>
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
  formationBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginLeft: 8,
  },
  formationText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  gameweekText: {
    marginBottom: 12,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  statItem: {
    alignItems: 'center',
  },
  statTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  statSubtitle: {
    fontSize: 10,
    marginTop: 2,
  },
  transfersContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  transferInfo: {
    flexDirection: 'row',
    gap: 16,
  },
  transferLabel: {
    fontSize: 12,
  },
  costBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  costText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  playersContainer: {
    paddingRight: 16,
  },
  playerCard: {
    width: 80,
    padding: 8,
    marginRight: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  playerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 6,
  },
  positionBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionText: {
    fontSize: 8,
    fontWeight: 'bold',
  },
  captainBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captainText: {
    fontSize: 8,
    fontWeight: 'bold',
  },
  statusContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerName: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 2,
  },
  teamName: {
    fontSize: 9,
    textAlign: 'center',
    marginBottom: 6,
  },
  playerStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 4,
  },
  statRow: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  statLabel: {
    fontSize: 8,
  },
  playerPrice: {
    fontSize: 9,
    textAlign: 'center',
  },
  multiplierBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  multiplierText: {
    fontSize: 8,
    fontWeight: 'bold',
  },
  loading: {
    paddingVertical: 40,
  },
  footer: {
    alignItems: 'center',
    marginTop: 8,
  },
  viewTeamButton: {
    minWidth: 150,
  },
});

export default TeamOverviewCard;