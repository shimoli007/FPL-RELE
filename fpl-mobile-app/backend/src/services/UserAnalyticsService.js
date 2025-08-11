const prometheus = require('prom-client');
const { query } = require('../config/database');
const logger = require('../utils/logger');

class UserAnalyticsService {
  constructor() {
    // Prometheus metrics
    this.userEngagementGauge = new prometheus.Gauge({
      name: 'user_engagement_score',
      help: 'User engagement score',
      labelNames: ['user_type', 'time_period']
    });

    this.sessionDuration = new prometheus.Histogram({
      name: 'user_session_duration_seconds',
      help: 'User session duration in seconds',
      labelNames: ['user_type', 'platform'],
      buckets: [60, 300, 600, 1800, 3600, 7200, 14400]
    });

    this.pageViews = new prometheus.Counter({
      name: 'page_views_total',
      help: 'Total page views',
      labelNames: ['page', 'user_type', 'platform']
    });

    this.userActions = new prometheus.Counter({
      name: 'user_actions_total',
      help: 'Total user actions',
      labelNames: ['action', 'feature', 'user_type']
    });

    this.retentionRate = new prometheus.Gauge({
      name: 'user_retention_rate',
      help: 'User retention rate',
      labelNames: ['period', 'cohort']
    });

    this.churnRate = new prometheus.Gauge({
      name: 'user_churn_rate',
      help: 'User churn rate',
      labelNames: ['period']
    });

    this.featureUsage = new prometheus.Counter({
      name: 'feature_usage_total',
      help: 'Feature usage count',
      labelNames: ['feature', 'user_type']
    });

    // Initialize analytics data collection
    this.initializeAnalytics();
    
    // Set up periodic calculations
    this.setupPeriodicCalculations();
  }

  initializeAnalytics() {
    // Create analytics tables if they don't exist
    this.createAnalyticsTables();
    
    // Start collecting real-time metrics
    this.startRealTimeCollection();
  }

