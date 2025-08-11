const prometheus = require('prom-client');
const onFinished = require('on-finished');
const logger = require('../utils/logger');

// Initialize Prometheus metrics
const register = new prometheus.Registry();
prometheus.collectDefaultMetrics({ register });

// HTTP Request Duration Histogram
const httpRequestDuration = new prometheus.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code', 'user_type'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
  registers: [register]
});

// HTTP Request Total Counter
const httpRequestsTotal = new prometheus.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code', 'user_type'],
  registers: [register]
});

// Active HTTP Connections Gauge
const httpActiveConnections = new prometheus.Gauge({
  name: 'http_active_connections',
  help: 'Number of active HTTP connections',
  registers: [register]
});

// Database Query Duration Histogram
const dbQueryDuration = new prometheus.Histogram({
  name: 'db_query_duration_seconds',
  help: 'Duration of database queries in seconds',
  labelNames: ['query_type', 'table', 'status'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [register]
});

// Database Connection Pool Gauge
const dbConnectionPoolActive = new prometheus.Gauge({
  name: 'db_connection_pool_active',
  help: 'Number of active database connections',
  registers: [register]
});

const dbConnectionPoolIdle = new prometheus.Gauge({
  name: 'db_connection_pool_idle',
  help: 'Number of idle database connections',
  registers: [register]
});

// Cache Hit Rate Gauge
const cacheHitRate = new prometheus.Gauge({
  name: 'cache_hit_rate',
  help: 'Cache hit rate as a percentage',
  labelNames: ['cache_type'],
  registers: [register]
});

// Cache Operations Counter
const cacheOperations = new prometheus.Counter({
  name: 'cache_operations_total',
  help: 'Total cache operations',
  labelNames: ['operation', 'cache_type', 'status'],
  registers: [register]
});

// Business Metrics
const userRegistrations = new prometheus.Counter({
  name: 'user_registrations_total',
  help: 'Total user registrations',
  labelNames: ['registration_method'],
  registers: [register]
});

const userLogins = new prometheus.Counter({
  name: 'user_logins_total',
  help: 'Total user logins',
  labelNames: ['login_method', 'status'],
  registers: [register]
});

const failedLoginAttempts = new prometheus.Counter({
  name: 'failed_login_attempts_total',
  help: 'Total failed login attempts',
  labelNames: ['reason'],
  registers: [register]
});

const fplDataSyncTimestamp = new prometheus.Gauge({
  name: 'fpl_data_last_sync_timestamp',
  help: 'Timestamp of last successful FPL data sync',
  registers: [register]
});

const activeUsersGauge = new prometheus.Gauge({
  name: 'active_users_count',
  help: 'Number of currently active users',
  labelNames: ['time_period'],
  registers: [register]
});

// Memory and CPU Usage
const processMemoryUsage = new prometheus.Gauge({
  name: 'process_memory_usage_bytes',
  help: 'Process memory usage in bytes',
  labelNames: ['memory_type'],
  registers: [register]
});

const processCpuUsage = new prometheus.Gauge({
  name: 'process_cpu_usage_percent',
  help: 'Process CPU usage percentage',
  registers: [register]
});

// Error Tracking
const applicationErrors = new prometheus.Counter({
  name: 'application_errors_total',
  help: 'Total application errors',
  labelNames: ['error_type', 'endpoint', 'severity'],
  registers: [register]
});

// Rate Limiting
const rateLimitHits = new prometheus.Counter({
  name: 'rate_limit_hits_total',
  help: 'Total rate limit hits',
  labelNames: ['endpoint', 'user_type'],
  registers: [register]
});

// Job Queue Metrics
const jobQueueSize = new prometheus.Gauge({
  name: 'job_queue_size',
  help: 'Current job queue size',
  labelNames: ['queue_name'],
  registers: [register]
});

const jobProcessingDuration = new prometheus.Histogram({
  name: 'job_processing_duration_seconds',
  help: 'Job processing duration in seconds',
  labelNames: ['job_type', 'status'],
  buckets: [0.1, 0.5, 1, 5, 10, 30, 60, 300],
  registers: [register]
});

const jobProcessingErrors = new prometheus.Counter({
  name: 'job_processing_errors_total',
  help: 'Total job processing errors',
  labelNames: ['job_type', 'error_type'],
  registers: [register]
});

// Performance Monitoring Middleware
const performanceMonitoring = (req, res, next) => {
  const startTime = Date.now();
  const startCpuUsage = process.cpuUsage();
  
  // Track active connections
  httpActiveConnections.inc();
  
  // Get user type for labeling
  const userType = req.user ? (req.user.isPremium ? 'premium' : 'free') : 'anonymous';
  
  // Clean route for consistent labeling
  const route = getCleanRoute(req.route ? req.route.path : req.url);
  
  onFinished(res, (err, res) => {
    const duration = (Date.now() - startTime) / 1000;
    const cpuUsed = process.cpuUsage(startCpuUsage);
    const cpuPercent = (cpuUsed.user + cpuUsed.system) / 1000000 / duration * 100;
    
    // Record metrics
    httpRequestDuration
      .labels(req.method, route, res.statusCode, userType)
      .observe(duration);
    
    httpRequestsTotal
      .labels(req.method, route, res.statusCode, userType)
      .inc();
    
    httpActiveConnections.dec();
    
    // Log slow requests
    if (duration > 2) {
      logger.warn(`Slow request detected`, {
        method: req.method,
        url: req.url,
        duration,
        statusCode: res.statusCode,
        userAgent: req.get('User-Agent'),
        ip: req.ip,
        userId: req.user?.id
      });
    }
    
    // Update CPU usage
    processCpuUsage.set(cpuPercent);
    
    // Track errors
    if (res.statusCode >= 500) {
      applicationErrors
        .labels('http_error', route, 'error')
        .inc();
    }
  });
  
  next();
};

// Database Query Monitoring
const monitorDbQuery = (queryType, table, promise) => {
  const startTime = Date.now();
  
  return promise
    .then(result => {
      const duration = (Date.now() - startTime) / 1000;
      dbQueryDuration
        .labels(queryType, table, 'success')
        .observe(duration);
      
      // Log slow queries
      if (duration > 1) {
        logger.warn(`Slow database query detected`, {
          queryType,
          table,
          duration
        });
      }
      
      return result;
    })
    .catch(error => {
      const duration = (Date.now() - startTime) / 1000;
      dbQueryDuration
        .labels(queryType, table, 'error')
        .observe(duration);
      
      logger.error(`Database query failed`, {
        queryType,
        table,
        duration,
        error: error.message
      });
      
      throw error;
    });
};

// Cache Monitoring
const monitorCache = (operation, cacheType) => {
  return {
    hit: () => {
      cacheOperations.labels(operation, cacheType, 'hit').inc();
    },
    miss: () => {
      cacheOperations.labels(operation, cacheType, 'miss').inc();
    },
    error: () => {
      cacheOperations.labels(operation, cacheType, 'error').inc();
    }
  };
};

// Business Event Tracking
const trackUserRegistration = (method = 'email') => {
  userRegistrations.labels(method).inc();
};

const trackUserLogin = (method, success) => {
  const status = success ? 'success' : 'failed';
  userLogins.labels(method, status).inc();
  
  if (!success) {
    failedLoginAttempts.labels('invalid_credentials').inc();
  }
};

const trackFplDataSync = () => {
  fplDataSyncTimestamp.set(Date.now() / 1000);
};

const trackActiveUsers = (count, timePeriod = '1h') => {
  activeUsersGauge.labels(timePeriod).set(count);
};

const trackRateLimitHit = (endpoint, userType) => {
  rateLimitHits.labels(endpoint, userType).inc();
};

const trackJobMetrics = (queueName, size) => {
  jobQueueSize.labels(queueName).set(size);
};

const monitorJobProcessing = (jobType) => {
  const startTime = Date.now();
  
  return {
    success: () => {
      const duration = (Date.now() - startTime) / 1000;
      jobProcessingDuration.labels(jobType, 'success').observe(duration);
    },
    error: (errorType) => {
      const duration = (Date.now() - startTime) / 1000;
      jobProcessingDuration.labels(jobType, 'error').observe(duration);
      jobProcessingErrors.labels(jobType, errorType).inc();
    }
  };
};

// Memory Monitoring
const updateMemoryMetrics = () => {
  const memUsage = process.memoryUsage();
  processMemoryUsage.labels('rss').set(memUsage.rss);
  processMemoryUsage.labels('heapTotal').set(memUsage.heapTotal);
  processMemoryUsage.labels('heapUsed').set(memUsage.heapUsed);
  processMemoryUsage.labels('external').set(memUsage.external);
};

// Update memory metrics every 30 seconds
setInterval(updateMemoryMetrics, 30000);

// Database Connection Pool Monitoring
const updateDbPoolMetrics = (pool) => {
  if (pool && pool.totalCount !== undefined) {
    dbConnectionPoolActive.set(pool.totalCount - pool.idleCount);
    dbConnectionPoolIdle.set(pool.idleCount);
  }
};

// Cache Hit Rate Calculation
const updateCacheHitRate = (hits, total, cacheType) => {
  if (total > 0) {
    const hitRate = (hits / total) * 100;
    cacheHitRate.labels(cacheType).set(hitRate);
  }
};

// Utility function to clean route paths
const getCleanRoute = (path) => {
  if (!path) return 'unknown';
  
  // Replace parameters with placeholders
  return path
    .replace(/\/\d+/g, '/:id')
    .replace(/\/[a-f0-9-]{36}/g, '/:uuid')
    .replace(/\/[a-f0-9]{24}/g, '/:objectid')
    .replace(/\?.*$/, '');
};

// Error Tracking Function
const trackError = (error, context = {}) => {
  const errorType = error.name || 'UnknownError';
  const endpoint = context.endpoint || 'unknown';
  const severity = getSeverity(error);
  
  applicationErrors.labels(errorType, endpoint, severity).inc();
  
  logger.error('Application error tracked', {
    error: error.message,
    stack: error.stack,
    context,
    severity,
    timestamp: new Date().toISOString()
  });
};

// Error Severity Classification
const getSeverity = (error) => {
  if (error.statusCode >= 500) return 'critical';
  if (error.statusCode >= 400) return 'warning';
  if (error.name === 'ValidationError') return 'info';
  if (error.name === 'NotFoundError') return 'info';
  return 'error';
};

// Health Check Function
const getHealthMetrics = () => {
  const memUsage = process.memoryUsage();
  const uptime = process.uptime();
  
  return {
    uptime: uptime,
    memory: {
      rss: memUsage.rss,
      heapTotal: memUsage.heapTotal,
      heapUsed: memUsage.heapUsed,
      external: memUsage.external
    },
    cpu: process.cpuUsage(),
    activeConnections: httpActiveConnections.get(),
    timestamp: Date.now()
  };
};

module.exports = {
  performanceMonitoring,
  monitorDbQuery,
  monitorCache,
  trackUserRegistration,
  trackUserLogin,
  trackFplDataSync,
  trackActiveUsers,
  trackRateLimitHit,
  trackJobMetrics,
  monitorJobProcessing,
  updateDbPoolMetrics,
  updateCacheHitRate,
  trackError,
  getHealthMetrics,
  register,
  metrics: {
    httpRequestDuration,
    httpRequestsTotal,
    httpActiveConnections,
    dbQueryDuration,
    dbConnectionPoolActive,
    dbConnectionPoolIdle,
    cacheHitRate,
    cacheOperations,
    userRegistrations,
    userLogins,
    failedLoginAttempts,
    fplDataSyncTimestamp,
    activeUsersGauge,
    processMemoryUsage,
    processCpuUsage,
    applicationErrors,
    rateLimitHits,
    jobQueueSize,
    jobProcessingDuration,
    jobProcessingErrors
  }
};