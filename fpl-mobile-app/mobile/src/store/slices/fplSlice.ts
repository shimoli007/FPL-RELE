import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Player, Team, Gameweek, Fixture } from '@/types';

// Types
interface FPLState {
  // Bootstrap data
  players: Player[];
  teams: Team[];
  gameweeks: Gameweek[];
  currentGameweek: Gameweek | null;
  
  // Fixtures
  fixtures: Fixture[];
  upcomingFixtures: Fixture[];
  
  // User's team data
  userTeam: {
    teamId: number | null;
    picks: any[];
    chips: any[];
    transfers: any[];
    budget: number;
    freeTransfers: number;
  };
  
  // Loading states
  loading: {
    bootstrap: boolean;
    fixtures: boolean;
    userTeam: boolean;
  };
  
  // Errors
  error: string | null;
  
  // Last updated timestamps
  lastUpdated: {
    bootstrap: string | null;
    fixtures: string | null;
    userTeam: string | null;
  };
}

// Initial state
const initialState: FPLState = {
  players: [],
  teams: [],
  gameweeks: [],
  currentGameweek: null,
  fixtures: [],
  upcomingFixtures: [],
  userTeam: {
    teamId: null,
    picks: [],
    chips: [],
    transfers: [],
    budget: 0,
    freeTransfers: 1,
  },
  loading: {
    bootstrap: false,
    fixtures: false,
    userTeam: false,
  },
  error: null,
  lastUpdated: {
    bootstrap: null,
    fixtures: null,
    userTeam: null,
  },
};

// FPL slice
const fplSlice = createSlice({
  name: 'fpl',
  initialState,
  reducers: {
    // Bootstrap data actions
    setBootstrapLoading: (state, action: PayloadAction<boolean>) => {
      state.loading.bootstrap = action.payload;
    },
    setBootstrapData: (state, action: PayloadAction<{
      players: Player[];
      teams: Team[];
      gameweeks: Gameweek[];
    }>) => {
      state.players = action.payload.players;
      state.teams = action.payload.teams;
      state.gameweeks = action.payload.gameweeks;
      state.lastUpdated.bootstrap = new Date().toISOString();
    },
    setCurrentGameweek: (state, action: PayloadAction<Gameweek>) => {
      state.currentGameweek = action.payload;
    },
    
    // Fixtures actions
    setFixturesLoading: (state, action: PayloadAction<boolean>) => {
      state.loading.fixtures = action.payload;
    },
    setFixtures: (state, action: PayloadAction<Fixture[]>) => {
      state.fixtures = action.payload;
      state.lastUpdated.fixtures = new Date().toISOString();
    },
    setUpcomingFixtures: (state, action: PayloadAction<Fixture[]>) => {
      state.upcomingFixtures = action.payload;
    },
    
    // User team actions
    setUserTeamLoading: (state, action: PayloadAction<boolean>) => {
      state.loading.userTeam = action.payload;
    },
    setUserTeamId: (state, action: PayloadAction<number>) => {
      state.userTeam.teamId = action.payload;
    },
    setUserTeamData: (state, action: PayloadAction<{
      picks: any[];
      chips: any[];
      transfers: any[];
      budget: number;
      freeTransfers: number;
    }>) => {
      state.userTeam = { ...state.userTeam, ...action.payload };
      state.lastUpdated.userTeam = new Date().toISOString();
    },
    updateUserPicks: (state, action: PayloadAction<any[]>) => {
      state.userTeam.picks = action.payload;
    },
    updateBudget: (state, action: PayloadAction<number>) => {
      state.userTeam.budget = action.payload;
    },
    updateFreeTransfers: (state, action: PayloadAction<number>) => {
      state.userTeam.freeTransfers = action.payload;
    },
    
    // Player updates (for real-time price changes, etc.)
    updatePlayer: (state, action: PayloadAction<Partial<Player> & { id: number }>) => {
      const playerIndex = state.players.findIndex(p => p.id === action.payload.id);
      if (playerIndex !== -1) {
        state.players[playerIndex] = { ...state.players[playerIndex], ...action.payload };
      }
    },
    updatePlayerPrice: (state, action: PayloadAction<{ playerId: number; newPrice: number }>) => {
      const player = state.players.find(p => p.id === action.payload.playerId);
      if (player) {
        player.now_cost = action.payload.newPrice;
      }
    },
    
    // Error handling
    setFPLError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
    },
    clearFPLError: (state) => {
      state.error = null;
    },
    
    // Reset state
    resetFPLState: (state) => {
      return initialState;
    },
  },
});

export const {
  setBootstrapLoading,
  setBootstrapData,
  setCurrentGameweek,
  setFixturesLoading,
  setFixtures,
  setUpcomingFixtures,
  setUserTeamLoading,
  setUserTeamId,
  setUserTeamData,
  updateUserPicks,
  updateBudget,
  updateFreeTransfers,
  updatePlayer,
  updatePlayerPrice,
  setFPLError,
  clearFPLError,
  resetFPLState,
} = fplSlice.actions;

export default fplSlice.reducer;

// Selectors
export const selectPlayers = (state: { fpl: FPLState }) => state.fpl.players;
export const selectTeams = (state: { fpl: FPLState }) => state.fpl.teams;
export const selectGameweeks = (state: { fpl: FPLState }) => state.fpl.gameweeks;
export const selectCurrentGameweek = (state: { fpl: FPLState }) => state.fpl.currentGameweek;
export const selectFixtures = (state: { fpl: FPLState }) => state.fpl.fixtures;
export const selectUpcomingFixtures = (state: { fpl: FPLState }) => state.fpl.upcomingFixtures;
export const selectUserTeam = (state: { fpl: FPLState }) => state.fpl.userTeam;
export const selectFPLLoading = (state: { fpl: FPLState }) => state.fpl.loading;
export const selectFPLError = (state: { fpl: FPLState }) => state.fpl.error;
export const selectLastUpdated = (state: { fpl: FPLState }) => state.fpl.lastUpdated;

// Computed selectors
export const selectPlayerById = (playerId: number) => (state: { fpl: FPLState }) =>
  state.fpl.players.find(player => player.id === playerId);

export const selectTeamById = (teamId: number) => (state: { fpl: FPLState }) =>
  state.fpl.teams.find(team => team.id === teamId);

export const selectPlayersByPosition = (position: number) => (state: { fpl: FPLState }) =>
  state.fpl.players.filter(player => player.element_type === position);

export const selectPlayersByTeam = (teamId: number) => (state: { fpl: FPLState }) =>
  state.fpl.players.filter(player => player.team === teamId);