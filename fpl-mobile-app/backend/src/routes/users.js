const express = require('express');
const usersController = require('../controllers/usersController');
const AuthMiddleware = require('../middleware/auth');
const { generalLimiter } = require('../middleware/rateLimiter');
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
const userParamsValidation = [
  param('userId')
    .isUUID()
    .withMessage('User ID must be a valid UUID')
];

const searchQueryValidation = [
  query('q')
    .isLength({ min: 2, max: 100 })
    .trim()
    .withMessage('Search query must be between 2 and 100 characters'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
];

const leaderboardQueryValidation = [
  query('type')
    .optional()
    .isIn(['achievements', 'promotions', 'seasons', 'tier'])
    .withMessage('Type must be one of: achievements, promotions, seasons, tier'),
  query('timeframe')
    .optional()
    .isIn(['all_time', 'this_month', 'this_year'])
    .withMessage('Timeframe must be one of: all_time, this_month, this_year'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 200 })
    .withMessage('Limit must be between 1 and 200')
];

const achievementsQueryValidation = [
  query('category')
    .optional()
    .isIn(['promotion', 'performance', 'participation', 'milestone', 'special'])
    .withMessage('Category must be one of: promotion, performance, participation, milestone, special')
];

const historyQueryValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
];

// Routes

// GET /api/users/search - Search users
router.get('/search',
  AuthMiddleware.authenticate(),
  generalLimiter,
  searchQueryValidation,
  handleValidationErrors,
  catchAsync(usersController.searchUsers.bind(usersController))
);

// GET /api/users/leaderboard - Get users leaderboard
router.get('/leaderboard',
  generalLimiter,
  leaderboardQueryValidation,
  handleValidationErrors,
  catchAsync(usersController.getLeaderboard.bind(usersController))
);

// GET /api/users/:userId - Get user profile by ID
router.get('/:userId',
  AuthMiddleware.authenticate(),
  generalLimiter,
  userParamsValidation,
  handleValidationErrors,
  catchAsync(usersController.getUserProfile.bind(usersController))
);

// GET /api/users/:userId/achievements - Get user's achievements
router.get('/:userId/achievements',
  AuthMiddleware.authenticate(),
  generalLimiter,
  userParamsValidation,
  achievementsQueryValidation,
  handleValidationErrors,
  catchAsync(usersController.getUserAchievements.bind(usersController))
);

// GET /api/users/:userId/history - Get user's league history
router.get('/:userId/history',
  AuthMiddleware.authenticate(),
  generalLimiter,
  userParamsValidation,
  historyQueryValidation,
  handleValidationErrors,
  catchAsync(usersController.getUserLeagueHistory.bind(usersController))
);

// POST /api/users/:userId/follow - Follow a user (if following feature exists)
router.post('/:userId/follow',
  AuthMiddleware.authenticate(),
  generalLimiter,
  userParamsValidation,
  handleValidationErrors,
  catchAsync(usersController.followUser.bind(usersController))
);

module.exports = router;