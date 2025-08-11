const { query, transaction } = require('../config/database');
const logger = require('../utils/logger');
const NotificationService = require('./notification-service');

class PromotionRelegationService {
  constructor() {
    this.notificationService = new NotificationService();
  }

  // Calculate promotion and relegation for all divisions in a league system
  async processSeasonEnd(leagueSystemId, seasonId) {
    try {
      logger.info(`Starting promotion/relegation processing for league ${leagueSystemId}, season ${seasonId}`);
      
      const movements = await transaction([
        // Lock tables to prevent concurrent modifications
        { text: 'LOCK TABLE division_standings IN EXCLUSIVE MODE' },
        { text: 'LOCK TABLE promotion_relegation_history IN EXCLUSIVE MODE' }
      ]);

      // Get all divisions ordered by tier (highest tier first)
      const divisionsResult = await query(`
        SELECT d.*, ls.promotion_spots, ls.relegation_spots
        FROM divisions d
        JOIN league_systems ls ON d.league_system_id = ls.id
        WHERE d.league_system_id = $1 AND d.season_id = $2
        ORDER BY d.tier_number ASC, d.division_number ASC
      `, [leagueSystemId, seasonId]);

      const divisions = divisionsResult.rows;
      const movements = [];

      // Process each division
      for (const division of divisions) {
        const divisionMovements = await this.processDivisionMovements(division, seasonId);
        movements.push(...divisionMovements);
      }

      // Record all movements in history
      await this.recordMovementsHistory(movements, leagueSystemId, seasonId);

      // Send notifications
      await this.sendPromotionRelegationNotifications(movements);

      // Update season summary
      await this.updateSeasonSummary(leagueSystemId, seasonId, movements);

      logger.info(`Promotion/relegation processing completed. ${movements.length} movements recorded`);
      return movements;

    } catch (error) {
      logger.error('Error processing season end promotion/relegation:', error);
      throw error;
    }
  }

  // Process movements for a single division
  async processDivisionMovements(division, seasonId) {
    try {
      const movements = [];

      // Get final standings for this division
      const standingsResult = await query(`
        SELECT ds.*, u.username, u.fpl_team_name
        FROM division_standings ds
        JOIN users u ON ds.user_id = u.id
        WHERE ds.division_id = $1 AND ds.season_id = $2
        ORDER BY ds.points DESC, ds.total_score DESC
      `, [division.id, seasonId]);

      const standings = standingsResult.rows;

      // Update final positions
      for (let i = 0; i < standings.length; i++) {
        await query(`
          UPDATE division_standings 
          SET position = $1, updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `, [i + 1, standings[i].id]);
      }

      // Determine promotions (if not top tier)
      if (!division.is_top_tier && division.promotion_spots > 0) {
        const promoted = standings.slice(0, division.promotion_spots);
        for (const standing of promoted) {
          movements.push({
            userId: standing.user_id,
            username: standing.username,
            teamName: standing.fpl_team_name,
            fromDivisionId: division.id,
            fromTier: division.tier_number,
            toTier: division.tier_number - 1,
            fromDivisionName: division.name,
            position: standing.position,
            points: standing.points,
            totalScore: standing.total_score,
            movementType: 'promotion',
            wasAutomatic: true
          });
        }
      }

      // Determine relegations (if not bottom tier)
      if (!division.is_bottom_tier && division.relegation_spots > 0) {
        const relegated = standings.slice(-division.relegation_spots);
        for (const standing of relegated) {
          movements.push({
            userId: standing.user_id,
            username: standing.username,
            teamName: standing.fpl_team_name,
            fromDivisionId: division.id,
            fromTier: division.tier_number,
            toTier: division.tier_number + 1,
            fromDivisionName: division.name,
            position: standing.position,
            points: standing.points,
            totalScore: standing.total_score,
            movementType: 'relegation',
            wasAutomatic: true
          });
        }
      }

      // Process playoff qualifications if configured
      if (division.playoff_spots > 0) {
        await this.processPlayoffQualifications(division, standings, seasonId);
      }

      return movements;

    } catch (error) {
      logger.error(`Error processing division movements for ${division.name}:`, error);
      throw error;
    }
  }

