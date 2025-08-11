const express = require('express');
const authController = require('../controllers/authController');
const AuthMiddleware = require('../middleware/auth');
const { authLimiter, passwordResetLimiter, strictLimiter } = require('../middleware/rateLimiter');
const { body, validationResult } = require('express-validator');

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

// Registration validation
const registerValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  body('username')
    .isLength({ min: 3, max: 30 })
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage('Username must be 3-30 characters long and contain only letters, numbers, underscores, and hyphens'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long'),
  body('firstName')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('First name must be less than 50 characters'),
  body('lastName')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('Last name must be less than 50 characters'),
  body('fplTeamId')
    .optional()
    .isInt({ min: 1, max: 99999999 })
    .withMessage('FPL Team ID must be a valid number'),
  body('fplTeamName')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('FPL team name must be less than 50 characters')
];

// Login validation
const loginValidation = [
  body('email')
    .notEmpty()
    .withMessage('Email or username is required'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
];

// Change password validation
const changePasswordValidation = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long')
];

// Update profile validation
const updateProfileValidation = [
  body('firstName')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('First name must be less than 50 characters'),
  body('lastName')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('Last name must be less than 50 characters'),
  body('displayName')
    .optional()
    .isLength({ max: 100 })
    .trim()
    .withMessage('Display name must be less than 100 characters'),
  body('bio')
    .optional()
    .isLength({ max: 500 })
    .trim()
    .withMessage('Bio must be less than 500 characters'),
  body('location')
    .optional()
    .isLength({ max: 100 })
    .trim()
    .withMessage('Location must be less than 100 characters'),
  body('favoriteTeam')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('Favorite team must be less than 50 characters'),
  body('fplTeamId')
    .optional()
    .isInt({ min: 1, max: 99999999 })
    .withMessage('FPL Team ID must be a valid number'),
  body('fplTeamName')
    .optional()
    .isLength({ max: 50 })
    .trim()
    .withMessage('FPL team name must be less than 50 characters')
];

// Password reset validation
const passwordResetValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address')
];

// Delete account validation
const deleteAccountValidation = [
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  body('confirmation')
    .equals('DELETE_MY_ACCOUNT')
    .withMessage('Please type DELETE_MY_ACCOUNT to confirm')
];

// Routes
// POST /api/auth/register
router.post('/register', 
  authLimiter,
  registerValidation,
  handleValidationErrors,
  authController.register.bind(authController)
);

// POST /api/auth/login
router.post('/login', 
  authLimiter,
  loginValidation,
  handleValidationErrors,
  authController.login.bind(authController)
);

// POST /api/auth/refresh
router.post('/refresh', 
  authLimiter,
  authController.refreshToken.bind(authController)
);

// POST /api/auth/logout
router.post('/logout', 
  AuthMiddleware.authenticate(),
  authController.logout.bind(authController)
);

// GET /api/auth/profile
router.get('/profile', 
  AuthMiddleware.authenticate(),
  authController.getProfile.bind(authController)
);

// PUT /api/auth/profile
router.put('/profile', 
  AuthMiddleware.authenticate(),
  updateProfileValidation,
  handleValidationErrors,
  authController.updateProfile.bind(authController)
);

// POST /api/auth/change-password
router.post('/change-password', 
  AuthMiddleware.authenticate(),
  strictLimiter,
  changePasswordValidation,
  handleValidationErrors,
  authController.changePassword.bind(authController)
);

// POST /api/auth/request-password-reset
router.post('/request-password-reset', 
  passwordResetLimiter,
  passwordResetValidation,
  handleValidationErrors,
  authController.requestPasswordReset.bind(authController)
);

// DELETE /api/auth/account
router.delete('/account', 
  AuthMiddleware.authenticate(),
  strictLimiter,
  deleteAccountValidation,
  handleValidationErrors,
  authController.deleteAccount.bind(authController)
);

// GET /api/auth/verify-token (for mobile app token validation)
router.get('/verify-token', 
  AuthMiddleware.authenticate(),
  (req, res) => {
    res.json({
      success: true,
      data: {
        valid: true,
        user: {
          id: req.user.id,
          username: req.user.username,
          email: req.user.email
        }
      }
    });
  }
);

module.exports = router;