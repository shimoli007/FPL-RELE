const axios = require('axios');
const { query } = require('../config/database');
const { getMCPClient } = require('./mcp-client');
const logger = require('../utils/logger');

class FPLDataService {
  constructor() {
    this.fplApiBase = process.env.FPL_API_BASE_URL || 'https://fantasy.premierleague.com/api';
    this.pythonMLService = process.env.PYTHON_ML_SERVICE_URL || 'http://localhost:8001';
    this.cache = new Map();
    this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
    
    // Get MCP client for Python server integration
    try {
      this.mcpClient = getMCPClient();
    } catch (error) {
      logger.warn('MCP Client not available, falling back to direct API calls');
      this.mcpClient = null;
    }
  }

  // Get current FPL gameweek
  async getCurrentGameweek() {
    try {
      const cacheKey = 'current_gameweek';
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      let gameweekInfo;

      // Try MCP server first, fallback to direct API
      if (this.mcpClient) {
        try {
          gameweekInfo = await this.mcpClient.getCurrentGameweek();
          logger.debug('Retrieved current gameweek from MCP server');
        } catch (mcpError) {
          logger.warn('MCP getCurrentGameweek failed, falling back to direct API:', mcpError.message);
        }
      }

      // Fallback to direct FPL API
      if (!gameweekInfo) {
        const response = await axios.get(`${this.fplApiBase}/bootstrap-static/`, {
          timeout: 10000,
          headers: {
            'User-Agent': 'FPL-Mobile-App/1.0'
          }
        });

        const events = response.data.events;
        const currentEvent = events.find(event => event.is_current) || events.find(event => event.is_next);
        
        gameweekInfo = {
          id: currentEvent?.id || 1,
          name: currentEvent?.name || 'Gameweek 1',
          deadline_time: currentEvent?.deadline_time,
          is_current: currentEvent?.is_current || false,
          is_next: currentEvent?.is_next || false,
          finished: currentEvent?.finished || false,
          data_checked: currentEvent?.data_checked || false
        };
      }

      this.setCache(cacheKey, gameweekInfo);
      return gameweekInfo;

    } catch (error) {
      logger.error('Error fetching current gameweek:', error);
      throw new Error('Failed to fetch current gameweek data');
    }
  }

  // Get FPL manager data by team ID
  async getManagerData(fplTeamId) {
    try {
      const cacheKey = `manager_${fplTeamId}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      // Get manager general info
      const managerResponse = await axios.get(`${this.fplApiBase}/entry/${fplTeamId}/`, {
        timeout: 10000,
        headers: {
          'User-Agent': 'FPL-Mobile-App/1.0'
        }
      });

      const managerData = {
        id: managerResponse.data.id,
        player_first_name: managerResponse.data.player_first_name,
        player_last_name: managerResponse.data.player_last_name,
        player_region_name: managerResponse.data.player_region_name,
        summary_overall_points: managerResponse.data.summary_overall_points,
        summary_overall_rank: managerResponse.data.summary_overall_rank,
        summary_event_points: managerResponse.data.summary_event_points,
        summary_event_rank: managerResponse.data.summary_event_rank,
        current_event: managerResponse.data.current_event,
        total_transfers: managerResponse.data.total_transfers,
        name: managerResponse.data.name,
        kit: managerResponse.data.kit,
        last_deadline_bank: managerResponse.data.last_deadline_bank,
        last_deadline_value: managerResponse.data.last_deadline_value,
        last_deadline_total_transfers: managerResponse.data.last_deadline_total_transfers
      };

      this.setCache(cacheKey, managerData, 15 * 60 * 1000); // Cache for 15 minutes
      return managerData;

    } catch (error) {
      logger.error(`Error fetching manager data for team ${fplTeamId}:`, error);
      throw new Error(`Failed to fetch manager data for team ${fplTeamId}`);
    }
  }

  // Get manager's gameweek history
  async getManagerGameweekHistory(fplTeamId, limit = 10) {
    try {
      const cacheKey = `manager_history_${fplTeamId}_${limit}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      const historyResponse = await axios.get(`${this.fplApiBase}/entry/${fplTeamId}/history/`, {
        timeout: 10000,
        headers: {
          'User-Agent': 'FPL-Mobile-App/1.0'
        }
      });

      const gameweekHistory = historyResponse.data.current
        .slice(-limit)
        .map(gw => ({
          event: gw.event,
          points: gw.points,
          total_points: gw.total_points,
          rank: gw.rank,
          rank_sort: gw.rank_sort,
          overall_rank: gw.overall_rank,
          bank: gw.bank,
          value: gw.value,
          event_transfers: gw.event_transfers,
          event_transfers_cost: gw.event_transfers_cost,
          points_on_bench: gw.points_on_bench
        }));

      this.setCache(cacheKey, gameweekHistory, 30 * 60 * 1000); // Cache for 30 minutes
      return gameweekHistory;

    } catch (error) {
      logger.error(`Error fetching gameweek history for team ${fplTeamId}:`, error);
      throw new Error(`Failed to fetch gameweek history for team ${fplTeamId}`);
    }
  }