  // Process playoff qualifications
  async processPlayoffQualifications(division, standings, seasonId) {
    try {
      const playoffStart = division.promotion_spots;
      const playoffEnd = playoffStart + division.playoff_spots;
      const playoffQualifiers = standings.slice(playoffStart, playoffEnd);

      if (playoffQualifiers.length === 0) return;

      // Create playoff record
      const playoffResult = await query(`
        INSERT INTO playoffs (
          league_system_id, season_id, division_id, playoff_type,
          target_tier, format, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
      `, [
        division.league_system_id,
        seasonId,
        division.id,
        'promotion_playoff',
        division.tier_number - 1,
        'head_to_head',
        'pending'
      ]);

      const playoffId = playoffResult.rows[0].id;

      // Add playoff participants
      for (const qualifier of playoffQualifiers) {
        await query(`
          INSERT INTO playoff_participants (
            playoff_id, user_id, division_standing_id,
            qualifying_position, qualifying_points
          ) VALUES ($1, $2, $3, $4, $5)
        `, [
          playoffId,
          qualifier.user_id,
          qualifier.id,
          qualifier.position,
          qualifier.points
        ]);

        // Send playoff qualification notification
        await this.notificationService.sendNotification({
          userId: qualifier.user_id,
          type: 'playoff_qualification',
          title: 'Playoff Qualification! 🔥',
          message: `You've qualified for the promotion playoffs! The battle begins soon.`,
          data: {
            playoffId,
            division: division.name,
            position: qualifier.position
          }
        });
      }

      logger.info(`Created promotion playoff for ${division.name} with ${playoffQualifiers.length} participants`);

    } catch (error) {
      logger.error('Error processing playoff qualifications:', error);
      throw error;
    }
  }

  // Record all movements in history table
  async recordMovementsHistory(movements, leagueSystemId, seasonId) {
    try {
      const queries = movements.map(movement => ({
        text: `
          INSERT INTO promotion_relegation_history (
            user_id, league_system_id, season_id, from_division_id,
            from_tier, to_tier, from_division_name, movement_type,
            final_position, final_points, total_score, was_automatic
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `,
        params: [
          movement.userId,
          leagueSystemId,
          seasonId,
          movement.fromDivisionId,
          movement.fromTier,
          movement.toTier,
          movement.fromDivisionName,
          movement.movementType,
          movement.position,
          movement.points,
          movement.totalScore,
          movement.wasAutomatic
        ]
      }));

      await transaction(queries);
      logger.info(`Recorded ${movements.length} movements in history`);

    } catch (error) {
      logger.error('Error recording movements history:', error);
      throw error;
    }
  }

  // Send notifications for promotions and relegations
  async sendPromotionRelegationNotifications(movements) {
    try {
      const notifications = movements.map(movement => {
        if (movement.movementType === 'promotion') {
          return {
            userId: movement.userId,
            type: 'promotion',
            title: 'Congratulations! 🎉',
            message: `You've been promoted! Well done on finishing ${this.getOrdinalNumber(movement.position)} in ${movement.fromDivisionName}.`,
            priority: 'high',
            data: {
              fromTier: movement.fromTier,
              toTier: movement.toTier,
              position: movement.position,
              points: movement.points
            }
          };
        } else {
          return {
            userId: movement.userId,
            type: 'relegation',
            title: 'Season Update',
            message: `You've been relegated after finishing ${this.getOrdinalNumber(movement.position)} in ${movement.fromDivisionName}. Time for a comeback!`,
            priority: 'normal',
            data: {
              fromTier: movement.fromTier,
              toTier: movement.toTier,
              position: movement.position,
              points: movement.points
            }
          };
        }
      });

      // Send all notifications
      await Promise.all(notifications.map(notification => 
        this.notificationService.sendNotification(notification)
      ));

      logger.info(`Sent ${notifications.length} promotion/relegation notifications`);

    } catch (error) {
      logger.error('Error sending promotion/relegation notifications:', error);
      // Don't throw - notifications are not critical for the process
    }
  }

