// Core application types

// API Types
export interface APIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  generated_at?: string;
  expires_at?: string;
}

export interface APIError {
  message: string;
  status?: number;
  code?: string;
  details?: Record<string, any>;
}

// FPL Types
export interface Player {
  id: number;
  web_name: string;
  first_name: string;
  second_name: string;
  team: number;
  team_code: number;
  element_type: number;
  now_cost: number;
  total_points: number;
  points_per_game: string;
  selected_by_percent: string;
  form: string;
  transfers_in: number;
  transfers_out: number;
  transfers_in_event: number;
  transfers_out_event: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
  goals_conceded: number;
  own_goals: number;
  penalties_saved: number;
  penalties_missed: number;
  yellow_cards: number;
  red_cards: number;
  saves: number;
  bonus: number;
  bps: number;
  influence: string;
  creativity: string;
  threat: string;
  ict_index: string;
  minutes: number;
  chance_of_playing_this_round: number | null;
  chance_of_playing_next_round: number | null;
  value_form: string;
  value_season: string;
  cost_change_start: number;
  cost_change_event: number;
  cost_change_start_fall: number;
  cost_change_event_fall: number;
  in_dreamteam: boolean;
  dreamteam_count: number;
  selected: boolean;
  transfers_out_event_ranking: number;
  transfers_in_event_ranking: number;
}

export interface Team {
  id: number;
  name: string;
  short_name: string;
  code: number;
  draw: number;
  form: null;
  loss: number;
  played: number;
  points: number;
  position: number;
  strength: number;
  team_division: null;
  unavailable: boolean;
  win: number;
  strength_overall_home: number;
  strength_overall_away: number;
  strength_attack_home: number;
  strength_attack_away: number;
  strength_defence_home: number;
  strength_defence_away: number;
  pulse_id: number;
}

export interface Gameweek {
  id: number;
  name: string;
  deadline_time: string;
  average_entry_score: number;
  finished: boolean;
  data_checked: boolean;
  highest_scoring_entry: number | null;
  deadline_time_epoch: number;
  deadline_time_game_offset: number;
  highest_score: number | null;
  is_previous: boolean;
  is_current: boolean;
  is_next: boolean;
}

export interface Fixture {
  code: number;
  event: number;
  finished: boolean;
  finished_provisional: boolean;
  id: number;
  kickoff_time: string;
  minutes: number;
  provisional_start_time: boolean;
  started: boolean;
  team_a: number;
  team_a_score: number | null;
  team_h: number;
  team_h_score: number | null;
  stats: any[];
  team_h_difficulty: number;
  team_a_difficulty: number;
  pulse_id: number;
}

// AI Recommendation Types
export enum RiskLevel {
  CONSERVATIVE = 'conservative',
  BALANCED = 'balanced',
  AGGRESSIVE = 'aggressive'
}

export enum Position {
  GOALKEEPER = 'GKP',
  DEFENDER = 'DEF',
  MIDFIELDER = 'MID',
  FORWARD = 'FWD'
}

export enum Formation {
  F_3_4_3 = '3-4-3',
  F_3_5_2 = '3-5-2',
  F_4_3_3 = '4-3-3',
  F_4_4_2 = '4-4-2',
  F_4_5_1 = '4-5-1',
  F_5_3_2 = '5-3-2',
  F_5_4_1 = '5-4-1'
}

export interface PlayerRecommendation {
  player_id: number;
  name: string;
  position: Position;
  team: string;
  price: number;
  expected_points: number;
  confidence_score: number;
  ownership_percentage: number;
  form_rating: number;
  fixture_difficulty: number;
  injury_risk: number;
  rotation_risk: number;
  reasons: string[];
  stats: Record<string, any>;
}

export interface TransferRecommendation {
  player_out: PlayerRecommendation;
  player_in: PlayerRecommendation;
  priority: 'high' | 'medium' | 'low';
  cost: number;
  expected_points_gain: number;
  confidence: number;
  reasoning: string;
  risk_factors: string[];
}

export interface TransferRequest {
  team_id: number;
  budget?: number;
  free_transfers?: number;
  wildcard_active?: boolean;
  gameweek?: number;
  risk_level?: RiskLevel;
  formation_preference?: Formation;
  max_transfers?: number;
  include_injured?: boolean;
}

// User Types
export interface User {
  id: string;
  email: string;
  username: string;
  fpl_team_id?: number;
  preferences: UserPreferences;
  created_at: string;
  updated_at: string;
}

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  notifications: {
    price_changes: boolean;
    deadline_reminders: boolean;
    transfer_suggestions: boolean;
    league_updates: boolean;
  };
  risk_level: RiskLevel;
  formation_preference?: Formation;
}

// Navigation Types
export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  Onboarding: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Team: undefined;
  Transfers: undefined;
  Leagues: undefined;
  Profile: undefined;
};

export type TeamStackParamList = {
  TeamOverview: undefined;
  PlayerDetails: { playerId: number };
  TeamSelection: undefined;
};

export type TransfersStackParamList = {
  TransferHub: undefined;
  TransferSuggestions: undefined;
  PlayerComparison: { playerIds: number[] };
  MarketWatch: undefined;
};

// Theme Types
export interface ThemeColors {
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  error: string;
  warning: string;
  success: string;
  text: string;
  textSecondary: string;
  border: string;
  disabled: string;
  placeholder: string;
  card: string;
  notification: string;
  backdrop: string;
  fpl: {
    goalkeeper: string;
    defender: string;
    midfielder: string;
    forward: string;
    difficulty: {
      easy: string;
      medium: string;
      hard: string;
    };
  };
}

export interface Theme {
  colors: ThemeColors;
  dark: boolean;
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
  };
  borderRadius: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  typography: {
    h1: TextStyle;
    h2: TextStyle;
    h3: TextStyle;
    h4: TextStyle;
    h5: TextStyle;
    h6: TextStyle;
    body1: TextStyle;
    body2: TextStyle;
    caption: TextStyle;
    button: TextStyle;
  };
  shadows: {
    light: ViewStyle;
    medium: ViewStyle;
    heavy: ViewStyle;
  };
}

// Component Types
export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'small' | 'medium' | 'large';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  elevation?: number;
  padding?: number;
}

export interface LoadingSpinnerProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
  style?: ViewStyle;
}

// WebSocket Types
export interface WebSocketMessage {
  type: string;
  data: any;
  timestamp?: string;
}

export interface WebSocketEvents {
  'price_changes': PriceChangeEvent;
  'gameweek_update': GameweekUpdateEvent;
  'transfer_deadline': DeadlineEvent;
  'league_update': LeagueUpdateEvent;
  'ai_recommendation': RecommendationEvent;
}

export interface PriceChangeEvent {
  player_id: number;
  old_price: number;
  new_price: number;
  change: number;
}

export interface GameweekUpdateEvent {
  gameweek: number;
  status: string;
  deadline: string;
}

export interface DeadlineEvent {
  gameweek: number;
  deadline: string;
  time_remaining: number;
}

export interface LeagueUpdateEvent {
  league_id: number;
  type: string;
  data: any;
}

export interface RecommendationEvent {
  type: 'transfer' | 'captain' | 'differential';
  recommendations: any[];
  generated_at: string;
}

// Utility Types
export type Maybe<T> = T | null | undefined;
export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;

// Import necessary React Native types
import { ViewStyle, TextStyle } from 'react-native';