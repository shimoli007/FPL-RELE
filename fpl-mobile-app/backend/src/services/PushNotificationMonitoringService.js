const prometheus = require('prom-client');
const EventEmitter = require('events');
const logger = require('../utils/logger');

class PushNotificationMonitoringService extends EventEmitter {
  constructor() {
    super();
    
    // Notification tracking storage
    this.notifications = new Map(); // Active notifications
    this.deliveryAttempts = new Map(); // Delivery tracking
    this.deviceTokens = new Map(); // Device token health
    
    // Statistics
    this.stats = {
      sent: 0,
      delivered: 0,
      failed: 0,
      bounced: 0,
      opened: 0,
      clicked: 0
    };
    
    // Initialize metrics
    this.initializeMetrics();
    
    // Start monitoring
    this.startMonitoring();
  }

  initializeMetrics() {
    // Notification delivery metrics
    this.pushNotificationsSent = new prometheus.Counter({
      name: 'push_notifications_sent_total',
      help: 'Total push notifications sent',
      labelNames: ['platform', 'notification_type', 'priority']
    });

    this.pushNotificationsDelivered = new prometheus.Counter({
      name: 'push_notifications_delivered_total',
      help: 'Total push notifications delivered',
      labelNames: ['platform', 'notification_type']
    });

    this.pushNotificationsFailed = new prometheus.Counter({
      name: 'push_notifications_failed_total',
      help: 'Total push notification failures',
      labelNames: ['platform', 'error_type', 'notification_type']
    });

    this.pushNotificationsBounced = new prometheus.Counter({
      name: 'push_notifications_bounced_total',
      help: 'Total bounced push notifications (invalid tokens)',
      labelNames: ['platform', 'bounce_reason']
    });

    // Engagement metrics
    this.pushNotificationsOpened = new prometheus.Counter({
      name: 'push_notifications_opened_total',
      help: 'Total push notifications opened',
      labelNames: ['platform', 'notification_type']
    });

    this.pushNotificationsClicked = new prometheus.Counter({
      name: 'push_notifications_clicked_total',
      help: 'Total push notification clicks',
      labelNames: ['platform', 'notification_type', 'action_type']
    });

    // Timing metrics
    this.pushDeliveryDuration = new prometheus.Histogram({
      name: 'push_notification_delivery_duration_seconds',
      help: 'Push notification delivery duration',
      labelNames: ['platform', 'notification_type'],
      buckets: [0.1, 0.5, 1, 2, 5, 10, 30, 60, 300]
    });

    this.pushProcessingDuration = new prometheus.Histogram({
      name: 'push_notification_processing_duration_seconds',
      help: 'Push notification processing duration',
      labelNames: ['stage', 'platform'],
      buckets: [0.01, 0.1, 0.5, 1, 2, 5, 10]
    });

    // Queue metrics
    this.pushQueueSize = new prometheus.Gauge({
      name: 'push_notification_queue_size',
      help: 'Push notification queue size',
      labelNames: ['priority', 'platform']
    });

    this.pushQueueProcessingRate = new prometheus.Gauge({
      name: 'push_notification_queue_rate_per_second',
      help: 'Push notification queue processing rate',
      labelNames: ['platform']
    });

    // Device token metrics
    this.deviceTokensActive = new prometheus.Gauge({
      name: 'push_device_tokens_active',
      help: 'Number of active device tokens',
      labelNames: ['platform', 'user_type']
    });

    this.deviceTokensInvalid = new prometheus.Counter({
      name: 'push_device_tokens_invalid_total',
      help: 'Total invalid device tokens encountered',
      labelNames: ['platform', 'reason']
    });

    // Performance metrics
    this.pushThroughput = new prometheus.Gauge({
      name: 'push_notification_throughput',
      help: 'Push notification throughput (notifications per second)',
      labelNames: ['platform', 'time_window']
    });

    this.pushSuccessRate = new prometheus.Gauge({
      name: 'push_notification_success_rate',
      help: 'Push notification success rate',
      labelNames: ['platform', 'time_window']
    });

    this.pushEngagementRate = new prometheus.Gauge({
      name: 'push_notification_engagement_rate',
      help: 'Push notification engagement rate (opens/delivered)',
      labelNames: ['platform', 'notification_type', 'time_window']
    });

    // Provider-specific metrics
    this.fcmResponses = new prometheus.Counter({
      name: 'fcm_responses_total',
      help: 'FCM service responses',
      labelNames: ['status_code', 'error_code']
    });

    this.apnsResponses = new prometheus.Counter({
      name: 'apns_responses_total',
      help: 'APNs service responses',
      labelNames: ['status_code', 'reason']
    });

    // Batch processing metrics
    this.pushBatchSize = new prometheus.Histogram({
      name: 'push_notification_batch_size',
      help: 'Push notification batch size',
      labelNames: ['platform'],
      buckets: [1, 10, 50, 100, 500, 1000, 5000]
    });

    this.pushBatchDuration = new prometheus.Histogram({
      name: 'push_notification_batch_duration_seconds',
      help: 'Push notification batch processing duration',
      labelNames: ['platform'],
      buckets: [1, 5, 10, 30, 60, 300, 600]
    });
  }

