// Navigation type definitions

export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Auth: undefined;
  Main: undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token: string };
};

export type MainTabParamList = {
  HomeTab: undefined;
  TeamTab: undefined;
  TransfersTab: undefined;
  LeaguesTab: undefined;
  ProfileTab: undefined;
};

export type HomeStackParamList = {
  Home: undefined;
  GameweekLive: { gameweek: number };
  PriceChanges: undefined;
  MarketWatch: undefined;
};

export type MainStackParamList = {
  Dashboard: undefined;
  LiveScores: undefined;
  Table: undefined;
  PlayerSuggestions: undefined;
  MyTeam: undefined;
  FixtureAnalysis: undefined;
  PlayerDetails: { playerId: number };
  FixtureDetails: { fixtureId: number };
};

export type TeamStackParamList = {
  TeamOverview: undefined;
  PlayerDetails: { playerId: number; playerName?: string };
  TeamSelection: undefined;
  FormationView: undefined;
  PlayerStats: { playerId: number };
  PlayerComparison: { playerIds: number[] };
};

export type TransfersStackParamList = {
  TransferHub: undefined;
  TransferSuggestions: undefined;
  PlayerSearch: { position?: number; maxPrice?: number };
  PlayerComparison: { playerIds: number[] };
  TransferPlanner: undefined;
  WildcardPlanner: undefined;
  MarketWatch: undefined;
  PricePredictor: undefined;
};

export type LeaguesStackParamList = {
  MyLeagues: undefined;
  LeagueDetails: { leagueId: number; leagueName: string };
  LeagueStandings: { leagueId: number };
  CreateLeague: undefined;
  JoinLeague: undefined;
  PublicLeagues: undefined;
};

export type ProfileStackParamList = {
  Profile: undefined;
  Settings: undefined;
  NotificationSettings: undefined;
  ThemeSettings: undefined;
  AccountSettings: undefined;
  FPLTeamLink: undefined;
  Statistics: undefined;
  About: undefined;
  Help: undefined;
  PrivacyPolicy: undefined;
  TermsOfService: undefined;
};