const { query, transaction } = require('../config/database');
const PromotionRelegationService = require('../services/promotion-relegation-service');
const NotificationService = require('../services/notification-service');
const logger = require('../utils/logger');

class LeaguesController {
  constructor() {
    this.promotionRelegationService = new PromotionRelegationService();
    this.notificationService = new NotificationService();
  }

  // Get all public leagues with pagination
  async getPublicLeagues(req, res) {
    try {
      const { page = 1, limit = 20, search = '', status = 'active' } = req.query;
      const offset = (page - 1) * limit;

      let whereClause = 'WHERE ls.is_public = true';
      let params = [];
      let paramIndex = 1;

      if (status !== 'all') {
        whereClause += ` AND ls.status = $${paramIndex}`;
        params.push(status);
        paramIndex++;
      }

      if (search) {
        whereClause += ` AND (ls.name ILIKE $${paramIndex} OR ls.description ILIKE $${paramIndex})`;
        params.push(`%${search}%`);
        paramIndex++;
      }

      // Get leagues with owner info
      const leaguesResult = await query(`
        SELECT 
          ls.id, ls.name, ls.description, ls.max_participants, 
          ls.current_participants, ls.divisions_count, ls.status,
          ls.promotion_spots, ls.relegation_spots, ls.entry_fee,
          ls.join_code, ls.created_at,
          u.username as owner_username,
          u.first_name as owner_first_name,
          u.last_name as owner_last_name
        FROM league_systems ls
        JOIN users u ON ls.owner_id = u.id
        ${whereClause}
        ORDER BY ls.created_at DESC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `, [...params, limit, offset]);

      // Get total count
      const countResult = await query(`
        SELECT COUNT(*) FROM league_systems ls
        ${whereClause}
      `, params);

      const total = parseInt(countResult.rows[0].count);
      const totalPages = Math.ceil(total / limit);

      res.json({
        success: true,
        data: {
          leagues: leaguesResult.rows,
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
      logger.error('Error getting public leagues:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get leagues'
      });
    }
  }

  // Get user's leagues
  async getUserLeagues(req, res) {
    try {
      const userId = req.user.id;

      const leaguesResult = await query(`
        SELECT 
          ls.id, ls.name, ls.description, ls.status,
          ls.current_participants, ls.divisions_count,
          lm.role, lm.joined_at, lm.status as membership_status,
          s.name as current_season_name, s.id as current_season_id
        FROM league_memberships lm
        JOIN league_systems ls ON lm.league_system_id = ls.id
        LEFT JOIN seasons s ON ls.id = s.league_system_id AND s.is_current = true
        WHERE lm.user_id = $1 AND lm.status IN ('active', 'pending')
        ORDER BY lm.joined_at DESC
      `, [userId]);

      res.json({
        success: true,
        data: {
          leagues: leaguesResult.rows
        }
      });

    } catch (error) {
      logger.error('Error getting user leagues:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user leagues'
      });
    }
  }

  // Create new league
  async createLeague(req, res) {
    try {
      const userId = req.user.id;
      const {
        name,
        description,
        maxParticipants = 100,
        divisionsCount = 5,
        promotionSpots = 3,
        relegationSpots = 3,
        isPublic = true,
        entryFee = 0,
        seasonStartDate,
        seasonEndDate,
        fplSeasonStart = 1,
        fplSeasonEnd = 38
      } = req.body;

      // Validate required fields
      if (!name) {
        return res.status(400).json({
          success: false,
          error: 'League name is required'
        });
      }

      // Generate unique join code
      const joinCode = this.generateJoinCode();

      // Create league and initial season in transaction
      const result = await transaction([
        // Create league system
        {
          text: `
            INSERT INTO league_systems (
              name, description, owner_id, max_participants, divisions_count,
              promotion_spots, relegation_spots, is_public, entry_fee, join_code
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING id
          `,
          params: [
            name, description, userId, maxParticipants, divisionsCount,
            promotionSpots, relegationSpots, isPublic, entryFee, joinCode
          ]
        },
        // Create initial season
        {
          text: `
            INSERT INTO seasons (
              league_system_id, season_number, name, start_date, end_date,
              fpl_season_start, fpl_season_end, is_current, status
            ) VALUES ($1, 1, $2, $3, $4, $5, $6, true, 'upcoming')
            RETURNING id
          `,
          params: [
            null, // Will be replaced with league system ID
            'Season 1',
            seasonStartDate || new Date(),
            seasonEndDate,
            fplSeasonStart,
            fplSeasonEnd
          ]
        }
      ]);

      const leagueSystemId = result[0].rows[0].id;
      
      // Update season with league system ID
      await query(`
        UPDATE seasons SET league_system_id = $1 
        WHERE id = $2
      `, [leagueSystemId, result[1].rows[0].id]);

      const seasonId = result[1].rows[0].id;

      // Create divisions
      await this.createInitialDivisions(leagueSystemId, seasonId, divisionsCount);

      // Add owner as member
      await query(`
        INSERT INTO league_memberships (league_system_id, user_id, role, status)
        VALUES ($1, $2, 'owner', 'active')
      `, [leagueSystemId, userId]);

      logger.info(`League created: ${name} by ${req.user.username}`);

      res.status(201).json({
        success: true,
        message: 'League created successfully',
        data: {
          leagueId: leagueSystemId,
          seasonId,
          joinCode
        }
      });

    } catch (error) {
      logger.error('Error creating league:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to create league'
      });
    }
  }

