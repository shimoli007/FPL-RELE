const logger = require('../utils/logger');

// Custom error classes
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details = []) {
    super(message, 400);
    this.details = details;
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401);
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super(message, 403);
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflict with existing resource') {
    super(message, 409);
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Rate limit exceeded', retryAfter = null) {
    super(message, 429);
    this.retryAfter = retryAfter;
  }
}

// Error handler middleware
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error details
  logger.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id,
    timestamp: new Date().toISOString()
  });

  // Handle specific error types
  if (err.name === 'CastError') {
    const message = 'Resource not found';
    error = new NotFoundError(message);
  }

  if (err.code === '23505') { // PostgreSQL unique violation
    const message = 'Duplicate field value entered';
    error = new ConflictError(message);
  }

  if (err.code === '23503') { // PostgreSQL foreign key violation
    const message = 'Referenced resource does not exist';
    error = new ValidationError(message);
  }

  if (err.code === '23502') { // PostgreSQL not null violation
    const message = 'Required field is missing';
    error = new ValidationError(message);
  }

  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(val => val.message);
    error = new ValidationError('Validation Error', errors);
  }

  if (err.name === 'JsonWebTokenError') {
    const message = 'Invalid token. Please log in again!';
    error = new AuthenticationError(message);
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Your token has expired! Please log in again.';
    error = new AuthenticationError(message);
  }

  // Send error response
  sendErrorResponse(error, req, res);
};

// Send appropriate error response
const sendErrorResponse = (err, req, res) => {
  // Operational, trusted error: send message to client
  if (err.isOperational) {
    const response = {
      success: false,
      error: err.message,
      ...(err.details && { details: err.details }),
      ...(err.retryAfter && { retryAfter: err.retryAfter })
    };

    // Include stack trace in development
    if (process.env.NODE_ENV === 'development') {
      response.stack = err.stack;
    }

    return res.status(err.statusCode).json(response);
  }

  // Programming or other unknown error: don't leak error details
  logger.error('UNKNOWN ERROR:', err);

  res.status(500).json({
    success: false,
    error: 'Something went wrong!'
  });
};

// Async error wrapper
const catchAsync = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  logger.error('Unhandled Promise Rejection:', {
    message: err.message,
    stack: err.stack,
    promise: promise
  });
  
  // Close server & exit process
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', {
    message: err.message,
    stack: err.stack
  });
  
  // Close server & exit process
  process.exit(1);
});

// Handle SIGTERM
process.on('SIGTERM', () => {
  logger.info('👋 SIGTERM RECEIVED. Shutting down gracefully');
  process.exit(0);
});

// Handle SIGINT (Ctrl+C)
process.on('SIGINT', () => {
  logger.info('👋 SIGINT RECEIVED. Shutting down gracefully');
  process.exit(0);
});

// 404 handler for undefined routes
const notFound = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} not found`);
  next(error);
};

// Database connection error handler
const handleDatabaseError = (err, req, res, next) => {
  if (err.code === 'ECONNREFUSED') {
    logger.error('Database connection refused');
    return res.status(503).json({
      success: false,
      error: 'Database connection failed'
    });
  }

  if (err.code === 'ENOTFOUND') {
    logger.error('Database host not found');
    return res.status(503).json({
      success: false,
      error: 'Database service unavailable'
    });
  }

  next(err);
};

// Request timeout handler
const timeoutHandler = (timeout = 30000) => {
  return (req, res, next) => {
    // Set timeout for request
    req.setTimeout(timeout, () => {
      const error = new AppError('Request timeout', 408);
      next(error);
    });

    // Set timeout for response
    res.setTimeout(timeout, () => {
      if (!res.headersSent) {
        res.status(408).json({
          success: false,
          error: 'Request timeout'
        });
      }
    });

    next();
  };
};

// Request size limiter
const requestSizeLimiter = (maxSize = '10mb') => {
  return (err, req, res, next) => {
    if (err.code === 'LIMIT_FILE_SIZE' || err.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        error: `Request entity too large. Maximum size allowed: ${maxSize}`
      });
    }
    next(err);
  };
};

// CORS error handler
const corsErrorHandler = (err, req, res, next) => {
  if (err.message && err.message.includes('CORS')) {
    return res.status(403).json({
      success: false,
      error: 'CORS policy violation'
    });
  }
  next(err);
};

// Validation error formatter
const formatValidationError = (errors) => {
  return errors.map(error => ({
    field: error.path || error.param,
    message: error.message || error.msg,
    value: error.value
  }));
};

// Health check error handler
const healthCheckError = (service, error) => {
  logger.warn(`Health check failed for ${service}:`, error.message);
  return {
    service,
    status: 'unhealthy',
    error: error.message,
    timestamp: new Date().toISOString()
  };
};

// Error metrics tracking
let errorMetrics = {
  total: 0,
  byStatus: {},
  byType: {},
  byEndpoint: {}
};

const trackError = (err, req) => {
  errorMetrics.total++;
  
  const status = err.statusCode || 500;
  errorMetrics.byStatus[status] = (errorMetrics.byStatus[status] || 0) + 1;
  
  const type = err.constructor.name || 'UnknownError';
  errorMetrics.byType[type] = (errorMetrics.byType[type] || 0) + 1;
  
  const endpoint = `${req.method} ${req.route?.path || req.path}`;
  errorMetrics.byEndpoint[endpoint] = (errorMetrics.byEndpoint[endpoint] || 0) + 1;
};

// Get error metrics
const getErrorMetrics = () => {
  return { ...errorMetrics };
};

// Reset error metrics
const resetErrorMetrics = () => {
  errorMetrics = {
    total: 0,
    byStatus: {},
    byType: {},
    byEndpoint: {}
  };
};

// Enhanced error handler with metrics
const enhancedErrorHandler = (err, req, res, next) => {
  trackError(err, req);
  errorHandler(err, req, res, next);
};

module.exports = {
  // Error classes
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,

  // Main error handler
  errorHandler: enhancedErrorHandler,
  
  // Utility functions
  catchAsync,
  notFound,
  handleDatabaseError,
  timeoutHandler,
  requestSizeLimiter,
  corsErrorHandler,
  formatValidationError,
  healthCheckError,
  
  // Metrics
  getErrorMetrics,
  resetErrorMetrics
};