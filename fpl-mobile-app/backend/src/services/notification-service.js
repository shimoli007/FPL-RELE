const { query, transaction } = require('../config/database');
const logger = require('../utils/logger');

class NotificationService {
  constructor() {
    this.maxRetries = 3;
    this.retryDelay = 5000; // 5 seconds
    this.batchSize = 100;
    this.deliveryMethods = ['push', 'email', 'sms'];
  }

  // Send notification to a user
  async sendNotification(notificationData) {
    try {
      const {
        userId,
        type,
        title,
        message,
        priority = 'normal',
        data = {},
        leagueSystemId = null,
        seasonId = null,
        achievementId = null,
        scheduledFor = null,
        expiresAt = null,
        actionUrl = null,
        imageUrl = null
      } = notificationData;

      // Validate required fields
      if (!userId || !type || !title || !message) {
        throw new Error('Missing required notification fields');
      }

      // Check user notification preferences
      const preferences = await this.getUserNotificationPreferences(userId);
      if (!this.shouldSendNotification(type, preferences)) {
        logger.debug(`Notification blocked by user preferences: ${type} for user ${userId}`);
        return null;
      }

      // Check quiet hours
      if (this.isInQuietHours(preferences)) {
        // Schedule for after quiet hours if not time-sensitive
        if (priority !== 'urgent') {
          const scheduledTime = this.calculatePostQuietHoursTime(preferences);
          return await this.scheduleNotification({
            ...notificationData,
            scheduledFor: scheduledTime
          });
        }
      }

      // Create notification record
      const notificationResult = await query(`
        INSERT INTO notifications (
          user_id, type, title, message, priority, data,
          league_system_id, season_id, achievement_id,
          scheduled_for, expires_at, action_url, image_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING id
      `, [
        userId, type, title, message, priority, JSON.stringify(data),
        leagueSystemId, seasonId, achievementId,
        scheduledFor, expiresAt, actionUrl, imageUrl
      ]);

      const notificationId = notificationResult.rows[0].id;

      // Send via enabled delivery methods
      const deliveryResults = await this.deliverNotification(
        notificationId, 
        userId, 
        { title, message, priority, data, actionUrl, imageUrl },
        preferences
      );

      logger.info(`Notification sent to user ${userId}:`, {
        notificationId,
        type,
        deliveryResults
      });

      return {
        notificationId,
        deliveryResults
      };

    } catch (error) {
      logger.error('Error sending notification:', error);
      throw error;
    }
  }

  // Deliver notification via multiple channels
  async deliverNotification(notificationId, userId, notificationContent, preferences) {
    const deliveryResults = [];

    // Push notification
    if (preferences.push_notifications) {
      try {
        const pushResult = await this.sendPushNotification(userId, notificationContent);
        deliveryResults.push({
          method: 'push',
          status: pushResult.success ? 'sent' : 'failed',
          externalId: pushResult.messageId,
          error: pushResult.error
        });
      } catch (error) {
        deliveryResults.push({
          method: 'push',
          status: 'failed',
          error: error.message
        });
      }
    }

    // Email notification
    if (preferences.email_notifications) {
      try {
        const emailResult = await this.sendEmailNotification(userId, notificationContent);
        deliveryResults.push({
          method: 'email',
          status: emailResult.success ? 'sent' : 'failed',
          externalId: emailResult.messageId,
          error: emailResult.error
        });
      } catch (error) {
        deliveryResults.push({
          method: 'email',
          status: 'failed',
          error: error.message
        });
      }
    }

    // Record delivery attempts
    await this.recordDeliveryAttempts(notificationId, deliveryResults);

    return deliveryResults;
  }

