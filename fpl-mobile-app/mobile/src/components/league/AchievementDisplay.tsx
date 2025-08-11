import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Animated,
  Modal,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, Button } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useWebSocketEvent } from '@/services/websocket';

interface Achievement {
  id: number;
  title: string;
  description: string;
  type: 'promotion' | 'relegation' | 'position' | 'streak' | 'points' | 'special';
  icon: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  progress: number;
  maxProgress: number;
  unlocked: boolean;
  unlockedAt?: string;
  reward?: {
    type: 'badge' | 'title' | 'bonus';
    value: string;
  };
  category: string;
}

interface AchievementNotification {
  id: number;
  achievement: Achievement;
  timestamp: string;
  seen: boolean;
}

interface AchievementDisplayProps {
  userId?: number;
  onNotificationPress?: (notification: AchievementNotification) => void;
  style?: any;
}

const { width } = Dimensions.get('window');

const AchievementDisplay: React.FC<AchievementDisplayProps> = ({
  userId,
  onNotificationPress,
  style,
}) => {
  const { theme } = useTheme();
  
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [notifications, setNotifications] = useState<AchievementNotification[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);
  
  const notificationAnimation = useRef(new Animated.Value(0)).current;
  const achievementAnimations = useRef<{ [key: number]: Animated.Value }>({});

  // WebSocket listener for new achievements
  useWebSocketEvent('achievement_unlocked', (data: { achievement: Achievement; timestamp: string }) => {
    const newNotification: AchievementNotification = {
      id: Date.now(),
      achievement: data.achievement,
      timestamp: data.timestamp,
      seen: false,
    };
    
    setNotifications(prev => [newNotification, ...prev]);
    setAchievements(prev => prev.map(a => 
      a.id === data.achievement.id ? { ...a, unlocked: true, unlockedAt: data.timestamp } : a
    ));
    
    // Animate new notification
    animateNotification();
    animateAchievementUnlock(data.achievement.id);
  });

  // WebSocket listener for achievement progress updates
  useWebSocketEvent('achievement_progress', (data: { achievementId: number; progress: number }) => {
    setAchievements(prev => prev.map(a => 
      a.id === data.achievementId ? { ...a, progress: data.progress } : a
    ));
  });

  // Load achievements
  useEffect(() => {
    loadAchievements();
  }, [userId]);

  const loadAchievements = () => {
    // Mock achievements data
    const mockAchievements: Achievement[] = [
      {
        id: 1,
        title: 'First Promotion',
        description: 'Get promoted to a higher division',
        type: 'promotion',
        icon: 'trophy',
        rarity: 'common',
        progress: 1,
        maxProgress: 1,
        unlocked: true,
        unlockedAt: '2024-01-15T10:30:00Z',
        reward: { type: 'badge', value: 'Promoted' },
        category: 'Division Movement',
      },
      {
        id: 2,
        title: 'Top of the League',
        description: 'Finish 1st in any division',
        type: 'position',
        icon: 'medal',
        rarity: 'rare',
        progress: 1,
        maxProgress: 1,
        unlocked: true,
        unlockedAt: '2024-01-10T16:45:00Z',
        reward: { type: 'title', value: 'Champion' },
        category: 'Position',
      },
      {
        id: 3,
        title: 'Winning Streak',
        description: 'Stay in top 3 for 5 consecutive gameweeks',
        type: 'streak',
        icon: 'flame',
        rarity: 'epic',
        progress: 3,
        maxProgress: 5,
        unlocked: false,
        category: 'Performance',
      },
      {
        id: 4,
        title: 'Point Machine',
        description: 'Score 100+ points in a single gameweek',
        type: 'points',
        icon: 'flash',
        rarity: 'legendary',
        progress: 0,
        maxProgress: 1,
        unlocked: false,
        category: 'Performance',
      },
      {
        id: 5,
        title: 'Survival Expert',
        description: 'Avoid relegation from bottom position',
        type: 'special',
        icon: 'shield-checkmark',
        rarity: 'rare',
        progress: 0,
        maxProgress: 1,
        unlocked: false,
        category: 'Division Movement',
      },
      {
        id: 6,
        title: 'Double Promotion',
        description: 'Get promoted twice in one season',
        type: 'promotion',
        icon: 'arrow-up',
        rarity: 'epic',
        progress: 1,
        maxProgress: 2,
        unlocked: false,
        category: 'Division Movement',
      },
      {
        id: 7,
        title: 'League Founder',
        description: 'Create your first P/R league',
        type: 'special',
        icon: 'construct',
        rarity: 'common',
        progress: 1,
        maxProgress: 1,
        unlocked: true,
        unlockedAt: '2024-01-01T12:00:00Z',
        category: 'Management',
      },
      {
        id: 8,
        title: 'Perfect Season',
        description: 'Win every gameweek in a season',
        type: 'special',
        icon: 'star',
        rarity: 'legendary',
        progress: 0,
        maxProgress: 38,
        unlocked: false,
        category: 'Performance',
      },
    ];
    
    setAchievements(mockAchievements);
    
    // Initialize animations
    mockAchievements.forEach(achievement => {
      if (!achievementAnimations.current[achievement.id]) {
        achievementAnimations.current[achievement.id] = new Animated.Value(1);
      }
    });
  };

  const animateNotification = () => {
    Animated.sequence([
      Animated.timing(notificationAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.delay(3000),
      Animated.timing(notificationAnimation, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const animateAchievementUnlock = (achievementId: number) => {
    const animation = achievementAnimations.current[achievementId];
    if (animation) {
      Animated.sequence([
        Animated.timing(animation, {
          toValue: 1.1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(animation, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  };

  const getRarityColor = (rarity: Achievement['rarity']) => {
    switch (rarity) {
      case 'common':
        return '#6C757D';
      case 'rare':
        return '#007BFF';
      case 'epic':
        return '#6F42C1';
      case 'legendary':
        return '#FFD700';
      default:
        return theme.colors.textSecondary;
    }
  };

  const getProgressPercentage = (achievement: Achievement) => {
    return (achievement.progress / achievement.maxProgress) * 100;
  };

  const getCategories = () => {
    const categories = ['all', ...new Set(achievements.map(a => a.category))];
    return categories;
  };

  const getFilteredAchievements = () => {
    if (selectedCategory === 'all') {
      return achievements;
    }
    return achievements.filter(a => a.category === selectedCategory);
  };

  const handleAchievementPress = (achievement: Achievement) => {
    setSelectedAchievement(achievement);
  };

  const renderCategoryFilter = () => (
    <View style={styles.filterContainer}>
      <FlatList
        data={getCategories()}
        horizontal
        showsHorizontalScrollIndicator={false}
        renderItem={({ item: category }) => (
          <TouchableOpacity
            style={[
              styles.filterButton,
              {
                backgroundColor: selectedCategory === category 
                  ? theme.colors.primary 
                  : theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text
              variant="caption"
              style={{
                color: selectedCategory === category 
                  ? theme.colors.background 
                  : theme.colors.text,
                fontWeight: selectedCategory === category ? '600' : '400',
              }}
            >
              {category === 'all' ? 'All' : category}
            </Text>
          </TouchableOpacity>
        )}
        keyExtractor={(item) => item}
        contentContainerStyle={styles.filterList}
      />
    </View>
  );

  const renderAchievement = ({ item: achievement }: { item: Achievement }) => {
    const animation = achievementAnimations.current[achievement.id] || new Animated.Value(1);
    const progressPercentage = getProgressPercentage(achievement);
    
    return (
      <Animated.View style={{ transform: [{ scale: animation }] }}>
        <TouchableOpacity
          style={[
            styles.achievementCard,
            {
              backgroundColor: achievement.unlocked 
                ? theme.colors.surface 
                : theme.colors.background,
              borderColor: achievement.unlocked 
                ? getRarityColor(achievement.rarity)
                : theme.colors.border,
              borderWidth: achievement.unlocked ? 2 : 1,
              opacity: achievement.unlocked ? 1 : 0.6,
            },
          ]}
          onPress={() => handleAchievementPress(achievement)}
        >
          <View style={styles.achievementHeader}>
            <View
              style={[
                styles.iconContainer,
                {
                  backgroundColor: getRarityColor(achievement.rarity),
                },
              ]}
            >
              <Ionicons
                name={achievement.icon as any}
                size={24}
                color={theme.colors.background}
              />
            </View>
            
            <View style={styles.achievementInfo}>
              <Text
                variant="body1"
                style={[
                  styles.achievementTitle,
                  { color: theme.colors.text },
                ]}
                numberOfLines={1}
              >
                {achievement.title}
              </Text>
              <Text
                variant="caption"
                color="textSecondary"
                style={styles.achievementCategory}
              >
                {achievement.category} • {achievement.rarity}
              </Text>
            </View>
            
            {achievement.unlocked && (
              <View style={styles.unlockedBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={theme.colors.success}
                />
              </View>
            )}
          </View>
          
          <Text
            variant="body2"
            color="textSecondary"
            style={styles.achievementDescription}
          >
            {achievement.description}
          </Text>
          
          {!achievement.unlocked && achievement.maxProgress > 1 && (
            <View style={styles.progressContainer}>
              <View style={styles.progressInfo}>
                <Text variant="caption" color="textSecondary">
                  Progress: {achievement.progress}/{achievement.maxProgress}
                </Text>
                <Text variant="caption" style={{ color: getRarityColor(achievement.rarity) }}>
                  {Math.round(progressPercentage)}%
                </Text>
              </View>
              <View style={[styles.progressBar, { backgroundColor: theme.colors.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: getRarityColor(achievement.rarity),
                      width: `${progressPercentage}%`,
                    },
                  ]}
                />
              </View>
            </View>
          )}
          
          {achievement.unlocked && achievement.unlockedAt && (
            <Text variant="caption" color="textSecondary" style={styles.unlockedDate}>
              Unlocked {new Date(achievement.unlockedAt).toLocaleDateString()}
            </Text>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const renderAchievementModal = () => {
    if (!selectedAchievement) return null;
    
    return (
      <Modal
        visible={!!selectedAchievement}
        animationType="fade"
        transparent
        onRequestClose={() => setSelectedAchievement(null)}
      >
        <View style={styles.modalOverlay}>
          <Card style={styles.achievementModal}>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setSelectedAchievement(null)}
            >
              <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
            </TouchableOpacity>
            
            <View style={styles.modalContent}>
              <View
                style={[
                  styles.modalIcon,
                  { backgroundColor: getRarityColor(selectedAchievement.rarity) },
                ]}
              >
                <Ionicons
                  name={selectedAchievement.icon as any}
                  size={40}
                  color={theme.colors.background}
                />
              </View>
              
              <Text variant="h5" style={[styles.modalTitle, { color: theme.colors.text }]}>
                {selectedAchievement.title}
              </Text>
              
              <Text
                variant="caption"
                style={[
                  styles.modalRarity,
                  { color: getRarityColor(selectedAchievement.rarity) },
                ]}
              >
                {selectedAchievement.rarity.toUpperCase()} • {selectedAchievement.category}
              </Text>
              
              <Text
                variant="body1"
                color="textSecondary"
                style={styles.modalDescription}
              >
                {selectedAchievement.description}
              </Text>
              
              {selectedAchievement.unlocked ? (
                <View style={styles.unlockedSection}>
                  <Ionicons
                    name="checkmark-circle"
                    size={32}
                    color={theme.colors.success}
                  />
                  <Text variant="body1" style={{ color: theme.colors.success }}>
                    Achievement Unlocked!
                  </Text>
                  {selectedAchievement.unlockedAt && (
                    <Text variant="caption" color="textSecondary">
                      {new Date(selectedAchievement.unlockedAt).toLocaleDateString()}
                    </Text>
                  )}
                  
                  {selectedAchievement.reward && (
                    <View style={styles.rewardSection}>
                      <Text variant="body2" style={{ color: theme.colors.text }}>
                        Reward: {selectedAchievement.reward.value}
                      </Text>
                    </View>
                  )}
                </View>
              ) : (
                <View style={styles.progressSection}>
                  {selectedAchievement.maxProgress > 1 && (
                    <>
                      <Text variant="body2" style={{ color: theme.colors.text }}>
                        Progress: {selectedAchievement.progress}/{selectedAchievement.maxProgress}
                      </Text>
                      <View style={[styles.modalProgressBar, { backgroundColor: theme.colors.border }]}>
                        <View
                          style={[
                            styles.modalProgressFill,
                            {
                              backgroundColor: getRarityColor(selectedAchievement.rarity),
                              width: `${getProgressPercentage(selectedAchievement)}%`,
                            },
                          ]}
                        />
                      </View>
                    </>
                  )}
                  
                  <Text variant="caption" color="textSecondary" style={styles.progressHint}>
                    Keep playing to unlock this achievement!
                  </Text>
                </View>
              )}
            </View>
          </Card>
        </View>
      </Modal>
    );
  };

  const renderNotificationBadge = () => {
    const unreadCount = notifications.filter(n => !n.seen).length;
    if (unreadCount === 0) return null;
    
    return (
      <View style={[styles.notificationBadge, { backgroundColor: theme.colors.error }]}>
        <Text style={[styles.notificationCount, { color: theme.colors.background }]}>
          {unreadCount > 9 ? '9+' : unreadCount}
        </Text>
      </View>
    );
  };

  const unlockedCount = achievements.filter(a => a.unlocked).length;
  const totalCount = achievements.length;
  
  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titleContainer}>
          <Text variant="h6" style={{ color: theme.colors.text }}>
            Achievements
          </Text>
          <Text variant="caption" color="textSecondary">
            {unlockedCount}/{totalCount} unlocked
          </Text>
        </View>
        
        <TouchableOpacity
          style={styles.notificationButton}
          onPress={() => setShowNotifications(true)}
        >
          <Ionicons name="notifications" size={20} color={theme.colors.primary} />
          {renderNotificationBadge()}
        </TouchableOpacity>
      </View>
      
      {renderCategoryFilter()}
      
      <FlatList
        data={getFilteredAchievements()}
        renderItem={renderAchievement}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.achievementsList}
        numColumns={2}
        columnWrapperStyle={styles.achievementRow}
      />
      
      {renderAchievementModal()}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 16,
    maxHeight: 500,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  titleContainer: {
    flex: 1,
  },
  notificationButton: {
    position: 'relative',
    padding: 4,
  },
  notificationBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationCount: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  filterContainer: {
    marginBottom: 16,
  },
  filterList: {
    paddingRight: 16,
  },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    borderWidth: 1,
  },
  achievementsList: {
    paddingBottom: 16,
  },
  achievementRow: {
    justifyContent: 'space-between',
  },
  achievementCard: {
    width: (width - 64) / 2,
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  achievementHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  achievementInfo: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  achievementCategory: {
    fontSize: 10,
  },
  unlockedBadge: {
    marginLeft: 4,
  },
  achievementDescription: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 8,
  },
  progressContainer: {
    marginTop: 4,
  },
  progressInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  progressBar: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  unlockedDate: {
    fontSize: 10,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  achievementModal: {
    width: '100%',
    maxWidth: 350,
    padding: 0,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 1,
    padding: 4,
  },
  modalContent: {
    padding: 24,
    alignItems: 'center',
  },
  modalIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    textAlign: 'center',
    marginBottom: 8,
  },
  modalRarity: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  modalDescription: {
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  unlockedSection: {
    alignItems: 'center',
    gap: 8,
  },
  rewardSection: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    alignItems: 'center',
  },
  progressSection: {
    alignItems: 'center',
    width: '100%',
  },
  modalProgressBar: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginVertical: 8,
  },
  modalProgressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressHint: {
    textAlign: 'center',
    marginTop: 8,
  },
});

export default AchievementDisplay;