import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Animated,
  Alert,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Card, Text, LoadingSpinner, Button, Input } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useWebSocketEvent } from '@/services/websocket';

interface WatchlistPlayer {
  id: number;
  webName: string;
  fullName: string;
  team: {
    id: number;
    name: string;
    shortName: string;
    color: string;
  };
  position: 'GKP' | 'DEF' | 'MID' | 'FWD';
  price: number;
  priceAtTimeOfAdd: number;
  points: number;
  form: number;
  selectedBy: number;
  ppg: number;
  expectedPoints: number;
  transfersIn: number;
  transfersOut: number;
  priceChange: number;
  addedAt: string;
  notes: string;
  
  // Alert triggers
  alerts: {
    priceRise: boolean;
    priceDrop: boolean;
    formImprovement: boolean;
    ownershipChange: number; // % threshold
    fixtureAlert: boolean;
  };
  
  // Performance tracking
  tracking: {
    priceChanges: { date: string; change: number; newPrice: number }[];
    pointsHistory: { gameweek: number; points: number }[];
    formHistory: { gameweek: number; form: number }[];
    ownershipHistory: { date: string; percentage: number }[];
  };
  
  // Quick actions
  actions: {
    readyToTransferIn: boolean;
    consideringTransferOut: boolean;
    monitoring: boolean;
    priority: 'high' | 'medium' | 'low';
  };
}

interface WatchlistGroup {
  id: string;
  name: string;
  color: string;
  players: WatchlistPlayer[];
}

interface PlayerWatchlistProps {
  onPlayerPress?: (player: WatchlistPlayer) => void;
  style?: any;
}

const STORAGE_KEY = '@fpl_watchlist';