  startMonitoring() {
    // Update metrics every minute
    setInterval(() => {
      this.updatePerformanceMetrics();
    }, 60000);

    // Calculate success rates every 5 minutes
    setInterval(() => {
      this.calculateSuccessRates();
    }, 300000);

    // Clean up old tracking data every hour
    setInterval(() => {
      this.cleanupOldData();
    }, 3600000);

    // Monitor queue health every 30 seconds
    setInterval(() => {
      this.monitorQueueHealth();
    }, 30000);

    logger.info('Push notification monitoring started');
  }

  // Notification lifecycle tracking
  trackNotificationSent(notificationId, notificationData) {
    const startTime = Date.now();
    
    const notification = {
      id: notificationId,
      platform: notificationData.platform,
      type: notificationData.type,
      priority: notificationData.priority || 'normal',
      userId: notificationData.userId,
      deviceToken: notificationData.deviceToken,
      title: notificationData.title,
      body: notificationData.body,
      payload: notificationData.payload,
      sentAt: startTime,
      deliveredAt: null,
      openedAt: null,
      clickedAt: null,
      failedAt: null,
      bounceReason: null,
      deliveryAttempts: 0,
      status: 'sent',
      metadata: notificationData.metadata || {}
    };

    this.notifications.set(notificationId, notification);
    this.stats.sent++;

    // Update Prometheus metrics
    this.pushNotificationsSent
      .labels(notification.platform, notification.type, notification.priority)
      .inc();

    logger.info('Push notification sent', {
      notificationId,
      platform: notification.platform,
      type: notification.type,
      userId: notification.userId,
      priority: notification.priority
    });

    this.emit('notificationSent', notification);
    return notification;
  }

  trackNotificationDelivered(notificationId, deliveryTime = Date.now()) {
    const notification = this.notifications.get(notificationId);
    if (!notification) {
      logger.warn('Tracking delivery for unknown notification:', notificationId);
      return;
    }

    notification.deliveredAt = deliveryTime;
    notification.status = 'delivered';
    this.stats.delivered++;

    // Calculate delivery duration
    const deliveryDuration = (deliveryTime - notification.sentAt) / 1000;

    // Update Prometheus metrics
    this.pushNotificationsDelivered
      .labels(notification.platform, notification.type)
      .inc();

    this.pushDeliveryDuration
      .labels(notification.platform, notification.type)
      .observe(deliveryDuration);

    logger.info('Push notification delivered', {
      notificationId,
      platform: notification.platform,
      type: notification.type,
      deliveryDuration: deliveryDuration
    });

    this.emit('notificationDelivered', notification);
  }

  trackNotificationFailed(notificationId, error, errorType = 'unknown') {
    const notification = this.notifications.get(notificationId);
    if (!notification) {
      logger.warn('Tracking failure for unknown notification:', notificationId);
      return;
    }

    notification.failedAt = Date.now();
    notification.status = 'failed';
    notification.error = error.message || error;
    notification.errorType = errorType;
    this.stats.failed++;

    // Update Prometheus metrics
    this.pushNotificationsFailed
      .labels(notification.platform, errorType, notification.type)
      .inc();

    // Track provider-specific errors
    if (notification.platform === 'android') {
      this.trackFCMError(error);
    } else if (notification.platform === 'ios') {
      this.trackAPNSError(error);
    }

    logger.error('Push notification failed', {
      notificationId,
      platform: notification.platform,
      type: notification.type,
      error: notification.error,
      errorType
    });

    this.emit('notificationFailed', notification);
  }

