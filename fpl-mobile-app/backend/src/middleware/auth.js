const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { query } = require('../config/database');
const logger = require('../utils/logger');

class AuthMiddleware {
  // Generate JWT token
  static generateToken(payload, expiresIn = '7d') {
    try {
      return jwt.sign(payload, process.env.JWT_SECRET, { 
        expiresIn,
        issuer: 'fpl-mobile-app',
        audience: 'fpl-users'
      });
    } catch (error) {
      logger.error('Error generating JWT token:', error);
      throw new Error('Token generation failed');
    }
  }

  // Verify JWT token
  static verifyToken(token) {
    try {
      return jwt.verify(token, process.env.JWT_SECRET, {
        issuer: 'fpl-mobile-app',
        audience: 'fpl-users'
      });
    } catch (error) {
      logger.error('Error verifying JWT token:', error);
      throw new Error('Invalid token');
    }
  }

  // Hash password
  static async hashPassword(password) {
    try {
      const saltRounds = 12;
      return await bcrypt.hash(password, saltRounds);
    } catch (error) {
      logger.error('Error hashing password:', error);
      throw new Error('Password hashing failed');
    }
  }

  // Compare password
  static async comparePassword(plainPassword, hashedPassword) {
    try {
      return await bcrypt.compare(plainPassword, hashedPassword);
    } catch (error) {
      logger.error('Error comparing password:', error);
      throw new Error('Password comparison failed');
    }
  }

  // Authentication middleware
  static authenticate(options = {}) {
    const { optional = false, requireVerification = false } = options;
    
    return async (req, res, next) => {
      try {
        // Extract token from Authorization header or query parameter
        let token = req.headers.authorization?.split(' ')[1];
        
        if (!token && req.query.token) {
          token = req.query.token;
        }

        if (!token) {
          if (optional) {
            return next();
          }
          return res.status(401).json({
            success: false,
            error: 'Access token required'
          });
        }

        // Verify token
        const decoded = AuthMiddleware.verifyToken(token);
        
        // Get user from database
        const userResult = await query(`
          SELECT id, email, username, first_name, last_name, 
                 fpl_team_id, fpl_team_name, is_active, is_verified,
                 last_login_at, created_at
          FROM users 
          WHERE id = $1
        `, [decoded.userId]);

        if (!userResult.rows.length) {
          return res.status(401).json({
            success: false,
            error: 'Invalid token - user not found'
          });
        }

        const user = userResult.rows[0];

        // Check if user is active
        if (!user.is_active) {
          return res.status(401).json({
            success: false,
            error: 'Account is deactivated'
          });
        }

        // Check email verification if required
        if (requireVerification && !user.is_verified) {
          return res.status(403).json({
            success: false,
            error: 'Email verification required'
          });
        }

        // Check if token is expired
        if (decoded.exp * 1000 < Date.now()) {
          return res.status(401).json({
            success: false,
            error: 'Token expired'
          });
        }

        // Add user to request object
        req.user = {
          id: user.id,
          email: user.email,
          username: user.username,
          firstName: user.first_name,
          lastName: user.last_name,
          fplTeamId: user.fpl_team_id,
          fplTeamName: user.fpl_team_name,
          isVerified: user.is_verified,
          tokenExp: decoded.exp,
          tokenIat: decoded.iat
        };

        // Update last login time (throttled to once per hour)
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        if (!user.last_login_at || new Date(user.last_login_at) < oneHourAgo) {
          await query(`
            UPDATE users 
            SET last_login_at = CURRENT_TIMESTAMP 
            WHERE id = $1
          `, [user.id]);
        }

        next();

      } catch (error) {
        logger.error('Authentication error:', error);
        
        if (error.name === 'JsonWebTokenError') {
          return res.status(401).json({
            success: false,
            error: 'Invalid token'
          });
        }
        
        if (error.name === 'TokenExpiredError') {
          return res.status(401).json({
            success: false,
            error: 'Token expired'
          });
        }

        return res.status(500).json({
          success: false,
          error: 'Authentication service error'
        });
      }
    };
  }