  // Get current gameweek live scores
  async getLiveGameweekScores(gameweek) {
    try {
      const cacheKey = `live_scores_${gameweek}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      const liveResponse = await axios.get(`${this.fplApiBase}/event/${gameweek}/live/`, {
        timeout: 15000,
        headers: {
          'User-Agent': 'FPL-Mobile-App/1.0'
        }
      });

      const liveData = {
        elements: liveResponse.data.elements.map(element => ({
          id: element.id,
          stats: element.stats,
          explain: element.explain || []
        }))
      };

      // Cache for shorter time during live gameweeks
      const cacheTime = liveData.elements.some(e => e.stats.minutes > 0) ? 2 * 60 * 1000 : 10 * 60 * 1000;
      this.setCache(cacheKey, liveData, cacheTime);
      
      return liveData;

    } catch (error) {
      logger.error(`Error fetching live scores for gameweek ${gameweek}:`, error);
      throw new Error(`Failed to fetch live scores for gameweek ${gameweek}`);
    }
  }

  // Sync gameweek scores to database
  async syncGameweekScores(gameweek) {
    try {
      logger.info(`Starting gameweek ${gameweek} score sync`);

      // Get all active users with FPL team IDs
      const usersResult = await query(`
        SELECT u.id, u.fpl_team_id, ds.id as standing_id, ds.division_id, ds.season_id
        FROM users u
        JOIN division_standings ds ON u.id = ds.user_id
        WHERE u.fpl_team_id IS NOT NULL 
        AND u.is_active = true
        AND ds.status = 'active'
      `);

      const users = usersResult.rows;
      const syncResults = [];

      // Process users in batches to avoid rate limiting
      const batchSize = 10;
      for (let i = 0; i < users.length; i += batchSize) {
        const batch = users.slice(i, i + batchSize);
        
        const batchPromises = batch.map(async (user) => {
          try {
            // Get gameweek score for this user
            const gameweekScore = await this.getGameweekScore(user.fpl_team_id, gameweek);
            
            // Check if score already exists
            const existingScore = await query(`
              SELECT id FROM gameweek_scores
              WHERE user_id = $1 AND season_id = $2 AND gameweek = $3
            `, [user.id, user.season_id, gameweek]);

            if (existingScore.rows.length === 0) {
              // Insert new gameweek score
              await query(`
                INSERT INTO gameweek_scores (
                  standing_id, user_id, division_id, season_id, gameweek, points,
                  total_points, transfers_made, transfer_cost, captain_points,
                  vice_captain_points, bench_points, chip_used, team_value, bank_balance
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              `, [
                user.standing_id, user.id, user.division_id, user.season_id, gameweek,
                gameweekScore.points, gameweekScore.total_points, gameweekScore.transfers_made,
                gameweekScore.transfer_cost, gameweekScore.captain_points, 
                gameweekScore.vice_captain_points, gameweekScore.bench_points,
                gameweekScore.chip_used, gameweekScore.team_value, gameweekScore.bank_balance
              ]);

              // Update division standings
              await this.updateDivisionStandings(user.id, user.season_id, gameweek, gameweekScore.points);
            }

            return {
              userId: user.id,
              fplTeamId: user.fpl_team_id,
              gameweek,
              points: gameweekScore.points,
              status: 'success'
            };

          } catch (error) {
            logger.error(`Error syncing scores for user ${user.id}, FPL team ${user.fpl_team_id}:`, error);
            return {
              userId: user.id,
              fplTeamId: user.fpl_team_id,
              gameweek,
              status: 'error',
              error: error.message
            };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        syncResults.push(...batchResults);

        // Rate limiting - wait between batches
        if (i + batchSize < users.length) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }

      const successCount = syncResults.filter(r => r.status === 'success').length;
      const errorCount = syncResults.filter(r => r.status === 'error').length;

      logger.info(`Gameweek ${gameweek} sync completed. Success: ${successCount}, Errors: ${errorCount}`);
      return { successCount, errorCount, results: syncResults };

    } catch (error) {
      logger.error(`Error in gameweek score sync:`, error);
      throw error;
    }
  }

  // Get individual gameweek score for a team
  async getGameweekScore(fplTeamId, gameweek) {
    try {
      const pickResponse = await axios.get(`${this.fplApiBase}/entry/${fplTeamId}/event/${gameweek}/picks/`, {
        timeout: 10000,
        headers: {
          'User-Agent': 'FPL-Mobile-App/1.0'
        }
      });

      const pickData = pickResponse.data;
      
      return {
        points: pickData.entry_history.points,
        total_points: pickData.entry_history.total_points,
        transfers_made: pickData.entry_history.event_transfers,
        transfer_cost: pickData.entry_history.event_transfers_cost,
        captain_points: this.calculateCaptainPoints(pickData.picks),
        vice_captain_points: this.calculateViceCaptainPoints(pickData.picks),
        bench_points: pickData.entry_history.points_on_bench,
        chip_used: pickData.active_chip || null,
        team_value: pickData.entry_history.value,
        bank_balance: pickData.entry_history.bank
      };

    } catch (error) {
      logger.error(`Error fetching gameweek score for team ${fplTeamId}, gameweek ${gameweek}:`, error);
      throw error;
    }
  }

  // Update division standings after gameweek score sync
  async updateDivisionStandings(userId, seasonId, gameweek, points) {
    try {
      // Use the database function for efficient updates
      await query(`
        SELECT update_division_standings_from_gameweek($1, $2, $3, $4)
      `, [userId, seasonId, gameweek, points]);

    } catch (error) {
      logger.error(`Error updating division standings for user ${userId}:`, error);
      throw error;
    }
  }

  // Get AI recommendations from Python ML service
  async getAIRecommendations(userId, options = {}) {
    try {
      const { type = 'transfers', horizon = 'short', budget = null } = options;
      
      const response = await axios.post(`${this.pythonMLService}/recommendations`, {
        user_id: userId,
        recommendation_type: type,
        horizon: horizon,
        budget: budget,
        include_reasoning: true
      }, {
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'FPL-Mobile-App/1.0'
        }
      });

      return response.data;

    } catch (error) {
      logger.error(`Error getting AI recommendations for user ${userId}:`, error);
      
      // Return fallback response if ML service is unavailable
      return {
        recommendations: [],
        reasoning: 'AI recommendations temporarily unavailable',
        confidence: 0,
        error: 'ML service unavailable'
      };
    }
  }

  // Get player analysis from Python ML service
  async getPlayerAnalysis(playerId, analysisType = 'form') {
    try {
      const response = await axios.get(`${this.pythonMLService}/players/${playerId}/analysis`, {
        params: { type: analysisType },
        timeout: 15000,
        headers: {
          'User-Agent': 'FPL-Mobile-App/1.0'
        }
      });

      return response.data;

    } catch (error) {
      logger.error(`Error getting player analysis for player ${playerId}:`, error);
      return {
        analysis: null,
        error: 'Player analysis unavailable'
      };
    }
  }

  // Get fixture difficulty ratings
  async getFixtureDifficulty(teamId, gameweeks = 5) {
    try {
      const cacheKey = `fixture_difficulty_${teamId}_${gameweeks}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      const response = await axios.get(`${this.pythonMLService}/fixtures/difficulty`, {
        params: { 
          team_id: teamId,
          gameweeks: gameweeks
        },
        timeout: 10000
      });

      const difficultyData = response.data;
      this.setCache(cacheKey, difficultyData, 60 * 60 * 1000); // Cache for 1 hour
      
      return difficultyData;

    } catch (error) {
      logger.error(`Error getting fixture difficulty for team ${teamId}:`, error);
      return {
        fixtures: [],
        average_difficulty: 3,
        error: 'Fixture difficulty unavailable'
      };
    }
  }

  // Cache management
  getFromCache(key) {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < cached.timeout) {
      return cached.data;
    }
    this.cache.delete(key);
    return null;
  }