  trackNotificationBounced(notificationId, bounceReason = 'invalid_token') {
    const notification = this.notifications.get(notificationId);
    if (!notification) {
      logger.warn('Tracking bounce for unknown notification:', notificationId);
      return;
    }

    notification.status = 'bounced';
    notification.bounceReason = bounceReason;
    this.stats.bounced++;

    // Update Prometheus metrics
    this.pushNotificationsBounced
      .labels(notification.platform, bounceReason)
      .inc();

    // Track invalid device token
    this.trackInvalidDeviceToken(notification.deviceToken, notification.platform, bounceReason);

    logger.warn('Push notification bounced', {
      notificationId,
      platform: notification.platform,
      deviceToken: this.obfuscateToken(notification.deviceToken),
      bounceReason
    });

    this.emit('notificationBounced', notification);
  }

  trackNotificationOpened(notificationId, openTime = Date.now()) {
    const notification = this.notifications.get(notificationId);
    if (!notification) {
      // This might be from a previous session, log but don't error
      logger.debug('Tracking open for unknown notification:', notificationId);
      return;
    }

    notification.openedAt = openTime;
    this.stats.opened++;

    // Update Prometheus metrics
    this.pushNotificationsOpened
      .labels(notification.platform, notification.type)
      .inc();

    logger.info('Push notification opened', {
      notificationId,
      platform: notification.platform,
      type: notification.type,
      userId: notification.userId,
      timeToOpen: notification.deliveredAt ? (openTime - notification.deliveredAt) / 1000 : null
    });

    this.emit('notificationOpened', notification);
  }

  trackNotificationClicked(notificationId, actionType = 'default', clickTime = Date.now()) {
    const notification = this.notifications.get(notificationId);
    if (!notification) {
      logger.debug('Tracking click for unknown notification:', notificationId);
      return;
    }

    notification.clickedAt = clickTime;
    notification.actionType = actionType;
    this.stats.clicked++;

    // Update Prometheus metrics
    this.pushNotificationsClicked
      .labels(notification.platform, notification.type, actionType)
      .inc();

    logger.info('Push notification clicked', {
      notificationId,
      platform: notification.platform,
      type: notification.type,
      actionType,
      userId: notification.userId
    });

    this.emit('notificationClicked', notification);
  }

  // Processing stage tracking
  trackProcessingStage(stage, platform, duration) {
    this.pushProcessingDuration
      .labels(stage, platform)
      .observe(duration / 1000);

    logger.debug('Push notification processing stage', {
      stage,
      platform,
      duration
    });
  }

  // Queue monitoring
  updateQueueMetrics(queueStats) {
    Object.entries(queueStats).forEach(([platform, stats]) => {
      if (stats.byPriority) {
        Object.entries(stats.byPriority).forEach(([priority, count]) => {
          this.pushQueueSize
            .labels(priority, platform)
            .set(count);
        });
      }

      if (stats.processingRate) {
        this.pushQueueProcessingRate
          .labels(platform)
          .set(stats.processingRate);
      }
    });
  }

  // Batch processing tracking
  trackBatchProcessing(platform, batchSize, processingDuration) {
    this.pushBatchSize
      .labels(platform)
      .observe(batchSize);

    this.pushBatchDuration
      .labels(platform)
      .observe(processingDuration / 1000);

    logger.debug('Push notification batch processed', {
      platform,
      batchSize,
      processingDuration
    });
  }

  // Device token management
  trackDeviceToken(deviceToken, platform, userType = 'free', isValid = true) {
    const tokenInfo = {
      token: deviceToken,
      platform,
      userType,
      isValid,
      lastSeen: Date.now(),
      invalidatedAt: isValid ? null : Date.now(),
      notificationsSent: 0,
      notificationsDelivered: 0,
      notificationsFailed: 0
    };

    this.deviceTokens.set(deviceToken, tokenInfo);

    if (isValid) {
      this.deviceTokensActive
        .labels(platform, userType)
        .inc();
    } else {
      this.deviceTokensInvalid
        .labels(platform, 'registration_failed')
        .inc();
    }
  }

