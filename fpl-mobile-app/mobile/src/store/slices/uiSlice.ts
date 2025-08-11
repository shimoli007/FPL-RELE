import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// Types
interface UIState {
  // Navigation
  activeTab: string;
  
  // Modals
  modals: {
    playerDetails: {
      isOpen: boolean;
      playerId: number | null;
    };
    transferConfirmation: {
      isOpen: boolean;
      transferData: any | null;
    };
    settings: {
      isOpen: boolean;
    };
  };
  
  // Notifications/Toasts
  notifications: Array<{
    id: string;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
    timestamp: string;
    duration?: number;
  }>;
  
  // Loading states for UI components
  componentLoading: {
    [componentId: string]: boolean;
  };
  
  // Connection status
  isOnline: boolean;
  isConnectedToWebSocket: boolean;
  
  // App state
  isAppActive: boolean;
  lastBackgroundTime: string | null;
  
  // Pull-to-refresh states
  refreshing: {
    home: boolean;
    team: boolean;
    transfers: boolean;
    leagues: boolean;
  };
  
  // Search and filter states
  search: {
    query: string;
    filters: {
      position: number[];
      team: number[];
      priceRange: [number, number];
      sortBy: 'name' | 'price' | 'points' | 'form';
      sortOrder: 'asc' | 'desc';
    };
  };
}

// Initial state
const initialState: UIState = {
  activeTab: 'Home',
  modals: {
    playerDetails: {
      isOpen: false,
      playerId: null,
    },
    transferConfirmation: {
      isOpen: false,
      transferData: null,
    },
    settings: {
      isOpen: false,
    },
  },
  notifications: [],
  componentLoading: {},
  isOnline: true,
  isConnectedToWebSocket: false,
  isAppActive: true,
  lastBackgroundTime: null,
  refreshing: {
    home: false,
    team: false,
    transfers: false,
    leagues: false,
  },
  search: {
    query: '',
    filters: {
      position: [],
      team: [],
      priceRange: [4.0, 15.0],
      sortBy: 'points',
      sortOrder: 'desc',
    },
  },
};

// UI slice
const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    // Navigation
    setActiveTab: (state, action: PayloadAction<string>) => {
      state.activeTab = action.payload;
    },
    
    // Modals
    openPlayerDetailsModal: (state, action: PayloadAction<number>) => {
      state.modals.playerDetails.isOpen = true;
      state.modals.playerDetails.playerId = action.payload;
    },
    closePlayerDetailsModal: (state) => {
      state.modals.playerDetails.isOpen = false;
      state.modals.playerDetails.playerId = null;
    },
    openTransferConfirmationModal: (state, action: PayloadAction<any>) => {
      state.modals.transferConfirmation.isOpen = true;
      state.modals.transferConfirmation.transferData = action.payload;
    },
    closeTransferConfirmationModal: (state) => {
      state.modals.transferConfirmation.isOpen = false;
      state.modals.transferConfirmation.transferData = null;
    },
    openSettingsModal: (state) => {
      state.modals.settings.isOpen = true;
    },
    closeSettingsModal: (state) => {
      state.modals.settings.isOpen = false;
    },
    
    // Notifications
    addNotification: (state, action: PayloadAction<{
      type: 'success' | 'error' | 'warning' | 'info';
      title: string;
      message: string;
      duration?: number;
    }>) => {
      const notification = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        ...action.payload,
        timestamp: new Date().toISOString(),
      };
      state.notifications.push(notification);
      
      // Keep only last 10 notifications
      if (state.notifications.length > 10) {
        state.notifications = state.notifications.slice(-10);
      }
    },
    removeNotification: (state, action: PayloadAction<string>) => {
      state.notifications = state.notifications.filter(n => n.id !== action.payload);
    },
    clearAllNotifications: (state) => {
      state.notifications = [];
    },
    
    // Component loading
    setComponentLoading: (state, action: PayloadAction<{ componentId: string; loading: boolean }>) => {
      state.componentLoading[action.payload.componentId] = action.payload.loading;
    },
    clearComponentLoading: (state, action: PayloadAction<string>) => {
      delete state.componentLoading[action.payload];
    },
    
    // Connection status
    setOnlineStatus: (state, action: PayloadAction<boolean>) => {
      state.isOnline = action.payload;
    },
    setWebSocketConnectionStatus: (state, action: PayloadAction<boolean>) => {
      state.isConnectedToWebSocket = action.payload;
    },
    
    // App state
    setAppActive: (state, action: PayloadAction<boolean>) => {
      state.isAppActive = action.payload;
      if (!action.payload) {
        state.lastBackgroundTime = new Date().toISOString();
      }
    },
    
    // Pull-to-refresh
    setRefreshing: (state, action: PayloadAction<{ screen: keyof UIState['refreshing']; refreshing: boolean }>) => {
      state.refreshing[action.payload.screen] = action.payload.refreshing;
    },
    
    // Search and filters
    setSearchQuery: (state, action: PayloadAction<string>) => {
      state.search.query = action.payload;
    },
    updateSearchFilters: (state, action: PayloadAction<Partial<UIState['search']['filters']>>) => {
      state.search.filters = { ...state.search.filters, ...action.payload };
    },
    clearSearchFilters: (state) => {
      state.search.filters = initialState.search.filters;
    },
    clearSearch: (state) => {
      state.search.query = '';
      state.search.filters = initialState.search.filters;
    },
    
    // Reset state
    resetUIState: (state) => {
      return initialState;
    },
  },
});

export const {
  setActiveTab,
  openPlayerDetailsModal,
  closePlayerDetailsModal,
  openTransferConfirmationModal,
  closeTransferConfirmationModal,
  openSettingsModal,
  closeSettingsModal,
  addNotification,
  removeNotification,
  clearAllNotifications,
  setComponentLoading,
  clearComponentLoading,
  setOnlineStatus,
  setWebSocketConnectionStatus,
  setAppActive,
  setRefreshing,
  setSearchQuery,
  updateSearchFilters,
  clearSearchFilters,
  clearSearch,
  resetUIState,
} = uiSlice.actions;

export default uiSlice.reducer;

// Selectors
export const selectActiveTab = (state: { ui: UIState }) => state.ui.activeTab;
export const selectModals = (state: { ui: UIState }) => state.ui.modals;
export const selectNotifications = (state: { ui: UIState }) => state.ui.notifications;
export const selectComponentLoading = (componentId: string) => (state: { ui: UIState }) => 
  state.ui.componentLoading[componentId] || false;
export const selectConnectionStatus = (state: { ui: UIState }) => ({
  isOnline: state.ui.isOnline,
  isConnectedToWebSocket: state.ui.isConnectedToWebSocket,
});
export const selectAppState = (state: { ui: UIState }) => ({
  isActive: state.ui.isAppActive,
  lastBackgroundTime: state.ui.lastBackgroundTime,
});
export const selectRefreshing = (state: { ui: UIState }) => state.ui.refreshing;
export const selectSearch = (state: { ui: UIState }) => state.ui.search;