const { query, transaction } = require('../config/database');
const NotificationService = require('../services/notification-service');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError, AuthorizationError } = require('../middleware/errorHandler');

class NotificationsController {
  constructor() {
    this.notificationService = new NotificationService();
  }

  // Get user's notifications with pagination
  async getUserNotifications(req, res) {
    try {
      const userId = req.user.id;
      const { 
        page = 1, 
        limit = 20, 
        type, 
        status = 'all',
        priority 
      } = req.query;

      const offset = (page - 1) * limit;

      let whereClause = 'WHERE n.user_id = $1';
      let params = [userId];
      let paramIndex = 2;

      // Add filters
      if (type) {
        whereClause += ` AND n.type = $${paramIndex}`;
        params.push(type);
        paramIndex++;
      }

      if (status !== 'all') {
        whereClause += ` AND n.status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
      }

      if (priority) {
        whereClause += ` AND n.priority = $${paramIndex}`;
        params.push(priority);
        paramIndex++;
      }

      // Get notifications
      const notificationsResult = await query(`
        SELECT 
          n.id, n.type, n.title, n.message, n.priority, n.status,
          n.created_at, n.read_at, n.metadata,
          ls.name as league_name, ls.id as league_id
        FROM notifications n
        LEFT JOIN league_systems ls ON (n.metadata->>'leagueSystemId')::uuid = ls.id
        ${whereClause}
        ORDER BY 
          CASE n.priority 
            WHEN 'urgent' THEN 1 
            WHEN 'high' THEN 2 
            WHEN 'medium' THEN 3 
            ELSE 4 
          END,
          n.created_at DESC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `, [...params, limit, offset]);

      // Get total count
      const countResult = await query(`
        SELECT COUNT(*) FROM notifications n ${whereClause}
      `, params);

      // Get unread count
      const unreadResult = await query(`
        SELECT COUNT(*) FROM notifications 
        WHERE user_id = $1 AND status = 'pending'
      `, [userId]);

      const total = parseInt(countResult.rows[0].count);
      const totalPages = Math.ceil(total / limit);

      res.json({
        success: true,
        data: {
          notifications: notificationsResult.rows,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: total,
            hasNext: page < totalPages,
            hasPrev: page > 1
          },
          unreadCount: parseInt(unreadResult.rows[0].count)
        }
      });

    } catch (error) {
      logger.error('Error getting user notifications:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get notifications'
      });
    }
  }

  // Mark notification as read
  async markAsRead(req, res) {
    try {
      const userId = req.user.id;
      const { notificationId } = req.params;

      // Verify notification belongs to user
      const notificationResult = await query(`
        SELECT id, status FROM notifications 
        WHERE id = $1 AND user_id = $2
      `, [notificationId, userId]);

      if (!notificationResult.rows.length) {
        throw new NotFoundError('Notification');
      }

      // Mark as read
      await query(`
        UPDATE notifications 
        SET status = 'read', read_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND user_id = $2
      `, [notificationId, userId]);

      res.json({
        success: true,
        message: 'Notification marked as read'
      });

    } catch (error) {
      logger.error('Error marking notification as read:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to mark notification as read'
      });
    }
  }

  // Mark all notifications as read
  async markAllAsRead(req, res) {
    try {
      const userId = req.user.id;

      await query(`
        UPDATE notifications 
        SET status = 'read', read_at = CURRENT_TIMESTAMP
        WHERE user_id = $1 AND status = 'pending'
      `, [userId]);

      res.json({
        success: true,
        message: 'All notifications marked as read'
      });

    } catch (error) {
      logger.error('Error marking all notifications as read:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to mark notifications as read'
      });
    }
  }

  // Delete notification
  async deleteNotification(req, res) {
    try {
      const userId = req.user.id;
      const { notificationId } = req.params;

      // Verify notification belongs to user
      const notificationResult = await query(`
        SELECT id FROM notifications 
        WHERE id = $1 AND user_id = $2
      `, [notificationId, userId]);

      if (!notificationResult.rows.length) {
        throw new NotFoundError('Notification');
      }

      // Delete notification
      await query(`
        DELETE FROM notifications 
        WHERE id = $1 AND user_id = $2
      `, [notificationId, userId]);

      res.json({
        success: true,
        message: 'Notification deleted'
      });

    } catch (error) {
      logger.error('Error deleting notification:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete notification'
      });
    }
  }

  // Get notification preferences
  async getPreferences(req, res) {
    try {
      const userId = req.user.id;

      const preferencesResult = await query(`
        SELECT 
          push_notifications, email_notifications, sms_notifications,
          notification_types, quiet_hours_start, quiet_hours_end,
          frequency_limit
        FROM notification_preferences 
        WHERE user_id = $1
      `, [userId]);

      // Return default preferences if none exist
      const preferences = preferencesResult.rows[0] || {
        push_notifications: true,
        email_notifications: true,
        sms_notifications: false,
        notification_types: ['league_invitation', 'promotion', 'relegation', 'achievement_unlock'],
        quiet_hours_start: null,
        quiet_hours_end: null,
        frequency_limit: 10
      };

      res.json({
        success: true,
        data: { preferences }
      });

    } catch (error) {
      logger.error('Error getting notification preferences:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get notification preferences'
      });
    }
  }

  // Update notification preferences
  async updatePreferences(req, res) {
    try {
      const userId = req.user.id;
      const {
        pushNotifications,
        emailNotifications, 
        smsNotifications,
        notificationTypes,
        quietHoursStart,
        quietHoursEnd,
        frequencyLimit
      } = req.body;

      // Validate notification types
      const validTypes = [
        'league_invitation', 'promotion', 'relegation', 'achievement_unlock',
        'gameweek_reminder', 'transfer_deadline', 'season_start', 'season_end',
        'system_announcement', 'maintenance'
      ];

      if (notificationTypes && Array.isArray(notificationTypes)) {
        const invalidTypes = notificationTypes.filter(type => !validTypes.includes(type));
        if (invalidTypes.length > 0) {
          return res.status(400).json({
            success: false,
            error: `Invalid notification types: ${invalidTypes.join(', ')}`
          });
        }
      }

      // Update preferences
      await query(`
        INSERT INTO notification_preferences (
          user_id, push_notifications, email_notifications, sms_notifications,
          notification_types, quiet_hours_start, quiet_hours_end, frequency_limit
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (user_id) 
        DO UPDATE SET 
          push_notifications = COALESCE($2, notification_preferences.push_notifications),
          email_notifications = COALESCE($3, notification_preferences.email_notifications),
          sms_notifications = COALESCE($4, notification_preferences.sms_notifications),
          notification_types = COALESCE($5, notification_preferences.notification_types),
          quiet_hours_start = COALESCE($6, notification_preferences.quiet_hours_start),
          quiet_hours_end = COALESCE($7, notification_preferences.quiet_hours_end),
          frequency_limit = COALESCE($8, notification_preferences.frequency_limit),
          updated_at = CURRENT_TIMESTAMP
      `, [
        userId, pushNotifications, emailNotifications, smsNotifications,
        notificationTypes ? JSON.stringify(notificationTypes) : null,
        quietHoursStart, quietHoursEnd, frequencyLimit
      ]);

      logger.info(`Notification preferences updated for user: ${req.user.username}`);

      res.json({
        success: true,
        message: 'Notification preferences updated'
      });

    } catch (error) {
      logger.error('Error updating notification preferences:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update notification preferences'
      });
    }
  }

  // Send test notification
  async sendTestNotification(req, res) {
    try {
      const userId = req.user.id;
      const { type = 'push', message = 'This is a test notification' } = req.body;

      await this.notificationService.sendNotification({
        userId,
        type: 'system_announcement',
        title: 'Test Notification',
        message,
        priority: 'low',
        channels: [type]
      });

      res.json({
        success: true,
        message: 'Test notification sent'
      });

    } catch (error) {
      logger.error('Error sending test notification:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to send test notification'
      });
    }
  }

  // Get notification statistics
  async getNotificationStats(req, res) {
    try {
      const userId = req.user.id;
      const { timeframe = '30d' } = req.query;

      let dateFilter = '';
      if (timeframe === '7d') {
        dateFilter = "AND n.created_at >= CURRENT_DATE - INTERVAL '7 days'";
      } else if (timeframe === '30d') {
        dateFilter = "AND n.created_at >= CURRENT_DATE - INTERVAL '30 days'";
      } else if (timeframe === '90d') {
        dateFilter = "AND n.created_at >= CURRENT_DATE - INTERVAL '90 days'";
      }

      const statsResult = await query(`
        SELECT 
          COUNT(*) as total_notifications,
          COUNT(CASE WHEN status = 'pending' THEN 1 END) as unread_notifications,
          COUNT(CASE WHEN status = 'read' THEN 1 END) as read_notifications,
          COUNT(CASE WHEN priority = 'urgent' THEN 1 END) as urgent_notifications,
          COUNT(CASE WHEN priority = 'high' THEN 1 END) as high_priority_notifications,
          COUNT(CASE WHEN type = 'promotion' THEN 1 END) as promotion_notifications,
          COUNT(CASE WHEN type = 'relegation' THEN 1 END) as relegation_notifications,
          COUNT(CASE WHEN type = 'achievement_unlock' THEN 1 END) as achievement_notifications
        FROM notifications n
        WHERE user_id = $1 ${dateFilter}
      `, [userId]);

      // Get daily notification counts for chart
      const dailyStatsResult = await query(`
        SELECT 
          DATE(created_at) as date,
          COUNT(*) as notification_count,
          COUNT(CASE WHEN status = 'read' THEN 1 END) as read_count
        FROM notifications
        WHERE user_id = $1 ${dateFilter}
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `, [userId]);

      res.json({
        success: true,
        data: {
          summary: statsResult.rows[0] || {},
          dailyStats: dailyStatsResult.rows,
          timeframe
        }
      });

    } catch (error) {
      logger.error('Error getting notification stats:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get notification statistics'
      });
    }
  }

  // Subscribe to push notifications (save device token)
  async subscribePush(req, res) {
    try {
      const userId = req.user.id;
      const { deviceToken, platform } = req.body;

      if (!deviceToken || !platform) {
        throw new ValidationError('Device token and platform are required');
      }

      // Store device token
      await query(`
        INSERT INTO push_subscriptions (user_id, device_token, platform)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, device_token) 
        DO UPDATE SET platform = $3, updated_at = CURRENT_TIMESTAMP
      `, [userId, deviceToken, platform]);

      res.json({
        success: true,
        message: 'Successfully subscribed to push notifications'
      });

    } catch (error) {
      logger.error('Error subscribing to push notifications:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to subscribe to push notifications'
      });
    }
  }

  // Unsubscribe from push notifications
  async unsubscribePush(req, res) {
    try {
      const userId = req.user.id;
      const { deviceToken } = req.body;

      await query(`
        DELETE FROM push_subscriptions 
        WHERE user_id = $1 AND ($2::text IS NULL OR device_token = $2)
      `, [userId, deviceToken || null]);

      res.json({
        success: true,
        message: 'Successfully unsubscribed from push notifications'
      });

    } catch (error) {
      logger.error('Error unsubscribing from push notifications:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to unsubscribe from push notifications'
      });
    }
  }
}

module.exports = new NotificationsController();