const { query, transaction } = require('../config/database');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError, AuthorizationError } = require('../middleware/errorHandler');

class UsersController {
  // Get user profile by ID
  async getUserProfile(req, res) {
    try {
      const { userId } = req.params;
      const requesterId = req.user.id;

      // Get user profile
      const userResult = await query(`
        SELECT 
          u.id, u.username, u.first_name, u.last_name,
          u.fpl_team_id, u.fpl_team_name, u.created_at,
          up.display_name, up.bio, up.location, up.favorite_team,
          up.total_achievement_points, up.achievements_count,
          up.total_promotions, up.total_relegations, 
          up.highest_tier_reached, up.seasons_played,
          CASE WHEN u.id = $2 THEN u.email ELSE NULL END as email,
          CASE WHEN u.id = $2 THEN u.is_verified ELSE NULL END as is_verified
        FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        WHERE u.id = $1 AND u.is_active = true
      `, [userId, requesterId]);

      if (!userResult.rows.length) {
        throw new NotFoundError('User');
      }

      const user = userResult.rows[0];

      // Get user's achievements
      const achievementsResult = await query(`
        SELECT a.id, a.name, a.description, a.points, a.category, ua.unlocked_at
        FROM user_achievements ua
        JOIN achievements a ON ua.achievement_id = a.id
        WHERE ua.user_id = $1 AND ua.is_unlocked = true
        ORDER BY ua.unlocked_at DESC
      `, [userId]);

      // Get user's league history
      const leagueHistoryResult = await query(`
        SELECT 
          ls.name as league_name, s.name as season_name,
          ph.season_end_tier, ph.movement_type, ph.created_at
        FROM promotion_relegation_history ph
        JOIN seasons s ON ph.season_id = s.id
        JOIN league_systems ls ON s.league_system_id = ls.id
        WHERE ph.user_id = $1
        ORDER BY ph.created_at DESC
        LIMIT 10
      `, [userId]);

      // Get active league memberships (public info)
      const activeMembershipsResult = await query(`
        SELECT 
          ls.id, ls.name, lm.role, lm.joined_at,
          d.name as division_name, d.tier_number,
          ds.position, ds.points, ds.total_score
        FROM league_memberships lm
        JOIN league_systems ls ON lm.league_system_id = ls.id
        LEFT JOIN division_standings ds ON lm.user_id = ds.user_id AND ds.status = 'active'
        LEFT JOIN divisions d ON ds.division_id = d.id
        WHERE lm.user_id = $1 AND lm.status = 'active' 
              AND (ls.is_public = true OR $1 = $2)
        ORDER BY lm.joined_at DESC
      `, [userId, requesterId]);

      res.json({
        success: true,
        data: {
          user: {
            id: user.id,
            username: user.username,
            firstName: user.first_name,
            lastName: user.last_name,
            email: user.email, // Only visible to own profile
            fplTeamId: user.fpl_team_id,
            fplTeamName: user.fpl_team_name,
            isVerified: user.is_verified, // Only visible to own profile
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
            }
          },
          achievements: achievementsResult.rows,
          leagueHistory: leagueHistoryResult.rows,
          activeLeagues: activeMembershipsResult.rows
        }
      });

    } catch (error) {
      logger.error('Error getting user profile:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user profile'
      });
    }
  }

  // Search users
  async searchUsers(req, res) {
    try {
      const { q, page = 1, limit = 20 } = req.query;
      const offset = (page - 1) * limit;

      if (!q || q.length < 2) {
        return res.status(400).json({
          success: false,
          error: 'Search query must be at least 2 characters'
        });
      }

      const searchResult = await query(`
        SELECT 
          u.id, u.username, u.first_name, u.last_name,
          u.fpl_team_name, up.display_name, up.location,
          up.total_achievement_points, up.highest_tier_reached
        FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        WHERE u.is_active = true AND (
          u.username ILIKE $1 OR 
          u.first_name ILIKE $1 OR 
          u.last_name ILIKE $1 OR
          u.fpl_team_name ILIKE $1 OR
          up.display_name ILIKE $1
        )
        ORDER BY 
          CASE 
            WHEN u.username ILIKE $1 THEN 1
            WHEN up.display_name ILIKE $1 THEN 2
            WHEN u.fpl_team_name ILIKE $1 THEN 3
            ELSE 4
          END,
          up.total_achievement_points DESC,
          u.username
        LIMIT $2 OFFSET $3
      `, [`%${q}%`, limit, offset]);

      // Get total count for pagination
      const countResult = await query(`
        SELECT COUNT(*) FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        WHERE u.is_active = true AND (
          u.username ILIKE $1 OR 
          u.first_name ILIKE $1 OR 
          u.last_name ILIKE $1 OR
          u.fpl_team_name ILIKE $1 OR
          up.display_name ILIKE $1
        )
      `, [`%${q}%`]);

      const total = parseInt(countResult.rows[0].count);
      const totalPages = Math.ceil(total / limit);

      res.json({
        success: true,
        data: {
          users: searchResult.rows,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: total,
            hasNext: page < totalPages,
            hasPrev: page > 1
          }
        }
      });

    } catch (error) {
      logger.error('Error searching users:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to search users'
      });
    }
  }

  // Get users leaderboard
  async getLeaderboard(req, res) {
    try {
      const { 
        type = 'achievements', 
        page = 1, 
        limit = 50,
        timeframe = 'all_time' 
      } = req.query;

      const offset = (page - 1) * limit;

      let orderBy = 'up.total_achievement_points DESC';
      let whereClause = '';

      switch (type) {
        case 'promotions':
          orderBy = 'up.total_promotions DESC';
          break;
        case 'seasons':
          orderBy = 'up.seasons_played DESC';
          break;
        case 'tier':
          orderBy = 'up.highest_tier_reached ASC';
          whereClause = 'AND up.highest_tier_reached IS NOT NULL';
          break;
        default:
          orderBy = 'up.total_achievement_points DESC';
      }

      // Add time filter if needed
      if (timeframe === 'this_month') {
        whereClause += ` AND u.created_at >= date_trunc('month', CURRENT_DATE)`;
      } else if (timeframe === 'this_year') {
        whereClause += ` AND u.created_at >= date_trunc('year', CURRENT_DATE)`;
      }

      const leaderboardResult = await query(`
        SELECT 
          u.id, u.username, u.first_name, u.last_name,
          u.fpl_team_name, up.display_name, up.location,
          up.total_achievement_points, up.achievements_count,
          up.total_promotions, up.total_relegations,
          up.highest_tier_reached, up.seasons_played,
          ROW_NUMBER() OVER (ORDER BY ${orderBy}) as rank
        FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        WHERE u.is_active = true ${whereClause}
        ORDER BY ${orderBy}
        LIMIT $1 OFFSET $2
      `, [limit, offset]);

      // Get total count
      const countResult = await query(`
        SELECT COUNT(*) FROM users u
        LEFT JOIN user_profiles up ON u.id = up.user_id
        WHERE u.is_active = true ${whereClause}
      `);

      const total = parseInt(countResult.rows[0].count);
      const totalPages = Math.ceil(total / limit);

      res.json({
        success: true,
        data: {
          leaderboard: leaderboardResult.rows,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: total,
            hasNext: page < totalPages,
            hasPrev: page > 1
          },
          filters: {
            type,
            timeframe
          }
        }
      });

    } catch (error) {
      logger.error('Error getting leaderboard:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get leaderboard'
      });
    }
  }

  // Get user's achievements
  async getUserAchievements(req, res) {
    try {
      const { userId } = req.params;
      const { category } = req.query;

      // Check if user exists
      const userExists = await query(`
        SELECT id FROM users WHERE id = $1 AND is_active = true
      `, [userId]);

      if (!userExists.rows.length) {
        throw new NotFoundError('User');
      }

      let whereClause = 'WHERE ua.user_id = $1';
      let params = [userId];

      if (category) {
        whereClause += ' AND a.category = $2';
        params.push(category);
      }

      // Get unlocked achievements
      const achievementsResult = await query(`
        SELECT 
          a.id, a.name, a.description, a.points, a.category,
          a.rarity, a.icon_url, ua.unlocked_at, ua.progress
        FROM user_achievements ua
        JOIN achievements a ON ua.achievement_id = a.id
        ${whereClause} AND ua.is_unlocked = true
        ORDER BY ua.unlocked_at DESC
      `, params);

      // Get achievement progress for locked achievements
      const progressResult = await query(`
        SELECT 
          a.id, a.name, a.description, a.points, a.category,
          a.rarity, a.icon_url, ua.progress, a.required_value
        FROM user_achievements ua
        JOIN achievements a ON ua.achievement_id = a.id
        ${whereClause} AND ua.is_unlocked = false
        ORDER BY ua.progress DESC
      `, params);

      // Get achievement statistics
      const statsResult = await query(`
        SELECT 
          COUNT(*) as total_unlocked,
          SUM(a.points) as total_points,
          COUNT(CASE WHEN a.category = 'promotion' THEN 1 END) as promotion_achievements,
          COUNT(CASE WHEN a.category = 'performance' THEN 1 END) as performance_achievements,
          COUNT(CASE WHEN a.category = 'participation' THEN 1 END) as participation_achievements,
          COUNT(CASE WHEN a.rarity = 'rare' THEN 1 END) as rare_achievements,
          COUNT(CASE WHEN a.rarity = 'epic' THEN 1 END) as epic_achievements,
          COUNT(CASE WHEN a.rarity = 'legendary' THEN 1 END) as legendary_achievements
        FROM user_achievements ua
        JOIN achievements a ON ua.achievement_id = a.id
        WHERE ua.user_id = $1 AND ua.is_unlocked = true
      `, [userId]);

      res.json({
        success: true,
        data: {
          unlockedAchievements: achievementsResult.rows,
          progressAchievements: progressResult.rows,
          statistics: statsResult.rows[0] || {
            total_unlocked: 0,
            total_points: 0,
            promotion_achievements: 0,
            performance_achievements: 0,
            participation_achievements: 0,
            rare_achievements: 0,
            epic_achievements: 0,
            legendary_achievements: 0
          }
        }
      });

    } catch (error) {
      logger.error('Error getting user achievements:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user achievements'
      });
    }
  }

  // Get user's league history
  async getUserLeagueHistory(req, res) {
    try {
      const { userId } = req.params;
      const { page = 1, limit = 20 } = req.query;
      const offset = (page - 1) * limit;

      // Check if user exists
      const userExists = await query(`
        SELECT id FROM users WHERE id = $1 AND is_active = true
      `, [userId]);

      if (!userExists.rows.length) {
        throw new NotFoundError('User');
      }

      // Get league history with promotion/relegation records
      const historyResult = await query(`
        SELECT 
          ls.id as league_id, ls.name as league_name,
          s.name as season_name, s.start_date, s.end_date,
          ph.season_end_tier, ph.season_end_position,
          ph.movement_type, ph.points_earned, ph.created_at,
          d_from.name as from_division_name,
          d_to.name as to_division_name
        FROM promotion_relegation_history ph
        JOIN seasons s ON ph.season_id = s.id
        JOIN league_systems ls ON s.league_system_id = ls.id
        LEFT JOIN divisions d_from ON ph.from_division_id = d_from.id
        LEFT JOIN divisions d_to ON ph.to_division_id = d_to.id
        WHERE ph.user_id = $1
        ORDER BY ph.created_at DESC
        LIMIT $2 OFFSET $3
      `, [userId, limit, offset]);

      // Get total count
      const countResult = await query(`
        SELECT COUNT(*) FROM promotion_relegation_history ph
        WHERE ph.user_id = $1
      `, [userId]);

      const total = parseInt(countResult.rows[0].count);
      const totalPages = Math.ceil(total / limit);

      // Get summary statistics
      const summaryResult = await query(`
        SELECT 
          COUNT(*) as total_seasons,
          COUNT(CASE WHEN movement_type = 'promotion' THEN 1 END) as total_promotions,
          COUNT(CASE WHEN movement_type = 'relegation' THEN 1 END) as total_relegations,
          COUNT(CASE WHEN movement_type = 'stayed' THEN 1 END) as seasons_stayed,
          MIN(season_end_tier) as best_tier,
          MAX(season_end_tier) as worst_tier,
          AVG(points_earned) as average_points
        FROM promotion_relegation_history
        WHERE user_id = $1
      `, [userId]);

      res.json({
        success: true,
        data: {
          history: historyResult.rows,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: total,
            hasNext: page < totalPages,
            hasPrev: page > 1
          },
          summary: summaryResult.rows[0] || {
            total_seasons: 0,
            total_promotions: 0,
            total_relegations: 0,
            seasons_stayed: 0,
            best_tier: null,
            worst_tier: null,
            average_points: null
          }
        }
      });

    } catch (error) {
      logger.error('Error getting user league history:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user league history'
      });
    }
  }

  // Follow/Unfollow user (if user following feature is implemented)
  async followUser(req, res) {
    try {
      const followerId = req.user.id;
      const { userId } = req.params;

      if (followerId === userId) {
        return res.status(400).json({
          success: false,
          error: 'You cannot follow yourself'
        });
      }

      // Check if target user exists
      const targetUser = await query(`
        SELECT id, username FROM users WHERE id = $1 AND is_active = true
      `, [userId]);

      if (!targetUser.rows.length) {
        throw new NotFoundError('User');
      }

      // Check if already following
      const existingFollow = await query(`
        SELECT id FROM user_follows WHERE follower_id = $1 AND followed_id = $2
      `, [followerId, userId]);

      if (existingFollow.rows.length > 0) {
        return res.status(409).json({
          success: false,
          error: 'You are already following this user'
        });
      }

      // Create follow relationship (if user_follows table exists)
      await query(`
        INSERT INTO user_follows (follower_id, followed_id)
        VALUES ($1, $2)
        ON CONFLICT DO NOTHING
      `, [followerId, userId]);

      logger.info(`User ${req.user.username} followed ${targetUser.rows[0].username}`);

      res.json({
        success: true,
        message: `You are now following ${targetUser.rows[0].username}`
      });

    } catch (error) {
      // If table doesn't exist, return feature not available
      if (error.code === '42P01') {
        return res.status(501).json({
          success: false,
          error: 'User following feature not available'
        });
      }

      logger.error('Error following user:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to follow user'
      });
    }
  }
}

module.exports = new UsersController();