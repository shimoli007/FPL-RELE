import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { RootState } from '../index';
import { 
  APIResponse, 
  Player, 
  Team, 
  Gameweek, 
  Fixture, 
  TransferRequest,
  TransferRecommendation,
  PlayerRecommendation 
} from '@/types';

// Base query with auth
const baseQuery = fetchBaseQuery({
  baseUrl: process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api',
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.token;
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    headers.set('content-type', 'application/json');
    return headers;
  },
});

// Enhanced base query with retry and error handling
const baseQueryWithRetry = async (args: any, api: any, extraOptions: any) => {
  let result = await baseQuery(args, api, extraOptions);
  
  // Handle 401 Unauthorized - attempt token refresh
  if (result.error && result.error.status === 401) {
    // Try to refresh the token
    const refreshResult = await baseQuery(
      { url: '/auth/refresh', method: 'POST' },
      api,
      extraOptions
    );
    
    if (refreshResult.data) {
      // Retry the original request with new token
      result = await baseQuery(args, api, extraOptions);
    } else {
      // Refresh failed, logout user
      api.dispatch({ type: 'auth/logout/fulfilled' });
    }
  }
  
  return result;
};

// FPL API slice
export const fplApi = createApi({
  reducerPath: 'fplApi',
  baseQuery: baseQueryWithRetry,
  tagTypes: [
    'Bootstrap', 
    'Fixtures', 
    'UserTeam', 
    'Recommendations', 
    'Predictions',
    'MarketData'
  ],
  keepUnusedDataFor: 300, // 5 minutes
  refetchOnMountOrArgChange: 30, // 30 seconds
  refetchOnReconnect: true,
  endpoints: (builder) => ({
    // Bootstrap data (players, teams, gameweeks)
    getBootstrapStatic: builder.query<{
      elements: Player[];
      teams: Team[];
      events: Gameweek[];
    }, void>({
      query: () => '/fpl/bootstrap-static',
      providesTags: ['Bootstrap'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Fixtures
    getFixtures: builder.query<Fixture[], { gameweek?: number }>({
      query: ({ gameweek } = {}) => ({
        url: '/fpl/fixtures',
        params: gameweek ? { gameweek } : {},
      }),
      providesTags: ['Fixtures'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Current gameweek
    getCurrentGameweek: builder.query<Gameweek, void>({
      query: () => '/fpl/gameweek/current',
      providesTags: ['Bootstrap'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // User team data
    getUserTeam: builder.query<any, { teamId: number; gameweek?: number }>({
      query: ({ teamId, gameweek }) => ({
        url: `/fpl/teams/${teamId}`,
        params: gameweek ? { gameweek } : {},
      }),
      providesTags: ['UserTeam'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Player details
    getPlayerDetails: builder.query<Player, number>({
      query: (playerId) => `/fpl/players/${playerId}`,
      providesTags: ['Bootstrap'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // AI Transfer Recommendations
    getTransferRecommendations: builder.mutation<{
      recommendations: TransferRecommendation[];
    }, TransferRequest>({
      query: (request) => ({
        url: '/ai/recommendations/transfers',
        method: 'POST',
        body: request,
      }),
      invalidatesTags: ['Recommendations'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Captain Recommendations
    getCaptainRecommendations: builder.mutation<{
      recommendations: PlayerRecommendation[];
    }, {
      team_id: number;
      gameweek?: number;
      risk_level?: string;
    }>({
      query: (request) => ({
        url: '/ai/recommendations/captain',
        method: 'POST',
        body: request,
      }),
      invalidatesTags: ['Recommendations'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Differential Picks
    getDifferentialPicks: builder.query<{
      recommendations: PlayerRecommendation[];
    }, {
      ownership_threshold?: number;
      gameweek?: number;
      position?: string;
      limit?: number;
    }>({
      query: (params) => ({
        url: '/ai/recommendations/differential',
        method: 'POST',
        body: params,
      }),
      providesTags: ['Recommendations'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Player Predictions
    getPlayerPredictions: builder.query<any, {
      player_id: number;
      gameweeks?: number;
      include_confidence?: boolean;
    }>({
      query: (params) => ({
        url: '/ai/predictions/player',
        method: 'POST',
        body: params,
      }),
      providesTags: ['Predictions'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Fixture Analysis
    getFixtureAnalysis: builder.query<any, {
      team_id?: number;
      gameweeks?: number;
      include_predictions?: boolean;
    }>({
      query: (params) => ({
        url: '/ai/analysis/fixtures',
        method: 'POST',
        body: params,
      }),
      providesTags: ['Predictions'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Form Analysis
    getFormAnalysis: builder.query<any, {
      player_id: number;
      gameweeks_back?: number;
      include_trends?: boolean;
      include_comparisons?: boolean;
    }>({
      query: (params) => ({
        url: '/ai/analysis/form',
        method: 'POST',
        body: params,
      }),
      providesTags: ['Predictions'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Market Data
    getPriceChanges: builder.query<any, void>({
      query: () => '/market/price-changes',
      providesTags: ['MarketData'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    getOwnershipStats: builder.query<any, { gameweek?: number }>({
      query: ({ gameweek } = {}) => ({
        url: '/market/ownership',
        params: gameweek ? { gameweek } : {},
      }),
      providesTags: ['MarketData'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    getTransferTrends: builder.query<any, { timeframe?: string }>({
      query: ({ timeframe = '24h' } = {}) => ({
        url: '/market/transfer-trends',
        params: { timeframe },
      }),
      providesTags: ['MarketData'],
      transformResponse: (response: APIResponse) => response.data,
    }),
    
    // Health Check
    getHealthStatus: builder.query<any, void>({
      query: () => '/health',
      transformResponse: (response: APIResponse) => response,
    }),
  }),
});

// Export hooks for usage in functional components
export const {
  useGetBootstrapStaticQuery,
  useGetFixturesQuery,
  useGetCurrentGameweekQuery,
  useGetUserTeamQuery,
  useGetPlayerDetailsQuery,
  useGetTransferRecommendationsMutation,
  useGetCaptainRecommendationsMutation,
  useGetDifferentialPicksQuery,
  useGetPlayerPredictionsQuery,
  useGetFixtureAnalysisQuery,
  useGetFormAnalysisQuery,
  useGetPriceChangesQuery,
  useGetOwnershipStatsQuery,
  useGetTransferTrendsQuery,
  useGetHealthStatusQuery,
  useLazyGetBootstrapStaticQuery,
  useLazyGetFixturesQuery,
  useLazyGetUserTeamQuery,
  useLazyGetPlayerDetailsQuery,
  useLazyGetDifferentialPicksQuery,
  useLazyGetPlayerPredictionsQuery,
  useLazyGetFixtureAnalysisQuery,
  useLazyGetFormAnalysisQuery,
} = fplApi;

// Export the API slice reducer and middleware
export const { reducer: fplApiReducer, middleware: fplApiMiddleware } = fplApi;