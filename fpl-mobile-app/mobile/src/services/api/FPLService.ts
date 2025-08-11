import { apiClient, ApiError } from './ApiClient';
import { 
  Player, 
  Team, 
  Gameweek, 
  Fixture, 
  TransferRequest,
  TransferRecommendation,
  PlayerRecommendation,
  APIResponse 
} from '@/types';

class FPLService {
  // Bootstrap data
  async getBootstrapStatic(): Promise<{
    elements: Player[];
    teams: Team[];
    events: Gameweek[];
  }> {
    try {
      const response = await apiClient.get<{
        elements: Player[];
        teams: Team[];
        events: Gameweek[];
      }>('/fpl/bootstrap-static');

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to fetch bootstrap data', 500);
    } catch (error) {
      console.error('FPL Service - getBootstrapStatic error:', error);
      throw error;
    }
  }

  // Current gameweek
  async getCurrentGameweek(): Promise<Gameweek> {
    try {
      const response = await apiClient.get<Gameweek>('/fpl/gameweek/current');

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to fetch current gameweek', 500);
    } catch (error) {
      console.error('FPL Service - getCurrentGameweek error:', error);
      throw error;
    }
  }

  // Fixtures
  async getFixtures(gameweek?: number): Promise<Fixture[]> {
    try {
      const url = gameweek 
        ? `/fpl/fixtures?gameweek=${gameweek}`
        : '/fpl/fixtures';

      const response = await apiClient.get<Fixture[]>(url);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to fetch fixtures', 500);
    } catch (error) {
      console.error('FPL Service - getFixtures error:', error);
      throw error;
    }
  }

  // User team data
  async getUserTeam(teamId: number, gameweek?: number): Promise<any> {
    try {
      const url = gameweek 
        ? `/fpl/teams/${teamId}?gameweek=${gameweek}`
        : `/fpl/teams/${teamId}`;

      const response = await apiClient.get(url);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to fetch user team', 500);
    } catch (error) {
      console.error('FPL Service - getUserTeam error:', error);
      throw error;
    }
  }

  // Player details
  async getPlayerDetails(playerId: number): Promise<Player> {
    try {
      const response = await apiClient.get<Player>(`/fpl/players/${playerId}`);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to fetch player details', 500);
    } catch (error) {
      console.error('FPL Service - getPlayerDetails error:', error);
      throw error;
    }
  }

  // AI Recommendations
  async getTransferRecommendations(request: TransferRequest): Promise<{
    recommendations: TransferRecommendation[];
  }> {
    try {
      const response = await apiClient.post<{
        recommendations: TransferRecommendation[];
      }>('/ai/recommendations/transfers', request);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get transfer recommendations', 500);
    } catch (error) {
      console.error('FPL Service - getTransferRecommendations error:', error);
      throw error;
    }
  }

  async getCaptainRecommendations(params: {
    team_id: number;
    gameweek?: number;
    risk_level?: string;
  }): Promise<{
    recommendations: PlayerRecommendation[];
  }> {
    try {
      const response = await apiClient.post<{
        recommendations: PlayerRecommendation[];
      }>('/ai/recommendations/captain', params);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get captain recommendations', 500);
    } catch (error) {
      console.error('FPL Service - getCaptainRecommendations error:', error);
      throw error;
    }
  }

  async getDifferentialPicks(params: {
    ownership_threshold?: number;
    gameweek?: number;
    position?: string;
    limit?: number;
  }): Promise<{
    recommendations: PlayerRecommendation[];
  }> {
    try {
      const response = await apiClient.post<{
        recommendations: PlayerRecommendation[];
      }>('/ai/recommendations/differential', params);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get differential picks', 500);
    } catch (error) {
      console.error('FPL Service - getDifferentialPicks error:', error);
      throw error;
    }
  }

  // Player Predictions
  async getPlayerPredictions(params: {
    player_id: number;
    gameweeks?: number;
    include_confidence?: boolean;
  }): Promise<any> {
    try {
      const response = await apiClient.post('/ai/predictions/player', params);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get player predictions', 500);
    } catch (error) {
      console.error('FPL Service - getPlayerPredictions error:', error);
      throw error;
    }
  }

  // Fixture Analysis
  async getFixtureAnalysis(params: {
    team_id?: number;
    gameweeks?: number;
    include_predictions?: boolean;
  }): Promise<any> {
    try {
      const response = await apiClient.post('/ai/analysis/fixtures', params);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get fixture analysis', 500);
    } catch (error) {
      console.error('FPL Service - getFixtureAnalysis error:', error);
      throw error;
    }
  }

  // Form Analysis
  async getFormAnalysis(params: {
    player_id: number;
    gameweeks_back?: number;
    include_trends?: boolean;
    include_comparisons?: boolean;
  }): Promise<any> {
    try {
      const response = await apiClient.post('/ai/analysis/form', params);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get form analysis', 500);
    } catch (error) {
      console.error('FPL Service - getFormAnalysis error:', error);
      throw error;
    }
  }

  // Market Data
  async getPriceChanges(): Promise<any> {
    try {
      const response = await apiClient.get('/market/price-changes');

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get price changes', 500);
    } catch (error) {
      console.error('FPL Service - getPriceChanges error:', error);
      throw error;
    }
  }

  async getOwnershipStats(gameweek?: number): Promise<any> {
    try {
      const url = gameweek 
        ? `/market/ownership?gameweek=${gameweek}`
        : '/market/ownership';

      const response = await apiClient.get(url);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get ownership stats', 500);
    } catch (error) {
      console.error('FPL Service - getOwnershipStats error:', error);
      throw error;
    }
  }

  async getTransferTrends(timeframe: string = '24h'): Promise<any> {
    try {
      const response = await apiClient.get(`/market/transfer-trends?timeframe=${timeframe}`);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get transfer trends', 500);
    } catch (error) {
      console.error('FPL Service - getTransferTrends error:', error);
      throw error;
    }
  }

  // Health check
  async getHealthStatus(): Promise<any> {
    try {
      const response = await apiClient.get('/health', { requiresAuth: false });
      return response;
    } catch (error) {
      console.error('FPL Service - getHealthStatus error:', error);
      throw error;
    }
  }

  // Utility method to check if service is available
  async isServiceAvailable(): Promise<boolean> {
    try {
      await this.getHealthStatus();
      return true;
    } catch {
      return false;
    }
  }
}

// Create singleton instance
const fplService = new FPLService();

export { fplService };
export default FPLService;