  async createAnalyticsTables() {
    try {
      // User sessions table
      await query(`
        CREATE TABLE IF NOT EXISTS user_sessions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          session_id VARCHAR(255) UNIQUE NOT NULL,
          platform VARCHAR(50) NOT NULL,
          user_agent TEXT,
          ip_address INET,
          country VARCHAR(100),
          city VARCHAR(100),
          started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          ended_at TIMESTAMP,
          duration_seconds INTEGER,
          page_views INTEGER DEFAULT 0,
          actions_count INTEGER DEFAULT 0,
          is_active BOOLEAN DEFAULT true,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        
        CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_user_sessions_started_at ON user_sessions(started_at);
        CREATE INDEX IF NOT EXISTS idx_user_sessions_platform ON user_sessions(platform);
      `);

      // User events table
      await query(`
        CREATE TABLE IF NOT EXISTS user_events (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          session_id VARCHAR(255) REFERENCES user_sessions(session_id) ON DELETE CASCADE,
          event_type VARCHAR(100) NOT NULL,
          event_category VARCHAR(100) NOT NULL,
          event_action VARCHAR(100) NOT NULL,
          event_label VARCHAR(255),
          event_value INTEGER,
          page_path VARCHAR(500),
          referrer VARCHAR(500),
          properties JSONB,
          timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        
        CREATE INDEX IF NOT EXISTS idx_user_events_user_id ON user_events(user_id);
        CREATE INDEX IF NOT EXISTS idx_user_events_timestamp ON user_events(timestamp);
        CREATE INDEX IF NOT EXISTS idx_user_events_type ON user_events(event_type);
        CREATE INDEX IF NOT EXISTS idx_user_events_category ON user_events(event_category);
      `);

      // User engagement scores table
      await query(`
        CREATE TABLE IF NOT EXISTS user_engagement_scores (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          date DATE NOT NULL,
          engagement_score DECIMAL(5,2) NOT NULL,
          session_count INTEGER DEFAULT 0,
          total_duration_minutes INTEGER DEFAULT 0,
          page_views INTEGER DEFAULT 0,
          actions_count INTEGER DEFAULT 0,
          features_used INTEGER DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id, date)
        );
        
        CREATE INDEX IF NOT EXISTS idx_engagement_scores_user_id ON user_engagement_scores(user_id);
        CREATE INDEX IF NOT EXISTS idx_engagement_scores_date ON user_engagement_scores(date);
        CREATE INDEX IF NOT EXISTS idx_engagement_scores_score ON user_engagement_scores(engagement_score);
      `);

      // User cohorts table
      await query(`
        CREATE TABLE IF NOT EXISTS user_cohorts (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID REFERENCES users(id) ON DELETE CASCADE,
          cohort_month DATE NOT NULL,
          registration_date DATE NOT NULL,
          first_session_date DATE,
          last_active_date DATE,
          total_sessions INTEGER DEFAULT 0,
          total_duration_hours DECIMAL(10,2) DEFAULT 0,
          is_retained BOOLEAN DEFAULT true,
          churn_date DATE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id)
        );
        
        CREATE INDEX IF NOT EXISTS idx_cohorts_cohort_month ON user_cohorts(cohort_month);
        CREATE INDEX IF NOT EXISTS idx_cohorts_registration ON user_cohorts(registration_date);
        CREATE INDEX IF NOT EXISTS idx_cohorts_retained ON user_cohorts(is_retained);
      `);

      // Feature usage stats table
      await query(`
        CREATE TABLE IF NOT EXISTS feature_usage_stats (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          feature_name VARCHAR(100) NOT NULL,
          date DATE NOT NULL,
          unique_users INTEGER DEFAULT 0,
          total_usage_count INTEGER DEFAULT 0,
          avg_usage_per_user DECIMAL(8,2) DEFAULT 0,
          user_type VARCHAR(50) DEFAULT 'all',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(feature_name, date, user_type)
        );
        
        CREATE INDEX IF NOT EXISTS idx_feature_stats_feature ON feature_usage_stats(feature_name);
        CREATE INDEX IF NOT EXISTS idx_feature_stats_date ON feature_usage_stats(date);
      `);

      logger.info('Analytics tables created successfully');
    } catch (error) {
      logger.error('Error creating analytics tables:', error);
    }
  }

  startRealTimeCollection() {
    // Update active user metrics every 5 minutes
    setInterval(() => {
      this.updateActiveUserMetrics();
    }, 300000);

    // Calculate engagement scores every hour
    setInterval(() => {
      this.calculateEngagementScores();
    }, 3600000);
  }

  setupPeriodicCalculations() {
    // Calculate retention and churn daily at 2 AM
    const dailyCalculation = () => {
      const now = new Date();
      if (now.getHours() === 2 && now.getMinutes() === 0) {
        this.calculateRetentionMetrics();
        this.calculateChurnMetrics();
        this.updateCohortData();
      }
    };

    setInterval(dailyCalculation, 60000); // Check every minute
  }

  // Track user session start
  async startSession(userId, sessionId, platform, metadata = {}) {
    try {
      const sessionData = {
        user_id: userId,
        session_id: sessionId,
        platform,
        user_agent: metadata.userAgent,
        ip_address: metadata.ipAddress,
        country: metadata.country,
        city: metadata.city
      };

      await query(`
        INSERT INTO user_sessions (user_id, session_id, platform, user_agent, ip_address, country, city)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (session_id) DO UPDATE SET
          started_at = CURRENT_TIMESTAMP,
          is_active = true
      `, [
        sessionData.user_id,
        sessionData.session_id,
        sessionData.platform,
        sessionData.user_agent,
        sessionData.ip_address,
        sessionData.country,
        sessionData.city
      ]);

      logger.debug('Session started:', { userId, sessionId, platform });
    } catch (error) {
      logger.error('Error starting session:', error);
    }
  }

