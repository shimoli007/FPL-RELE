import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Animated,
  Dimensions,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, LoadingSpinner, Button } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useWebSocketEvent } from '@/services/websocket';
import { useAppSelector } from '@/store/hooks';
import { selectCurrentGameweek } from '@/store/slices/fplSlice';

interface DivisionManager {
  id: number;
  name: string;
  teamName: string;
  avatar?: string;
  position: number;
  previousPosition: number;
  points: number;
  gameweekPoints: number;
  totalTransfers: number;
  form: number[];
  streak: {
    type: 'up' | 'down' | 'stable';
    count: number;
  };
  zone: 'promotion' | 'relegation' | 'playoff' | 'safe';
  isCurrentUser?: boolean;
  joinedAt: string;
}

interface Division {
  id: number;
  name: string;
  level: number;
  totalManagers: number;
  promotionSpots: number;
  relegationSpots: number;
  playoffSpots: number;
  gameweek: number;
  deadline?: string;
  managers: DivisionManager[];
}

interface DivisionStandingsProps {
  divisionId?: number;
  onManagerPress?: (manager: DivisionManager) => void;
  onPromotionPress?: () => void;
  style?: any;
}

const { width } = Dimensions.get('window');

const DivisionStandings: React.FC<DivisionStandingsProps> = ({
  divisionId,
  onManagerPress,
  onPromotionPress,
  style,
}) => {
  const { theme } = useTheme();
  const currentGameweek = useAppSelector(selectCurrentGameweek);
  
  const [division, setDivision] = useState<Division | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [highlightedManager, setHighlightedManager] = useState<number | null>(null);
  
  const animatedValues = useRef<{ [key: number]: Animated.Value }>({});
  const positionAnimations = useRef<{ [key: number]: Animated.Value }>({});
  const zoneAnimations = useRef<{ [key: number]: Animated.Value }>({});

  // WebSocket listener for division updates
  useWebSocketEvent('division_update', (data: Division) => {
    if (data.id === divisionId) {
      const previousManagers = division?.managers || [];
      
      // Animate position changes
      data.managers.forEach(manager => {
        const previousManager = previousManagers.find(m => m.id === manager.id);
        if (previousManager && previousManager.position !== manager.position) {
          animatePositionChange(manager.id, manager.position - previousManager.position);
        }
        
        // Animate zone changes
        if (previousManager && previousManager.zone !== manager.zone) {
          animateZoneChange(manager.id);
        }
      });
      
      setDivision(data);
      setLoading(false);
      setRefreshing(false);
    }
  });

  // WebSocket listener for gameweek points updates
  useWebSocketEvent('gameweek_points_update', (data: { managerId: number; points: number; position: number }) => {
    if (division) {
      const updatedManagers = division.managers.map(manager => {
        if (manager.id === data.managerId) {
          return {
            ...manager,
            gameweekPoints: data.points,
            previousPosition: manager.position,
            position: data.position,
          };
        }
        return manager;
      });
      
      setDivision({ ...division, managers: updatedManagers });
      setHighlightedManager(data.managerId);
      
      // Clear highlight after animation
      setTimeout(() => setHighlightedManager(null), 2000);
    }
  });

  // Initialize animated values
  useEffect(() => {
    if (division) {
      division.managers.forEach(manager => {
        if (!animatedValues.current[manager.id]) {
          animatedValues.current[manager.id] = new Animated.Value(1);
        }
        if (!positionAnimations.current[manager.id]) {
          positionAnimations.current[manager.id] = new Animated.Value(0);
        }
        if (!zoneAnimations.current[manager.id]) {
          zoneAnimations.current[manager.id] = new Animated.Value(1);
        }
      });
    }
  }, [division]);

  // Mock data for development
  useEffect(() => {
    const mockDivision: Division = {
      id: divisionId || 1,
      name: 'Division 1',
      level: 1,
      totalManagers: 20,
      promotionSpots: 3,
      relegationSpots: 3,
      playoffSpots: 4,
      gameweek: currentGameweek?.event || 22,
      deadline: currentGameweek?.deadline,
      managers: [
        {
          id: 1,
          name: 'John Smith',
          teamName: 'Arsenal Legends',
          position: 1,
          previousPosition: 2,
          points: 1456,
          gameweekPoints: 78,
          totalTransfers: 12,
          form: [8, 6, 9, 7, 8],
          streak: { type: 'up', count: 3 },
          zone: 'promotion',
          joinedAt: '2023-08-15T00:00:00Z',
        },
        {
          id: 2,
          name: 'Sarah Johnson',
          teamName: 'City Slickers',
          position: 2,
          previousPosition: 1,
          points: 1442,
          gameweekPoints: 65,
          totalTransfers: 8,
          form: [7, 8, 6, 9, 7],
          streak: { type: 'down', count: 1 },
          zone: 'promotion',
          isCurrentUser: true,
          joinedAt: '2023-08-16T00:00:00Z',
        },
        {
          id: 3,
          name: 'Mike Wilson',
          teamName: 'United Dream',
          position: 3,
          previousPosition: 4,
          points: 1398,
          gameweekPoints: 72,
          totalTransfers: 15,
          form: [6, 7, 8, 8, 9],
          streak: { type: 'up', count: 2 },
          zone: 'promotion',
          joinedAt: '2023-08-17T00:00:00Z',
        },
        {
          id: 4,
          name: 'Emma Davis',
          teamName: 'Chelsea Blues',
          position: 4,
          previousPosition: 3,
          points: 1385,
          gameweekPoints: 58,
          totalTransfers: 10,
          form: [8, 7, 6, 5, 6],
          streak: { type: 'down', count: 2 },
          zone: 'playoff',
          joinedAt: '2023-08-18T00:00:00Z',
        },
        // Add more managers for demonstration
        ...Array.from({ length: 16 }, (_, index) => ({
          id: index + 5,
          name: `Manager ${index + 5}`,
          teamName: `Team ${index + 5}`,
          position: index + 5,
          previousPosition: index + 5,
          points: 1200 - (index * 25),
          gameweekPoints: 45 + Math.floor(Math.random() * 40),
          totalTransfers: Math.floor(Math.random() * 20),
          form: Array.from({ length: 5 }, () => Math.floor(Math.random() * 10)),
          streak: { type: 'stable' as const, count: 0 },
          zone: (index + 5 > 17 ? 'relegation' : 'safe') as 'safe' | 'relegation',
          joinedAt: `2023-08-${19 + index}T00:00:00Z`,
        })),
      ],
    };

    setTimeout(() => {
      setDivision(mockDivision);
      setLoading(false);
    }, 1000);
  }, [divisionId, currentGameweek]);

  const animatePositionChange = (managerId: number, positionDiff: number) => {
    const positionAnim = positionAnimations.current[managerId];
    if (positionAnim) {
      Animated.sequence([
        Animated.timing(positionAnim, {
          toValue: positionDiff > 0 ? 20 : -20,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(positionAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  };

  const animateZoneChange = (managerId: number) => {
    const zoneAnim = zoneAnimations.current[managerId];
    if (zoneAnim) {
      Animated.sequence([
        Animated.timing(zoneAnim, {
          toValue: 1.1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(zoneAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  };

  const getZoneColor = (zone: DivisionManager['zone']) => {
    switch (zone) {
      case 'promotion':
        return theme.colors.success;
      case 'playoff':
        return theme.colors.warning;
      case 'relegation':
        return theme.colors.error;
      default:
        return theme.colors.surface;
    }
  };

  const getZoneText = (zone: DivisionManager['zone']) => {
    switch (zone) {
      case 'promotion':
        return 'PROM';
      case 'playoff':
        return 'PLAY';
      case 'relegation':
        return 'REL';
      default:
        return '';
    }
  };

  const getPositionChangeIcon = (current: number, previous: number) => {
    if (current < previous) return { name: 'arrow-up' as const, color: theme.colors.success };
    if (current > previous) return { name: 'arrow-down' as const, color: theme.colors.error };
    return { name: 'remove' as const, color: theme.colors.textSecondary };
  };

  const getFormColor = (form: number) => {
    if (form >= 8) return theme.colors.success;
    if (form >= 6) return theme.colors.warning;
    return theme.colors.error;
  };

  const handleManagerPress = (manager: DivisionManager) => {
    const managerId = manager.id;
    const scaleAnim = animatedValues.current[managerId];
    
    if (scaleAnim) {
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 0.95,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ]).start();
    }
    
    onManagerPress?.(manager);
  };

  const showDivisionInfo = () => {
    if (!division) return;
    
    Alert.alert(
      division.name,
      `Level: ${division.level}\n` +
      `Managers: ${division.totalManagers}\n` +
      `Promotion: Top ${division.promotionSpots}\n` +
      `Playoff: Positions ${division.promotionSpots + 1}-${division.promotionSpots + division.playoffSpots}\n` +
      `Relegation: Bottom ${division.relegationSpots}`,
      [{ text: 'OK' }]
    );
  };

  const renderManager = ({ item: manager, index }: { item: DivisionManager; index: number }) => {
    const scaleAnim = animatedValues.current[manager.id] || new Animated.Value(1);
    const positionAnim = positionAnimations.current[manager.id] || new Animated.Value(0);
    const zoneAnim = zoneAnimations.current[manager.id] || new Animated.Value(1);
    const positionChange = getPositionChangeIcon(manager.position, manager.previousPosition);
    
    return (
      <Animated.View
        style={[
          {
            transform: [
              { scale: scaleAnim },
              { translateY: positionAnim },
              { scale: zoneAnim },
            ],
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.managerRow,
            {
              backgroundColor: manager.isCurrentUser 
                ? theme.colors.primary + '20' 
                : highlightedManager === manager.id 
                  ? theme.colors.warning + '30'
                  : theme.colors.surface,
              borderColor: manager.isCurrentUser ? theme.colors.primary : theme.colors.border,
              borderWidth: manager.isCurrentUser ? 2 : 1,
            },
          ]}
          onPress={() => handleManagerPress(manager)}
        >
          <View style={styles.positionContainer}>
            <Text style={[styles.position, { color: theme.colors.text }]}>
              {manager.position}
            </Text>
            <View style={styles.changeContainer}>
              <Ionicons
                name={positionChange.name}
                size={12}
                color={positionChange.color}
              />
            </View>
          </View>
          
          {manager.zone !== 'safe' && (
            <Animated.View
              style={[
                styles.zoneIndicator,
                { 
                  backgroundColor: getZoneColor(manager.zone),
                  transform: [{ scale: zoneAnim }],
                },
              ]}
            >
              <Text style={[styles.zoneText, { color: theme.colors.background }]}>
                {getZoneText(manager.zone)}
              </Text>
            </Animated.View>
          )}
          
          <View style={styles.managerInfo}>
            <View style={styles.nameRow}>
              <Text style={[styles.managerName, { color: theme.colors.text }]} numberOfLines={1}>
                {manager.name}
                {manager.isCurrentUser && (
                  <Text style={{ color: theme.colors.primary }}> (You)</Text>
                )}
              </Text>
              {manager.streak.count > 2 && (
                <View style={[
                  styles.streakBadge,
                  { backgroundColor: manager.streak.type === 'up' ? theme.colors.success : theme.colors.error }
                ]}>
                  <Ionicons
                    name={manager.streak.type === 'up' ? 'trending-up' : 'trending-down'}
                    size={10}
                    color={theme.colors.background}
                  />
                  <Text style={[styles.streakText, { color: theme.colors.background }]}>
                    {manager.streak.count}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.teamName, { color: theme.colors.textSecondary }]} numberOfLines={1}>
              {manager.teamName}
            </Text>
          </View>
          
          <View style={styles.formContainer}>
            {manager.form.slice(-3).map((form, formIndex) => (
              <View
                key={formIndex}
                style={[
                  styles.formDot,
                  { backgroundColor: getFormColor(form) },
                ]}
              />
            ))}
          </View>
          
          <View style={styles.pointsContainer}>
            <Text style={[styles.totalPoints, { color: theme.colors.text }]}>
              {manager.points.toLocaleString()}
            </Text>
            <Text style={[styles.gameweekPoints, { color: theme.colors.primary }]}>
              +{manager.gameweekPoints}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const renderZoneLegend = () => (
    <View style={styles.legend}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.success }]} />
          <Text variant="caption" color="textSecondary">
            Promotion (Top {division?.promotionSpots || 3})
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.warning }]} />
          <Text variant="caption" color="textSecondary">
            Playoff ({(division?.promotionSpots || 3) + 1}-{(division?.promotionSpots || 3) + (division?.playoffSpots || 4)})
          </Text>
        </View>
      </View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.colors.error }]} />
          <Text variant="caption" color="textSecondary">
            Relegation (Bottom {division?.relegationSpots || 3})
          </Text>
        </View>
      </View>
    </View>
  );

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Text variant="h6" style={{ color: theme.colors.text }}>
            Division Standings
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  if (!division) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.emptyState}>
          <Ionicons
            name="trophy-outline"
            size={48}
            color={theme.colors.textSecondary}
          />
          <Text variant="body1" color="textSecondary" style={styles.emptyText}>
            No division found
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titleContainer}>
          <TouchableOpacity onPress={showDivisionInfo} style={styles.titleRow}>
            <Ionicons name="trophy" size={20} color={theme.colors.primary} />
            <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
              {division.name}
            </Text>
            <Ionicons name="information-circle-outline" size={16} color={theme.colors.textSecondary} />
          </TouchableOpacity>
          <Text variant="caption" color="textSecondary">
            Level {division.level} • {division.totalManagers} managers
          </Text>
        </View>
        
        <TouchableOpacity onPress={onPromotionPress}>
          <Ionicons
            name="arrow-up-circle"
            size={24}
            color={theme.colors.success}
          />
        </TouchableOpacity>
      </View>

      {currentGameweek && (
        <Text variant="caption" color="textSecondary" style={styles.gameweekText}>
          {currentGameweek.name} • Updated live
        </Text>
      )}

      {renderZoneLegend()}

      <FlatList
        data={division.managers}
        renderItem={renderManager}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={() => setRefreshing(true)}
        contentContainerStyle={styles.listContent}
        getItemLayout={(data, index) => ({
          length: 70,
          offset: 70 * index,
          index,
        })}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 16,
    maxHeight: 600,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  titleContainer: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gameweekText: {
    marginBottom: 12,
  },
  legend: {
    marginBottom: 16,
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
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
  listContent: {
    gap: 2,
  },
  managerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginVertical: 1,
  },
  positionContainer: {
    width: 40,
    alignItems: 'center',
  },
  position: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  changeContainer: {
    marginTop: 2,
  },
  zoneIndicator: {
    width: 4,
    height: 40,
    borderRadius: 2,
    marginHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoneText: {
    fontSize: 8,
    fontWeight: 'bold',
    transform: [{ rotate: '90deg' }],
  },
  managerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  managerName: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 2,
  },
  streakText: {
    fontSize: 8,
    fontWeight: 'bold',
  },
  teamName: {
    fontSize: 12,
  },
  formContainer: {
    flexDirection: 'row',
    gap: 3,
    marginRight: 12,
  },
  formDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pointsContainer: {
    alignItems: 'flex-end',
    minWidth: 60,
  },
  totalPoints: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  gameweekPoints: {
    fontSize: 11,
    marginTop: 1,
  },
  loading: {
    paddingVertical: 40,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    marginTop: 12,
    textAlign: 'center',
  },
});

export default DivisionStandings;