const PlayerWatchlist: React.FC<PlayerWatchlistProps> = ({
  onPlayerPress,
  style,
}) => {
  const { theme } = useTheme();
  
  const [watchlist, setWatchlist] = useState<WatchlistPlayer[]>([]);
  const [groups, setGroups] = useState<WatchlistGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'addedAt' | 'price' | 'form' | 'expectedPoints' | 'priority'>('addedAt');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAlerts, setShowAlerts] = useState(true);
  
  const fadeAnimation = React.useRef(new Animated.Value(1)).current;
  const alertAnimation = React.useRef(new Animated.Value(0)).current;

  // WebSocket listeners for real-time updates
  useWebSocketEvent('watchlist_price_alert', useCallback((data: { playerId: number; oldPrice: number; newPrice: number }) => {
    handlePriceAlert(data);
  }, []));

  useWebSocketEvent('watchlist_player_update', useCallback((data: WatchlistPlayer) => {
    updateWatchlistPlayer(data);
  }, []));

  useEffect(() => {
    loadWatchlist();
    initializeDefaultGroups();
  }, []);

  useEffect(() => {
    saveWatchlist();
  }, [watchlist]);

  const loadWatchlist = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        setWatchlist(JSON.parse(stored));
      }
      
      // Load mock data for demo
      const mockWatchlist: WatchlistPlayer[] = [
        {
          id: 1,
          webName: 'Watkins',
          fullName: 'Ollie Watkins',
          team: { id: 1, name: 'Aston Villa', shortName: 'AVL', color: '#95BFE5' },
          position: 'FWD',
          price: 8.7,
          priceAtTimeOfAdd: 8.5,
          points: 89,
          form: 6.8,
          selectedBy: 18.4,
          ppg: 4.2,
          expectedPoints: 5.8,
          transfersIn: 25000,
          transfersOut: 12000,
          priceChange: 0.1,
          addedAt: '2024-01-15T10:30:00Z',
          notes: 'Good fixtures coming up, monitor price rise',
          alerts: {
            priceRise: true,
            priceDrop: false,
            formImprovement: true,
            ownershipChange: 5.0,
            fixtureAlert: true,
          },
          tracking: {
            priceChanges: [
              { date: '2024-01-10', change: 0.1, newPrice: 8.6 },
              { date: '2024-01-17', change: 0.1, newPrice: 8.7 },
            ],
            pointsHistory: [
              { gameweek: 20, points: 8 },
              { gameweek: 21, points: 2 },
              { gameweek: 22, points: 12 },
            ],
            formHistory: [
              { gameweek: 20, form: 6.2 },
              { gameweek: 21, form: 6.5 },
              { gameweek: 22, form: 6.8 },
            ],
            ownershipHistory: [
              { date: '2024-01-10', percentage: 16.8 },
              { date: '2024-01-15', percentage: 17.2 },
              { date: '2024-01-20', percentage: 18.4 },
            ],
          },
          actions: {
            readyToTransferIn: true,
            consideringTransferOut: false,
            monitoring: false,
            priority: 'high',
          },
        },
        {
          id: 2,
          webName: 'Areola',
          fullName: 'Alphonse Areola',
          team: { id: 2, name: 'West Ham', shortName: 'WHU', color: '#7A263A' },
          position: 'GKP',
          price: 4.6,
          priceAtTimeOfAdd: 4.6,
          points: 78,
          form: 5.8,
          selectedBy: 3.2,
          ppg: 3.9,
          expectedPoints: 4.5,
          transfersIn: 8000,
          transfersOut: 3000,
          priceChange: 0.0,
          addedAt: '2024-01-12T14:20:00Z',
          notes: 'Cheap keeper option with decent fixtures',
          alerts: {
            priceRise: false,
            priceDrop: false,
            formImprovement: false,
            ownershipChange: 2.0,
            fixtureAlert: false,
          },
          tracking: {
            priceChanges: [],
            pointsHistory: [
              { gameweek: 20, points: 6 },
              { gameweek: 21, points: 2 },
              { gameweek: 22, points: 8 },
            ],
            formHistory: [
              { gameweek: 20, form: 5.2 },
              { gameweek: 21, form: 5.5 },
              { gameweek: 22, form: 5.8 },
            ],
            ownershipHistory: [
              { date: '2024-01-10', percentage: 3.1 },
              { date: '2024-01-15', percentage: 3.2 },
            ],
          },
          actions: {
            readyToTransferIn: false,
            consideringTransferOut: false,
            monitoring: true,
            priority: 'low',
          },
        },
      ];
      
      setWatchlist(mockWatchlist);
    } catch (error) {
      console.error('Failed to load watchlist:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveWatchlist = async () => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
    } catch (error) {
      console.error('Failed to save watchlist:', error);
    }
  };

  const initializeDefaultGroups = () => {
    const defaultGroups: WatchlistGroup[] = [
      { id: 'transfer-targets', name: 'Transfer Targets', color: '#4CAF50', players: [] },
      { id: 'price-watch', name: 'Price Watch', color: '#FF9800', players: [] },
      { id: 'form-watch', name: 'Form Watch', color: '#2196F3', players: [] },
      { id: 'differentials', name: 'Differentials', color: '#9C27B0', players: [] },
    ];
    setGroups(defaultGroups);
  };

  const addToWatchlist = useCallback(async (player: Partial<WatchlistPlayer>) => {
    const newPlayer: WatchlistPlayer = {
      ...player,
      addedAt: new Date().toISOString(),
      priceAtTimeOfAdd: player.price || 0,
      notes: '',
      alerts: {
        priceRise: true,
        priceDrop: false,
        formImprovement: false,
        ownershipChange: 5.0,
        fixtureAlert: false,
      },
      tracking: {
        priceChanges: [],
        pointsHistory: [],
        formHistory: [],
        ownershipHistory: [],
      },
      actions: {
        readyToTransferIn: false,
        consideringTransferOut: false,
        monitoring: true,
        priority: 'medium',
      },
    } as WatchlistPlayer;

    setWatchlist(prev => {
      if (prev.find(p => p.id === newPlayer.id)) {
        return prev; // Already in watchlist
      }
      return [...prev, newPlayer];
    });

    // Animate addition
    Animated.sequence([
      Animated.timing(fadeAnimation, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnimation, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnimation]);

  const removeFromWatchlist = useCallback((playerId: number) => {
    Alert.alert(
      'Remove from Watchlist',
      'Are you sure you want to remove this player from your watchlist?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setWatchlist(prev => prev.filter(p => p.id !== playerId));
          },
        },
      ]
    );
  }, []);

  const updatePlayerNotes = useCallback((playerId: number, notes: string) => {
    setWatchlist(prev =>
      prev.map(p => p.id === playerId ? { ...p, notes } : p)
    );
  }, []);

  const updatePlayerPriority = useCallback((playerId: number, priority: WatchlistPlayer['actions']['priority']) => {
    setWatchlist(prev =>
      prev.map(p => p.id === playerId ? { ...p, actions: { ...p.actions, priority } } : p)
    );
  }, []);

  const handlePriceAlert = useCallback((data: { playerId: number; oldPrice: number; newPrice: number }) => {
    const player = watchlist.find(p => p.id === data.playerId);
    if (!player || !player.alerts.priceRise) return;

    // Show price alert animation
    Animated.sequence([
      Animated.timing(alertAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.delay(2000),
      Animated.timing(alertAnimation, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();

    Alert.alert(
      'Price Alert! 💰',
      `${player.webName} has risen from £${data.oldPrice}m to £${data.newPrice}m`,
      [{ text: 'OK' }]
    );
  }, [watchlist, alertAnimation]);

  const updateWatchlistPlayer = useCallback((updatedPlayer: WatchlistPlayer) => {
    setWatchlist(prev =>
      prev.map(p => p.id === updatedPlayer.id ? { ...p, ...updatedPlayer } : p)
    );
  }, []);

  // Memoized filtered and sorted players
  const filteredWatchlist = useMemo(() => {
    let filtered = watchlist.filter(player => {
      const matchesSearch = searchQuery === '' ||
        player.webName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        player.team.shortName.toLowerCase().includes(searchQuery.toLowerCase());
      
      return matchesSearch;
    });

    // Sort players
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'addedAt':
          return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
        case 'price':
          return b.price - a.price;
        case 'form':
          return b.form - a.form;
        case 'expectedPoints':
          return b.expectedPoints - a.expectedPoints;
        case 'priority':
          const priorityOrder = { high: 3, medium: 2, low: 1 };
          return priorityOrder[b.actions.priority] - priorityOrder[a.actions.priority];
        default:
          return 0;
      }
    });

    return filtered;
  }, [watchlist, searchQuery, sortBy]);

  const getPositionColor = useCallback((position: string) => {
    switch (position) {
      case 'GKP': return theme.colors.fpl?.goalkeeper || '#FFB800';
      case 'DEF': return theme.colors.fpl?.defender || '#00FF87';
      case 'MID': return theme.colors.fpl?.midfielder || '#00D9FF';
      case 'FWD': return theme.colors.fpl?.forward || '#FF004F';
      default: return theme.colors.textSecondary;
    }
  }, [theme]);

  const getPriorityColor = useCallback((priority: string) => {
    switch (priority) {
      case 'high': return theme.colors.error;
      case 'medium': return theme.colors.warning;
      case 'low': return theme.colors.success;
      default: return theme.colors.textSecondary;
    }
  }, [theme]);

  const renderSortOptions = () => (
    <View style={styles.sortContainer}>
      <Text style={[styles.sortLabel, { color: theme.colors.textSecondary }]}>
        Sort by:
      </Text>
      <View style={styles.sortButtons}>
        {[
          { key: 'addedAt', label: 'Added' },
          { key: 'priority', label: 'Priority' },
          { key: 'expectedPoints', label: 'xPts' },
          { key: 'form', label: 'Form' },
          { key: 'price', label: 'Price' },
        ].map((option) => (
          <TouchableOpacity
            key={option.key}
            style={[
              styles.sortButton,
              {
                backgroundColor: sortBy === option.key ? theme.colors.primary : theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => setSortBy(option.key as typeof sortBy)}
          >
            <Text
              style={[
                styles.sortButtonText,
                {
                  color: sortBy === option.key ? theme.colors.background : theme.colors.text,
                  fontWeight: sortBy === option.key ? '600' : '400',
                },
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderWatchlistPlayer = ({ item: player }: { item: WatchlistPlayer }) => {
    const priceChange = player.price - player.priceAtTimeOfAdd;
    const daysInWatchlist = Math.floor(
      (new Date().getTime() - new Date(player.addedAt).getTime()) / (1000 * 60 * 60 * 24)
    );

    return (
      <Animated.View style={{ opacity: fadeAnimation }}>
        <TouchableOpacity
          style={[
            styles.playerCard,
            {
              backgroundColor: theme.colors.surface,
              borderLeftColor: getPriorityColor(player.actions.priority),
              borderLeftWidth: 4,
            },
          ]}
          onPress={() => onPlayerPress?.(player)}
        >
          <View style={styles.cardHeader}>
            <View style={styles.playerInfo}>
              <View style={styles.nameRow}>
                <Text style={[styles.playerName, { color: theme.colors.text }]} numberOfLines={1}>
                  {player.webName}
                </Text>
                <View style={[styles.positionBadge, { backgroundColor: getPositionColor(player.position) }]}>
                  <Text style={[styles.positionText, { color: theme.colors.background }]}>
                    {player.position}
                  </Text>
                </View>
              </View>
              <Text style={[styles.teamName, { color: theme.colors.textSecondary }]}>
                {player.team.shortName} • Added {daysInWatchlist}d ago
              </Text>
            </View>
            
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => removeFromWatchlist(player.id)}
            >
              <Ionicons name="trash-outline" size={16} color={theme.colors.error} />
            </TouchableOpacity>
          </View>

          <View style={styles.priceContainer}>
            <View style={styles.priceInfo}>
              <Text style={[styles.currentPrice, { color: theme.colors.text }]}>
                £{player.price}m
              </Text>
              <Text style={[styles.originalPrice, { color: theme.colors.textSecondary }]}>
                from £{player.priceAtTimeOfAdd}m
              </Text>
            </View>
            
            {priceChange !== 0 && (
              <View style={[
                styles.priceChangeBadge,
                { backgroundColor: priceChange > 0 ? theme.colors.success : theme.colors.error }
              ]}>
                <Ionicons
                  name={priceChange > 0 ? 'trending-up' : 'trending-down'}
                  size={12}
                  color={theme.colors.background}
                />
                <Text style={[styles.priceChangeText, { color: theme.colors.background }]}>
                  {priceChange > 0 ? '+' : ''}£{priceChange.toFixed(1)}m
                </Text>
              </View>
            )}
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={[styles.metricValue, { color: theme.colors.text }]}>
                {player.expectedPoints.toFixed(1)}
              </Text>
              <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
                xPts
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricValue, { color: theme.colors.text }]}>
                {player.form.toFixed(1)}
              </Text>
              <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
                Form
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricValue, { color: theme.colors.text }]}>
                {player.selectedBy.toFixed(1)}%
              </Text>
              <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
                Owned
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricValue, { color: theme.colors.text }]}>
                {((player.transfersIn - player.transfersOut) / 1000).toFixed(0)}k
              </Text>
              <Text style={[styles.metricLabel, { color: theme.colors.textSecondary }]}>
                Net In
              </Text>
            </View>
          </View>

          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[
                styles.actionButton,
                {
                  backgroundColor: player.actions.readyToTransferIn
                    ? theme.colors.success
                    : theme.colors.surface,
                  borderColor: theme.colors.success,
                },
              ]}
              onPress={() => {
                setWatchlist(prev =>
                  prev.map(p =>
                    p.id === player.id
                      ? {
                          ...p,
                          actions: {
                            ...p.actions,
                            readyToTransferIn: !p.actions.readyToTransferIn,
                          },
                        }
                      : p
                  )
                );
              }}
            >
              <Ionicons
                name="add-circle"
                size={16}
                color={
                  player.actions.readyToTransferIn ? theme.colors.background : theme.colors.success
                }
              />
              <Text
                style={[
                  styles.actionButtonText,
                  {
                    color: player.actions.readyToTransferIn
                      ? theme.colors.background
                      : theme.colors.success,
                  },
                ]}
              >
                Ready
              </Text>
            </TouchableOpacity>

            <View style={[styles.priorityBadge, { backgroundColor: getPriorityColor(player.actions.priority) }]}>
              <Text style={[styles.priorityText, { color: theme.colors.background }]}>
                {player.actions.priority.toUpperCase()}
              </Text>
            </View>
          </View>

          {player.notes && (
            <View style={styles.notesContainer}>
              <Text style={[styles.notes, { color: theme.colors.textSecondary }]} numberOfLines={2}>
                📝 {player.notes}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Ionicons name="bookmark" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Watchlist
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
          <Ionicons name="bookmark" size={20} color={theme.colors.primary} />
          <Text variant="h6" style={{ color: theme.colors.text, marginLeft: 8 }}>
            Watchlist
          </Text>
          <View style={[styles.countBadge, { backgroundColor: theme.colors.primary }]}>
            <Text style={[styles.countText, { color: theme.colors.background }]}>
              {watchlist.length}
            </Text>
          </View>
        </View>
        
        <TouchableOpacity onPress={() => setShowAlerts(!showAlerts)}>
          <Ionicons
            name={showAlerts ? 'notifications' : 'notifications-off'}
            size={20}
            color={showAlerts ? theme.colors.primary : theme.colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      <Input
        placeholder="Search watchlist..."
        value={searchQuery}
        onChangeText={setSearchQuery}
        style={styles.searchInput}
        icon={<Ionicons name="search" size={16} color={theme.colors.textSecondary} />}
      />

      {renderSortOptions()}

      <Text variant="caption" color="textSecondary" style={styles.resultsText}>
        {filteredWatchlist.length} players in watchlist
      </Text>

      <FlatList
        data={filteredWatchlist}
        renderItem={renderWatchlistPlayer}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={loadWatchlist}
            tintColor={theme.colors.primary}
          />
        }
        contentContainerStyle={styles.listContainer}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        getItemLayout={(data, index) => ({
          length: 140,
          offset: 140 * index,
          index,
        })}
        maxToRenderPerBatch={15}
        updateCellsBatchingPeriod={100}
        windowSize={21}
        ListEmptyComponent={() => (
          <View style={styles.emptyState}>
            <Ionicons name="bookmark-outline" size={48} color={theme.colors.textSecondary} />
            <Text variant="body1" color="textSecondary" style={styles.emptyText}>
              Your watchlist is empty
            </Text>
            <Text variant="caption" color="textSecondary">
              Add players to track their prices, form, and performance
            </Text>
          </View>
        )}
      />

      {/* Price Alert Overlay */}
      <Animated.View
        style={[
          styles.alertOverlay,
          {
            opacity: alertAnimation,
            backgroundColor: theme.colors.warning,
          },
        ]}
        pointerEvents="none"
      >
        <Ionicons name="trending-up" size={20} color={theme.colors.background} />
        <Text style={[styles.alertText, { color: theme.colors.background }]}>
          Price Alert Triggered!
        </Text>
      </Animated.View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 16,
    maxHeight: '90%',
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
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginLeft: 8,
  },
  countText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  searchInput: {
    marginBottom: 16,
  },
  sortContainer: {
    marginBottom: 16,
  },
  sortLabel: {
    fontSize: 12,
    marginBottom: 8,
  },
  sortButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  sortButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  sortButtonText: {
    fontSize: 11,
  },
  resultsText: {
    marginBottom: 12,
  },
  listContainer: {
    paddingBottom: 20,
  },
  separator: {
    height: 12,
  },
  playerCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#f0f0f0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  playerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  playerName: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  positionBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  positionText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  teamName: {
    fontSize: 12,
  },
  removeButton: {
    padding: 4,
  },
  priceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  priceInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  currentPrice: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  originalPrice: {
    fontSize: 12,
  },
  priceChangeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 2,
  },
  priceChangeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  metricItem: {
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  metricLabel: {
    fontSize: 10,
    marginTop: 1,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '500',
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  notesContainer: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  notes: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    marginTop: 12,
    marginBottom: 4,
    textAlign: 'center',
  },
  alertOverlay: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  alertText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  loading: {
    paddingVertical: 40,
  },
});

export default PlayerWatchlist;