  // Update season summary for all affected users
  async updateSeasonSummary(leagueSystemId, seasonId, movements) {
    try {
      // Get all users in the league system for this season
      const usersResult = await query(`
        SELECT DISTINCT ds.user_id, ds.division_id, ds.position, ds.points, 
               ds.total_score, ds.average_score, ds.gameweeks_played,
               ds.highest_score, ds.lowest_score, d.tier_number
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        WHERE d.league_system_id = $1 AND d.season_id = $2
      `, [leagueSystemId, seasonId]);

      const users = usersResult.rows;

      for (const user of users) {
        const movement = movements.find(m => m.userId === user.user_id);
        const movementType = movement ? movement.movementType : 'stayed';
        const wasPromoted = movementType === 'promotion';
        const wasRelegated = movementType === 'relegation';

        // Calculate overall rank in league
        const rankResult = await query(`
          SELECT COUNT(*) + 1 as rank
          FROM division_standings ds1
          JOIN divisions d1 ON ds1.division_id = d1.id
          WHERE d1.league_system_id = $1 AND d1.season_id = $2
          AND (d1.tier_number < $3 OR (d1.tier_number = $3 AND ds1.points > $4))
        `, [leagueSystemId, seasonId, user.tier_number, user.points]);

        const overallRank = rankResult.rows[0].rank;

        // Insert or update season summary
        await query(`
          INSERT INTO season_summary (
            user_id, league_system_id, season_id, final_division_id,
            final_tier, final_position, final_points, total_score,
            average_score, gameweeks_played, highest_score, lowest_score,
            movement_type, was_promoted, was_relegated, rank_in_league
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          ON CONFLICT (user_id, league_system_id, season_id) 
          DO UPDATE SET
            final_tier = EXCLUDED.final_tier,
            final_position = EXCLUDED.final_position,
            final_points = EXCLUDED.final_points,
            total_score = EXCLUDED.total_score,
            average_score = EXCLUDED.average_score,
            gameweeks_played = EXCLUDED.gameweeks_played,
            highest_score = EXCLUDED.highest_score,
            lowest_score = EXCLUDED.lowest_score,
            movement_type = EXCLUDED.movement_type,
            was_promoted = EXCLUDED.was_promoted,
            was_relegated = EXCLUDED.was_relegated,
            rank_in_league = EXCLUDED.rank_in_league,
            updated_at = CURRENT_TIMESTAMP
        `, [
          user.user_id, leagueSystemId, seasonId, user.division_id,
          user.tier_number, user.position, user.points, user.total_score,
          user.average_score, user.gameweeks_played, user.highest_score, 
          user.lowest_score, movementType, wasPromoted, wasRelegated, overallRank
        ]);
      }

      logger.info(`Updated season summary for ${users.length} users`);

    } catch (error) {
      logger.error('Error updating season summary:', error);
      throw error;
    }
  }

  // Get promotion/relegation candidates for a division
  async getPromotionRelegationCandidates(leagueSystemId, seasonId = null) {
    try {
      const candidatesResult = await query(`
        SELECT * FROM get_promotion_relegation_candidates($1, $2)
      `, [leagueSystemId, seasonId]);

      return candidatesResult.rows;

    } catch (error) {
      logger.error('Error getting promotion/relegation candidates:', error);
      throw error;
    }
  }

  // Get movement history for a user
  async getUserMovementHistory(userId, leagueSystemId = null) {
    try {
      let query_text = `
        SELECT prh.*, ls.name as league_name, s.name as season_name
        FROM promotion_relegation_history prh
        JOIN league_systems ls ON prh.league_system_id = ls.id
        JOIN seasons s ON prh.season_id = s.id
        WHERE prh.user_id = $1
      `;
      let params = [userId];

      if (leagueSystemId) {
        query_text += ' AND prh.league_system_id = $2';
        params.push(leagueSystemId);
      }

      query_text += ' ORDER BY prh.created_at DESC';

      const historyResult = await query(query_text, params);
      return historyResult.rows;

    } catch (error) {
      logger.error('Error getting user movement history:', error);
      throw error;
    }
  }

