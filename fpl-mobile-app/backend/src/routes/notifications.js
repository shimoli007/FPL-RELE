const express = require('express');
const notificationsController = require('../controllers/notificationsController');
const AuthMiddleware = require('../middleware/auth');
const { generalLimiter, strictLimiter } = require('../middleware/rateLimiter');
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
const notificationParamsValidation = [
  param('notificationId')
    .isUUID()
    .withMessage('Notification ID must be a valid UUID')
];

const notificationsQueryValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('type')
    .optional()
    .isIn(['league_invitation', 'promotion', 'relegation', 'achievement_unlock', 
           'gameweek_reminder', 'transfer_deadline', 'season_start', 'season_end',
           'system_announcement', 'maintenance'])
    .withMessage('Invalid notification type'),
  query('status')
    .optional()
    .isIn(['all', 'pending', 'read'])
    .withMessage('Status must be one of: all, pending, read'),
  query('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Priority must be one of: low, medium, high, urgent')
];

const preferencesValidation = [
  body('pushNotifications')
    .optional()
    .isBoolean()
    .withMessage('pushNotifications must be a boolean'),
  body('emailNotifications')
    .optional()
    .isBoolean()
    .withMessage('emailNotifications must be a boolean'),
  body('smsNotifications')
    .optional()
    .isBoolean()
    .withMessage('smsNotifications must be a boolean'),
  body('notificationTypes')
    .optional()
    .isArray()
    .withMessage('notificationTypes must be an array'),
  body('notificationTypes.*')
    .optional()
    .isIn(['league_invitation', 'promotion', 'relegation', 'achievement_unlock',
           'gameweek_reminder', 'transfer_deadline', 'season_start', 'season_end',
           'system_announcement', 'maintenance'])
    .withMessage('Invalid notification type in array'),
  body('quietHoursStart')
    .optional()
    .matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('quietHoursStart must be in HH:MM format'),
  body('quietHoursEnd')
    .optional()
    .matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('quietHoursEnd must be in HH:MM format'),
  body('frequencyLimit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('frequencyLimit must be between 1 and 100')
];

const testNotificationValidation = [
  body('type')
    .optional()
    .isIn(['push', 'email', 'sms'])
    .withMessage('Type must be one of: push, email, sms'),
  body('message')
    .optional()
    .isLength({ max: 500 })
    .trim()
    .withMessage('Message must be less than 500 characters')
];

const pushSubscriptionValidation = [
  body('deviceToken')
    .notEmpty()
    .withMessage('Device token is required'),
  body('platform')
    .isIn(['ios', 'android', 'web'])
    .withMessage('Platform must be one of: ios, android, web')
];

const statsQueryValidation = [
  query('timeframe')
    .optional()
    .isIn(['7d', '30d', '90d', 'all'])
    .withMessage('Timeframe must be one of: 7d, 30d, 90d, all')
];

const unsubscribeValidation = [
  body('deviceToken')
    .optional()
    .isString()
    .withMessage('Device token must be a string')
];

// Routes

// GET /api/notifications - Get user's notifications
router.get('/',
  AuthMiddleware.authenticate(),
  generalLimiter,
  notificationsQueryValidation,
  handleValidationErrors,
  catchAsync(notificationsController.getUserNotifications.bind(notificationsController))
);

// POST /api/notifications/:notificationId/read - Mark notification as read
router.post('/:notificationId/read',
  AuthMiddleware.authenticate(),
  generalLimiter,
  notificationParamsValidation,
  handleValidationErrors,
  catchAsync(notificationsController.markAsRead.bind(notificationsController))
);

// POST /api/notifications/read-all - Mark all notifications as read
router.post('/read-all',
  AuthMiddleware.authenticate(),
  generalLimiter,
  catchAsync(notificationsController.markAllAsRead.bind(notificationsController))
);

// DELETE /api/notifications/:notificationId - Delete notification
router.delete('/:notificationId',
  AuthMiddleware.authenticate(),
  generalLimiter,
  notificationParamsValidation,
  handleValidationErrors,
  catchAsync(notificationsController.deleteNotification.bind(notificationsController))
);

// GET /api/notifications/preferences - Get notification preferences
router.get('/preferences',
  AuthMiddleware.authenticate(),
  generalLimiter,
  catchAsync(notificationsController.getPreferences.bind(notificationsController))
);

// PUT /api/notifications/preferences - Update notification preferences
router.put('/preferences',
  AuthMiddleware.authenticate(),
  generalLimiter,
  preferencesValidation,
  handleValidationErrors,
  catchAsync(notificationsController.updatePreferences.bind(notificationsController))
);

// POST /api/notifications/test - Send test notification
router.post('/test',
  AuthMiddleware.authenticate(),
  strictLimiter,
  testNotificationValidation,
  handleValidationErrors,
  catchAsync(notificationsController.sendTestNotification.bind(notificationsController))
);

// GET /api/notifications/stats - Get notification statistics
router.get('/stats',
  AuthMiddleware.authenticate(),
  generalLimiter,
  statsQueryValidation,
  handleValidationErrors,
  catchAsync(notificationsController.getNotificationStats.bind(notificationsController))
);

// POST /api/notifications/push/subscribe - Subscribe to push notifications
router.post('/push/subscribe',
  AuthMiddleware.authenticate(),
  generalLimiter,
  pushSubscriptionValidation,
  handleValidationErrors,
  catchAsync(notificationsController.subscribePush.bind(notificationsController))
);

// POST /api/notifications/push/unsubscribe - Unsubscribe from push notifications
router.post('/push/unsubscribe',
  AuthMiddleware.authenticate(),
  generalLimiter,
  unsubscribeValidation,
  handleValidationErrors,
  catchAsync(notificationsController.unsubscribePush.bind(notificationsController))
);

module.exports = router;