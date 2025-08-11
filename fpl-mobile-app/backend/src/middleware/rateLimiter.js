const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const redis = require('redis');
const logger = require('../utils/logger');

// Create Redis client for rate limiting
let redisClient;
if (process.env.REDIS_URL) {
  try {
    redisClient = redis.createClient({ url: process.env.REDIS_URL });
    redisClient.connect();
    logger.info('Redis client connected for rate limiting');
  } catch (error) {
    logger.warn('Redis not available, using memory store for rate limiting:', error.message);
  }
}

// Default rate limiter configuration
const defaultConfig = {
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // requests per window
  message: {
    success: false,
    error: 'Too many requests, please try again later.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}, User: ${req.user?.id || 'anonymous'}`);
    res.status(429).json(defaultConfig.message);
  }
};

// Create rate limiter with Redis store if available
const createRateLimiter = (config = {}) => {
  const limiterConfig = { ...defaultConfig, ...config };
  
  if (redisClient) {
    limiterConfig.store = new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
      prefix: 'fpl_rl:'
    });
  }
  
  return rateLimit(limiterConfig);
};

// General API rate limiter
const generalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per 15 minutes
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again later.',
    type: 'rate_limit_exceeded'
  }
});

// Strict rate limiter for sensitive operations
const strictLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10, // 10 requests per 5 minutes
  message: {
    success: false,
    error: 'Too many sensitive operation requests, please try again later.',
    type: 'strict_rate_limit_exceeded'
  }
});

// Authentication rate limiter
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 login attempts per 15 minutes
  skipSuccessfulRequests: true,
  message: {
    success: false,
    error: 'Too many authentication attempts, please try again later.',
    type: 'auth_rate_limit_exceeded'
  }
});

// Password reset rate limiter
const passwordResetLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 password reset requests per hour
  message: {
    success: false,
    error: 'Too many password reset requests, please try again later.',
    type: 'password_reset_rate_limit_exceeded'
  }
});

// FPL API proxy rate limiter
const fplApiLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 20, // 20 requests per minute (to stay within FPL API limits)
  message: {
    success: false,
    error: 'FPL API rate limit exceeded, please try again later.',
    type: 'fpl_api_rate_limit_exceeded'
  }
});

// WebSocket connection rate limiter
const wsConnectionLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10, // 10 connection attempts per 5 minutes
  message: {
    success: false,
    error: 'Too many WebSocket connection attempts, please try again later.',
    type: 'ws_connection_rate_limit_exceeded'
  }
});

// User-specific rate limiter
const createUserRateLimiter = (windowMs = 15 * 60 * 1000, max = 50) => {
  const requests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next(); // Let authentication middleware handle this
    }

    const userId = req.user.id;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Get user's request history
    const userRequests = requests.get(userId) || [];
    
    // Remove old requests outside the window
    const recentRequests = userRequests.filter(timestamp => timestamp > windowStart);
    
    // Check if limit exceeded
    if (recentRequests.length >= max) {
      const oldestRequest = Math.min(...recentRequests);
      const retryAfter = Math.ceil((oldestRequest + windowMs - now) / 1000);
      
      logger.warn(`User rate limit exceeded for user: ${userId}`);
      
      return res.status(429).json({
        success: false,
        error: 'User rate limit exceeded, please try again later.',
        type: 'user_rate_limit_exceeded',
        retryAfter
      });
    }

    // Add current request
    recentRequests.push(now);
    requests.set(userId, recentRequests);

    // Clean up old entries periodically
    if (Math.random() < 0.01) { // 1% chance
      for (const [key, timestamps] of requests.entries()) {
        const validTimestamps = timestamps.filter(ts => ts > windowStart);
        if (validTimestamps.length === 0) {
          requests.delete(key);
        } else {
          requests.set(key, validTimestamps);
        }
      }
    }

    next();
  };
};