  // Create new season divisions based on previous season movements
  async createNewSeasonDivisions(leagueSystemId, newSeasonId, previousSeasonId) {
    try {
      logger.info(`Creating new season divisions for league ${leagueSystemId}`);

      // Get league system details
      const leagueResult = await query(`
        SELECT * FROM league_systems WHERE id = $1
      `, [leagueSystemId]);

      const league = leagueResult.rows[0];
      if (!league) {
        throw new Error('League system not found');
      }

      // Create divisions for new season (same structure as previous)
      const divisionsResult = await query(`
        SELECT * FROM divisions 
        WHERE league_system_id = $1 AND season_id = $2
        ORDER BY tier_number, division_number
      `, [leagueSystemId, previousSeasonId]);

      const previousDivisions = divisionsResult.rows;
      const newDivisionIds = new Map();

      // Create new divisions
      for (const prevDiv of previousDivisions) {
        const newDivResult = await query(`
          INSERT INTO divisions (
            league_system_id, season_id, name, tier, tier_number, division_number,
            max_participants, promotion_spots, relegation_spots, playoff_spots,
            is_top_tier, is_bottom_tier
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          RETURNING id
        `, [
          leagueSystemId, newSeasonId, prevDiv.name, prevDiv.tier, prevDiv.tier_number,
          prevDiv.division_number, prevDiv.max_participants, prevDiv.promotion_spots,
          prevDiv.relegation_spots, prevDiv.playoff_spots, prevDiv.is_top_tier, prevDiv.is_bottom_tier
        ]);

        newDivisionIds.set(`${prevDiv.tier_number}-${prevDiv.division_number}`, newDivResult.rows[0].id);
      }

      // Get all movements from previous season
      const movementsResult = await query(`
        SELECT * FROM promotion_relegation_history 
        WHERE league_system_id = $1 AND season_id = $2
      `, [leagueSystemId, previousSeasonId]);

      const movements = movementsResult.rows;

      // Place users in new divisions based on movements
      const activeUsers = await query(`
        SELECT DISTINCT ds.user_id, d.tier_number, d.division_number
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        WHERE d.league_system_id = $1 AND d.season_id = $2
        AND ds.status = 'active'
      `, [leagueSystemId, previousSeasonId]);

      for (const user of activeUsers.rows) {
        const movement = movements.find(m => m.user_id === user.user_id);
        let targetTier = user.tier_number;

        if (movement) {
          targetTier = movement.to_tier || movement.from_tier;
        }

        // Find appropriate division in target tier (distribute evenly)
        const targetDivisionId = newDivisionIds.get(`${targetTier}-1`); // For simplicity, using division 1

        if (targetDivisionId) {
          await query(`
            INSERT INTO division_standings (
              division_id, user_id, season_id, position, points, total_score,
              gameweeks_played, average_score, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `, [
            targetDivisionId, user.user_id, newSeasonId, 0, 0, 0, 0, 0, 'active'
          ]);
        }
      }

      logger.info(`Successfully created new season divisions and placed ${activeUsers.rows.length} users`);
      return newDivisionIds;

    } catch (error) {
      logger.error('Error creating new season divisions:', error);
      throw error;
    }
  }

  // Utility function to get ordinal numbers (1st, 2nd, 3rd, etc.)
  getOrdinalNumber(number) {
    const suffixes = ["th", "st", "nd", "rd"];
    const value = number % 100;
    return number + (suffixes[(value - 20) % 10] || suffixes[value] || suffixes[0]);
  }

  // Get league standings with movement indicators
  async getLeagueStandingsWithMovements(leagueSystemId, seasonId) {
    try {
      const standingsResult = await query(`
        SELECT 
          ls.*,
          CASE 
            WHEN d.tier_number = 1 AND ls.position > (20 - d.relegation_spots) THEN 'relegation'
            WHEN d.tier_number > 1 AND d.tier_number < 5 AND ls.position <= d.promotion_spots THEN 'promotion'
            WHEN d.tier_number > 1 AND d.tier_number < 5 AND ls.position > (20 - d.relegation_spots) THEN 'relegation'
            WHEN d.tier_number = 5 AND ls.position <= d.promotion_spots THEN 'promotion'
            WHEN d.promotion_spots > 0 AND ls.position <= (d.promotion_spots + d.playoff_spots) THEN 'playoff'
            ELSE 'safe'
          END as movement_indicator
        FROM league_standings_view ls
        JOIN divisions d ON ls.division_id = (
          SELECT id FROM divisions 
          WHERE tier_number = ls.tier_number 
          AND league_system_id = $1 AND season_id = $2 
          LIMIT 1
        )
        WHERE ls.league_system_id = $1 AND ls.season_id = $2
        ORDER BY ls.overall_rank
      `, [leagueSystemId, seasonId]);

      return standingsResult.rows;

    } catch (error) {
      logger.error('Error getting league standings with movements:', error);
      throw error;
    }
  }
}

module.exports = PromotionRelegationService;