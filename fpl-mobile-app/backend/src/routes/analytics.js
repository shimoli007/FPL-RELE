const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const AuthMiddleware = require('../middleware/auth');
const { generalLimiter, endpointLimiters } = require('../middleware/rateLimiter');
const { param, query, validationResult } = require('express-validator');
const { catchAsync } = require('../middleware/errorHandler');

const router = express.Router();

// Validation middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// Validation rules
const leagueParamsValidation = [
  param('leagueId')
    .isUUID()
    .withMessage('League ID must be a valid UUID')
];

const userParamsValidation = [
  param('userId')
    .isUUID()
    .withMessage('User ID must be a valid UUID')
];

const analyticsQueryValidation = [
  query('seasonId')
    .optional()
    .isUUID()
    .withMessage('Season ID must be a valid UUID'),
  query('timeframe')
    .optional()
    .isIn(['gameweek', 'month', 'season', 'all_time'])
    .withMessage('Timeframe must be one of: gameweek, month, season, all_time')
];

const systemAnalyticsQueryValidation = [
  query('period')
    .optional()
    .isIn(['week', 'month', 'quarter', 'year'])
    .withMessage('Period must be one of: week, month, quarter, year'),
  query('metric')
    .optional()
    .isIn(['users', 'leagues', 'activity', 'achievements'])
    .withMessage('Metric must be one of: users, leagues, activity, achievements')
];

// Routes

// GET /api/analytics/system - Get system-wide analytics
router.get('/system',
  AuthMiddleware.authenticate(),
  endpointLimiters.analytics,
  systemAnalyticsQueryValidation,
  handleValidationErrors,
  catchAsync(analyticsController.getSystemAnalytics.bind(analyticsController))
);

// GET /api/analytics/leagues/:leagueId - Get league analytics
router.get('/leagues/:leagueId',
  AuthMiddleware.authenticate(),
  endpointLimiters.analytics,
  leagueParamsValidation,
  analyticsQueryValidation,
  handleValidationErrors,
  catchAsync(analyticsController.getLeagueAnalytics.bind(analyticsController))
);

// GET /api/analytics/leagues/:leagueId/divisions - Get division comparison analytics
router.get('/leagues/:leagueId/divisions',
  AuthMiddleware.authenticate(),
  endpointLimiters.analytics,
  leagueParamsValidation,
  query('seasonId')
    .optional()
    .isUUID()
    .withMessage('Season ID must be a valid UUID'),
  handleValidationErrors,
  catchAsync(analyticsController.getDivisionComparison.bind(analyticsController))
);

// GET /api/analytics/users/:userId - Get user performance analytics
router.get('/users/:userId',
  AuthMiddleware.authenticate(),
  generalLimiter,
  userParamsValidation,
  query('timeframe')
    .optional()
    .isIn(['gameweek', 'month', 'season', 'all_time'])
    .withMessage('Timeframe must be one of: gameweek, month, season, all_time'),
  handleValidationErrors,
  catchAsync(analyticsController.getUserAnalytics.bind(analyticsController))
);

module.exports = router;