// Dynamic rate limiter based on user role/tier
const createDynamicRateLimiter = () => {
  return async (req, res, next) => {
    if (!req.user) {
      return generalLimiter(req, res, next);
    }

    try {
      // Get user's subscription tier or role
      const userId = req.user.id;
      
      // Default limits
      let windowMs = 15 * 60 * 1000; // 15 minutes
      let maxRequests = 100;

      // Check if user has premium features or is admin
      // This would be based on your subscription/role system
      const isPremium = false; // Placeholder
      const isAdmin = req.user.roles?.includes('admin') || false;

      if (isAdmin) {
        maxRequests = 1000; // Higher limit for admins
      } else if (isPremium) {
        maxRequests = 500; // Higher limit for premium users
      }

      // Create dynamic limiter
      const dynamicLimiter = createRateLimiter({
        windowMs,
        max: maxRequests,
        keyGenerator: (req) => `user_${req.user.id}`,
        message: {
          success: false,
          error: `Rate limit exceeded. ${maxRequests} requests per ${windowMs / 60000} minutes allowed for your account type.`,
          type: 'dynamic_rate_limit_exceeded'
        }
      });

      dynamicLimiter(req, res, next);

    } catch (error) {
      logger.error('Error in dynamic rate limiter:', error);
      generalLimiter(req, res, next);
    }
  };
};

// Rate limiter for specific endpoints
const endpointLimiters = {
  // Search endpoints
  search: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 30, // 30 searches per minute
    message: {
      success: false,
      error: 'Search rate limit exceeded, please try again later.',
      type: 'search_rate_limit_exceeded'
    }
  }),

  // File upload endpoints
  upload: createRateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10, // 10 uploads per hour
    message: {
      success: false,
      error: 'Upload rate limit exceeded, please try again later.',
      type: 'upload_rate_limit_exceeded'
    }
  }),

  // Email sending endpoints
  email: createRateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5, // 5 emails per hour
    message: {
      success: false,
      error: 'Email rate limit exceeded, please try again later.',
      type: 'email_rate_limit_exceeded'
    }
  }),

  // League creation
  createLeague: createRateLimiter({
    windowMs: 24 * 60 * 60 * 1000, // 24 hours
    max: 3, // 3 league creations per day
    message: {
      success: false,
      error: 'League creation rate limit exceeded, please try again tomorrow.',
      type: 'league_creation_rate_limit_exceeded'
    }
  }),

  // Notification sending
  notifications: createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 10, // 10 notifications per minute
    message: {
      success: false,
      error: 'Notification rate limit exceeded, please try again later.',
      type: 'notification_rate_limit_exceeded'
    }
  })
};

// IP-based rate limiter with progressive penalties
const createProgressiveRateLimiter = () => {
  const violations = new Map();
  
  return createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: (req) => {
      const ip = req.ip;
      const violationCount = violations.get(ip) || 0;
      
      // Reduce limit based on previous violations
      let baseLimit = 100;
      if (violationCount > 0) {
        baseLimit = Math.max(10, baseLimit - (violationCount * 20));
      }
      
      return baseLimit;
    },
    onLimitReached: (req) => {
      const ip = req.ip;
      const currentViolations = violations.get(ip) || 0;
      violations.set(ip, currentViolations + 1);
      
      // Clean up old violations periodically
      if (Math.random() < 0.01) {
        violations.clear();
      }
      
      logger.warn(`Progressive rate limit violation for IP ${ip}, count: ${currentViolations + 1}`);
    }
  });
};

// Burst protection - allow short bursts but prevent sustained high rates
const createBurstProtectionLimiter = () => {
  return createRateLimiter({
    windowMs: 1 * 60 * 1000, // 1 minute window
    max: 30, // 30 requests per minute
    message: {
      success: false,
      error: 'Request burst limit exceeded, please slow down.',
      type: 'burst_protection_limit_exceeded'
    }
  });
};

// Combined rate limiter that applies multiple limits
const createCombinedLimiter = (limiters) => {
  return (req, res, next) => {
    let currentIndex = 0;
    
    const runNextLimiter = () => {
      if (currentIndex >= limiters.length) {
        return next();
      }
      
      const limiter = limiters[currentIndex];
      currentIndex++;
      
      limiter(req, res, runNextLimiter);
    };
    
    runNextLimiter();
  };
};

// Rate limiter bypass for trusted IPs
const createTrustedIPLimiter = (trustedIPs = []) => {
  return (req, res, next) => {
    if (trustedIPs.includes(req.ip)) {
      return next();
    }
    
    generalLimiter(req, res, next);
  };
};

// Export all rate limiters
module.exports = {
  // Basic limiters
  generalLimiter,
  strictLimiter,
  authLimiter,
  passwordResetLimiter,
  fplApiLimiter,
  wsConnectionLimiter,
  
  // Dynamic limiters
  createUserRateLimiter,
  createDynamicRateLimiter,
  createProgressiveRateLimiter,
  createBurstProtectionLimiter,
  createCombinedLimiter,
  createTrustedIPLimiter,
  
  // Endpoint-specific limiters
  endpointLimiters,
  
  // Utilities
  createRateLimiter
};