  setCache(key, data, timeout = this.cacheTimeout) {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      timeout
    });
  }

  clearCache() {
    this.cache.clear();
    logger.info('FPL data cache cleared');
  }

  // Utility functions
  calculateCaptainPoints(picks) {
    const captain = picks.find(pick => pick.is_captain);
    return captain ? captain.element_points * 2 : 0;
  }

  calculateViceCaptainPoints(picks) {
    const viceCaptain = picks.find(pick => pick.is_vice_captain);
    return viceCaptain ? viceCaptain.element_points : 0;
  }

  // Get league statistics
  async getLeagueStatistics(leagueSystemId, seasonId) {
    try {
      const statsResult = await query(`
        SELECT 
          COUNT(DISTINCT ds.user_id) as total_players,
          AVG(ds.points) as average_points,
          MAX(ds.points) as highest_points,
          MIN(ds.points) as lowest_points,
          AVG(ds.average_score) as average_gameweek_score,
          COUNT(DISTINCT d.id) as total_divisions
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        WHERE d.league_system_id = $1 AND d.season_id = $2
        AND ds.status = 'active'
      `, [leagueSystemId, seasonId]);

      const topPerformers = await query(`
        SELECT u.username, u.fpl_team_name, ds.points, ds.average_score, d.name as division_name
        FROM division_standings ds
        JOIN divisions d ON ds.division_id = d.id
        JOIN users u ON ds.user_id = u.id
        WHERE d.league_system_id = $1 AND d.season_id = $2
        AND ds.status = 'active'
        ORDER BY ds.points DESC
        LIMIT 10
      `, [leagueSystemId, seasonId]);

      return {
        ...statsResult.rows[0],
        top_performers: topPerformers.rows
      };

    } catch (error) {
      logger.error(`Error getting league statistics:`, error);
      throw error;
    }
  }

  // AI Recommendations using MCP Server
  async getAIRecommendations(options = {}) {
    try {
      if (!this.mcpClient) {
        throw new Error('MCP client not available for AI recommendations');
      }

      const { fplTeamId, gameweek, budget, formation = '3-5-2' } = options;
      
      // Get transfer recommendations
      const transferRecs = await this.mcpClient.getTransferRecommendations(fplTeamId, {
        budget,
        gameweek,
        wildcardActive: options.wildcardActive
      });

      // Get captain recommendations
      const captainRecs = await this.mcpClient.getCaptainRecommendations(fplTeamId, gameweek);

      // Get differential picks
      const differentials = await this.mcpClient.getDifferentialPicks({
        gameweek,
        ownership_threshold: 5 // Less than 5% owned
      });

      return {
        transfers: transferRecs,
        captain: captainRecs,
        differentials,
        formation,
        generated_at: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Error getting AI recommendations:', error);
      throw error;
    }
  }

  async getPlayerPredictions(playerId, gameweeks = 5) {
    try {
      if (!this.mcpClient) {
        throw new Error('MCP client not available for player predictions');
      }

      return await this.mcpClient.getPlayerPredictions(playerId, gameweeks);
    } catch (error) {
      logger.error(`Error getting predictions for player ${playerId}:`, error);
      throw error;
    }
  }

  async getTransferSuggestions(options = {}) {
    try {
      if (!this.mcpClient) {
        throw new Error('MCP client not available for transfer suggestions');
      }

      const { fplTeamId, budget, freeTransfers, wildcardActive } = options;

      return await this.mcpClient.getTransferRecommendations(fplTeamId, {
        budget,
        freeTransfers,
        wildcardActive
      });
    } catch (error) {
      logger.error('Error getting transfer suggestions:', error);
      throw error;
    }
  }

  async getFormAnalysis(playerId, gameweeks = 5) {
    try {
      if (!this.mcpClient) {
        throw new Error('MCP client not available for form analysis');
      }

      return await this.mcpClient.getFormAnalysis(playerId, gameweeks);
    } catch (error) {
      logger.error(`Error getting form analysis for player ${playerId}:`, error);
      throw error;
    }
  }

  async getMarketInsights() {
    try {
      if (!this.mcpClient) {
        throw new Error('MCP client not available for market insights');
      }

      // Get price changes
      const priceChanges = await this.mcpClient.getPriceChanges();
      
      // Get ownership stats
      const ownershipStats = await this.mcpClient.getOwnershipStats();
      
      // Get transfer trends
      const transferTrends = await this.mcpClient.getTransferTrends();

      return {
        priceChanges,
        ownershipStats,
        transferTrends,
        updated_at: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Error getting market insights:', error);
      throw error;
    }
  }

  // Batch operations for mobile app efficiency
  async getBatchPlayerData(playerIds) {
    try {
      if (!this.mcpClient) {
        // Fallback to individual requests
        const players = await Promise.all(
          playerIds.map(id => this.getPlayerData(id))
        );
        return players;
      }

      return await this.mcpClient.batchPlayerData(playerIds);
    } catch (error) {
      logger.error('Error getting batch player data:', error);
      throw error;
    }
  }

  async getBatchTeamData(teamIds, gameweek = null) {
    try {
      if (!this.mcpClient) {
        // Fallback to individual requests
        const teams = await Promise.all(
          teamIds.map(id => this.getTeamData(id, gameweek))
        );
        return teams;
      }

      return await this.mcpClient.batchTeamData(teamIds, gameweek);
    } catch (error) {
      logger.error('Error getting batch team data:', error);
      throw error;
    }
  }

  // Real-time subscription management
  async subscribeToUpdates(subscriptions) {
    try {
      if (!this.mcpClient) {
        logger.warn('MCP client not available for real-time subscriptions');
        return { success: false, message: 'Real-time features not available' };
      }

      return await this.mcpClient.subscribeToUpdates(subscriptions);
    } catch (error) {
      logger.error('Error subscribing to updates:', error);
      throw error;
    }
  }

  async unsubscribeFromUpdates(subscriptionIds) {
    try {
      if (!this.mcpClient) {
        return { success: true, message: 'No active subscriptions' };
      }

      return await this.mcpClient.unsubscribeFromUpdates(subscriptionIds);
    } catch (error) {
      logger.error('Error unsubscribing from updates:', error);
      throw error;
    }
  }

  // Monitor and log API usage
  logApiUsage(endpoint, responseTime, success = true) {
    logger.info('FPL API Usage', {
      endpoint,
      responseTime,
      success,
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = FPLDataService;