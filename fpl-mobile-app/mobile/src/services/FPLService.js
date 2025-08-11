import ApiService from './ApiService';
import WebSocketService from './WebSocketService';
import AsyncStorage from '@react-native-async-storage/async-storage';

class FPLService {
  constructor() {
    this.cache = new Map();
    this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
    
    // Setup WebSocket listeners for real-time updates
    this.setupWebSocketListeners();
  }

  setupWebSocketListeners() {
    WebSocketService.on('gameweek_update', (data) => {
      this.invalidateCache(['current_gameweek']);
      this.emit('gameweek_updated', data);
    });

    WebSocketService.on('price_changes', (data) => {
      this.invalidateCache(['price_changes']);
      this.emit('price_changes', data);
    });

    WebSocketService.on('ownership_update', (data) => {
      this.invalidateCache(['ownership_stats']);
      this.emit('ownership_updated', data);
    });

    WebSocketService.on('ai_recommendation', (data) => {
      this.emit('ai_recommendation_ready', data);
    });
  }

  // Event system
  listeners = new Map();

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in FPL event listener:', error);
        }
      });
    }
  }

  // Cache management
  getFromCache(key) {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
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

  invalidateCache(keys = []) {
    if (keys.length === 0) {
      this.cache.clear();
    } else {
      keys.forEach(key => this.cache.delete(key));
    }
  }

  // Offline storage for critical data
  async storeOfflineData(key, data) {
    try {
      await AsyncStorage.setItem(`fpl_offline_${key}`, JSON.stringify({
        data,
        timestamp: Date.now()
      }));
    } catch (error) {
      console.error('Error storing offline data:', error);
    }
  }

  async getOfflineData(key, maxAge = 24 * 60 * 60 * 1000) {
    try {
      const stored = await AsyncStorage.getItem(`fpl_offline_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Date.now() - parsed.timestamp < maxAge) {
          return parsed.data;
        }
      }
    } catch (error) {
      console.error('Error getting offline data:', error);
    }
    return null;
  }

  // FPL Data Methods
  async getCurrentGameweek() {
    try {
      const cacheKey = 'current_gameweek';
      let cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      // Try offline data if no internet
      if (!ApiService.isConnected()) {
        cached = await this.getOfflineData(cacheKey);
        if (cached) return cached;
      }

      const response = await ApiService.getCurrentGameweek();
      const gameweek = response.data;
      
      this.setCache(cacheKey, gameweek);
      await this.storeOfflineData(cacheKey, gameweek);
      
      return gameweek;
    } catch (error) {
      console.error('Error getting current gameweek:', error);
      
      // Fallback to offline data
      const offline = await this.getOfflineData('current_gameweek');
      if (offline) {
        console.log('Using offline gameweek data');
        return offline;
      }
      
      throw error;
    }
  }

  async getPlayerData(playerId, options = {}) {
    try {
      const cacheKey = `player_${playerId}_${JSON.stringify(options)}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      const response = await ApiService.getPlayerData(playerId, options);
      const player = response.data;
      
      this.setCache(cacheKey, player);
      return player;
    } catch (error) {
      console.error(`Error getting player ${playerId} data:`, error);
      throw error;
    }
  }

  async getFixtures(options = {}) {
    try {
      const cacheKey = `fixtures_${JSON.stringify(options)}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      const response = await ApiService.getFixtures(options);
      const fixtures = response.data;
      
      this.setCache(cacheKey, fixtures, 30 * 60 * 1000); // Cache for 30 minutes
      return fixtures;
    } catch (error) {
      console.error('Error getting fixtures:', error);
      throw error;
    }
  }

  async getAIRecommendations(options = {}) {
    try {
      const response = await ApiService.getAIRecommendations(options);
      const recommendations = response.data;
      
      // Cache AI recommendations for 15 minutes
      const cacheKey = `ai_recs_${JSON.stringify(options)}`;
      this.setCache(cacheKey, recommendations, 15 * 60 * 1000);
      
      this.emit('ai_recommendations_loaded', recommendations);
      return recommendations;
    } catch (error) {
      console.error('Error getting AI recommendations:', error);
      throw error;
    }
  }

  async getTeamAnalysis(fplTeamId, options = {}) {
    try {
      const response = await ApiService.getTeamAnalysis(fplTeamId, options);
      const analysis = response.data;
      
      // Cache team analysis for 1 hour
      const cacheKey = `team_analysis_${fplTeamId}_${JSON.stringify(options)}`;
      this.setCache(cacheKey, analysis, 60 * 60 * 1000);
      
      return analysis;
    } catch (error) {
      console.error(`Error getting team analysis for ${fplTeamId}:`, error);
      throw error;
    }
  }

  async syncUserScores(gameweek = null) {
    try {
      const response = await ApiService.syncUserScores(gameweek);
      this.invalidateCache(['league_standings', 'user_scores']);
      return response.data;
    } catch (error) {
      console.error('Error syncing user scores:', error);
      throw error;
    }
  }

  async getTransferSuggestions(options = {}) {
    try {
      const response = await ApiService.getTransferSuggestions(options);
      const suggestions = response.data;
      
      // Cache transfer suggestions for 30 minutes
      const cacheKey = `transfer_suggestions_${JSON.stringify(options)}`;
      this.setCache(cacheKey, suggestions, 30 * 60 * 1000);
      
      return suggestions;
    } catch (error) {
      console.error('Error getting transfer suggestions:', error);
      throw error;
    }
  }

  async getFPLStandings(options = {}) {
    try {
      const cacheKey = `fpl_standings_${JSON.stringify(options)}`;
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      const response = await ApiService.getFPLStandings(options);
      const standings = response.data;
      
      this.setCache(cacheKey, standings, 10 * 60 * 1000); // Cache for 10 minutes
      return standings;
    } catch (error) {
      console.error('Error getting FPL standings:', error);
      throw error;
    }
  }

  // Batch operations for efficiency
  async getBatchPlayerData(playerIds) {
    try {
      const players = await Promise.all(
        playerIds.map(id => this.getPlayerData(id))
      );
      return players;
    } catch (error) {
      console.error('Error getting batch player data:', error);
      throw error;
    }
  }

  // Real-time subscription management
  subscribeToRealTimeUpdates() {
    if (WebSocketService.isConnected()) {
      WebSocketService.subscribeToFPLUpdates();
    } else {
      // Connect WebSocket if not already connected
      WebSocketService.connect().then(() => {
        WebSocketService.subscribeToFPLUpdates();
      });
    }
  }

  unsubscribeFromRealTimeUpdates() {
    WebSocketService.unsubscribe([
      'gameweek_update',
      'price_changes',
      'deadline_alert',
      'ownership_update',
      'transfer_trends'
    ]);
  }

  // Deadline notifications
  async scheduleDeadlineNotifications() {
    try {
      const gameweek = await this.getCurrentGameweek();
      if (gameweek.deadline_time) {
        // You can use a library like @react-native-async-storage/async-storage
        // or react-native-push-notification for local notifications
        this.emit('deadline_scheduled', {
          deadline: gameweek.deadline_time,
          gameweek: gameweek.id
        });
      }
    } catch (error) {
      console.error('Error scheduling deadline notifications:', error);
    }
  }

  // Price change tracking
  async trackPriceChanges() {
    try {
      // This would typically run in background or when app becomes active
      const priceChanges = await this.getPriceChanges();
      if (priceChanges && priceChanges.length > 0) {
        this.emit('price_changes_detected', priceChanges);
      }
    } catch (error) {
      console.error('Error tracking price changes:', error);
    }
  }

  async getPriceChanges() {
    try {
      const cacheKey = 'price_changes';
      const cached = this.getFromCache(cacheKey);
      if (cached) return cached;

      // This would call your MCP server through the backend
      const response = await ApiService.get('/fpl/price-changes');
      const priceChanges = response.data;
      
      this.setCache(cacheKey, priceChanges, 5 * 60 * 1000); // Cache for 5 minutes
      return priceChanges;
    } catch (error) {
      console.error('Error getting price changes:', error);
      throw error;
    }
  }

  // Cleanup
  destroy() {
    this.invalidateCache();
    this.listeners.clear();
  }
}

export default new FPLService();