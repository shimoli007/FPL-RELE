const express = require('express');
const leaguesController = require('../controllers/leaguesController');
const AuthMiddleware = require('../middleware/auth');
const { generalLimiter, endpointLimiters } = require('../middleware/rateLimiter');
const { body, param, query, validationResult } = require('express-validator');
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
const createLeagueValidation = [
  body('name')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('League name must be between 3 and 100 characters'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .trim()
    .withMessage('Description must be less than 500 characters'),
  body('maxParticipants')
    .optional()
    .isInt({ min: 10, max: 1000 })
    .withMessage('Max participants must be between 10 and 1000'),
  body('divisionsCount')
    .optional()
    .isInt({ min: 1, max: 10 })
    .withMessage('Divisions count must be between 1 and 10'),
  body('promotionSpots')
    .optional()
    .isInt({ min: 1, max: 10 })
    .withMessage('Promotion spots must be between 1 and 10'),
  body('relegationSpots')
    .optional()
    .isInt({ min: 1, max: 10 })
    .withMessage('Relegation spots must be between 1 and 10'),
  body('isPublic')
    .optional()
    .isBoolean()
    .withMessage('isPublic must be a boolean'),
  body('entryFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Entry fee must be a positive number'),
  body('seasonStartDate')
    .optional()
    .isISO8601()
    .withMessage('Season start date must be a valid date'),
  body('seasonEndDate')
    .optional()
    .isISO8601()
    .withMessage('Season end date must be a valid date'),
  body('fplSeasonStart')
    .optional()
    .isInt({ min: 1, max: 38 })
    .withMessage('FPL season start must be between 1 and 38'),
  body('fplSeasonEnd')
    .optional()
    .isInt({ min: 1, max: 38 })
    .withMessage('FPL season end must be between 1 and 38')
];

const joinLeagueValidation = [
  body('joinCode')
    .trim()
    .isLength({ min: 6, max: 10 })
    .isAlphanumeric()
    .withMessage('Join code must be 6-10 alphanumeric characters')
];

const leagueParamsValidation = [
  param('leagueId')
    .isUUID()
    .withMessage('League ID must be a valid UUID')
];

const divisionParamsValidation = [
  param('leagueId')
    .isUUID()
    .withMessage('League ID must be a valid UUID'),
  param('divisionId')
    .isUUID()
    .withMessage('Division ID must be a valid UUID')
];

const queryValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('search')
    .optional()
    .isLength({ max: 100 })
    .trim()
    .withMessage('Search term must be less than 100 characters'),
  query('status')
    .optional()
    .isIn(['active', 'completed', 'cancelled', 'draft', 'all'])
    .withMessage('Status must be one of: active, completed, cancelled, draft, all')
];

// Routes

// GET /api/leagues - Get public leagues with pagination and search
router.get('/',
  generalLimiter,
  queryValidation,
  handleValidationErrors,
  catchAsync(leaguesController.getPublicLeagues.bind(leaguesController))
);

// GET /api/leagues/my - Get user's leagues
router.get('/my',
  AuthMiddleware.authenticate(),
  generalLimiter,
  catchAsync(leaguesController.getUserLeagues.bind(leaguesController))
);

// POST /api/leagues - Create new league
router.post('/',
  AuthMiddleware.authenticate(),
  endpointLimiters.createLeague,
  createLeagueValidation,
  handleValidationErrors,
  catchAsync(leaguesController.createLeague.bind(leaguesController))
);

// POST /api/leagues/join - Join league by code
router.post('/join',
  AuthMiddleware.authenticate(),
  generalLimiter,
  joinLeagueValidation,
  handleValidationErrors,
  catchAsync(leaguesController.joinLeague.bind(leaguesController))
);

// GET /api/leagues/:leagueId - Get league details
router.get('/:leagueId',
  AuthMiddleware.authenticate(),
  generalLimiter,
  leagueParamsValidation,
  handleValidationErrors,
  catchAsync(leaguesController.getLeague.bind(leaguesController))
);

// GET /api/leagues/:leagueId/standings - Get league standings
router.get('/:leagueId/standings',
  AuthMiddleware.authenticate(),
  generalLimiter,
  leagueParamsValidation,
  query('seasonId').optional().isUUID().withMessage('Season ID must be a valid UUID'),
  handleValidationErrors,
  catchAsync(leaguesController.getLeagueStandings.bind(leaguesController))
);

// GET /api/leagues/:leagueId/divisions/:divisionId - Get division standings
router.get('/:leagueId/divisions/:divisionId',
  AuthMiddleware.authenticate(),
  generalLimiter,
  divisionParamsValidation,
  handleValidationErrors,
  catchAsync(leaguesController.getDivisionStandings.bind(leaguesController))
);

// DELETE /api/leagues/:leagueId/leave - Leave league
router.delete('/:leagueId/leave',
  AuthMiddleware.authenticate(),
  generalLimiter,
  leagueParamsValidation,
  handleValidationErrors,
  catchAsync(leaguesController.leaveLeague.bind(leaguesController))
);

module.exports = router;