  // Authorization middleware for role-based access
  static authorize(requiredRoles = []) {
    return async (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({
            success: false,
            error: 'Authentication required'
          });
        }

        // If no specific roles required, allow authenticated users
        if (!requiredRoles.length) {
          return next();
        }

        // Get user roles from league memberships
        const rolesResult = await query(`
          SELECT DISTINCT lm.role
          FROM league_memberships lm
          WHERE lm.user_id = $1 AND lm.status = 'active'
        `, [req.user.id]);

        const userRoles = rolesResult.rows.map(row => row.role);

        // Check if user has any of the required roles
        const hasRequiredRole = requiredRoles.some(role => userRoles.includes(role));

        if (!hasRequiredRole) {
          return res.status(403).json({
            success: false,
            error: 'Insufficient permissions'
          });
        }

        req.user.roles = userRoles;
        next();

      } catch (error) {
        logger.error('Authorization error:', error);
        return res.status(500).json({
          success: false,
          error: 'Authorization service error'
        });
      }
    };
  }

  // League-specific authorization
  static authorizeLeague(requiredPermissions = []) {
    return async (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({
            success: false,
            error: 'Authentication required'
          });
        }

        const leagueSystemId = req.params.leagueId || req.params.leagueSystemId || req.body.leagueSystemId;
        
        if (!leagueSystemId) {
          return res.status(400).json({
            success: false,
            error: 'League ID required'
          });
        }

        // Check user membership and role in the league
        const membershipResult = await query(`
          SELECT lm.role, lm.status, ls.owner_id
          FROM league_memberships lm
          JOIN league_systems ls ON lm.league_system_id = ls.id
          WHERE lm.user_id = $1 AND lm.league_system_id = $2
        `, [req.user.id, leagueSystemId]);

        if (!membershipResult.rows.length) {
          return res.status(403).json({
            success: false,
            error: 'Access denied - not a league member'
          });
        }

        const membership = membershipResult.rows[0];

        // Check if membership is active
        if (membership.status !== 'active') {
          return res.status(403).json({
            success: false,
            error: 'Access denied - membership not active'
          });
        }

        // Check permissions
        const userRole = membership.role;
        const isOwner = membership.owner_id === req.user.id;

        // Define role hierarchy
        const roleHierarchy = {
          owner: 4,
          admin: 3,
          moderator: 2,
          member: 1
        };

        const hasPermission = (permission) => {
          switch (permission) {
            case 'read':
              return true; // All members can read
            case 'write':
              return roleHierarchy[userRole] >= 2; // Moderator and above
            case 'admin':
              return roleHierarchy[userRole] >= 3; // Admin and above
            case 'owner':
              return isOwner; // Only owner
            default:
              return false;
          }
        };

        // Check if user has all required permissions
        const hasAllPermissions = requiredPermissions.every(hasPermission);

        if (!hasAllPermissions) {
          return res.status(403).json({
            success: false,
            error: 'Insufficient league permissions'
          });
        }

        req.league = {
          id: leagueSystemId,
          userRole,
          isOwner,
          permissions: requiredPermissions.filter(hasPermission)
        };

        next();

      } catch (error) {
        logger.error('League authorization error:', error);
        return res.status(500).json({
          success: false,
          error: 'League authorization service error'
        });
      }
    };
  }

  // Rate limiting by user
  static rateLimitByUser(windowMs = 15 * 60 * 1000, maxRequests = 100) {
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
      if (recentRequests.length >= maxRequests) {
        return res.status(429).json({
          success: false,
          error: 'Rate limit exceeded',
          retryAfter: Math.ceil((recentRequests[0] + windowMs - now) / 1000)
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
  }

  // Validate password strength
  static validatePasswordStrength(password) {
    const minLength = 8;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    const errors = [];

    if (password.length < minLength) {
      errors.push(`Password must be at least ${minLength} characters long`);
    }

    if (!hasUpperCase) {
      errors.push('Password must contain at least one uppercase letter');
    }

    if (!hasLowerCase) {
      errors.push('Password must contain at least one lowercase letter');
    }

    if (!hasNumbers) {
      errors.push('Password must contain at least one number');
    }

    if (!hasSpecialChar) {
      errors.push('Password must contain at least one special character');
    }

    return {
      isValid: errors.length === 0,
      errors,
      strength: this.calculatePasswordStrength(password)
    };
  }

  // Calculate password strength score
  static calculatePasswordStrength(password) {
    let score = 0;
    
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[a-z]/.test(password)) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    if (password.length >= 16) score += 1;

    if (score <= 2) return 'weak';
    if (score <= 4) return 'medium';
    if (score <= 6) return 'strong';
    return 'very-strong';
  }

  // Generate password reset token
  static generateResetToken() {
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
  }

  // Generate email verification token
  static generateVerificationToken() {
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
  }

  // Middleware to refresh token if close to expiry
  static refreshTokenIfNeeded(thresholdMinutes = 60) {
    return (req, res, next) => {
      if (!req.user || !req.user.tokenExp) {
        return next();
      }

      const now = Math.floor(Date.now() / 1000);
      const timeUntilExpiry = req.user.tokenExp - now;
      const thresholdSeconds = thresholdMinutes * 60;

      // If token expires within threshold, add refresh token to response
      if (timeUntilExpiry < thresholdSeconds) {
        const newToken = AuthMiddleware.generateToken({
          userId: req.user.id,
          email: req.user.email,
          username: req.user.username
        });

        res.set('X-New-Token', newToken);
      }

      next();
    };
  }

  // Logout middleware - invalidate token (would require token blacklist in production)
  static logout() {
    return (req, res, next) => {
      // In production, you'd add the token to a blacklist
      // For now, we'll just rely on client-side token removal
      res.clearCookie('authToken');
      next();
    };
  }
}

module.exports = AuthMiddleware;