  // Send push notification
  async sendPushNotification(userId, content) {
    try {
      // Get user's push tokens
      const tokensResult = await query(`
        SELECT device_token, device_type FROM push_notification_tokens
        WHERE user_id = $1 AND is_active = true
      `, [userId]);

      if (tokensResult.rows.length === 0) {
        return { success: false, error: 'No active push tokens found' };
      }

      const tokens = tokensResult.rows;
      const results = [];

      // Send to each device
      for (const tokenInfo of tokens) {
        try {
          const result = await this.sendPushToDevice(tokenInfo, content);
          results.push(result);
        } catch (error) {
          logger.error(`Error sending push to device ${tokenInfo.device_token}:`, error);
          results.push({ success: false, error: error.message });
        }
      }

      const successfulSends = results.filter(r => r.success).length;
      
      return {
        success: successfulSends > 0,
        messageId: results.map(r => r.messageId).filter(Boolean).join(','),
        error: successfulSends === 0 ? 'All push notifications failed' : null
      };

    } catch (error) {
      logger.error('Error in push notification service:', error);
      return { success: false, error: error.message };
    }
  }

  // Send push notification to specific device
  async sendPushToDevice(tokenInfo, content) {
    // This would integrate with Firebase Cloud Messaging (FCM) or Apple Push Notification Service (APNS)
    // For now, we'll simulate the functionality
    
    try {
      const payload = {
        notification: {
          title: content.title,
          body: content.message,
          icon: content.imageUrl || '/icons/fpl-logo.png',
          badge: 1,
          click_action: content.actionUrl
        },
        data: content.data || {},
        to: tokenInfo.device_token
      };

      // Simulate FCM/APNS call
      // const response = await axios.post('https://fcm.googleapis.com/fcm/send', payload, {
      //   headers: {
      //     'Authorization': `key=${process.env.FCM_SERVER_KEY}`,
      //     'Content-Type': 'application/json'
      //   }
      // });

      // For simulation, we'll return success
      const messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Update last used timestamp for token
      await query(`
        UPDATE push_notification_tokens 
        SET last_used = CURRENT_TIMESTAMP
        WHERE device_token = $1
      `, [tokenInfo.device_token]);

      logger.debug(`Push notification sent to ${tokenInfo.device_type} device:`, {
        token: tokenInfo.device_token.substr(0, 20) + '...',
        messageId
      });

      return {
        success: true,
        messageId,
        deviceType: tokenInfo.device_type
      };

    } catch (error) {
      // Handle invalid tokens
      if (error.response?.status === 400 || error.message.includes('invalid')) {
        await this.deactivatePushToken(tokenInfo.device_token);
      }
      
      throw error;
    }
  }

