const { query } = require('../config/database');
const FPLDataService = require('../services/fpl-data-service');
const logger = require('../utils/logger');
const { NotFoundError, ValidationError } = require('../middleware/errorHandler');

class FPLController {
  constructor() {
    this.fplDataService = new FPLDataService();
  }

  // Get current gameweek info
  async getCurrentGameweek(req, res) {
    try {
      const gameweekData = await this.fplDataService.getCurrentGameweek();
      
      res.json({
        success: true,
        data: gameweekData
      });

    } catch (error) {
      logger.error('Error getting current gameweek:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get gameweek data'
      });
    }
  }

  // Get player data with predictions
  async getPlayerData(req, res) {
    try {
      const { playerId } = req.params;
      const { includeStats = true, includePredictions = true } = req.query;

      if (!playerId) {
        throw new ValidationError('Player ID is required');
      }

      const playerData = await this.fplDataService.getPlayerData(
        playerId, 
        { includeStats: includeStats === 'true', includePredictions: includePredictions === 'true' }
      );

      if (!playerData) {
        throw new NotFoundError('Player');
      }

      res.json({
        success: true,
        data: playerData
      });

    } catch (error) {
      logger.error('Error getting player data:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get player data'
      });
    }
  }

  // Get fixture data
  async getFixtures(req, res) {
    try {
      const { gameweek, team } = req.query;
      
      const fixtures = await this.fplDataService.getFixtures({ gameweek, team });

      res.json({
        success: true,
        data: {
          fixtures
        }
      });

    } catch (error) {
      logger.error('Error getting fixtures:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get fixtures'
      });
    }
  }

  // Get AI recommendations
  async getAIRecommendations(req, res) {
    try {
      const userId = req.user.id;
      const { gameweek, budget, formation = '3-5-2' } = req.query;

      // Get user's FPL team ID
      const userResult = await query(`
        SELECT fpl_team_id FROM users WHERE id = $1
      `, [userId]);

      if (!userResult.rows.length || !userResult.rows[0].fpl_team_id) {
        return res.status(400).json({
          success: false,
          error: 'FPL team ID not found. Please update your profile with your FPL team ID.'
        });
      }

      const fplTeamId = userResult.rows[0].fpl_team_id;

      const recommendations = await this.fplDataService.getAIRecommendations({
        fplTeamId,
        gameweek,
        budget: budget ? parseFloat(budget) : undefined,
        formation
      });

      res.json({
        success: true,
        data: recommendations
      });

    } catch (error) {
      logger.error('Error getting AI recommendations:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get AI recommendations'
      });
    }
  }

  // Get team analysis
  async getTeamAnalysis(req, res) {
    try {
      const { fplTeamId } = req.params;
      const { gameweek } = req.query;

      if (!fplTeamId) {
        throw new ValidationError('FPL Team ID is required');
      }

      const analysis = await this.fplDataService.getTeamAnalysis(fplTeamId, { gameweek });

      res.json({
        success: true,
        data: analysis
      });

    } catch (error) {
      logger.error('Error getting team analysis:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get team analysis'
      });
    }
  }

  // Sync user's FPL scores
  async syncUserScores(req, res) {
    try {
      const userId = req.user.id;
      const { gameweek } = req.body;

      // Get user's FPL team ID
      const userResult = await query(`
        SELECT fpl_team_id FROM users WHERE id = $1
      `, [userId]);

      if (!userResult.rows.length || !userResult.rows[0].fpl_team_id) {
        return res.status(400).json({
          success: false,
          error: 'FPL team ID not found'
        });
      }

      const fplTeamId = userResult.rows[0].fpl_team_id;

      const syncResult = await this.fplDataService.syncGameweekScores([fplTeamId], gameweek);

      res.json({
        success: true,
        message: 'Scores synced successfully',
        data: syncResult
      });

    } catch (error) {
      logger.error('Error syncing user scores:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to sync scores'
      });
    }
  }

  // Get league FPL data
  async getLeagueFPLData(req, res) {
    try {
      const { leagueId } = req.params;
      const { gameweek } = req.query;

      // Verify user has access to league
      const hasAccess = await this.verifyLeagueAccess(req.user.id, leagueId);
      if (!hasAccess) {
        return res.status(403).json({
          success: false,
          error: 'Access denied'
        });
      }

      // Get all FPL team IDs in league
      const membersResult = await query(`
        SELECT u.id, u.username, u.fpl_team_id, u.fpl_team_name
        FROM league_memberships lm
        JOIN users u ON lm.user_id = u.id
        WHERE lm.league_system_id = $1 AND lm.status = 'active' AND u.fpl_team_id IS NOT NULL
      `, [leagueId]);

      const fplTeamIds = membersResult.rows.map(member => member.fpl_team_id);
      
      if (fplTeamIds.length === 0) {
        return res.json({
          success: true,
          data: { members: [], scores: [] }
        });
      }

      // Get FPL data for all teams
      const scoresData = await this.fplDataService.getMultipleTeamData(fplTeamIds, { gameweek });

      res.json({
        success: true,
        data: {
          members: membersResult.rows,
          scores: scoresData
        }
      });

    } catch (error) {
      logger.error('Error getting league FPL data:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get league FPL data'
      });
    }
  }

  // Get transfer suggestions
  async getTransferSuggestions(req, res) {
    try {
      const userId = req.user.id;
      const { budget, freeTransfers, wildcardActive = false } = req.query;

      // Get user's FPL team ID
      const userResult = await query(`
        SELECT fpl_team_id FROM users WHERE id = $1
      `, [userId]);

      if (!userResult.rows.length || !userResult.rows[0].fpl_team_id) {
        return res.status(400).json({
          success: false,
          error: 'FPL team ID not found'
        });
      }

      const fplTeamId = userResult.rows[0].fpl_team_id;

      const suggestions = await this.fplDataService.getTransferSuggestions({
        fplTeamId,
        budget: budget ? parseFloat(budget) : undefined,
        freeTransfers: freeTransfers ? parseInt(freeTransfers) : undefined,
        wildcardActive: wildcardActive === 'true'
      });

      res.json({
        success: true,
        data: suggestions
      });

    } catch (error) {
      logger.error('Error getting transfer suggestions:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get transfer suggestions'
      });
    }
  }

  // Get FPL standings
  async getFPLStandings(req, res) {
    try {
      const { leagueType = 'overall', limit = 100 } = req.query;
      
      const standings = await this.fplDataService.getFPLStandings({
        leagueType,
        limit: parseInt(limit)
      });

      res.json({
        success: true,
        data: standings
      });

    } catch (error) {
      logger.error('Error getting FPL standings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get FPL standings'
      });
    }
  }

  // Helper methods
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

module.exports = new FPLController();