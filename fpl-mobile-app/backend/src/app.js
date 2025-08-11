const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

// Import middleware
const { 
  errorHandler, 
  notFound, 
  handleDatabaseError,
  timeoutHandler,
  requestSizeLimiter,
  corsErrorHandler
} = require('./middleware/errorHandler');

// Import routes
const authRoutes = require('./routes/auth');
const leaguesRoutes = require('./routes/leagues');
const fplRoutes = require('./routes/fpl');
const usersRoutes = require('./routes/users');
const analyticsRoutes = require('./routes/analytics');
const notificationsRoutes = require('./routes/notifications');

// Import services
const WebSocketService = require('./services/websocket-service');
const { initializeMCPClient } = require('./config/mcp-config');
const logger = require('./utils/logger');

const app = express();

// Trust proxy (for rate limiting and IP detection)
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));

// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    const allowedOrigins = [
      'http://localhost:3000',
      'http://localhost:3001', 
      'http://localhost:8081', // React Native Metro bundler
      'https://fpl-mobile-app.vercel.app',
      'https://fpl-mobile-app-staging.vercel.app'
    ];

    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
};

app.use(cors(corsOptions));

// Request timeout
app.use(timeoutHandler(30000)); // 30 seconds

// Compression
app.use(compression());

// Request logging
app.use(morgan('combined', {
  stream: {
    write: (message) => logger.info(message.trim())
  },
  skip: (req, res) => {
    // Skip health check logs
    return req.url === '/health' || req.url === '/api/health';
  }
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request size limiter
app.use(requestSizeLimiter('10mb'));

// Global rate limiting
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again later',
    retryAfter: Math.ceil(15 * 60 * 1000 / 1000) // seconds
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(globalLimiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development'
  });
});

// API info endpoint
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'FPL League Manager API',
    version: '1.0.0',
    documentation: '/api/docs',
    endpoints: {
      auth: '/api/auth',
      leagues: '/api/leagues', 
      fpl: '/api/fpl',
      users: '/api/users',
      analytics: '/api/analytics',
      notifications: '/api/notifications'
    }
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/leagues', leaguesRoutes);
app.use('/api/fpl', fplRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/notifications', notificationsRoutes);

// CORS error handler
app.use(corsErrorHandler);

// Database connection error handler
app.use(handleDatabaseError);

// 404 handler for undefined routes
app.use(notFound);

// Global error handler (must be last)
app.use(errorHandler);

// Initialize services
let wsService;

const initializeServices = async (server) => {
  try {
    // Initialize MCP client first
    await initializeMCPClient();
    logger.info('MCP client initialized');
    
    // Initialize WebSocket server
    wsService = new WebSocketService(server);
    logger.info('WebSocket service initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize services:', error);
  }
};

// Legacy function name for backward compatibility
const initializeWebSocket = initializeServices;

// Graceful shutdown
const gracefulShutdown = (signal) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);
  
  // Close WebSocket connections
  if (wsService) {
    wsService.close();
  }
  
  // Close database connections
  // database.close() - if you have a close method
  
  logger.info('Graceful shutdown completed');
  process.exit(0);
};

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Export app and service initializer
module.exports = { app, initializeWebSocket, initializeServices };