  trackInvalidDeviceToken(deviceToken, platform, reason) {
    const tokenInfo = this.deviceTokens.get(deviceToken);
    
    if (tokenInfo) {
      tokenInfo.isValid = false;
      tokenInfo.invalidatedAt = Date.now();
      tokenInfo.invalidationReason = reason;
    }

    this.deviceTokensInvalid
      .labels(platform, reason)
      .inc();

    logger.warn('Device token invalidated', {
      token: this.obfuscateToken(deviceToken),
      platform,
      reason
    });
  }

  // Provider-specific error tracking
  trackFCMError(error) {
    const statusCode = error.statusCode || error.code || 'unknown';
    const errorCode = error.errorCode || error.message || 'unknown';

    this.fcmResponses
      .labels(statusCode, errorCode)
      .inc();
  }

  trackAPNSError(error) {
    const statusCode = error.statusCode || error.status || 'unknown';
    const reason = error.reason || error.message || 'unknown';

    this.apnsResponses
      .labels(statusCode, reason)
      .inc();
  }

  // Performance metrics calculation
  updatePerformanceMetrics() {
    const timeWindows = ['1m', '5m', '1h'];
    const now = Date.now();

    timeWindows.forEach(window => {
      const windowMs = this.parseTimeWindow(window);
      const cutoff = now - windowMs;

      // Get notifications from this time window
      const windowNotifications = Array.from(this.notifications.values())
        .filter(n => n.sentAt >= cutoff);

      // Group by platform
      const platformStats = {};
      windowNotifications.forEach(notification => {
        const platform = notification.platform;
        if (!platformStats[platform]) {
          platformStats[platform] = {
            sent: 0,
            delivered: 0,
            failed: 0,
            bounced: 0,
            opened: 0
          };
        }
        
        platformStats[platform].sent++;
        if (notification.status === 'delivered') platformStats[platform].delivered++;
        if (notification.status === 'failed') platformStats[platform].failed++;
        if (notification.status === 'bounced') platformStats[platform].bounced++;
        if (notification.openedAt) platformStats[platform].opened++;
      });

      // Update throughput metrics
      Object.entries(platformStats).forEach(([platform, stats]) => {
        const throughput = stats.sent / (windowMs / 1000);
        this.pushThroughput
          .labels(platform, window)
          .set(throughput);

        // Success rate (delivered / (sent - bounced))
        const deliverable = stats.sent - stats.bounced;
        const successRate = deliverable > 0 ? stats.delivered / deliverable : 0;
        this.pushSuccessRate
          .labels(platform, window)
          .set(successRate);

        // Engagement rate (opened / delivered)
        const engagementRate = stats.delivered > 0 ? stats.opened / stats.delivered : 0;
        this.pushEngagementRate
          .labels(platform, 'all', window)
          .set(engagementRate);
      });
    });
  }

  calculateSuccessRates() {
    const platforms = ['android', 'ios', 'web'];
    const timeWindows = ['1h', '24h', '7d'];

    timeWindows.forEach(window => {
      platforms.forEach(platform => {
        const stats = this.getNotificationStats(platform, window);
        
        if (stats.sent > 0) {
          const successRate = (stats.delivered / stats.sent) * 100;
          logger.info(`Push notification success rate (${platform}, ${window}): ${successRate.toFixed(2)}%`, stats);
        }
      });
    });
  }

  monitorQueueHealth() {
    // This would integrate with your actual queue system
    // For now, emit an event that queue managers can listen to
    this.emit('queueHealthCheck');
  }

  cleanupOldData() {
    const now = Date.now();
    const oldDataCutoff = now - (24 * 60 * 60 * 1000); // 24 hours

    // Clean up old notifications
    const notificationsBefore = this.notifications.size;
    for (const [id, notification] of this.notifications) {
      if (notification.sentAt < oldDataCutoff) {
        this.notifications.delete(id);
      }
    }

    // Clean up old device tokens
    const tokensBefore = this.deviceTokens.size;
    for (const [token, tokenInfo] of this.deviceTokens) {
      if (tokenInfo.lastSeen < oldDataCutoff) {
        this.deviceTokens.delete(token);
      }
    }

    logger.debug('Cleaned up old monitoring data', {
      notificationsRemoved: notificationsBefore - this.notifications.size,
      tokensRemoved: tokensBefore - this.deviceTokens.size
    });
  }

