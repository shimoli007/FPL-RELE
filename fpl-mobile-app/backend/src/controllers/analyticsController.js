const { query } = require('../config/database');
const logger = require('../utils/logger');
const { NotFoundError, AuthorizationError } = require('../middleware/errorHandler');

class AnalyticsController {
  // Get league analytics
  async getLeagueAnalytics(req, res) {
    try {
      const { leagueId } = req.params;
      const { seasonId, timeframe = 'season' } = req.query;

      // Verify user has access to league
      const hasAccess = await this.verifyLeagueAccess(req.user.id, leagueId);
      if (!hasAccess) {
        throw new AuthorizationError('Access denied to league analytics');
      }

      // Get current season if not specified
      let targetSeasonId = seasonId;
      if (!seasonId) {
        const currentSeasonResult = await query(`
          SELECT id FROM seasons 
          WHERE league_system_id = $1 AND is_current = true
        `, [leagueId]);
        
        if (currentSeasonResult.rows.length > 0) {
          targetSeasonId = currentSeasonResult.rows[0].id;
        }
      }

      // Get league overview stats
      const overviewResult = await query(`
        SELECT 
          ls.name, ls.current_participants, ls.max_participants,
          ls.divisions_count, ls.created_at,
          s.name as season_name, s.start_date, s.end_date,
          COUNT(DISTINCT lm.user_id) as active_members,
          AVG(ds.total_score) as average_score,
          MAX(ds.total_score) as highest_score,
          MIN(ds.total_score) as lowest_score
        FROM league_systems ls
        LEFT JOIN seasons s ON ls.id = s.league_system_id AND s.id = $2
        LEFT JOIN league_memberships lm ON ls.id = lm.league_system_id AND lm.status = 'active'
        LEFT JOIN division_standings ds ON lm.user_id = ds.user_id AND ds.season_id = $2 AND ds.status = 'active'
        WHERE ls.id = $1
        GROUP BY ls.id, s.id
      `, [leagueId, targetSeasonId]);

      // Get division statistics
      const divisionStatsResult = await query(`
        SELECT 
          d.id, d.name, d.tier_number, d.division_number,
          COUNT(ds.user_id) as member_count,
          AVG(ds.total_score) as average_score,
          AVG(ds.gameweeks_played) as average_gameweeks,
          MAX(ds.total_score) as highest_score,
          MIN(ds.total_score) as lowest_score
        FROM divisions d
        LEFT JOIN division_standings ds ON d.id = ds.division_id AND ds.status = 'active'
        WHERE d.league_system_id = $1 AND d.season_id = $2
        GROUP BY d.id
        ORDER BY d.tier_number, d.division_number
      `, [leagueId, targetSeasonId]);

      // Get promotion/relegation statistics
      const movementStatsResult = await query(`
        SELECT 
          movement_type,
          COUNT(*) as count,
          AVG(points_earned) as average_points
        FROM promotion_relegation_history ph
        JOIN seasons s ON ph.season_id = s.id
        WHERE s.league_system_id = $1
        GROUP BY movement_type
      `, [leagueId]);

      // Get score distribution
      const scoreDistributionResult = await query(`
        SELECT 
          CASE 
            WHEN ds.total_score >= 2000 THEN '2000+'
            WHEN ds.total_score >= 1500 THEN '1500-1999'
            WHEN ds.total_score >= 1000 THEN '1000-1499'
            WHEN ds.total_score >= 500 THEN '500-999'
            ELSE '0-499'
          END as score_range,
          COUNT(*) as member_count
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        WHERE d.league_system_id = $1 AND d.season_id = $2 AND ds.status = 'active'
        GROUP BY score_range
        ORDER BY MIN(ds.total_score) DESC
      `, [leagueId, targetSeasonId]);

      // Get top performers
      const topPerformersResult = await query(`
        SELECT 
          u.username, u.fpl_team_name, ds.total_score, ds.position,
          d.name as division_name, d.tier_number
        FROM division_standings ds
        JOIN users u ON ds.user_id = u.id
        JOIN divisions d ON ds.division_id = d.id
        WHERE d.league_system_id = $1 AND d.season_id = $2 AND ds.status = 'active'
        ORDER BY ds.total_score DESC
        LIMIT 10
      `, [leagueId, targetSeasonId]);

      // Get recent activity
      const activityResult = await query(`
        SELECT 
          mal.action, mal.details, mal.created_at,
          u.username
        FROM member_activity_log mal
        JOIN users u ON mal.user_id = u.id
        WHERE mal.league_system_id = $1
        ORDER BY mal.created_at DESC
        LIMIT 20
      `, [leagueId]);

      res.json({
        success: true,
        data: {
          overview: overviewResult.rows[0] || {},
          divisionStats: divisionStatsResult.rows,
          movementStats: movementStatsResult.rows,
          scoreDistribution: scoreDistributionResult.rows,
          topPerformers: topPerformersResult.rows,
          recentActivity: activityResult.rows,
          metadata: {
            seasonId: targetSeasonId,
            timeframe,
            generatedAt: new Date().toISOString()
          }
        }
      });

    } catch (error) {
      logger.error('Error getting league analytics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get league analytics'
      });
    }
  }

  // Get user performance analytics
  async getUserAnalytics(req, res) {
    try {
      const { userId } = req.params;
      const { timeframe = 'season' } = req.query;
      const requesterId = req.user.id;

      // Check if user exists
      const userExists = await query(`
        SELECT id, username FROM users WHERE id = $1 AND is_active = true
      `, [userId]);

      if (!userExists.rows.length) {
        throw new NotFoundError('User');
      }

      // Get user's performance across all leagues
      const performanceResult = await query(`
        SELECT 
          ls.name as league_name, s.name as season_name,
          d.name as division_name, d.tier_number,
          ds.position, ds.points, ds.total_score, ds.gameweeks_played,
          ds.average_score, ds.highest_gw_score, ds.lowest_gw_score
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        JOIN seasons s ON d.season_id = s.id
        JOIN league_systems ls ON s.league_system_id = ls.id
        WHERE ds.user_id = $1 AND ds.status = 'active'
              AND (ls.is_public = true OR $1 = $2)
        ORDER BY s.start_date DESC, d.tier_number
      `, [userId, requesterId]);

      // Get promotion/relegation history
      const historyResult = await query(`
        SELECT 
          ls.name as league_name, s.name as season_name,
          ph.season_end_tier, ph.season_end_position,
          ph.movement_type, ph.points_earned, ph.created_at
        FROM promotion_relegation_history ph
        JOIN seasons s ON ph.season_id = s.id
        JOIN league_systems ls ON s.league_system_id = ls.id
        WHERE ph.user_id = $1
              AND (ls.is_public = true OR $1 = $2)
        ORDER BY ph.created_at DESC
        LIMIT 20
      `, [userId, requesterId]);

      // Get achievement statistics
      const achievementStatsResult = await query(`
        SELECT 
          a.category,
          COUNT(*) as count,
          SUM(a.points) as total_points
        FROM user_achievements ua
        JOIN achievements a ON ua.achievement_id = a.id
        WHERE ua.user_id = $1 AND ua.is_unlocked = true
        GROUP BY a.category
      `, [userId]);

      // Get score trends (last 10 gameweeks across all active leagues)
      const scoreTrendsResult = await query(`
        SELECT 
          gws.gameweek, gws.score, gws.created_at,
          ls.name as league_name
        FROM gameweek_scores gws
        JOIN division_standings ds ON gws.user_id = ds.user_id
        JOIN divisions d ON ds.division_id = d.id
        JOIN seasons s ON d.season_id = s.id AND s.is_current = true
        JOIN league_systems ls ON s.league_system_id = ls.id
        WHERE gws.user_id = $1
              AND (ls.is_public = true OR $1 = $2)
        ORDER BY gws.gameweek DESC
        LIMIT 50
      `, [userId, requesterId]);

      // Get comparative stats
      const comparativeStatsResult = await query(`
        SELECT 
          COUNT(*) as total_active_leagues,
          AVG(ds.total_score) as average_total_score,
          AVG(ds.average_score) as average_gw_score,
          AVG(ds.position::float / d.max_participants) as average_position_percentage,
          COUNT(CASE WHEN ds.position <= 3 THEN 1 END) as top_3_finishes,
          COUNT(CASE WHEN ds.position <= d.max_participants * 0.1 THEN 1 END) as top_10_percent_finishes
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        JOIN seasons s ON d.season_id = s.id
        JOIN league_systems ls ON s.league_system_id = ls.id
        WHERE ds.user_id = $1 AND ds.status = 'active'
              AND (ls.is_public = true OR $1 = $2)
      `, [userId, requesterId]);

      res.json({
        success: true,
        data: {
          user: userExists.rows[0],
          performance: performanceResult.rows,
          history: historyResult.rows,
          achievementStats: achievementStatsResult.rows,
          scoresTrends: scoreTrendsResult.rows,
          comparativeStats: comparativeStatsResult.rows[0] || {},
          metadata: {
            timeframe,
            generatedAt: new Date().toISOString()
          }
        }
      });

    } catch (error) {
      logger.error('Error getting user analytics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user analytics'
      });
    }
  }

  // Get system-wide analytics (admin only)
  async getSystemAnalytics(req, res) {
    try {
      // For now, we'll allow any authenticated user to see basic system stats
      // In production, you'd check for admin role

      // Get system overview
      const systemOverviewResult = await query(`
        SELECT 
          COUNT(DISTINCT u.id) as total_users,
          COUNT(DISTINCT ls.id) as total_leagues,
          COUNT(DISTINCT s.id) as total_seasons,
          COUNT(DISTINCT lm.id) as total_memberships,
          AVG(ls.current_participants) as avg_league_size
        FROM users u
        CROSS JOIN league_systems ls
        CROSS JOIN seasons s
        CROSS JOIN league_memberships lm
        WHERE u.is_active = true AND ls.status = 'active'
      `);

      // Get activity statistics
      const activityStatsResult = await query(`
        SELECT 
          DATE(created_at) as date,
          COUNT(*) as activity_count
        FROM member_activity_log
        WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `);

      // Get league creation trends
      const leagueCreationResult = await query(`
        SELECT 
          DATE_TRUNC('week', created_at) as week,
          COUNT(*) as leagues_created
        FROM league_systems
        WHERE created_at >= CURRENT_DATE - INTERVAL '12 weeks'
        GROUP BY DATE_TRUNC('week', created_at)
        ORDER BY week DESC
      `);

      // Get user registration trends
      const userRegistrationResult = await query(`
        SELECT 
          DATE_TRUNC('week', created_at) as week,
          COUNT(*) as users_registered
        FROM users
        WHERE created_at >= CURRENT_DATE - INTERVAL '12 weeks'
        GROUP BY DATE_TRUNC('week', created_at)
        ORDER BY week DESC
      `);

      // Get popular achievements
      const popularAchievementsResult = await query(`
        SELECT 
          a.name, a.description, a.category,
          COUNT(ua.user_id) as unlock_count,
          ROUND((COUNT(ua.user_id)::float / (SELECT COUNT(*) FROM users WHERE is_active = true)) * 100, 2) as unlock_percentage
        FROM achievements a
        LEFT JOIN user_achievements ua ON a.id = ua.achievement_id AND ua.is_unlocked = true
        GROUP BY a.id, a.name, a.description, a.category
        ORDER BY unlock_count DESC
        LIMIT 10
      `);

      res.json({
        success: true,
        data: {
          systemOverview: systemOverviewResult.rows[0] || {},
          activityStats: activityStatsResult.rows,
          leagueCreationTrends: leagueCreationResult.rows,
          userRegistrationTrends: userRegistrationResult.rows,
          popularAchievements: popularAchievementsResult.rows,
          metadata: {
            generatedAt: new Date().toISOString()
          }
        }
      });

    } catch (error) {
      logger.error('Error getting system analytics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get system analytics'
      });
    }
  }

  // Get division comparison analytics
  async getDivisionComparison(req, res) {
    try {
      const { leagueId } = req.params;
      const { seasonId } = req.query;

      // Verify access
      const hasAccess = await this.verifyLeagueAccess(req.user.id, leagueId);
      if (!hasAccess) {
        throw new AuthorizationError('Access denied');
      }

      // Get current season if not specified
      let targetSeasonId = seasonId;
      if (!seasonId) {
        const currentSeasonResult = await query(`
          SELECT id FROM seasons 
          WHERE league_system_id = $1 AND is_current = true
        `, [leagueId]);
        
        if (currentSeasonResult.rows.length > 0) {
          targetSeasonId = currentSeasonResult.rows[0].id;
        }
      }

      // Get detailed division comparison
      const comparisonResult = await query(`
        SELECT 
          d.id, d.name, d.tier_number, d.division_number,
          COUNT(ds.user_id) as member_count,
          AVG(ds.total_score) as avg_total_score,
          STDDEV(ds.total_score) as score_stddev,
          AVG(ds.gameweeks_played) as avg_gameweeks,
          AVG(ds.average_score) as avg_gw_score,
          MAX(ds.total_score) as max_score,
          MIN(ds.total_score) as min_score,
          PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ds.total_score) as median_score,
          COUNT(CASE WHEN ds.position <= 3 THEN 1 END) as promotion_candidates,
          COUNT(CASE WHEN ds.position >= 18 THEN 1 END) as relegation_candidates
        FROM divisions d
        LEFT JOIN division_standings ds ON d.id = ds.division_id AND ds.status = 'active'
        WHERE d.league_system_id = $1 AND d.season_id = $2
        GROUP BY d.id
        ORDER BY d.tier_number, d.division_number
      `, [leagueId, targetSeasonId]);

      // Get cross-division movement predictions
      const movementPredictionsResult = await query(`
        SELECT 
          from_tier,
          to_tier,
          COUNT(*) as predicted_moves,
          AVG(confidence_score) as avg_confidence
        FROM get_promotion_relegation_candidates($1, $2)
        WHERE movement_type IN ('promotion', 'relegation')
        GROUP BY from_tier, to_tier
        ORDER BY from_tier, to_tier
      `, [leagueId, targetSeasonId]);

      res.json({
        success: true,
        data: {
          divisionComparison: comparisonResult.rows,
          movementPredictions: movementPredictionsResult.rows,
          metadata: {
            leagueId,
            seasonId: targetSeasonId,
            generatedAt: new Date().toISOString()
          }
        }
      });

    } catch (error) {
      logger.error('Error getting division comparison:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get division comparison'
      });
    }
  }

  // Helper method to verify league access
  async verifyLeagueAccess(userId, leagueSystemId) {
    const result = await query(`
      SELECT ls.is_public,
             CASE WHEN lm.user_id IS NOT NULL THEN true ELSE false END as is_member
      FROM league_systems ls
      LEFT JOIN league_memberships lm ON ls.id = lm.league_system_id 
                                      AND lm.user_id = $1 
                                      AND lm.status = 'active'
      WHERE ls.id = $2
    `, [userId, leagueSystemId]);

    if (!result.rows.length) return false;

    const { is_public, is_member } = result.rows[0];
    return is_public || is_member;
  }
}

module.exports = new AnalyticsController();