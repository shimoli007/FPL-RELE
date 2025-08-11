import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Alert } from 'react-native';
import PushNotification from 'react-native-push-notification';
import PushNotificationIOS from '@react-native-community/push-notification-ios';
import ApiService from './ApiService';
import WebSocketService from './WebSocketService';

class NotificationService {
  constructor() {
    this.isInitialized = false;
    this.deviceToken = null;
    
    this.initialize();
    this.setupWebSocketListener();
  }

  async initialize() {
    if (this.isInitialized) return;

    try {
      // Configure push notifications
      PushNotification.configure({
        onRegister: (token) => {
          console.log('Push notification token received:', token);
          this.deviceToken = token.token;
          this.registerDeviceToken(token.token);
        },

        onNotification: (notification) => {
          console.log('Push notification received:', notification);
          this.handleNotification(notification);
          
          // Required on iOS only
          if (Platform.OS === 'ios') {
            notification.finish(PushNotificationIOS.FetchResult.NoData);
          }
        },

        onAction: (notification) => {
          console.log('Push notification action:', notification.action);
          this.handleNotificationAction(notification);
        },

        onRegistrationError: (err) => {
          console.error('Push notification registration error:', err);
        },

        permissions: {
          alert: true,
          badge: true,
          sound: true,
        },

        popInitialNotification: true,
        requestPermissions: true,
      });

      this.isInitialized = true;
      console.log('Notification service initialized');
    } catch (error) {
      console.error('Error initializing notification service:', error);
    }
  }

  setupWebSocketListener() {
    WebSocketService.on('notification', (data) => {
      this.handleRealTimeNotification(data);
    });

    WebSocketService.on('deadline_alert', (data) => {
      this.showDeadlineAlert(data);
    });

    WebSocketService.on('price_changes', (data) => {
      this.handlePriceChangeNotification(data);
    });

    WebSocketService.on('promotion_relegation', (data) => {
      this.handlePromotionRelegationNotification(data);
    });
  }

  async registerDeviceToken(token) {
    try {
      const platform = Platform.OS;
      await ApiService.subscribeToPushNotifications(token, platform);
      
      // Store locally for reference
      await AsyncStorage.setItem('device_push_token', token);
      console.log('Device token registered with backend');
    } catch (error) {
      console.error('Error registering device token:', error);
    }
  }

  async unregisterDeviceToken() {
    try {
      const token = await AsyncStorage.getItem('device_push_token');
      if (token) {
        await ApiService.unsubscribeFromPushNotifications(token);
        await AsyncStorage.removeItem('device_push_token');
        console.log('Device token unregistered');
      }
    } catch (error) {
      console.error('Error unregistering device token:', error);
    }
  }

  handleNotification(notification) {
    const { title, message, data } = notification;
    
    // Handle different notification types
    switch (data?.type) {
      case 'deadline_alert':
        this.handleDeadlineNotification(data);
        break;
      case 'price_changes':
        this.handlePriceChangeNotification(data);
        break;
      case 'promotion':
      case 'relegation':
        this.handlePromotionRelegationNotification(data);
        break;
      case 'ai_recommendation':
        this.handleAIRecommendationNotification(data);
        break;
      default:
        console.log('Generic notification received:', { title, message });
    }
  }

  handleNotificationAction(notification) {
    const { action, data } = notification;
    
    switch (action) {
      case 'view_team':
        // Navigate to team screen
        console.log('Navigate to team screen');
        break;
      case 'view_recommendations':
        // Navigate to AI recommendations
        console.log('Navigate to AI recommendations');
        break;
      case 'view_league':
        // Navigate to league screen
        console.log('Navigate to league screen');
        break;
      default:
        console.log('Unknown notification action:', action);
    }
  }

  handleRealTimeNotification(data) {
    const { title, message, type, priority } = data;
    
    // Only show high priority notifications as local notifications
    if (priority === 'high' || priority === 'urgent') {
      this.showLocalNotification(title, message, data);
    }
  }

  handleDeadlineNotification(data) {
    const { deadline, timeRemaining, gameweek } = data;
    const hours = Math.floor(timeRemaining / (1000 * 60 * 60));
    
    if (hours <= 1) {
      this.showLocalNotification(
        '⏰ FPL Deadline Alert!',
        `Less than ${hours === 0 ? '1 hour' : `${hours} hours`} left for Gameweek ${gameweek}`,
        { type: 'deadline_alert', action: 'view_team' }
      );
    }
  }

  handlePriceChangeNotification(data) {
    const { changes } = data;
    
    if (changes && changes.length > 0) {
      const riseCount = changes.filter(c => c.change > 0).length;
      const fallCount = changes.filter(c => c.change < 0).length;
      
      let message = '';
      if (riseCount > 0 && fallCount > 0) {
        message = `${riseCount} players rose, ${fallCount} players fell`;
      } else if (riseCount > 0) {
        message = `${riseCount} players rose in price`;
      } else if (fallCount > 0) {
        message = `${fallCount} players fell in price`;
      }
      
      if (message) {
        this.showLocalNotification(
          '💰 Price Changes!',
          message,
          { type: 'price_changes', action: 'view_team' }
        );
      }
    }
  }