  // Utility methods
  parseTimeWindow(window) {
    const match = window.match(/^(\d+)([smhd])$/);
    if (!match) return 60000; // default 1 minute

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 60000;
    }
  }

  obfuscateToken(token) {
    if (!token || token.length < 10) return 'invalid';
    return token.substr(0, 6) + '...' + token.substr(-4);
  }

  // Public API methods
  getNotificationStats(platform = null, timeWindow = '1h') {
    const windowMs = this.parseTimeWindow(timeWindow);
    const cutoff = Date.now() - windowMs;

    const notifications = Array.from(this.notifications.values())
      .filter(n => n.sentAt >= cutoff)
      .filter(n => !platform || n.platform === platform);

    return {
      sent: notifications.length,
      delivered: notifications.filter(n => n.status === 'delivered').length,
      failed: notifications.filter(n => n.status === 'failed').length,
      bounced: notifications.filter(n => n.status === 'bounced').length,
      opened: notifications.filter(n => n.openedAt).length,
      clicked: notifications.filter(n => n.clickedAt).length
    };
  }

  getEngagementMetrics(platform = null, timeWindow = '1h') {
    const stats = this.getNotificationStats(platform, timeWindow);
    
    return {
      deliveryRate: stats.sent > 0 ? (stats.delivered / stats.sent) * 100 : 0,
      openRate: stats.delivered > 0 ? (stats.opened / stats.delivered) * 100 : 0,
      clickRate: stats.opened > 0 ? (stats.clicked / stats.opened) * 100 : 0,
      bounceRate: stats.sent > 0 ? (stats.bounced / stats.sent) * 100 : 0
    };
  }

  getTopPerformingNotificationTypes(limit = 10, timeWindow = '24h') {
    const windowMs = this.parseTimeWindow(timeWindow);
    const cutoff = Date.now() - windowMs;

    const typeStats = {};
    
    for (const notification of this.notifications.values()) {
      if (notification.sentAt >= cutoff) {
        const type = notification.type;
        if (!typeStats[type]) {
          typeStats[type] = { sent: 0, delivered: 0, opened: 0, clicked: 0 };
        }
        
        typeStats[type].sent++;
        if (notification.status === 'delivered') typeStats[type].delivered++;
        if (notification.openedAt) typeStats[type].opened++;
        if (notification.clickedAt) typeStats[type].clicked++;
      }
    }

    return Object.entries(typeStats)
      .map(([type, stats]) => ({
        type,
        ...stats,
        openRate: stats.delivered > 0 ? (stats.opened / stats.delivered) * 100 : 0
      }))
      .sort((a, b) => b.openRate - a.openRate)
      .slice(0, limit);
  }

  getDeviceTokenHealth() {
    const platforms = {};
    
    for (const tokenInfo of this.deviceTokens.values()) {
      const platform = tokenInfo.platform;
      if (!platforms[platform]) {
        platforms[platform] = { active: 0, invalid: 0, total: 0 };
      }
      
      platforms[platform].total++;
      if (tokenInfo.isValid) {
        platforms[platform].active++;
      } else {
        platforms[platform].invalid++;
      }
    }

    return platforms;
  }

  getRecentFailures(limit = 50) {
    return Array.from(this.notifications.values())
      .filter(n => n.status === 'failed')
      .sort((a, b) => b.failedAt - a.failedAt)
      .slice(0, limit)
      .map(n => ({
        id: n.id,
        platform: n.platform,
        type: n.type,
        error: n.error,
        errorType: n.errorType,
        failedAt: n.failedAt,
        userId: n.userId
      }));
  }

  // Health check
  getHealthStatus() {
    const stats = this.getNotificationStats(null, '5m');
    const recentFailureRate = stats.sent > 0 ? (stats.failed / stats.sent) * 100 : 0;
    
    return {
      status: recentFailureRate > 10 ? 'warning' : 'healthy',
      failureRate: recentFailureRate,
      activeNotifications: this.notifications.size,
      activeDeviceTokens: this.deviceTokens.size,
      totalStats: this.stats,
      timestamp: new Date().toISOString()
    };
  }
}

module.exports = PushNotificationMonitoringService;