  // Send email notification
  async sendEmailNotification(userId, content) {
    try {
      // Get user email
      const userResult = await query(`
        SELECT email, first_name, last_name FROM users WHERE id = $1
      `, [userId]);

      if (!userResult.rows.length) {
        return { success: false, error: 'User not found' };
      }

      const user = userResult.rows[0];
      
      // Email service integration would go here (SendGrid, AWS SES, etc.)
      // For simulation, we'll log the email
      const emailData = {
        to: user.email,
        subject: content.title,
        html: this.generateEmailHTML(content, user),
        text: content.message
      };

      logger.info(`Email notification (simulated):`, {
        to: user.email,
        subject: content.title
      });

      // Simulate successful email send
      const messageId = `email_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      return {
        success: true,
        messageId
      };

    } catch (error) {
      logger.error('Error sending email notification:', error);
      return { success: false, error: error.message };
    }
  }

  // Generate HTML email template
  generateEmailHTML(content, user) {
    return `
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #38003c; color: white; padding: 20px; text-align: center; }
            .content { padding: 20px; background: #f9f9f9; }
            .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
            .button { display: inline-block; padding: 12px 24px; background: #00ff87; color: #38003c; text-decoration: none; border-radius: 4px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>FPL Mobile App</h1>
            </div>
            <div class="content">
              <h2>${content.title}</h2>
              <p>Hi ${user.first_name || 'there'},</p>
              <p>${content.message}</p>
              ${content.actionUrl ? `<p><a href="${content.actionUrl}" class="button">View Details</a></p>` : ''}
            </div>
            <div class="footer">
              <p>© 2024 FPL Mobile App. All rights reserved.</p>
              <p><a href="#">Unsubscribe</a> | <a href="#">Manage Preferences</a></p>
            </div>
          </div>
        </body>
      </html>
    `;
  }

  // Record delivery attempts in database
  async recordDeliveryAttempts(notificationId, deliveryResults) {
    try {
      const queries = deliveryResults.map(result => ({
        text: `
          INSERT INTO notification_deliveries (
            notification_id, delivery_method, status, external_id, error_message
          ) VALUES ($1, $2, $3, $4, $5)
        `,
        params: [
          notificationId,
          result.method,
          result.status,
          result.externalId || null,
          result.error || null
        ]
      }));

      await transaction(queries);

    } catch (error) {
      logger.error('Error recording delivery attempts:', error);
    }
  }

  // Get user notification preferences
  async getUserNotificationPreferences(userId) {
    try {
      const preferencesResult = await query(`
        SELECT * FROM notification_preferences WHERE user_id = $1
      `, [userId]);

      if (preferencesResult.rows.length === 0) {
        // Create default preferences
        await query(`
          INSERT INTO notification_preferences (user_id) VALUES ($1)
        `, [userId]);

        return {
          user_id: userId,
          push_notifications: true,
          email_notifications: true,
          sms_notifications: false,
          promotion_notifications: true,
          relegation_notifications: true,
          achievement_notifications: true,
          gameweek_reminders: true,
          price_change_notifications: false,
          injury_news_notifications: false,
          league_invitations: true,
          system_announcements: true,
          quiet_hours_start: null,
          quiet_hours_end: null,
          timezone: 'UTC'
        };
      }

      return preferencesResult.rows[0];

    } catch (error) {
      logger.error('Error getting user notification preferences:', error);
      // Return default preferences on error
      return {
        push_notifications: true,
        email_notifications: true,
        promotion_notifications: true,
        relegation_notifications: true,
        achievement_notifications: true
      };
    }
  }

  // Check if notification should be sent based on preferences
  shouldSendNotification(type, preferences) {
    const typeMapping = {
      'promotion': 'promotion_notifications',
      'relegation': 'relegation_notifications',
      'achievement_unlocked': 'achievement_notifications',
      'gameweek_reminder': 'gameweek_reminders',
      'price_change': 'price_change_notifications',
      'injury_news': 'injury_news_notifications',
      'league_invitation': 'league_invitations',
      'system_announcement': 'system_announcements'
    };

    const preferenceKey = typeMapping[type];
    return preferenceKey ? preferences[preferenceKey] : true;
  }

  // Check if current time is in user's quiet hours
  isInQuietHours(preferences) {
    if (!preferences.quiet_hours_start || !preferences.quiet_hours_end) {
      return false;
    }

    const now = new Date();
    const userTimezone = preferences.timezone || 'UTC';
    
    // Convert to user's timezone (simplified - would use proper timezone library)
    const userTime = now.toLocaleTimeString('en-US', { 
      timeZone: userTimezone, 
      hour12: false 
    });

    const [hours, minutes] = userTime.split(':').map(Number);
    const currentMinutes = hours * 60 + minutes;

    const [startHours, startMinutes] = preferences.quiet_hours_start.split(':').map(Number);
    const [endHours, endMinutes] = preferences.quiet_hours_end.split(':').map(Number);

    const startMinutesTotal = startHours * 60 + startMinutes;
    const endMinutesTotal = endHours * 60 + endMinutes;

    if (startMinutesTotal < endMinutesTotal) {
      return currentMinutes >= startMinutesTotal && currentMinutes < endMinutesTotal;
    } else {
      // Quiet hours cross midnight
      return currentMinutes >= startMinutesTotal || currentMinutes < endMinutesTotal;
    }
  }

  // Calculate time to send after quiet hours
  calculatePostQuietHoursTime(preferences) {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (preferences.quiet_hours_end) {
      const [endHours, endMinutes] = preferences.quiet_hours_end.split(':').map(Number);
      tomorrow.setHours(endHours, endMinutes, 0, 0);
    } else {
      tomorrow.setHours(8, 0, 0, 0); // Default to 8 AM
    }

    return tomorrow;
  }

  // Schedule notification for later
  async scheduleNotification(notificationData) {
    try {
      const result = await query(`
        INSERT INTO notifications (
          user_id, type, title, message, priority, data,
          league_system_id, season_id, achievement_id,
          scheduled_for, expires_at, action_url, image_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING id
      `, [
        notificationData.userId,
        notificationData.type,
        notificationData.title,
        notificationData.message,
        notificationData.priority || 'normal',
        JSON.stringify(notificationData.data || {}),
        notificationData.leagueSystemId,
        notificationData.seasonId,
        notificationData.achievementId,
        notificationData.scheduledFor,
        notificationData.expiresAt,
        notificationData.actionUrl,
        notificationData.imageUrl
      ]);

      logger.info(`Notification scheduled for ${notificationData.scheduledFor}:`, {
        notificationId: result.rows[0].id,
        userId: notificationData.userId,
        type: notificationData.type
      });

      return result.rows[0].id;

    } catch (error) {
      logger.error('Error scheduling notification:', error);
      throw error;
    }
  }

  // Process scheduled notifications
  async processScheduledNotifications() {
    try {
      const scheduledResult = await query(`
        SELECT * FROM notifications
        WHERE scheduled_for IS NOT NULL 
        AND scheduled_for <= CURRENT_TIMESTAMP
        AND is_read = false
        ORDER BY scheduled_for ASC
        LIMIT $1
      `, [this.batchSize]);

      const notifications = scheduledResult.rows;
      
      for (const notification of notifications) {
        try {
          await this.deliverScheduledNotification(notification);
        } catch (error) {
          logger.error(`Error processing scheduled notification ${notification.id}:`, error);
        }
      }

      return notifications.length;

    } catch (error) {
      logger.error('Error processing scheduled notifications:', error);
      return 0;
    }
  }

  // Deliver a scheduled notification
  async deliverScheduledNotification(notification) {
    try {
      const preferences = await this.getUserNotificationPreferences(notification.user_id);
      
      if (!this.shouldSendNotification(notification.type, preferences)) {
        // Mark as read if preferences changed
        await query(`
          UPDATE notifications SET is_read = true WHERE id = $1
        `, [notification.id]);
        return;
      }

      const content = {
        title: notification.title,
        message: notification.message,
        priority: notification.priority,
        data: notification.data,
        actionUrl: notification.action_url,
        imageUrl: notification.image_url
      };

      const deliveryResults = await this.deliverNotification(
        notification.id,
        notification.user_id,
        content,
        preferences
      );

      // Clear scheduled_for to mark as processed
      await query(`
        UPDATE notifications SET scheduled_for = NULL WHERE id = $1
      `, [notification.id]);

      logger.info(`Scheduled notification delivered:`, {
        notificationId: notification.id,
        userId: notification.user_id,
        type: notification.type,
        deliveryResults
      });

    } catch (error) {
      logger.error(`Error delivering scheduled notification ${notification.id}:`, error);
      throw error;
    }
  }

  // Bulk send notifications
  async sendBulkNotifications(notifications) {
    const results = [];
    
    for (let i = 0; i < notifications.length; i += this.batchSize) {
      const batch = notifications.slice(i, i + this.batchSize);
      
      const batchPromises = batch.map(async (notification) => {
        try {
          const result = await this.sendNotification(notification);
          return { success: true, result };
        } catch (error) {
          return { success: false, error: error.message, notification };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Rate limiting between batches
      if (i + this.batchSize < notifications.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const successCount = results.filter(r => r.success).length;
    const errorCount = results.filter(r => !r.success).length;

    logger.info(`Bulk notification send completed. Success: ${successCount}, Errors: ${errorCount}`);
    
    return {
      total: results.length,
      success: successCount,
      errors: errorCount,
      results
    };
  }

  // Register push notification token
  async registerPushToken(userId, tokenData) {
    try {
      const { deviceToken, deviceType, deviceId, appVersion } = tokenData;

      await query(`
        INSERT INTO push_notification_tokens (
          user_id, device_token, device_type, device_id, app_version
        ) VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (user_id, device_token)
        DO UPDATE SET
          is_active = true,
          last_used = CURRENT_TIMESTAMP,
          app_version = EXCLUDED.app_version
      `, [userId, deviceToken, deviceType, deviceId, appVersion]);

      logger.info(`Push token registered for user ${userId}:`, {
        deviceType,
        tokenPrefix: deviceToken.substr(0, 20) + '...'
      });

      return true;

    } catch (error) {
      logger.error('Error registering push token:', error);
      throw error;
    }
  }

  // Deactivate push notification token
  async deactivatePushToken(deviceToken) {
    try {
      await query(`
        UPDATE push_notification_tokens 
        SET is_active = false 
        WHERE device_token = $1
      `, [deviceToken]);

      logger.info(`Push token deactivated: ${deviceToken.substr(0, 20)}...`);

    } catch (error) {
      logger.error('Error deactivating push token:', error);
    }
  }

  // Get notification history for user
  async getUserNotifications(userId, options = {}) {
    try {
      const { limit = 50, offset = 0, unreadOnly = false } = options;

      let query_text = `
        SELECT n.*, a.name as achievement_name, ls.name as league_name
        FROM notifications n
        LEFT JOIN achievements a ON n.achievement_id = a.id
        LEFT JOIN league_systems ls ON n.league_system_id = ls.id
        WHERE n.user_id = $1
      `;
      
      let params = [userId];

      if (unreadOnly) {
        query_text += ' AND n.is_read = false';
      }

      query_text += ' ORDER BY n.created_at DESC LIMIT $2 OFFSET $3';
      params.push(limit, offset);

      const result = await query(query_text, params);
      return result.rows;

    } catch (error) {
      logger.error('Error getting user notifications:', error);
      throw error;
    }
  }

  // Mark notification as read
  async markNotificationAsRead(notificationId, userId) {
    try {
      const result = await query(`
        UPDATE notifications 
        SET is_read = true, read_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND user_id = $2
        RETURNING id
      `, [notificationId, userId]);

      return result.rows.length > 0;

    } catch (error) {
      logger.error('Error marking notification as read:', error);
      throw error;
    }
  }

  // Mark all notifications as read for user
  async markAllNotificationsAsRead(userId) {
    try {
      const result = await query(`
        UPDATE notifications 
        SET is_read = true, read_at = CURRENT_TIMESTAMP
        WHERE user_id = $1 AND is_read = false
      `, [userId]);

      return result.rowCount;

    } catch (error) {
      logger.error('Error marking all notifications as read:', error);
      throw error;
    }
  }

  // Update user notification preferences
  async updateNotificationPreferences(userId, preferences) {
    try {
      const fields = [];
      const values = [userId];
      let paramIndex = 2;

      Object.keys(preferences).forEach(key => {
        if (preferences[key] !== undefined) {
          fields.push(`${key} = $${paramIndex}`);
          values.push(preferences[key]);
          paramIndex++;
        }
      });

      if (fields.length === 0) {
        return false;
      }

      await query(`
        UPDATE notification_preferences 
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $1
      `, values);

      logger.info(`Notification preferences updated for user ${userId}`);
      return true;

    } catch (error) {
      logger.error('Error updating notification preferences:', error);
      throw error;
    }
  }
}

module.exports = NotificationService;