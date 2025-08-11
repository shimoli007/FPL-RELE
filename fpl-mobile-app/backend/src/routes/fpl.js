const express = require('express');
const fplController = require('../controllers/fplController');
const AuthMiddleware = require('../middleware/auth');
const { generalLimiter, endpointLimiters } = require('../middleware/rateLimiter');
const { param, query, body, validationResult } = require('express-validator');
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
const playerParamsValidation = [
  param('playerId')
    .isInt({ min: 1 })
    .withMessage('Player ID must be a positive integer')
];

const leagueParamsValidation = [
  param('leagueId')
    .isUUID()
    .withMessage('League ID must be a valid UUID')
];

const fplTeamParamsValidation = [
  param('fplTeamId')
    .isInt({ min: 1, max: 99999999 })
    .withMessage('FPL Team ID must be a valid number')
];

const gameweekQueryValidation = [
  query('gameweek')
    .optional()
    .isInt({ min: 1, max: 38 })
    .withMessage('Gameweek must be between 1 and 38'),
  query('includeStats')
    .optional()
    .isBoolean()
    .withMessage('includeStats must be a boolean'),
  query('includePredictions')
    .optional()
    .isBoolean()
    .withMessage('includePredictions must be a boolean')
];

const fixturesQueryValidation = [
  query('gameweek')
    .optional()
    .isInt({ min: 1, max: 38 })
    .withMessage('Gameweek must be between 1 and 38'),
  query('team')
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage('Team must be between 1 and 20')
];

const recommendationsQueryValidation = [
  query('gameweek')
    .optional()
    .isInt({ min: 1, max: 38 })
    .withMessage('Gameweek must be between 1 and 38'),
  query('budget')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Budget must be a positive number'),
  query('formation')
    .optional()
    .isIn(['3-4-3', '3-5-2', '4-3-3', '4-4-2', '4-5-1', '5-3-2', '5-4-1'])
    .withMessage('Formation must be a valid FPL formation')
];

const transferQueryValidation = [
  query('budget')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Budget must be a positive number'),
  query('freeTransfers')
    .optional()
    .isInt({ min: 0, max: 5 })
    .withMessage('Free transfers must be between 0 and 5'),
  query('wildcardActive')
    .optional()
    .isBoolean()
    .withMessage('wildcardActive must be a boolean')
];

const standingsQueryValidation = [
  query('leagueType')
    .optional()
    .isIn(['overall', 'classic', 'h2h'])
    .withMessage('League type must be overall, classic, or h2h'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Limit must be between 1 and 1000')
];

const syncScoresValidation = [
  body('gameweek')
    .optional()
    .isInt({ min: 1, max: 38 })
    .withMessage('Gameweek must be between 1 and 38')
];

// Routes

// GET /api/fpl/gameweek - Get current gameweek info
router.get('/gameweek',
  generalLimiter,
  catchAsync(fplController.getCurrentGameweek.bind(fplController))
);

// GET /api/fpl/players/:playerId - Get player data with predictions
router.get('/players/:playerId',
  generalLimiter,
  playerParamsValidation,
  gameweekQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getPlayerData.bind(fplController))
);

// GET /api/fpl/fixtures - Get fixture data
router.get('/fixtures',
  generalLimiter,
  fixturesQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getFixtures.bind(fplController))
);

// GET /api/fpl/recommendations - Get AI recommendations (requires auth)
router.get('/recommendations',
  AuthMiddleware.authenticate(),
  endpointLimiters.aiRecommendations,
  recommendationsQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getAIRecommendations.bind(fplController))
);

// GET /api/fpl/teams/:fplTeamId/analysis - Get team analysis
router.get('/teams/:fplTeamId/analysis',
  AuthMiddleware.authenticate(),
  generalLimiter,
  fplTeamParamsValidation,
  gameweekQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getTeamAnalysis.bind(fplController))
);

// POST /api/fpl/sync - Sync user's FPL scores
router.post('/sync',
  AuthMiddleware.authenticate(),
  generalLimiter,
  syncScoresValidation,
  handleValidationErrors,
  catchAsync(fplController.syncUserScores.bind(fplController))
);

// GET /api/fpl/leagues/:leagueId - Get league FPL data
router.get('/leagues/:leagueId',
  AuthMiddleware.authenticate(),
  generalLimiter,
  leagueParamsValidation,
  gameweekQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getLeagueFPLData.bind(fplController))
);

// GET /api/fpl/transfers/suggestions - Get transfer suggestions
router.get('/transfers/suggestions',
  AuthMiddleware.authenticate(),
  endpointLimiters.transferSuggestions,
  transferQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getTransferSuggestions.bind(fplController))
);

// GET /api/fpl/standings - Get FPL standings
router.get('/standings',
  generalLimiter,
  standingsQueryValidation,
  handleValidationErrors,
  catchAsync(fplController.getFPLStandings.bind(fplController))
);

module.exports = router;