  handlePromotionRelegationNotification(data) {
    const { leagueId, movements } = data;
    const userMovements = movements.filter(m => m.userId === this.getCurrentUserId());
    
    userMovements.forEach(movement => {
      const { movement_type, from_division_name, to_division_name } = movement;
      
      let title, message;
      if (movement_type === 'promotion') {
        title = '🎉 Congratulations!';
        message = `You've been promoted from ${from_division_name} to ${to_division_name}!`;
      } else if (movement_type === 'relegation') {
        title = '📉 Season Update';
        message = `You've been moved from ${from_division_name} to ${to_division_name}`;
      }
      
      if (title && message) {
        this.showLocalNotification(title, message, {
          type: movement_type,
          action: 'view_league',
          leagueId
        });
      }
    });
  }

  handleAIRecommendationNotification(data) {
    const { type, data: recommendations } = data;
    
    this.showLocalNotification(
      '🤖 New AI Recommendations',
      `Fresh ${type} recommendations are ready for you`,
      { type: 'ai_recommendation', action: 'view_recommendations' }
    );
  }

  showLocalNotification(title, message, data = {}) {
    PushNotification.localNotification({
      title,
      message,
      userInfo: data,
      playSound: true,
      soundName: 'default',
      badge: true,
      actions: this.getNotificationActions(data.type),
    });
  }

  getNotificationActions(type) {
    switch (type) {
      case 'deadline_alert':
        return ['view_team', 'dismiss'];
      case 'price_changes':
        return ['view_team', 'dismiss'];
      case 'ai_recommendation':
        return ['view_recommendations', 'dismiss'];
      case 'promotion':
      case 'relegation':
        return ['view_league', 'dismiss'];
      default:
        return ['dismiss'];
    }
  }

  showDeadlineAlert(data) {
    const { deadline, timeRemaining, gameweek } = data;
    const hours = Math.floor(timeRemaining / (1000 * 60 * 60));
    
    Alert.alert(
      '⏰ FPL Deadline Alert',
      `Gameweek ${gameweek} deadline is in ${hours} hours!\n\nMake sure to set your team and captain.`,
      [
        { text: 'Remind Me Later', style: 'cancel' },
        { 
          text: 'Set Team Now', 
          style: 'default',
          onPress: () => {
            // Navigate to team selection
            console.log('Navigate to team selection');
          }
        }
      ]
    );
  }

  // Schedule local notifications
  async scheduleDeadlineReminder(deadline, gameweek) {
    const deadlineTime = new Date(deadline);
    const now = new Date();
    
    // Schedule notifications at 24h, 6h, 1h, and 15min before deadline
    const reminderTimes = [
      { hours: 24, message: '24 hours left!' },
      { hours: 6, message: '6 hours left!' },
      { hours: 1, message: '1 hour left!' },
      { minutes: 15, message: '15 minutes left!' }
    ];
    
    reminderTimes.forEach(({ hours, minutes, message }) => {
      const reminderTime = new Date(deadlineTime);
      if (hours) {
        reminderTime.setHours(reminderTime.getHours() - hours);
      } else if (minutes) {
        reminderTime.setMinutes(reminderTime.getMinutes() - minutes);
      }
      
      if (reminderTime > now) {
        PushNotification.localNotificationSchedule({
          title: `⏰ Gameweek ${gameweek} Deadline`,
          message: message,
          date: reminderTime,
          userInfo: {
            type: 'deadline_reminder',
            gameweek,
            action: 'view_team'
          }
        });
      }
    });
  }

  // Cancel scheduled notifications
  cancelAllScheduledNotifications() {
    PushNotification.cancelAllLocalNotifications();
  }

  cancelNotificationsByType(type) {
    PushNotification.getScheduledLocalNotifications((notifications) => {
      notifications.forEach((notification) => {
        if (notification.userInfo?.type === type) {
          PushNotification.cancelLocalNotification(notification.id);
        }
      });
    });
  }

  // Permission handling
  async requestNotificationPermissions() {
    return new Promise((resolve) => {
      PushNotification.requestPermissions((permissions) => {
        console.log('Notification permissions:', permissions);
        resolve(permissions);
      });
    });
  }

  async checkNotificationPermissions() {
    return new Promise((resolve) => {
      PushNotification.checkPermissions((permissions) => {
        resolve(permissions);
      });
    });
  }

  // Utility methods
  getCurrentUserId() {
    // This should be implemented to get current user ID
    // You might get this from your auth context or store
    return null;
  }

  setBadgeCount(count) {
    if (Platform.OS === 'ios') {
      PushNotificationIOS.setApplicationIconBadgeNumber(count);
    } else {
      PushNotification.setApplicationIconBadgeNumber(count);
    }
  }

  clearBadge() {
    this.setBadgeCount(0);
  }

  // Cleanup
  destroy() {
    this.cancelAllScheduledNotifications();
  }
}

export default new NotificationService();