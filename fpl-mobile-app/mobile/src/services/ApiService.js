import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-netinfo/netinfo';
import { Alert } from 'react-native';

class ApiService {
  constructor() {
    this.baseURL = __DEV__ ? 'http://localhost:5000/api' : 'https://your-api-domain.com/api';
    this.timeout = 30000;
    
    // Create axios instance
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Setup interceptors
    this.setupInterceptors();
    
    // Network status
    this.isOnline = true;
    this.setupNetworkListener();
  }

  setupInterceptors() {
    // Request interceptor - add auth token
    this.client.interceptors.request.use(
      async (config) => {
        const token = await this.getAuthToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        
        console.log(`API Request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        console.error('Request interceptor error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor - handle auth errors
    this.client.interceptors.response.use(
      (response) => {
        console.log(`API Response: ${response.status} ${response.config.url}`);
        return response;
      },
      async (error) => {
        const originalRequest = error.config;

        // Handle 401 errors - token expired
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;
          
          try {
            const refreshed = await this.refreshToken();
            if (refreshed) {
              return this.client(originalRequest);
            }
          } catch (refreshError) {
            await this.handleAuthError();
            return Promise.reject(refreshError);
          }
        }

        // Handle network errors
        if (!error.response && !this.isOnline) {
          throw new Error('No internet connection');
        }

        console.error('API Error:', {
          status: error.response?.status,
          message: error.message,
          url: error.config?.url
        });

        return Promise.reject(this.formatError(error));
      }
    );
  }

  setupNetworkListener() {
    NetInfo.addEventListener(state => {
      this.isOnline = state.isConnected;
      console.log('Network status:', state.isConnected ? 'Online' : 'Offline');
    });
  }

  formatError(error) {
    if (error.response) {
      const { status, data } = error.response;
      return {
        status,
        message: data?.error || data?.message || 'Request failed',
        details: data?.details || null
      };
    }
    
    if (error.code === 'ECONNABORTED') {
      return { status: 408, message: 'Request timeout' };
    }
    
    return { status: 0, message: error.message || 'Network error' };
  }

  async getAuthToken() {
    try {
      return await AsyncStorage.getItem('auth_token');
    } catch (error) {
      console.error('Error getting auth token:', error);
      return null;
    }
  }

  async setAuthToken(token) {
    try {
      await AsyncStorage.setItem('auth_token', token);
    } catch (error) {
      console.error('Error setting auth token:', error);
    }
  }

  async removeAuthToken() {
    try {
      await AsyncStorage.removeItem('auth_token');
    } catch (error) {
      console.error('Error removing auth token:', error);
    }
  }

  async refreshToken() {
    try {
      const response = await this.client.post('/auth/refresh');
      const { token } = response.data.data;
      await this.setAuthToken(token);
      return true;
    } catch (error) {
      console.error('Token refresh failed:', error);
      return false;
    }
  }

  async handleAuthError() {
    await this.removeAuthToken();
    // Navigate to login screen - you'll need to implement this
    // NavigationService.reset('Login');
  }

  // Generic request methods
  async get(endpoint, params = null) {
    const config = params ? { params } : {};
    const response = await this.client.get(endpoint, config);
    return response.data;
  }

  async post(endpoint, data = null) {
    const response = await this.client.post(endpoint, data);
    return response.data;
  }

  async put(endpoint, data = null) {
    const response = await this.client.put(endpoint, data);
    return response.data;
  }

  async delete(endpoint) {
    const response = await this.client.delete(endpoint);
    return response.data;
  }

  // Auth endpoints
  async login(email, password) {
    return this.post('/auth/login', { email, password });
  }

  async register(userData) {
    return this.post('/auth/register', userData);
  }

  async getProfile() {
    return this.get('/auth/profile');
  }

  async updateProfile(profileData) {
    return this.put('/auth/profile', profileData);
  }

  async changePassword(currentPassword, newPassword) {
    return this.post('/auth/change-password', { currentPassword, newPassword });
  }

  async logout() {
    try {
      await this.post('/auth/logout');
    } finally {
      await this.removeAuthToken();
    }
  }

  // FPL endpoints
  async getCurrentGameweek() {
    return this.get('/fpl/gameweek');
  }

  async getPlayerData(playerId, options = {}) {
    return this.get(`/fpl/players/${playerId}`, options);
  }

  async getFixtures(options = {}) {
    return this.get('/fpl/fixtures', options);
  }

  async getAIRecommendations(options = {}) {
    return this.get('/fpl/recommendations', options);
  }

  async getTeamAnalysis(fplTeamId, options = {}) {
    return this.get(`/fpl/teams/${fplTeamId}/analysis`, options);
  }

  async syncUserScores(gameweek = null) {
    return this.post('/fpl/sync', { gameweek });
  }

  async getLeagueFPLData(leagueId, options = {}) {
    return this.get(`/fpl/leagues/${leagueId}`, options);
  }

  async getTransferSuggestions(options = {}) {
    return this.get('/fpl/transfers/suggestions', options);
  }

  async getFPLStandings(options = {}) {
    return this.get('/fpl/standings', options);
  }

  // League endpoints
  async getPublicLeagues(options = {}) {
    return this.get('/leagues', options);
  }

  async getUserLeagues() {
    return this.get('/leagues/my');
  }

  async createLeague(leagueData) {
    return this.post('/leagues', leagueData);
  }

  async joinLeague(joinCode) {
    return this.post('/leagues/join', { joinCode });
  }

  async getLeague(leagueId) {
    return this.get(`/leagues/${leagueId}`);
  }

  async getLeagueStandings(leagueId, options = {}) {
    return this.get(`/leagues/${leagueId}/standings`, options);
  }

  async getDivisionStandings(leagueId, divisionId) {
    return this.get(`/leagues/${leagueId}/divisions/${divisionId}`);
  }

  async leaveLeague(leagueId) {
    return this.delete(`/leagues/${leagueId}/leave`);
  }

  // User endpoints
  async searchUsers(query, options = {}) {
    return this.get('/users/search', { q: query, ...options });
  }

  async getLeaderboard(options = {}) {
    return this.get('/users/leaderboard', options);
  }

  async getUserProfile(userId) {
    return this.get(`/users/${userId}`);
  }

  async getUserAchievements(userId, options = {}) {
    return this.get(`/users/${userId}/achievements`, options);
  }

  async getUserHistory(userId, options = {}) {
    return this.get(`/users/${userId}/history`, options);
  }

  async followUser(userId) {
    return this.post(`/users/${userId}/follow`);
  }

  // Analytics endpoints
  async getSystemAnalytics(options = {}) {
    return this.get('/analytics/system', options);
  }

  async getLeagueAnalytics(leagueId, options = {}) {
    return this.get(`/analytics/leagues/${leagueId}`, options);
  }

  async getDivisionComparison(leagueId, options = {}) {
    return this.get(`/analytics/leagues/${leagueId}/divisions`, options);
  }

  async getUserAnalytics(userId, options = {}) {
    return this.get(`/analytics/users/${userId}`, options);
  }

  // Notification endpoints
  async getNotifications(options = {}) {
    return this.get('/notifications', options);
  }

  async markNotificationAsRead(notificationId) {
    return this.post(`/notifications/${notificationId}/read`);
  }

  async markAllNotificationsAsRead() {
    return this.post('/notifications/read-all');
  }

  async deleteNotification(notificationId) {
    return this.delete(`/notifications/${notificationId}`);
  }

  async getNotificationPreferences() {
    return this.get('/notifications/preferences');
  }

  async updateNotificationPreferences(preferences) {
    return this.put('/notifications/preferences', preferences);
  }

  async sendTestNotification(options = {}) {
    return this.post('/notifications/test', options);
  }

  async getNotificationStats(options = {}) {
    return this.get('/notifications/stats', options);
  }

  async subscribeToPushNotifications(deviceToken, platform) {
    return this.post('/notifications/push/subscribe', { deviceToken, platform });
  }

  async unsubscribeFromPushNotifications(deviceToken = null) {
    return this.post('/notifications/push/unsubscribe', { deviceToken });
  }

  // Network status
  isConnected() {
    return this.isOnline;
  }

  // Show network error alert
  showNetworkError(message = 'Network error occurred') {
    Alert.alert(
      'Connection Error',
      message,
      [{ text: 'OK', style: 'default' }],
      { cancelable: true }
    );
  }
}

// Export singleton instance
export default new ApiService();