  // Join league by code
  async joinLeague(req, res) {
    try {
      const userId = req.user.id;
      const { joinCode } = req.body;

      if (!joinCode) {
        return res.status(400).json({
          success: false,
          error: 'Join code is required'
        });
      }

      // Find league by join code
      const leagueResult = await query(`
        SELECT id, name, max_participants, current_participants, status, is_public
        FROM league_systems 
        WHERE join_code = $1 AND status = 'active'
      `, [joinCode]);

      if (!leagueResult.rows.length) {
        return res.status(404).json({
          success: false,
          error: 'Invalid join code'
        });
      }

      const league = leagueResult.rows[0];

      // Check if already a member
      const existingMembership = await query(`
        SELECT status FROM league_memberships 
        WHERE league_system_id = $1 AND user_id = $2
      `, [league.id, userId]);

      if (existingMembership.rows.length > 0) {
        const status = existingMembership.rows[0].status;
        if (status === 'active') {
          return res.status(409).json({
            success: false,
            error: 'You are already a member of this league'
          });
        } else if (status === 'pending') {
          return res.status(409).json({
            success: false,
            error: 'Your membership request is pending approval'
          });
        }
      }

      // Check capacity
      if (league.current_participants >= league.max_participants) {
        return res.status(409).json({
          success: false,
          error: 'League is at maximum capacity'
        });
      }

      // Add membership
      await query(`
        INSERT INTO league_memberships (league_system_id, user_id, role, status)
        VALUES ($1, $2, 'member', 'active')
        ON CONFLICT (league_system_id, user_id) 
        DO UPDATE SET status = 'active', joined_at = CURRENT_TIMESTAMP
      `, [league.id, userId]);

      // Update participant count
      await query(`
        UPDATE league_systems 
        SET current_participants = current_participants + 1
        WHERE id = $1
      `, [league.id]);

      // Place user in appropriate division
      await this.placeUserInDivision(league.id, userId);

      // Send welcome notification
      await this.notificationService.sendNotification({
        userId,
        type: 'league_invitation',
        title: 'Welcome to the League! 🎉',
        message: `You've successfully joined "${league.name}". Good luck in your division!`,
        leagueSystemId: league.id
      });

      logger.info(`User ${req.user.username} joined league: ${league.name}`);

      res.json({
        success: true,
        message: 'Successfully joined league',
        data: {
          leagueName: league.name,
          leagueId: league.id
        }
      });

    } catch (error) {
      logger.error('Error joining league:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to join league'
      });
    }
  }

  // Get league details
  async getLeague(req, res) {
    try {
      const { leagueId } = req.params;
      const userId = req.user.id;

      // Get league details
      const leagueResult = await query(`
        SELECT 
          ls.*, u.username as owner_username,
          u.first_name as owner_first_name,
          u.last_name as owner_last_name,
          s.id as current_season_id, s.name as current_season_name,
          s.start_date, s.end_date, s.status as season_status
        FROM league_systems ls
        JOIN users u ON ls.owner_id = u.id
        LEFT JOIN seasons s ON ls.id = s.league_system_id AND s.is_current = true
        WHERE ls.id = $1
      `, [leagueId]);

      if (!leagueResult.rows.length) {
        return res.status(404).json({
          success: false,
          error: 'League not found'
        });
      }

      const league = leagueResult.rows[0];

      // Check if user has access (member or public league)
      const membershipResult = await query(`
        SELECT role, status FROM league_memberships 
        WHERE league_system_id = $1 AND user_id = $2
      `, [leagueId, userId]);

      const isMember = membershipResult.rows.length > 0 && membershipResult.rows[0].status === 'active';
      const userRole = isMember ? membershipResult.rows[0].role : null;

      if (!league.is_public && !isMember) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to private league'
        });
      }

      // Get divisions
      const divisionsResult = await query(`
        SELECT d.*, COUNT(ds.user_id) as current_members
        FROM divisions d
        LEFT JOIN division_standings ds ON d.id = ds.division_id AND ds.status = 'active'
        WHERE d.league_system_id = $1 AND d.season_id = $2
        GROUP BY d.id
        ORDER BY d.tier_number, d.division_number
      `, [leagueId, league.current_season_id]);

      // Get recent activity
      const activityResult = await query(`
        SELECT mal.action, mal.details, mal.created_at, u.username
        FROM member_activity_log mal
        JOIN users u ON mal.user_id = u.id
        WHERE mal.league_system_id = $1
        ORDER BY mal.created_at DESC
        LIMIT 10
      `, [leagueId]);

      res.json({
        success: true,
        data: {
          league: {
            ...league,
            userRole,
            isMember
          },
          divisions: divisionsResult.rows,
          recentActivity: activityResult.rows
        }
      });

    } catch (error) {
      logger.error('Error getting league details:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get league details'
      });
    }
  }

  // Get league standings
  async getLeagueStandings(req, res) {
    try {
      const { leagueId } = req.params;
      const { seasonId } = req.query;

      // Verify access
      const hasAccess = await this.verifyLeagueAccess(req.user.id, leagueId);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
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

      // Get standings using view
      const standingsResult = await query(`
        SELECT * FROM league_standings_view
        WHERE league_system_id = $1 AND season_id = $2
        ORDER BY overall_rank
      `, [leagueId, targetSeasonId]);

      // Get promotion/relegation candidates
      const candidatesResult = await query(`
        SELECT * FROM get_promotion_relegation_candidates($1, $2)
      `, [leagueId, targetSeasonId]);

      res.json({
        success: true,
        data: {
          standings: standingsResult.rows,
          promotionRelegationCandidates: candidatesResult.rows
        }
      });

    } catch (error) {
      logger.error('Error getting league standings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get league standings'
      });
    }
  }

  // Get division standings
  async getDivisionStandings(req, res) {
    try {
      const { leagueId, divisionId } = req.params;

      // Verify access
      const hasAccess = await this.verifyLeagueAccess(req.user.id, leagueId);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }

      // Get division info
      const divisionResult = await query(`
        SELECT d.*, s.name as season_name
        FROM divisions d
        JOIN seasons s ON d.season_id = s.id
        WHERE d.id = $1 AND d.league_system_id = $2
      `, [divisionId, leagueId]);

      if (!divisionResult.rows.length) {
        return res.status(404).json({
          success: false,
          error: 'Division not found'
        });
      }

      const division = divisionResult.rows[0];

      // Get standings
      const standingsResult = await query(`
        SELECT 
          ds.*, u.username, u.fpl_team_name, u.first_name, u.last_name,
          CASE 
            WHEN ds.position <= $3 AND NOT $4 THEN 'promotion'
            WHEN ds.position > (20 - $5) AND NOT $6 THEN 'relegation'
            ELSE 'safe'
          END as movement_status
        FROM division_standings ds
        JOIN users u ON ds.user_id = u.id
        WHERE ds.division_id = $1 AND ds.status = 'active'
        ORDER BY ds.position
      `, [
        divisionId, 
        division.promotion_spots, 
        division.is_top_tier,
        division.relegation_spots,
        division.is_bottom_tier
      ]);

      res.json({
        success: true,
        data: {
          division,
          standings: standingsResult.rows
        }
      });

    } catch (error) {
      logger.error('Error getting division standings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get division standings'
      });
    }
  }

  // Leave league
  async leaveLeague(req, res) {
    try {
      const userId = req.user.id;
      const { leagueId } = req.params;

      // Check if user is owner
      const leagueResult = await query(`
        SELECT owner_id, name FROM league_systems WHERE id = $1
      `, [leagueId]);

      if (!leagueResult.rows.length) {
        return res.status(404).json({
          success: false,
          error: 'League not found'
        });
      }

      if (leagueResult.rows[0].owner_id === userId) {
        return res.status(400).json({
          success: false,
          error: 'League owners cannot leave their leagues. Transfer ownership first.'
        });
      }

      // Remove membership
      await transaction([
        {
          text: `
            UPDATE league_memberships 
            SET status = 'left', left_at = CURRENT_TIMESTAMP
            WHERE league_system_id = $1 AND user_id = $2
          `,
          params: [leagueId, userId]
        },
        {
          text: `
            UPDATE division_standings 
            SET status = 'inactive'
            WHERE user_id = $1 AND division_id IN (
              SELECT id FROM divisions WHERE league_system_id = $2
            )
          `,
          params: [userId, leagueId]
        },
        {
          text: `
            UPDATE league_systems 
            SET current_participants = current_participants - 1
            WHERE id = $1
          `,
          params: [leagueId]
        }
      ]);

      // Log activity
      await query(`
        INSERT INTO member_activity_log (league_system_id, user_id, action, details)
        VALUES ($1, $2, 'left', '{"reason": "user_initiated"}')
      `, [leagueId, userId]);

      logger.info(`User ${req.user.username} left league: ${leagueResult.rows[0].name}`);

      res.json({
        success: true,
        message: 'Successfully left league'
      });

    } catch (error) {
      logger.error('Error leaving league:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to leave league'
      });
    }
  }

  // Helper methods

  generateJoinCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  async createInitialDivisions(leagueSystemId, seasonId, divisionsCount) {
    const divisionTiers = [
      { name: 'Premier Division', tier: 'premier', tier_number: 1 },
      { name: 'Championship', tier: 'championship', tier_number: 2 },
      { name: 'League One', tier: 'league_one', tier_number: 3 },
      { name: 'League Two', tier: 'league_two', tier_number: 4 },
      { name: 'Conference', tier: 'conference', tier_number: 5 }
    ];

    const queries = [];
    
    for (let i = 0; i < Math.min(divisionsCount, divisionTiers.length); i++) {
      const div = divisionTiers[i];
      queries.push({
        text: `
          INSERT INTO divisions (
            league_system_id, season_id, name, tier, tier_number, division_number,
            max_participants, promotion_spots, relegation_spots,
            is_top_tier, is_bottom_tier
          ) VALUES ($1, $2, $3, $4, $5, 1, 20, 3, 3, $6, $7)
        `,
        params: [
          leagueSystemId, seasonId, div.name, div.tier, div.tier_number,
          i === 0, i === divisionsCount - 1
        ]
      });
    }

    await transaction(queries);
  }

  async placeUserInDivision(leagueSystemId, userId) {
    // Get current season
    const seasonResult = await query(`
      SELECT id FROM seasons 
      WHERE league_system_id = $1 AND is_current = true
    `, [leagueSystemId]);

    if (!seasonResult.rows.length) return;

    const seasonId = seasonResult.rows[0].id;

    // Find division with space (starting from lowest tier)
    const divisionResult = await query(`
      SELECT d.id
      FROM divisions d
      LEFT JOIN division_standings ds ON d.id = ds.division_id AND ds.status = 'active'
      WHERE d.league_system_id = $1 AND d.season_id = $2
      GROUP BY d.id, d.tier_number, d.max_participants
      HAVING COUNT(ds.user_id) < d.max_participants
      ORDER BY d.tier_number DESC
      LIMIT 1
    `, [leagueSystemId, seasonId]);

    if (divisionResult.rows.length > 0) {
      const divisionId = divisionResult.rows[0].id;
      
      await query(`
        INSERT INTO division_standings (
          division_id, user_id, season_id, position, points, total_score,
          gameweeks_played, average_score, status
        ) VALUES ($1, $2, $3, 999, 0, 0, 0, 0, 'active')
      `, [divisionId, userId, seasonId]);
    }
  }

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

module.exports = new LeaguesController();