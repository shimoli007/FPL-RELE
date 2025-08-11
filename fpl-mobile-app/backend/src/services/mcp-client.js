const axios = require('axios');
const EventEmitter = require('events');
const logger = require('../utils/logger');

class MCPClient extends EventEmitter {
  constructor(config = {}) {
    super();
    this.baseURL = config.baseURL || process.env.MCP_SERVER_URL || 'http://localhost:8000';
    this.timeout = config.timeout || 30000;
    this.retryAttempts = config.retryAttempts || 3;
    this.retryDelay = config.retryDelay || 1000;
    
    // Create axios instance
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'FPL-Mobile-Backend/1.0'
      }
    });

    // Add request/response interceptors
    this.setupInterceptors();
  }

  setupInterceptors() {
    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        logger.debug(`MCP Request: ${config.method?.toUpperCase()} ${config.url}`, {
          params: config.params,
          data: config.data
        });
        return config;
      },
      (error) => {
        logger.error('MCP Request Error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => {
        logger.debug(`MCP Response: ${response.status} ${response.config.url}`);
        return response;
      },
      (error) => {
        logger.error('MCP Response Error:', {
          status: error.response?.status,
          statusText: error.response?.statusText,
          url: error.config?.url,
          message: error.message
        });
        return Promise.reject(error);
      }
    );
  }

  async makeRequest(endpoint, method = 'GET', data = null, params = null, retryCount = 0) {
    try {
      const config = {
        method,
        url: endpoint,
        ...(data && { data }),
        ...(params && { params })
      };

      const response = await this.client.request(config);
      return response.data;
    } catch (error) {
      if (retryCount < this.retryAttempts && this.shouldRetry(error)) {
        logger.warn(`MCP request failed, retrying... (${retryCount + 1}/${this.retryAttempts})`);
        await this.delay(this.retryDelay * Math.pow(2, retryCount)); // Exponential backoff
        return this.makeRequest(endpoint, method, data, params, retryCount + 1);
      }
      
      this.emit('error', error);
      throw error;
    }
  }

  shouldRetry(error) {
    const retryableStatusCodes = [408, 429, 500, 502, 503, 504];
    return (
      !error.response || 
      retryableStatusCodes.includes(error.response.status) ||
      error.code === 'ECONNABORTED' ||
      error.code === 'ENOTFOUND' ||
      error.code === 'ECONNRESET'
    );
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // FPL Data Tools
  async getCurrentGameweek() {
    return this.makeRequest('/tools/fpl/current-gameweek');
  }

  async getPlayerData(playerId, options = {}) {
    return this.makeRequest(`/tools/fpl/players/${playerId}`, 'GET', null, options);
  }

  async getTeamData(teamId, gameweek = null) {
    const params = gameweek ? { gameweek } : {};
    return this.makeRequest(`/tools/fpl/teams/${teamId}`, 'GET', null, params);
  }

  async getFixtures(gameweek = null) {
    const params = gameweek ? { gameweek } : {};
    return this.makeRequest('/tools/fpl/fixtures', 'GET', null, params);
  }

  async getLeagueStandings(leagueId, leagueType = 'classic') {
    return this.makeRequest(`/tools/fpl/leagues/${leagueId}/standings`, 'GET', null, { type: leagueType });
  }

  async getPlayerStats(playerId, season = null) {
    const params = season ? { season } : {};
    return this.makeRequest(`/tools/fpl/players/${playerId}/stats`, 'GET', null, params);
  }

  // AI Recommendation Tools
  async getTransferRecommendations(teamId, options = {}) {
    const requestData = {
      team_id: teamId,
      budget: options.budget,
      free_transfers: options.freeTransfers,
      wildcard_active: options.wildcardActive,
      gameweek: options.gameweek
    };
    
    return this.makeRequest('/tools/ai/transfer-recommendations', 'POST', requestData);
  }

  async getCaptainRecommendations(teamId, gameweek = null) {
    const requestData = {
      team_id: teamId,
      ...(gameweek && { gameweek })
    };
    
    return this.makeRequest('/tools/ai/captain-recommendations', 'POST', requestData);
  }

  async getPlayerPredictions(playerId, gameweeks = 5) {
    return this.makeRequest(`/tools/ai/player-predictions/${playerId}`, 'GET', null, { gameweeks });
  }

  async getDifferentialPicks(options = {}) {
    return this.makeRequest('/tools/ai/differential-picks', 'GET', null, options);
  }

  async getFormAnalysis(playerId, gameweeks = 5) {
    return this.makeRequest(`/tools/ai/form-analysis/${playerId}`, 'GET', null, { gameweeks });
  }

  // Market Analysis Tools
  async getPriceChanges() {
    return this.makeRequest('/tools/market/price-changes');
  }

  async getOwnershipStats(gameweek = null) {
    const params = gameweek ? { gameweek } : {};
    return this.makeRequest('/tools/market/ownership', 'GET', null, params);
  }

  async getTransferTrends(timeframe = '24h') {
    return this.makeRequest('/tools/market/transfer-trends', 'GET', null, { timeframe });
  }

  // Utility Tools
  async validateTeam(teamData) {
    return this.makeRequest('/tools/validate/team', 'POST', teamData);
  }

  async getDeadlineInfo() {
    return this.makeRequest('/tools/utility/deadline');
  }

  async getBootstrapData() {
    return this.makeRequest('/tools/utility/bootstrap');
  }

  // Batch operations for efficiency
  async batchPlayerData(playerIds) {
    return this.makeRequest('/tools/batch/players', 'POST', { player_ids: playerIds });
  }

  async batchTeamData(teamIds, gameweek = null) {
    const requestData = {
      team_ids: teamIds,
      ...(gameweek && { gameweek })
    };
    return this.makeRequest('/tools/batch/teams', 'POST', requestData);
  }

  // Health check
  async healthCheck() {
    try {
      const response = await this.makeRequest('/health');
      return { status: 'healthy', ...response };
    } catch (error) {
      return { status: 'unhealthy', error: error.message };
    }
  }

  // Real-time subscription management
  async subscribeToUpdates(subscriptions) {
    return this.makeRequest('/tools/subscribe', 'POST', subscriptions);
  }

  async unsubscribeFromUpdates(subscriptionIds) {
    return this.makeRequest('/tools/unsubscribe', 'POST', { subscription_ids: subscriptionIds });
  }

  // Cache management
  async clearCache(cacheKeys = []) {
    return this.makeRequest('/tools/cache/clear', 'POST', { keys: cacheKeys });
  }

  async getCacheStats() {
    return this.makeRequest('/tools/cache/stats');
  }

  // Error handling helpers
  handleError(error) {
    if (error.response) {
      // Server responded with error status
      const { status, statusText, data } = error.response;
      logger.error(`MCP Server Error: ${status} ${statusText}`, data);
      
      switch (status) {
        case 400:
          throw new Error(`Bad Request: ${data?.message || 'Invalid request parameters'}`);
        case 401:
          throw new Error('Unauthorized: Invalid API credentials');
        case 403:
          throw new Error('Forbidden: Access denied');
        case 404:
          throw new Error('Not Found: Resource does not exist');
        case 429:
          throw new Error('Rate Limited: Too many requests');
        case 500:
          throw new Error('Internal Server Error: MCP server error');
        case 503:
          throw new Error('Service Unavailable: MCP server temporarily unavailable');
        default:
          throw new Error(`MCP Server Error: ${status} ${statusText}`);
      }
    } else if (error.request) {
      // Network error
      logger.error('MCP Network Error:', error.message);
      throw new Error('Network Error: Unable to connect to MCP server');
    } else {
      // Other error
      logger.error('MCP Client Error:', error.message);
      throw error;
    }
  }

  // Connection management
  async connect() {
    try {
      const health = await this.healthCheck();
      if (health.status === 'healthy') {
        logger.info('Successfully connected to MCP server');
        this.emit('connected');
        return true;
      } else {
        throw new Error('MCP server is not healthy');
      }
    } catch (error) {
      logger.error('Failed to connect to MCP server:', error);
      this.emit('disconnected', error);
      return false;
    }
  }

  async disconnect() {
    // Clean up any active subscriptions or connections
    this.emit('disconnected');
    logger.info('Disconnected from MCP server');
  }
}

// Singleton instance
let mcpClient = null;

function createMCPClient(config) {
  if (!mcpClient) {
    mcpClient = new MCPClient(config);
  }
  return mcpClient;
}

function getMCPClient() {
  if (!mcpClient) {
    throw new Error('MCP Client not initialized. Call createMCPClient() first.');
  }
  return mcpClient;
}

module.exports = {
  MCPClient,
  createMCPClient,
  getMCPClient
};