import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { UserPreferences } from '@/types';

// Types
interface UserState {
  preferences: UserPreferences;
  onboardingCompleted: boolean;
  lastActiveDate: string | null;
}

// Initial state
const initialState: UserState = {
  preferences: {
    theme: 'system',
    notifications: {
      price_changes: true,
      deadline_reminders: true,
      transfer_suggestions: true,
      league_updates: true,
    },
    risk_level: 'balanced' as const,
    formation_preference: undefined,
  },
  onboardingCompleted: false,
  lastActiveDate: null,
};

// User slice
const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    updatePreferences: (state, action: PayloadAction<Partial<UserPreferences>>) => {
      state.preferences = { ...state.preferences, ...action.payload };
    },
    updateNotificationPreferences: (
      state,
      action: PayloadAction<Partial<UserPreferences['notifications']>>
    ) => {
      state.preferences.notifications = {
        ...state.preferences.notifications,
        ...action.payload,
      };
    },
    setThemePreference: (state, action: PayloadAction<'light' | 'dark' | 'system'>) => {
      state.preferences.theme = action.payload;
    },
    setRiskLevel: (state, action: PayloadAction<UserPreferences['risk_level']>) => {
      state.preferences.risk_level = action.payload;
    },
    setFormationPreference: (state, action: PayloadAction<UserPreferences['formation_preference']>) => {
      state.preferences.formation_preference = action.payload;
    },
    completeOnboarding: (state) => {
      state.onboardingCompleted = true;
    },
    updateLastActiveDate: (state) => {
      state.lastActiveDate = new Date().toISOString();
    },
    resetUserState: (state) => {
      return initialState;
    },
  },
});

export const {
  updatePreferences,
  updateNotificationPreferences,
  setThemePreference,
  setRiskLevel,
  setFormationPreference,
  completeOnboarding,
  updateLastActiveDate,
  resetUserState,
} = userSlice.actions;

export default userSlice.reducer;

// Selectors
export const selectUserPreferences = (state: { user: UserState }) => state.user.preferences;
export const selectThemePreference = (state: { user: UserState }) => state.user.preferences.theme;
export const selectNotificationPreferences = (state: { user: UserState }) => state.user.preferences.notifications;
export const selectRiskLevel = (state: { user: UserState }) => state.user.preferences.risk_level;
export const selectFormationPreference = (state: { user: UserState }) => state.user.preferences.formation_preference;
export const selectOnboardingCompleted = (state: { user: UserState }) => state.user.onboardingCompleted;
export const selectLastActiveDate = (state: { user: UserState }) => state.user.lastActiveDate;