const { query, transaction } = require('../config/database');
const AuthMiddleware = require('../middleware/auth');
const NotificationService = require('../services/notification-service');
const logger = require('../utils/logger');
const crypto = require('crypto');

class AuthController {
  constructor() {
    this.notificationService = new NotificationService();
  }

  // User registration
  async register(req, res) {
    try {
      const { email, username, password, firstName, lastName, fplTeamId, fplTeamName } = req.body;

      // Validate required fields
      if (!email || !username || !password) {
        return res.status(400).json({
          success: false,
          error: 'Email, username, and password are required'
        });
      }

      // Validate password strength
      const passwordValidation = AuthMiddleware.validatePasswordStrength(password);
      if (!passwordValidation.isValid) {
        return res.status(400).json({
          success: false,
          error: 'Password does not meet requirements',
          details: passwordValidation.errors
        });
      }

      // Check if user already exists
      const existingUser = await query(`
        SELECT id FROM users WHERE email = $1 OR username = $2
      `, [email, username]);

      if (existingUser.rows.length > 0) {
        return res.status(409).json({
          success: false,
          error: 'User with this email or username already exists'
        });
      }

      // Check FPL team ID uniqueness if provided
      if (fplTeamId) {
        const existingFPLTeam = await query(`
          SELECT id FROM users WHERE fpl_team_id = $1
        `, [fplTeamId]);

        if (existingFPLTeam.rows.length > 0) {
          return res.status(409).json({
            success: false,
            error: 'FPL team ID is already registered'
          });
        }
      }

      // Hash password
      const hashedPassword = await AuthMiddleware.hashPassword(password);
      
      // Generate verification token
      const verificationToken = AuthMiddleware.generateVerificationToken();

      // Create user
      const userResult = await query(`
        INSERT INTO users (
          email, username, password_hash, first_name, last_name, 
          fpl_team_id, fpl_team_name
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, email, username, first_name, last_name, created_at
      `, [email, username, hashedPassword, firstName, lastName, fplTeamId, fplTeamName]);

      const user = userResult.rows[0];

      // Create user profile
      await query(`
        INSERT INTO user_profiles (user_id, display_name)
        VALUES ($1, $2)
      `, [user.id, `${firstName} ${lastName}`.trim() || username]);

      // Send verification email (implement email verification if needed)
      // await this.sendVerificationEmail(user, verificationToken);

      // Generate JWT token
      const token = AuthMiddleware.generateToken({
        userId: user.id,
        email: user.email,
        username: user.username
      });

      logger.info(`New user registered: ${user.username} (${user.email})`);

      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            firstName: user.first_name,
            lastName: user.last_name,
            createdAt: user.created_at
          },
          token
        }
      });

    } catch (error) {
      logger.error('Registration error:', error);
      res.status(500).json({
        success: false,
        error: 'Registration failed'
      });
    }
  }

  // User login
  async login(req, res) {
    try {
      const { email, password } = req.body;

      // Validate required fields
      if (!email || !password) {
        return res.status(400).json({
          success: false,
          error: 'Email and password are required'
        });
      }

      // Find user by email or username
      const userResult = await query(`
        SELECT id, email, username, password_hash, first_name, last_name,
               fpl_team_id, fpl_team_name, is_active, is_verified
        FROM users 
        WHERE email = $1 OR username = $1
      `, [email]);

      if (!userResult.rows.length) {
        return res.status(401).json({
          success: false,
          error: 'Invalid credentials'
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

      // Verify password
      const isValidPassword = await AuthMiddleware.comparePassword(password, user.password_hash);
      
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          error: 'Invalid credentials'
        });
      }

      // Update last login
      await query(`
        UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1
      `, [user.id]);

      // Generate JWT token
      const token = AuthMiddleware.generateToken({
        userId: user.id,
        email: user.email,
        username: user.username
      });

      logger.info(`User logged in: ${user.username} (${user.email})`);

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            firstName: user.first_name,
            lastName: user.last_name,
            fplTeamId: user.fpl_team_id,
            fplTeamName: user.fpl_team_name,
            isVerified: user.is_verified
          },
          token
        }
      });

    } catch (error) {
      logger.error('Login error:', error);
      res.status(500).json({
        success: false,
        error: 'Login failed'
      });
    }
  }

  // Refresh token
  async refreshToken(req, res) {
    try {
      const { token } = req.body;

      if (!token) {
        return res.status(400).json({
          success: false,
          error: 'Token is required'
        });
      }

      // Verify token (even if expired for refresh)
      let decoded;
      try {
        decoded = AuthMiddleware.verifyToken(token);
      } catch (error) {
        if (error.name === 'TokenExpiredError') {
          // Allow refresh of expired tokens within 7 days
          decoded = AuthMiddleware.verifyToken(token, { ignoreExpiration: true });
          const expiredTime = decoded.exp * 1000;
          const gracePeriod = 7 * 24 * 60 * 60 * 1000; // 7 days
          
          if (Date.now() - expiredTime > gracePeriod) {
            return res.status(401).json({
              success: false,
              error: 'Token expired beyond grace period'
            });
          }
        } else {
          throw error;
        }
      }

      // Verify user still exists and is active
      const userResult = await query(`
        SELECT id, email, username, is_active FROM users WHERE id = $1
      `, [decoded.userId]);

      if (!userResult.rows.length || !userResult.rows[0].is_active) {
        return res.status(401).json({
          success: false,
          error: 'Invalid user'
        });
      }

      // Generate new token
      const newToken = AuthMiddleware.generateToken({
        userId: decoded.userId,
        email: decoded.email,
        username: decoded.username
      });

      res.json({
        success: true,
        message: 'Token refreshed successfully',
        data: {
          token: newToken
        }
      });

    } catch (error) {
      logger.error('Token refresh error:', error);
      res.status(401).json({
        success: false,
        error: 'Token refresh failed'
      });
    }
  }

  // Get current user profile
  async getProfile(req, res) {
    try {
      const userId = req.user.id;

      const userResult = await query(`
        SELECT u.id, u.email, u.username, u.first_name, u.last_name,
               u.fpl_team_id, u.fpl_team_name, u.is_verified, u.created_at,
               up.display_name, up.bio, up.location, up.favorite_team,
               up.total_achievement_points, up.achievements_count,
               up.total_promotions, up.total_relegations, up.highest_tier_reached,
               up.seasons_played
        FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        WHERE u.id = $1
      `, [userId]);

      if (!userResult.rows.length) {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }

      const user = userResult.rows[0];

      // Get user's league memberships
      const membershipResult = await query(`
        SELECT ls.id, ls.name, lm.role, lm.joined_at
        FROM league_memberships lm
        JOIN league_systems ls ON lm.league_system_id = ls.id
        WHERE lm.user_id = $1 AND lm.status = 'active'
        ORDER BY lm.joined_at DESC
      `, [userId]);

      // Get recent achievements
      const achievementsResult = await query(`
        SELECT a.name, a.description, a.points, ua.unlocked_at
        FROM user_achievements ua
        JOIN achievements a ON ua.achievement_id = a.id
        WHERE ua.user_id = $1 AND ua.is_unlocked = true
        ORDER BY ua.unlocked_at DESC
        LIMIT 10
      `, [userId]);

      res.json({
        success: true,
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            firstName: user.first_name,
            lastName: user.last_name,
            fplTeamId: user.fpl_team_id,
            fplTeamName: user.fpl_team_name,
            isVerified: user.is_verified,
            createdAt: user.created_at,
            profile: {
              displayName: user.display_name,
              bio: user.bio,
              location: user.location,
              favoriteTeam: user.favorite_team,
              stats: {
                totalAchievementPoints: user.total_achievement_points || 0,
                achievementsCount: user.achievements_count || 0,
                totalPromotions: user.total_promotions || 0,
                totalRelegations: user.total_relegations || 0,
                highestTierReached: user.highest_tier_reached,
                seasonsPlayed: user.seasons_played || 0
              }
            },
            leagues: membershipResult.rows,
            recentAchievements: achievementsResult.rows
          }
        }
      });

    } catch (error) {
      logger.error('Get profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user profile'
      });
    }
  }

  // Update user profile
  async updateProfile(req, res) {
    try {
      const userId = req.user.id;
      const { 
        firstName, lastName, displayName, bio, location, favoriteTeam,
        fplTeamId, fplTeamName 
      } = req.body;

      const userUpdates = [];
      const userParams = [userId];
      const profileUpdates = [];
      const profileParams = [userId];

      let paramIndex = 2;

      // Build user table updates
      if (firstName !== undefined) {
        userUpdates.push(`first_name = $${paramIndex}`);
        userParams.push(firstName);
        paramIndex++;
      }
      
      if (lastName !== undefined) {
        userUpdates.push(`last_name = $${paramIndex}`);
        userParams.push(lastName);
        paramIndex++;
      }

      if (fplTeamId !== undefined) {
        // Check if FPL team ID is already taken by another user
        if (fplTeamId) {
          const existingTeam = await query(`
            SELECT id FROM users WHERE fpl_team_id = $1 AND id != $2
          `, [fplTeamId, userId]);

          if (existingTeam.rows.length > 0) {
            return res.status(409).json({
              success: false,
              error: 'FPL team ID is already registered by another user'
            });
          }
        }

        userUpdates.push(`fpl_team_id = $${paramIndex}`);
        userParams.push(fplTeamId);
        paramIndex++;
      }

      if (fplTeamName !== undefined) {
        userUpdates.push(`fpl_team_name = $${paramIndex}`);
        userParams.push(fplTeamName);
        paramIndex++;
      }

      // Build profile table updates
      let profileParamIndex = 2;
      
      if (displayName !== undefined) {
        profileUpdates.push(`display_name = $${profileParamIndex}`);
        profileParams.push(displayName);
        profileParamIndex++;
      }

      if (bio !== undefined) {
        profileUpdates.push(`bio = $${profileParamIndex}`);
        profileParams.push(bio);
        profileParamIndex++;
      }

      if (location !== undefined) {
        profileUpdates.push(`location = $${profileParamIndex}`);
        profileParams.push(location);
        profileParamIndex++;
      }

      if (favoriteTeam !== undefined) {
        profileUpdates.push(`favorite_team = $${profileParamIndex}`);
        profileParams.push(favoriteTeam);
        profileParamIndex++;
      }

      const queries = [];

      // Update users table if needed
      if (userUpdates.length > 0) {
        userUpdates.push(`updated_at = CURRENT_TIMESTAMP`);
        queries.push({
          text: `UPDATE users SET ${userUpdates.join(', ')} WHERE id = $1`,
          params: userParams
        });
      }

      // Update user_profiles table if needed
      if (profileUpdates.length > 0) {
        profileUpdates.push(`updated_at = CURRENT_TIMESTAMP`);
        queries.push({
          text: `
            INSERT INTO user_profiles (user_id, ${profileUpdates.map(update => update.split(' = ')[0]).join(', ')})
            VALUES ($1, ${profileUpdates.map((_, i) => `$${i + 2}`).join(', ')})
            ON CONFLICT (user_id) 
            DO UPDATE SET ${profileUpdates.join(', ')}
          `,
          params: profileParams
        });
      }

      if (queries.length > 0) {
        await transaction(queries);
      }

      logger.info(`User profile updated: ${req.user.username}`);

      res.json({
        success: true,
        message: 'Profile updated successfully'
      });

    } catch (error) {
      logger.error('Update profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update profile'
      });
    }
  }

  // Change password
  async changePassword(req, res) {
    try {
      const userId = req.user.id;
      const { currentPassword, newPassword } = req.body;

      // Validate required fields
      if (!currentPassword || !newPassword) {
        return res.status(400).json({
          success: false,
          error: 'Current password and new password are required'
        });
      }

      // Validate new password strength
      const passwordValidation = AuthMiddleware.validatePasswordStrength(newPassword);
      if (!passwordValidation.isValid) {
        return res.status(400).json({
          success: false,
          error: 'New password does not meet requirements',
          details: passwordValidation.errors
        });
      }

      // Get current password hash
      const userResult = await query(`
        SELECT password_hash FROM users WHERE id = $1
      `, [userId]);

      if (!userResult.rows.length) {
        return res.status(404).json({
          success: false,
          error: 'User not found'
        });
      }

      // Verify current password
      const isValidPassword = await AuthMiddleware.comparePassword(
        currentPassword, 
        userResult.rows[0].password_hash
      );

      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          error: 'Current password is incorrect'
        });
      }

      // Hash new password
      const hashedNewPassword = await AuthMiddleware.hashPassword(newPassword);

      // Update password
      await query(`
        UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP 
        WHERE id = $2
      `, [hashedNewPassword, userId]);

      logger.info(`Password changed for user: ${req.user.username}`);

      res.json({
        success: true,
        message: 'Password changed successfully'
      });

    } catch (error) {
      logger.error('Change password error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to change password'
      });
    }
  }

  // Request password reset
  async requestPasswordReset(req, res) {
    try {
      const { email } = req.body;

      if (!email) {
        return res.status(400).json({
          success: false,
          error: 'Email is required'
        });
      }

      // Find user
      const userResult = await query(`
        SELECT id, email, first_name FROM users WHERE email = $1 AND is_active = true
      `, [email]);

      // Always return success to prevent email enumeration
      if (!userResult.rows.length) {
        return res.json({
          success: true,
          message: 'If the email exists, a password reset link will be sent'
        });
      }

      const user = userResult.rows[0];
      const resetToken = AuthMiddleware.generateResetToken();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      // Store reset token (in production, you'd store this in database)
      // For now, we'll simulate sending an email
      logger.info(`Password reset requested for: ${email}, token: ${resetToken}`);

      // Send password reset email
      await this.notificationService.sendNotification({
        userId: user.id,
        type: 'system_announcement',
        title: 'Password Reset Request',
        message: `A password reset has been requested for your account. Use this link to reset your password: /reset-password?token=${resetToken}`,
        priority: 'high'
      });

      res.json({
        success: true,
        message: 'If the email exists, a password reset link will be sent'
      });

    } catch (error) {
      logger.error('Password reset request error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process password reset request'
      });
    }
  }

  // Logout
  async logout(req, res) {
    try {
      // In a production environment, you would invalidate the token
      // by adding it to a blacklist or storing logout events
      
      logger.info(`User logged out: ${req.user.username}`);

      res.json({
        success: true,
        message: 'Logged out successfully'
      });

    } catch (error) {
      logger.error('Logout error:', error);
      res.status(500).json({
        success: false,
        error: 'Logout failed'
      });
    }
  }

  // Delete account
  async deleteAccount(req, res) {
    try {
      const userId = req.user.id;
      const { password, confirmation } = req.body;

      if (!password || confirmation !== 'DELETE_MY_ACCOUNT') {
        return res.status(400).json({
          success: false,
          error: 'Password and confirmation text required'
        });
      }

      // Verify password
      const userResult = await query(`
        SELECT password_hash FROM users WHERE id = $1
      `, [userId]);

      const isValidPassword = await AuthMiddleware.comparePassword(
        password, 
        userResult.rows[0].password_hash
      );

      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          error: 'Incorrect password'
        });
      }

      // Soft delete - deactivate account instead of hard delete
      await query(`
        UPDATE users SET 
          is_active = false, 
          email = CONCAT('deleted_', id, '_', email),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `, [userId]);

      logger.info(`Account deleted for user: ${req.user.username}`);

      res.json({
        success: true,
        message: 'Account deleted successfully'
      });

    } catch (error) {
      logger.error('Delete account error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete account'
      });
    }
  }
}

module.exports = new AuthController();