  // Track user session end
  async endSession(sessionId) {
    try {
      const result = await query(`
        UPDATE user_sessions 
        SET ended_at = CURRENT_TIMESTAMP,
            duration_seconds = EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - started_at)),
            is_active = false
        WHERE session_id = $1 AND is_active = true
        RETURNING user_id, platform, duration_seconds
      `, [sessionId]);

      if (result.rows.length > 0) {
        const { user_id, platform, duration_seconds } = result.rows[0];
        
        // Update Prometheus metrics
        const userType = await this.getUserType(user_id);
        this.sessionDuration.labels(userType, platform).observe(duration_seconds);
        
        logger.debug('Session ended:', { sessionId, duration: duration_seconds });
      }
    } catch (error) {
      logger.error('Error ending session:', error);
    }
  }

  // Track user events
  async trackEvent(userId, sessionId, eventData) {
    try {
      const {
        type,
        category,
        action,
        label,
        value,
        page,
        referrer,
        properties
      } = eventData;

      await query(`
        INSERT INTO user_events (
          user_id, session_id, event_type, event_category, event_action,
          event_label, event_value, page_path, referrer, properties
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [
        userId, sessionId, type, category, action,
        label, value, page, referrer, properties ? JSON.stringify(properties) : null
      ]);

      // Update session action count
      await query(`
        UPDATE user_sessions 
        SET actions_count = actions_count + 1
        WHERE session_id = $1
      `, [sessionId]);

      // Update Prometheus metrics
      const userType = await this.getUserType(userId);
      this.userActions.labels(action, category, userType).inc();

      if (type === 'page_view') {
        const platform = await this.getSessionPlatform(sessionId);
        this.pageViews.labels(page, userType, platform).inc();
        
        // Update session page views
        await query(`
          UPDATE user_sessions 
          SET page_views = page_views + 1
          WHERE session_id = $1
        `, [sessionId]);
      }

      if (type === 'feature_usage') {
        this.featureUsage.labels(action, userType).inc();
      }

      logger.debug('Event tracked:', { userId, type, category, action });
    } catch (error) {
      logger.error('Error tracking event:', error);
    }
  }

  // Calculate engagement scores
  async calculateEngagementScores(date = null) {
    try {
      const targetDate = date || new Date().toISOString().split('T')[0];
      
      const result = await query(`
        WITH daily_activity AS (
          SELECT 
            s.user_id,
            COUNT(DISTINCT s.id) as session_count,
            COALESCE(SUM(s.duration_seconds), 0) / 60 as total_duration_minutes,
            COALESCE(SUM(s.page_views), 0) as page_views,
            COALESCE(SUM(s.actions_count), 0) as actions_count,
            COUNT(DISTINCT e.event_category) as features_used
          FROM user_sessions s
          LEFT JOIN user_events e ON s.session_id = e.session_id
          WHERE DATE(s.started_at) = $1
          GROUP BY s.user_id
        ),
        engagement_calculation AS (
          SELECT 
            user_id,
            session_count,
            total_duration_minutes,
            page_views,
            actions_count,
            features_used,
            -- Engagement score calculation (0-100)
            LEAST(100, (
              (session_count * 10) +
              (LEAST(total_duration_minutes / 10, 30)) +
              (LEAST(page_views / 5, 20)) +
              (LEAST(actions_count / 10, 25)) +
              (features_used * 5)
            )) as engagement_score
          FROM daily_activity
        )
        INSERT INTO user_engagement_scores (
          user_id, date, engagement_score, session_count, 
          total_duration_minutes, page_views, actions_count, features_used
        )
        SELECT 
          user_id, $1::date, engagement_score, session_count,
          total_duration_minutes, page_views, actions_count, features_used
        FROM engagement_calculation
        ON CONFLICT (user_id, date) DO UPDATE SET
          engagement_score = EXCLUDED.engagement_score,
          session_count = EXCLUDED.session_count,
          total_duration_minutes = EXCLUDED.total_duration_minutes,
          page_views = EXCLUDED.page_views,
          actions_count = EXCLUDED.actions_count,
          features_used = EXCLUDED.features_used
      `, [targetDate]);

      // Update Prometheus metrics
      await this.updateEngagementMetrics();

      logger.info(`Engagement scores calculated for ${targetDate}`);
    } catch (error) {
      logger.error('Error calculating engagement scores:', error);
    }
  }

  async updateEngagementMetrics() {
    try {
      // Get average engagement by user type
      const result = await query(`
        SELECT 
          CASE WHEN u.is_premium THEN 'premium' ELSE 'free' END as user_type,
          AVG(es.engagement_score) as avg_engagement
        FROM user_engagement_scores es
        JOIN users u ON es.user_id = u.id
        WHERE es.date >= CURRENT_DATE - INTERVAL '7 days'
        GROUP BY u.is_premium
      `);

      result.rows.forEach(row => {
        this.userEngagementGauge
          .labels(row.user_type, '7d')
          .set(parseFloat(row.avg_engagement));
      });
    } catch (error) {
      logger.error('Error updating engagement metrics:', error);
    }
  }

  // Calculate retention metrics
  async calculateRetentionMetrics() {
    try {
      // Daily retention
      await this.calculateDailyRetention();
      
      // Weekly retention
      await this.calculateWeeklyRetention();
      
      // Monthly retention
      await this.calculateMonthlyRetention();

      logger.info('Retention metrics calculated');
    } catch (error) {
      logger.error('Error calculating retention metrics:', error);
    }
  }

  async calculateDailyRetention() {
    const result = await query(`
      WITH cohorts AS (
        SELECT 
          DATE(created_at) as cohort_date,
          user_id
        FROM users
        WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
      ),
      retention AS (
        SELECT 
          c.cohort_date,
          COUNT(DISTINCT c.user_id) as cohort_size,
          COUNT(DISTINCT CASE 
            WHEN s.started_at >= c.cohort_date + INTERVAL '1 day' 
            AND s.started_at < c.cohort_date + INTERVAL '2 days'
            THEN c.user_id 
          END) as retained_day_1,
          COUNT(DISTINCT CASE 
            WHEN s.started_at >= c.cohort_date + INTERVAL '7 days' 
            AND s.started_at < c.cohort_date + INTERVAL '8 days'
            THEN c.user_id 
          END) as retained_day_7,
          COUNT(DISTINCT CASE 
            WHEN s.started_at >= c.cohort_date + INTERVAL '30 days' 
            AND s.started_at < c.cohort_date + INTERVAL '31 days'
            THEN c.user_id 
          END) as retained_day_30
        FROM cohorts c
        LEFT JOIN user_sessions s ON c.user_id = s.user_id
        GROUP BY c.cohort_date
        HAVING COUNT(DISTINCT c.user_id) > 0
      )
      SELECT 
        cohort_date,
        cohort_size,
        ROUND((retained_day_1::decimal / cohort_size) * 100, 2) as day_1_retention,
        ROUND((retained_day_7::decimal / cohort_size) * 100, 2) as day_7_retention,
        ROUND((retained_day_30::decimal / cohort_size) * 100, 2) as day_30_retention
      FROM retention
      ORDER BY cohort_date DESC
    `);

    // Update Prometheus metrics
    result.rows.forEach(row => {
      if (row.day_1_retention !== null) {
        this.retentionRate.labels('1d', row.cohort_date).set(row.day_1_retention);
      }
      if (row.day_7_retention !== null) {
        this.retentionRate.labels('7d', row.cohort_date).set(row.day_7_retention);
      }
      if (row.day_30_retention !== null) {
        this.retentionRate.labels('30d', row.cohort_date).set(row.day_30_retention);
      }
    });
  }

  async calculateWeeklyRetention() {
    // Similar implementation for weekly cohorts
    // ... (implementation details)
  }

  async calculateMonthlyRetention() {
    // Similar implementation for monthly cohorts  
    // ... (implementation details)
  }

  // Calculate churn metrics
  async calculateChurnMetrics() {
    try {
      const result = await query(`
        WITH user_activity AS (
          SELECT 
            user_id,
            MAX(started_at) as last_activity
          FROM user_sessions
          GROUP BY user_id
        ),
        churn_analysis AS (
          SELECT 
            CASE 
              WHEN last_activity < CURRENT_DATE - INTERVAL '30 days' THEN 'churned_30d'
              WHEN last_activity < CURRENT_DATE - INTERVAL '14 days' THEN 'at_risk_14d'
              WHEN last_activity < CURRENT_DATE - INTERVAL '7 days' THEN 'at_risk_7d'
              ELSE 'active'
            END as status,
            COUNT(*) as user_count
          FROM user_activity ua
          JOIN users u ON ua.user_id = u.id
          WHERE u.is_active = true
          GROUP BY 1
        )
        SELECT 
          status,
          user_count,
          ROUND((user_count::decimal / SUM(user_count) OVER()) * 100, 2) as percentage
        FROM churn_analysis
      `);

      result.rows.forEach(row => {
        if (row.status === 'churned_30d') {
          this.churnRate.labels('30d').set(row.percentage);
        }
      });

      logger.info('Churn metrics calculated');
    } catch (error) {
      logger.error('Error calculating churn metrics:', error);
    }
  }

  // Update cohort data
  async updateCohortData() {
    try {
      await query(`
        INSERT INTO user_cohorts (
          user_id, cohort_month, registration_date, first_session_date, 
          last_active_date, total_sessions, total_duration_hours, is_retained
        )
        SELECT 
          u.id,
          DATE_TRUNC('month', u.created_at) as cohort_month,
          DATE(u.created_at) as registration_date,
          MIN(DATE(s.started_at)) as first_session_date,
          MAX(DATE(s.started_at)) as last_active_date,
          COUNT(s.id) as total_sessions,
          COALESCE(SUM(s.duration_seconds), 0) / 3600.0 as total_duration_hours,
          MAX(s.started_at) > CURRENT_DATE - INTERVAL '30 days' as is_retained
        FROM users u
        LEFT JOIN user_sessions s ON u.id = s.user_id
        WHERE u.created_at >= DATE_TRUNC('month', CURRENT_DATE - INTERVAL '12 months')
        GROUP BY u.id, cohort_month, registration_date
        ON CONFLICT (user_id) DO UPDATE SET
          last_active_date = EXCLUDED.last_active_date,
          total_sessions = EXCLUDED.total_sessions,
          total_duration_hours = EXCLUDED.total_duration_hours,
          is_retained = EXCLUDED.is_retained,
          churn_date = CASE 
            WHEN EXCLUDED.is_retained = false AND user_cohorts.is_retained = true 
            THEN CURRENT_DATE 
            ELSE user_cohorts.churn_date 
          END
      `);

      logger.info('Cohort data updated');
    } catch (error) {
      logger.error('Error updating cohort data:', error);
    }
  }

  async updateActiveUserMetrics() {
    try {
      const periods = [
        { label: '5m', interval: '5 minutes' },
        { label: '1h', interval: '1 hour' },
        { label: '24h', interval: '24 hours' },
        { label: '7d', interval: '7 days' },
        { label: '30d', interval: '30 days' }
      ];

      for (const period of periods) {
        const result = await query(`
          SELECT COUNT(DISTINCT user_id) as active_users
          FROM user_sessions
          WHERE started_at >= CURRENT_TIMESTAMP - INTERVAL '${period.interval}'
        `);

        const { trackActiveUsers } = require('../middleware/performanceMonitoring');
        trackActiveUsers(result.rows[0].active_users, period.label);
      }
    } catch (error) {
      logger.error('Error updating active user metrics:', error);
    }
  }

  // Utility methods
  async getUserType(userId) {
    try {
      const result = await query(`
        SELECT is_premium FROM users WHERE id = $1
      `, [userId]);

      return result.rows[0]?.is_premium ? 'premium' : 'free';
    } catch (error) {
      return 'unknown';
    }
  }

  async getSessionPlatform(sessionId) {
    try {
      const result = await query(`
        SELECT platform FROM user_sessions WHERE session_id = $1
      `, [sessionId]);

      return result.rows[0]?.platform || 'unknown';
    } catch (error) {
      return 'unknown';
    }
  }

  // Public API methods
  async getAnalyticsDashboard(timeframe = '7d') {
    try {
      const endDate = new Date();
      const startDate = new Date();
      
      switch (timeframe) {
        case '1d':
          startDate.setDate(startDate.getDate() - 1);
          break;
        case '7d':
          startDate.setDate(startDate.getDate() - 7);
          break;
        case '30d':
          startDate.setDate(startDate.getDate() - 30);
          break;
        case '90d':
          startDate.setDate(startDate.getDate() - 90);
          break;
        default:
          startDate.setDate(startDate.getDate() - 7);
      }

      const [
        overviewStats,
        engagementStats,
        retentionStats,
        topFeatures,
        churnAnalysis
      ] = await Promise.all([
        this.getOverviewStats(startDate, endDate),
        this.getEngagementStats(startDate, endDate),
        this.getRetentionStats(startDate, endDate),
        this.getTopFeatures(startDate, endDate),
        this.getChurnAnalysis(startDate, endDate)
      ]);

      return {
        timeframe,
        period: {
          start: startDate.toISOString(),
          end: endDate.toISOString()
        },
        overview: overviewStats,
        engagement: engagementStats,
        retention: retentionStats,
        features: topFeatures,
        churn: churnAnalysis,
        generatedAt: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Error getting analytics dashboard:', error);
      throw error;
    }
  }

  async getOverviewStats(startDate, endDate) {
    const result = await query(`
      SELECT 
        COUNT(DISTINCT s.user_id) as active_users,
        COUNT(s.id) as total_sessions,
        ROUND(AVG(s.duration_seconds) / 60, 2) as avg_session_duration_minutes,
        SUM(s.page_views) as total_page_views,
        SUM(s.actions_count) as total_actions,
        COUNT(DISTINCT DATE(s.started_at)) as active_days
      FROM user_sessions s
      WHERE s.started_at >= $1 AND s.started_at <= $2
    `, [startDate, endDate]);

    return result.rows[0];
  }

  async getEngagementStats(startDate, endDate) {
    const result = await query(`
      SELECT 
        ROUND(AVG(engagement_score), 2) as avg_engagement_score,
        COUNT(CASE WHEN engagement_score >= 80 THEN 1 END) as highly_engaged,
        COUNT(CASE WHEN engagement_score >= 50 AND engagement_score < 80 THEN 1 END) as moderately_engaged,
        COUNT(CASE WHEN engagement_score < 50 THEN 1 END) as low_engaged,
        COUNT(*) as total_users_scored
      FROM user_engagement_scores
      WHERE date >= $1::date AND date <= $2::date
    `, [startDate, endDate]);

    return result.rows[0];
  }

  async getRetentionStats(startDate, endDate) {
    // Implementation for retention stats
    return {
      day1: 0,
      day7: 0,
      day30: 0
    };
  }

  async getTopFeatures(startDate, endDate) {
    const result = await query(`
      SELECT 
        event_category as feature,
        COUNT(*) as usage_count,
        COUNT(DISTINCT user_id) as unique_users
      FROM user_events
      WHERE timestamp >= $1 AND timestamp <= $2
        AND event_type = 'feature_usage'
      GROUP BY event_category
      ORDER BY usage_count DESC
      LIMIT 10
    `, [startDate, endDate]);

    return result.rows;
  }

  async getChurnAnalysis(startDate, endDate) {
    // Implementation for churn analysis
    return {
      churnRate: 0,
      atRiskUsers: 0,
      newUsers: 0
    };
  }
}

module.exports = new UserAnalyticsService();