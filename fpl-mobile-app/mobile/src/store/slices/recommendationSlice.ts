import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { TransferRecommendation, PlayerRecommendation, RiskLevel } from '@/types';

// Types
interface RecommendationState {
  // Transfer recommendations
  transfers: {
    recommendations: TransferRecommendation[];
    lastUpdated: string | null;
    loading: boolean;
    error: string | null;
    requestParams: {
      riskLevel: RiskLevel;
      budget: number;
      freeTransfers: number;
    } | null;
  };
  
  // Captain recommendations
  captain: {
    recommendations: PlayerRecommendation[];
    lastUpdated: string | null;
    loading: boolean;
    error: string | null;
  };
  
  // Differential picks
  differentials: {
    recommendations: PlayerRecommendation[];
    lastUpdated: string | null;
    loading: boolean;
    error: string | null;
    ownershipThreshold: number;
  };
  
  // Player predictions
  predictions: {
    [playerId: number]: {
      predictions: any[];
      confidence: number;
      lastUpdated: string;
    };
  };
  
  // Settings
  settings: {
    autoRefresh: boolean;
    refreshInterval: number; // minutes
    showConfidenceScores: boolean;
  };
}

// Initial state
const initialState: RecommendationState = {
  transfers: {
    recommendations: [],
    lastUpdated: null,
    loading: false,
    error: null,
    requestParams: null,
  },
  captain: {
    recommendations: [],
    lastUpdated: null,
    loading: false,
    error: null,
  },
  differentials: {
    recommendations: [],
    lastUpdated: null,
    loading: false,
    error: null,
    ownershipThreshold: 5.0,
  },
  predictions: {},
  settings: {
    autoRefresh: true,
    refreshInterval: 30,
    showConfidenceScores: true,
  },
};

// Recommendation slice
const recommendationSlice = createSlice({
  name: 'recommendations',
  initialState,
  reducers: {
    // Transfer recommendations
    setTransferRecommendationsLoading: (state, action: PayloadAction<boolean>) => {
      state.transfers.loading = action.payload;
      if (action.payload) {
        state.transfers.error = null;
      }
    },
    setTransferRecommendations: (state, action: PayloadAction<{
      recommendations: TransferRecommendation[];
      requestParams: RecommendationState['transfers']['requestParams'];
    }>) => {
      state.transfers.recommendations = action.payload.recommendations;
      state.transfers.requestParams = action.payload.requestParams;
      state.transfers.lastUpdated = new Date().toISOString();
      state.transfers.loading = false;
      state.transfers.error = null;
    },
    setTransferRecommendationsError: (state, action: PayloadAction<string>) => {
      state.transfers.error = action.payload;
      state.transfers.loading = false;
    },
    clearTransferRecommendations: (state) => {
      state.transfers.recommendations = [];
      state.transfers.lastUpdated = null;
      state.transfers.error = null;
      state.transfers.requestParams = null;
    },
    
    // Captain recommendations
    setCaptainRecommendationsLoading: (state, action: PayloadAction<boolean>) => {
      state.captain.loading = action.payload;
      if (action.payload) {
        state.captain.error = null;
      }
    },
    setCaptainRecommendations: (state, action: PayloadAction<PlayerRecommendation[]>) => {
      state.captain.recommendations = action.payload;
      state.captain.lastUpdated = new Date().toISOString();
      state.captain.loading = false;
      state.captain.error = null;
    },
    setCaptainRecommendationsError: (state, action: PayloadAction<string>) => {
      state.captain.error = action.payload;
      state.captain.loading = false;
    },
    
    // Differential picks
    setDifferentialsLoading: (state, action: PayloadAction<boolean>) => {
      state.differentials.loading = action.payload;
      if (action.payload) {
        state.differentials.error = null;
      }
    },
    setDifferentials: (state, action: PayloadAction<PlayerRecommendation[]>) => {
      state.differentials.recommendations = action.payload;
      state.differentials.lastUpdated = new Date().toISOString();
      state.differentials.loading = false;
      state.differentials.error = null;
    },
    setDifferentialsError: (state, action: PayloadAction<string>) => {
      state.differentials.error = action.payload;
      state.differentials.loading = false;
    },
    setOwnershipThreshold: (state, action: PayloadAction<number>) => {
      state.differentials.ownershipThreshold = action.payload;
    },
    
    // Player predictions
    setPlayerPrediction: (state, action: PayloadAction<{
      playerId: number;
      predictions: any[];
      confidence: number;
    }>) => {
      state.predictions[action.payload.playerId] = {
        predictions: action.payload.predictions,
        confidence: action.payload.confidence,
        lastUpdated: new Date().toISOString(),
      };
    },
    removePlayerPrediction: (state, action: PayloadAction<number>) => {
      delete state.predictions[action.payload];
    },
    clearAllPredictions: (state) => {
      state.predictions = {};
    },
    
    // Settings
    updateRecommendationSettings: (state, action: PayloadAction<Partial<RecommendationState['settings']>>) => {
      state.settings = { ...state.settings, ...action.payload };
    },
    
    // Reset state
    resetRecommendationState: (state) => {
      return initialState;
    },
  },
});

export const {
  setTransferRecommendationsLoading,
  setTransferRecommendations,
  setTransferRecommendationsError,
  clearTransferRecommendations,
  setCaptainRecommendationsLoading,
  setCaptainRecommendations,
  setCaptainRecommendationsError,
  setDifferentialsLoading,
  setDifferentials,
  setDifferentialsError,
  setOwnershipThreshold,
  setPlayerPrediction,
  removePlayerPrediction,
  clearAllPredictions,
  updateRecommendationSettings,
  resetRecommendationState,
} = recommendationSlice.actions;

export default recommendationSlice.reducer;

// Selectors
export const selectTransferRecommendations = (state: { recommendations: RecommendationState }) => 
  state.recommendations.transfers;

export const selectCaptainRecommendations = (state: { recommendations: RecommendationState }) => 
  state.recommendations.captain;

export const selectDifferentials = (state: { recommendations: RecommendationState }) => 
  state.recommendations.differentials;

export const selectPlayerPrediction = (playerId: number) => 
  (state: { recommendations: RecommendationState }) => 
    state.recommendations.predictions[playerId];

export const selectAllPlayerPredictions = (state: { recommendations: RecommendationState }) => 
  state.recommendations.predictions;

export const selectRecommendationSettings = (state: { recommendations: RecommendationState }) => 
  state.recommendations.settings;

// Computed selectors
export const selectHasValidTransferRecommendations = (state: { recommendations: RecommendationState }) => {
  const { recommendations, lastUpdated } = state.recommendations.transfers;
  if (!lastUpdated || recommendations.length === 0) return false;
  
  // Check if recommendations are not older than 1 hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  return new Date(lastUpdated) > oneHourAgo;
};

export const selectTopTransferRecommendation = (state: { recommendations: RecommendationState }) => {
  const { recommendations } = state.recommendations.transfers;
  return recommendations.find(rec => rec.priority === 'high') || recommendations[0] || null;
};