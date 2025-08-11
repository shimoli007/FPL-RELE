const logger = require('../utils/logger');
const { trackError } = require('../middleware/performanceMonitoring');

class ErrorTrackingService {
  constructor() {
    this.errorCounts = new Map();
    this.errorPatterns = new Map();
    this.criticalErrors = [];
    this.errorThresholds = {
      warning: 10, // errors per minute
      critical: 50,
      burst: 100 // errors per 10 seconds
    };
    
    // Initialize Sentry if available
    if (process.env.SENTRY_DSN) {
      this.initializeSentry();
    }
    
    // Initialize error aggregation
    this.initializeAggregation();
  }

  initializeSentry() {
    try {
      const Sentry = require('@sentry/node');
      const Tracing = require('@sentry/tracing');
      
      Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment: process.env.NODE_ENV || 'development',
        tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE) || 0.1,
        profilesSampleRate: parseFloat(process.env.SENTRY_PROFILES_SAMPLE_RATE) || 0.1,
        beforeSend: (event, hint) => {
          // Filter out noisy errors
          if (this.shouldFilterError(event, hint)) {
            return null;
          }
          
          // Enhance error context
          return this.enhanceErrorContext(event, hint);
        },
        integrations: [
          new Sentry.Integrations.Http({ tracing: true }),
          new Sentry.Integrations.Express({ app: require('express')() }),
          new Tracing.Integrations.Postgres(),
          new Tracing.Integrations.Redis()
        ]
      });
      
      this.sentry = Sentry;
      logger.info('Sentry error tracking initialized');
    } catch (error) {
      logger.error('Failed to initialize Sentry:', error);
    }
  }

  initializeAggregation() {
    // Reset error counts every minute
    setInterval(() => {
      this.errorCounts.clear();
    }, 60000);

    // Clean up old critical errors (keep last 1000)
    setInterval(() => {
      if (this.criticalErrors.length > 1000) {
        this.criticalErrors = this.criticalErrors.slice(-1000);
      }
    }, 300000); // every 5 minutes
  }

  // Main error tracking method
  trackError(error, context = {}) {
    try {
      const errorInfo = this.analyzeError(error, context);
      
      // Track in Prometheus metrics
      trackError(error, context);
      
      // Log error
      this.logError(errorInfo);
      
      // Track error patterns
      this.trackErrorPattern(errorInfo);
      
      // Send to Sentry if critical
      if (errorInfo.severity === 'critical' && this.sentry) {
        this.sendToSentry(error, context, errorInfo);
      }
      
      // Store critical errors
      if (errorInfo.severity === 'critical') {
        this.storeCriticalError(errorInfo);
      }
      
      // Check for error bursts
      this.checkErrorBurst(errorInfo);
      
      // Notify if threshold exceeded
      this.checkErrorThresholds(errorInfo);
      
      return errorInfo;
    } catch (trackingError) {
      logger.error('Error in error tracking:', trackingError);
    }
  }

  analyzeError(error, context) {
    const errorInfo = {
      id: this.generateErrorId(),
      timestamp: new Date().toISOString(),
      message: error.message || 'Unknown error',
      stack: error.stack,
      name: error.name || 'Error',
      code: error.code,
      statusCode: error.statusCode || error.status,
      severity: this.determineSeverity(error, context),
      category: this.categorizeError(error),
      context: this.sanitizeContext(context),
      fingerprint: this.generateFingerprint(error),
      user: context.user ? {
        id: context.user.id,
        email: context.user.email,
        ip: context.ip
      } : null,
      request: context.req ? {
        method: context.req.method,
        url: context.req.url,
        userAgent: context.req.get('User-Agent'),
        referer: context.req.get('Referer')
      } : null,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        memory: process.memoryUsage(),
        uptime: process.uptime()
      }
    };

    return errorInfo;
  }

  determineSeverity(error, context) {
    // Critical errors
    if (error.name === 'DatabaseConnectionError') return 'critical';
    if (error.statusCode >= 500) return 'critical';
    if (error.message?.includes('ECONNREFUSED')) return 'critical';
    if (error.message?.includes('timeout')) return 'critical';
    
    // High priority errors
    if (error.statusCode >= 400) return 'high';
    if (error.name === 'ValidationError') return 'high';
    if (error.name === 'AuthenticationError') return 'high';
    
    // Medium priority
    if (error.name === 'NotFoundError') return 'medium';
    if (error.statusCode >= 300) return 'medium';
    
    // Low priority
    return 'low';
  }

  categorizeError(error) {
    const message = error.message?.toLowerCase() || '';
    const name = error.name?.toLowerCase() || '';
    
    if (name.includes('database') || message.includes('database')) return 'database';
    if (name.includes('auth') || message.includes('auth')) return 'authentication';
    if (name.includes('validation') || message.includes('validation')) return 'validation';
    if (name.includes('network') || message.includes('network')) return 'network';
    if (name.includes('timeout') || message.includes('timeout')) return 'timeout';
    if (error.statusCode >= 500) return 'server';
    if (error.statusCode >= 400) return 'client';
    
    return 'application';
  }

  generateFingerprint(error) {
    // Create a unique fingerprint for error grouping
    const components = [
      error.name || 'Unknown',
      error.message || 'No message',
      (error.stack || '').split('\n')[0] || 'No stack'
    ];
    
    return this.hash(components.join('|'));
  }

  hash(str) {
    let hash = 0;
    if (str.length === 0) return hash;
    
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return Math.abs(hash).toString(36);
  }

  generateErrorId() {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  sanitizeContext(context) {
    const sanitized = { ...context };
    
    // Remove sensitive data
    delete sanitized.password;
    delete sanitized.token;
    delete sanitized.secret;
    delete sanitized.apiKey;
    
    // Sanitize nested objects
    if (sanitized.body) {
      delete sanitized.body.password;
      delete sanitized.body.confirmPassword;
      delete sanitized.body.currentPassword;
    }
    
    if (sanitized.headers) {
      delete sanitized.headers.authorization;
      delete sanitized.headers.cookie;
    }
    
    return sanitized;
  }

  trackErrorPattern(errorInfo) {
    const key = `${errorInfo.category}_${errorInfo.name}`;
    
    if (!this.errorPatterns.has(key)) {
      this.errorPatterns.set(key, {
        count: 0,
        firstSeen: errorInfo.timestamp,
        lastSeen: errorInfo.timestamp,
        fingerprints: new Set()
      });
    }
    
    const pattern = this.errorPatterns.get(key);
    pattern.count++;
    pattern.lastSeen = errorInfo.timestamp;
    pattern.fingerprints.add(errorInfo.fingerprint);
    
    // Check for error spikes
    if (pattern.count > 100) {
      logger.warn(`Error pattern spike detected: ${key}`, {
        count: pattern.count,
        uniqueFingerprints: pattern.fingerprints.size
      });
    }
  }

  checkErrorBurst(errorInfo) {
    const burstKey = `burst_${errorInfo.fingerprint}`;
    const now = Date.now();
    
    if (!this.errorCounts.has(burstKey)) {
      this.errorCounts.set(burstKey, []);
    }
    
    const timestamps = this.errorCounts.get(burstKey);
    
    // Remove timestamps older than 10 seconds
    const recent = timestamps.filter(t => now - t < 10000);
    recent.push(now);
    
    this.errorCounts.set(burstKey, recent);
    
    if (recent.length >= this.errorThresholds.burst) {
      this.handleErrorBurst(errorInfo, recent.length);
    }
  }

  checkErrorThresholds(errorInfo) {
    const thresholdKey = `threshold_${errorInfo.category}`;
    const now = Date.now();
    
    if (!this.errorCounts.has(thresholdKey)) {
      this.errorCounts.set(thresholdKey, []);
    }
    
    const timestamps = this.errorCounts.get(thresholdKey);
    
    // Remove timestamps older than 1 minute
    const recent = timestamps.filter(t => now - t < 60000);
    recent.push(now);
    
    this.errorCounts.set(thresholdKey, recent);
    
    if (recent.length >= this.errorThresholds.critical) {
      this.handleCriticalThreshold(errorInfo, recent.length);
    } else if (recent.length >= this.errorThresholds.warning) {
      this.handleWarningThreshold(errorInfo, recent.length);
    }
  }

  handleErrorBurst(errorInfo, count) {
    logger.error(`Error burst detected: ${count} errors in 10 seconds`, {
      fingerprint: errorInfo.fingerprint,
      category: errorInfo.category,
      message: errorInfo.message
    });
    
    // Send immediate alert
    this.sendAlert('burst', {
      title: 'Error Burst Detected',
      message: `${count} errors of type "${errorInfo.name}" in 10 seconds`,
      severity: 'critical',
      errorInfo
    });
  }

  handleCriticalThreshold(errorInfo, count) {
    logger.error(`Critical error threshold exceeded: ${count} errors per minute`, {
      category: errorInfo.category,
      threshold: this.errorThresholds.critical
    });
    
    this.sendAlert('critical_threshold', {
      title: 'Critical Error Threshold Exceeded',
      message: `${count} errors in ${errorInfo.category} category per minute`,
      severity: 'critical',
      errorInfo
    });
  }

  handleWarningThreshold(errorInfo, count) {
    logger.warn(`Warning error threshold exceeded: ${count} errors per minute`, {
      category: errorInfo.category,
      threshold: this.errorThresholds.warning
    });
  }

  logError(errorInfo) {
    const logData = {
      errorId: errorInfo.id,
      message: errorInfo.message,
      name: errorInfo.name,
      severity: errorInfo.severity,
      category: errorInfo.category,
      fingerprint: errorInfo.fingerprint,
      context: errorInfo.context
    };
    
    switch (errorInfo.severity) {
      case 'critical':
        logger.error('Critical error tracked', logData);
        break;
      case 'high':
        logger.error('High priority error tracked', logData);
        break;
      case 'medium':
        logger.warn('Medium priority error tracked', logData);
        break;
      default:
        logger.info('Low priority error tracked', logData);
    }
  }

  storeCriticalError(errorInfo) {
    this.criticalErrors.push({
      ...errorInfo,
      stored: new Date().toISOString()
    });
    
    // Limit storage to prevent memory issues
    if (this.criticalErrors.length > 1000) {
      this.criticalErrors = this.criticalErrors.slice(-1000);
    }
  }

  sendToSentry(error, context, errorInfo) {
    if (!this.sentry) return;
    
    this.sentry.withScope((scope) => {
      // Set context
      scope.setTag('severity', errorInfo.severity);
      scope.setTag('category', errorInfo.category);
      scope.setTag('errorId', errorInfo.id);
      scope.setFingerprint([errorInfo.fingerprint]);
      
      // Set user context
      if (errorInfo.user) {
        scope.setUser(errorInfo.user);
      }
      
      // Set request context
      if (errorInfo.request) {
        scope.setContext('request', errorInfo.request);
      }
      
      // Set additional context
      scope.setContext('environment', errorInfo.environment);
      scope.setContext('custom', errorInfo.context);
      
      // Capture exception
      this.sentry.captureException(error);
    });
  }

  sendAlert(type, alertData) {
    // Implementation depends on your alerting system
    // This could send to Slack, PagerDuty, email, etc.
    
    logger.info(`Alert triggered: ${type}`, alertData);
    
    // Example Slack webhook implementation
    if (process.env.SLACK_WEBHOOK_URL) {
      this.sendSlackAlert(alertData);
    }
    
    // Example email implementation
    if (process.env.ALERT_EMAIL) {
      this.sendEmailAlert(alertData);
    }
  }

  async sendSlackAlert(alertData) {
    try {
      const webhook = process.env.SLACK_WEBHOOK_URL;
      if (!webhook) return;
      
      const payload = {
        text: alertData.title,
        attachments: [{
          color: alertData.severity === 'critical' ? 'danger' : 'warning',
          fields: [
            {
              title: 'Message',
              value: alertData.message,
              short: false
            },
            {
              title: 'Environment',
              value: process.env.NODE_ENV,
              short: true
            },
            {
              title: 'Timestamp',
              value: new Date().toISOString(),
              short: true
            }
          ]
        }]
      };
      
      const fetch = require('node-fetch');
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      logger.error('Failed to send Slack alert:', error);
    }
  }

  async sendEmailAlert(alertData) {
    try {
      // Implementation depends on your email service
      // This is a placeholder
      logger.info('Email alert would be sent:', alertData);
    } catch (error) {
      logger.error('Failed to send email alert:', error);
    }
  }

  shouldFilterError(event, hint) {
    const error = hint.originalException || hint.syntheticException;
    
    // Filter out client-side validation errors
    if (error?.statusCode === 400) return true;
    
    // Filter out 404 errors for common bot requests
    if (error?.statusCode === 404 && error?.message?.includes('robots.txt')) return true;
    
    // Filter out rate limit errors (they're tracked separately)
    if (error?.statusCode === 429) return true;
    
    return false;
  }

  enhanceErrorContext(event, hint) {
    // Add additional context to Sentry events
    event.extra = event.extra || {};
    event.extra.timestamp = new Date().toISOString();
    event.extra.nodeVersion = process.version;
    event.extra.memoryUsage = process.memoryUsage();
    
    return event;
  }

  // Public API methods

  getErrorStats(timeframe = '1h') {
    const now = Date.now();
    const timeframeMills = this.parseTimeframe(timeframe);
    const cutoff = now - timeframeMills;
    
    const recentErrors = this.criticalErrors.filter(err => 
      new Date(err.timestamp).getTime() > cutoff
    );
    
    return {
      total: recentErrors.length,
      bySeverity: this.groupBy(recentErrors, 'severity'),
      byCategory: this.groupBy(recentErrors, 'category'),
      topErrors: this.getTopErrors(recentErrors, 10)
    };
  }

  getErrorPatterns() {
    const patterns = Array.from(this.errorPatterns.entries()).map(([key, data]) => ({
      pattern: key,
      count: data.count,
      firstSeen: data.firstSeen,
      lastSeen: data.lastSeen,
      uniqueFingerprints: data.fingerprints.size
    }));
    
    return patterns.sort((a, b) => b.count - a.count);
  }

  parseTimeframe(timeframe) {
    const match = timeframe.match(/^(\d+)([smhd])$/);
    if (!match) return 3600000; // default 1 hour
    
    const value = parseInt(match[1]);
    const unit = match[2];
    
    switch (unit) {
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 3600000;
    }
  }

  groupBy(array, key) {
    return array.reduce((groups, item) => {
      const group = item[key];
      groups[group] = (groups[group] || 0) + 1;
      return groups;
    }, {});
  }

  getTopErrors(errors, limit) {
    const fingerprints = this.groupBy(errors, 'fingerprint');
    return Object.entries(fingerprints)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([fingerprint, count]) => ({ fingerprint, count }));
  }
}

module.exports = new ErrorTrackingService();