"""
Prediction Engine Service

Handles fixture analysis, form prediction models, and player performance forecasting
for the FPL AI recommendation system.
"""

import logging
import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Any, Tuple
from datetime import datetime, timedelta
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import joblib
import asyncio
from enum import Enum

from ..models import (
    FixtureAnalysis, FormAnalysis, PlayerPrediction,
    PerformanceStats, Position
)

logger = logging.getLogger(__name__)

class FixtureStrength(Enum):
    """Fixture strength ratings"""
    VERY_EASY = 1
    EASY = 2
    MODERATE = 3
    DIFFICULT = 4
    VERY_DIFFICULT = 5

class FormTrend(Enum):
    """Form trend indicators"""
    IMPROVING = "improving"
    STABLE = "stable"
    DECLINING = "declining"

class PredictionEngine:
    """AI-powered prediction engine for fixtures, form, and player performance"""

    def __init__(self, data_pipeline):
        self.data_pipeline = data_pipeline
        self.models = {}
        self.scalers = {}
        self.fixture_strength_model = None
        self.form_prediction_model = None
        self.performance_tracker = {}
        
    async def initialize(self):
        """Initialize the prediction engine and load/train models"""
        try:
            logger.info("Initializing Prediction Engine...")
            
            # Initialize models
            await self._initialize_models()
            
            # Load existing models if available
            await self._load_models()
            
            # If no models exist, train new ones
            if not self.models:
                await self._train_initial_models()
            
            logger.info("✅ Prediction Engine initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize Prediction Engine: {e}")
            raise

    async def _initialize_models(self):
        """Initialize ML models"""
        self.models = {
            'points_prediction': GradientBoostingRegressor(
                n_estimators=100,
                learning_rate=0.1,
                max_depth=6,
                random_state=42
            ),
            'form_prediction': RandomForestRegressor(
                n_estimators=80,
                max_depth=8,
                random_state=42
            ),
            'fixture_difficulty': RandomForestRegressor(
                n_estimators=60,
                max_depth=5,
                random_state=42
            ),
            'goals_prediction': GradientBoostingRegressor(
                n_estimators=80,
                learning_rate=0.1,
                max_depth=4,
                random_state=42
            ),
            'assists_prediction': RandomForestRegressor(
                n_estimators=60,
                max_depth=6,
                random_state=42
            ),
            'clean_sheet_probability': RandomForestRegressor(
                n_estimators=70,
                max_depth=5,
                random_state=42
            )
        }
        
        # Initialize scalers for each model
        for model_name in self.models.keys():
            self.scalers[model_name] = StandardScaler()

    async def _load_models(self):
        """Load pre-trained models from disk if available"""
        try:
            # Try to load models from disk
            for model_name in self.models.keys():
                try:
                    model_path = f"models/{model_name}_model.joblib"
                    scaler_path = f"models/{model_name}_scaler.joblib"
                    
                    self.models[model_name] = joblib.load(model_path)
                    self.scalers[model_name] = joblib.load(scaler_path)
                    
                except FileNotFoundError:
                    logger.info(f"No pre-trained model found for {model_name}")
                    
        except Exception as e:
            logger.warning(f"Error loading models: {e}")

    async def _train_initial_models(self):
        """Train initial models with available data"""
        try:
            logger.info("Training initial prediction models...")
            
            # Get training data
            historical_data = await self.data_pipeline.get_historical_player_data()
            fixture_data = await self.data_pipeline.get_historical_fixture_data()
            
            if historical_data and len(historical_data) > 100:
                await self._train_models_with_data(historical_data, fixture_data)
                logger.info("✅ Initial models trained successfully")
            else:
                logger.warning("Insufficient data for model training")
                
        except Exception as e:
            logger.error(f"Failed to train initial models: {e}")

    async def _train_models_with_data(self, player_data: List[Dict], fixture_data: List[Dict]):
        """Train models with historical data"""
        try:
            # Prepare training data
            df = pd.DataFrame(player_data)
            features = await self._prepare_features(df, fixture_data)
            
            # Train each model
            for model_name, model in self.models.items():
                if model_name in features:
                    X, y = features[model_name]
                    
                    if len(X) > 20:  # Minimum data requirement
                        # Split data
                        X_train, X_test, y_train, y_test = train_test_split(
                            X, y, test_size=0.2, random_state=42
                        )
                        
                        # Scale features
                        X_train_scaled = self.scalers[model_name].fit_transform(X_train)
                        X_test_scaled = self.scalers[model_name].transform(X_test)
                        
                        # Train model
                        model.fit(X_train_scaled, y_train)
                        
                        # Evaluate model
                        y_pred = model.predict(X_test_scaled)
                        mae = mean_absolute_error(y_test, y_pred)
                        r2 = r2_score(y_test, y_pred)
                        
                        # Track performance
                        self.performance_tracker[model_name] = {
                            'mae': mae,
                            'r2_score': r2,
                            'last_trained': datetime.utcnow(),
                            'data_points': len(X)
                        }
                        
                        logger.info(f"Model {model_name}: MAE={mae:.3f}, R²={r2:.3f}")
                        
        except Exception as e:
            logger.error(f"Error training models: {e}")

    async def _prepare_features(self, df: pd.DataFrame, fixture_data: List[Dict]) -> Dict[str, Tuple]:
        """Prepare feature matrices for different prediction tasks"""
        features = {}
        
        try:
            # Base features
            base_features = [
                'total_points', 'goals_scored', 'assists', 'clean_sheets',
                'goals_conceded', 'own_goals', 'penalties_saved',
                'penalties_missed', 'yellow_cards', 'red_cards',
                'saves', 'bonus', 'bps', 'influence', 'creativity',
                'threat', 'ict_index', 'minutes', 'form'
            ]
            
            # Create fixture difficulty features
            fixture_df = pd.DataFrame(fixture_data) if fixture_data else pd.DataFrame()
            
            # Points prediction features
            points_features = base_features + ['fixture_difficulty', 'home_advantage', 'recent_form']
            X_points = df[points_features].fillna(0)
            y_points = df['total_points']
            features['points_prediction'] = (X_points, y_points)
            
            # Form prediction features
            form_features = ['form', 'total_points', 'minutes', 'ict_index', 'fixture_difficulty']
            X_form = df[form_features].fillna(0)
            y_form = df['form']
            features['form_prediction'] = (X_form, y_form)
            
            # Goals prediction
            goal_features = ['threat', 'creativity', 'minutes', 'fixture_difficulty', 'home_advantage']
            X_goals = df[goal_features].fillna(0)
            y_goals = df['goals_scored']
            features['goals_prediction'] = (X_goals, y_goals)
            
            # Assists prediction
            assist_features = ['creativity', 'threat', 'minutes', 'fixture_difficulty']
            X_assists = df[assist_features].fillna(0)
            y_assists = df['assists']
            features['assists_prediction'] = (X_assists, y_assists)
            
            # Clean sheet probability (for defenders/goalkeepers)
            cs_features = ['goals_conceded', 'saves', 'fixture_difficulty', 'team_strength']
            X_cs = df[cs_features].fillna(0)
            y_cs = df['clean_sheets']
            features['clean_sheet_probability'] = (X_cs, y_cs)
            
            return features
            
        except Exception as e:
            logger.error(f"Error preparing features: {e}")
            return {}

    async def get_player_predictions(
        self,
        player_id: int,
        gameweeks: int = 5,
        include_confidence: bool = True
    ) -> Dict[str, Any]:
        """Get AI predictions for a specific player"""
        try:
            logger.info(f"Generating predictions for player {player_id}")
            
            # Get player data
            player_data = await self.data_pipeline.get_player_data(player_id)
            if not player_data:
                raise ValueError(f"Player {player_id} not found")
            
            # Get recent performance history
            recent_history = await self.data_pipeline.get_player_history(player_id, gameweeks=10)
            
            # Get upcoming fixtures
            fixtures = await self.data_pipeline.get_player_fixtures(player_id, gameweeks)
            
            # Generate predictions for each gameweek
            predictions = []
            confidence_intervals = {}
            
            for i in range(gameweeks):
                gw_prediction = await self._predict_gameweek_performance(
                    player_data, recent_history, fixtures[i] if i < len(fixtures) else None
                )
                predictions.append(gw_prediction)
            
            if include_confidence:
                confidence_intervals = await self._calculate_confidence_intervals(
                    player_id, predictions
                )
            
            # Analyze trends
            trend_analysis = await self._analyze_performance_trends(recent_history, predictions)
            
            # Identify key factors
            key_factors = await self._identify_key_factors(player_data, fixtures)
            
            return {
                'player_id': player_id,
                'name': player_data.get('web_name'),
                'predictions': predictions,
                'confidence_intervals': confidence_intervals if include_confidence else None,
                'trend_analysis': trend_analysis,
                'key_factors': key_factors
            }
            
        except Exception as e:
            logger.error(f"Error generating player predictions: {e}")
            raise

    async def _predict_gameweek_performance(
        self,
        player_data: Dict,
        recent_history: List[Dict],
        fixture: Optional[Dict]
    ) -> Dict[str, Any]:
        """Predict performance for a single gameweek"""
        try:
            # Prepare features
            features = await self._prepare_player_features(player_data, recent_history, fixture)
            
            predictions = {}
            
            # Generate predictions using trained models
            for model_name, model in self.models.items():
                if model_name in self.scalers and hasattr(model, 'predict'):
                    try:
                        # Scale features
                        features_scaled = self.scalers[model_name].transform([features])
                        
                        # Make prediction
                        prediction = model.predict(features_scaled)[0]
                        predictions[model_name.replace('_prediction', '')] = max(0, prediction)
                        
                    except Exception as e:
                        logger.warning(f"Error predicting {model_name}: {e}")
                        predictions[model_name.replace('_prediction', '')] = 0
            
            # Calculate expected points
            expected_points = predictions.get('points', 0)
            if 'goals' in predictions and 'assists' in predictions:
                # Alternative points calculation
                pos_multiplier = self._get_position_multiplier(player_data.get('element_type', 3))
                alt_points = (
                    predictions['goals'] * pos_multiplier['goals'] +
                    predictions['assists'] * 3 +
                    predictions.get('clean_sheet_probability', 0) * pos_multiplier['clean_sheet'] +
                    2  # Base points for playing
                )
                expected_points = max(expected_points, alt_points)
            
            return {
                'gameweek': fixture.get('event', 0) if fixture else 0,
                'expected_points': round(expected_points, 1),
                'goals_expected': round(predictions.get('goals', 0), 2),
                'assists_expected': round(predictions.get('assists', 0), 2),
                'clean_sheet_probability': round(predictions.get('clean_sheet_probability', 0), 2),
                'fixture_difficulty': fixture.get('difficulty', 3) if fixture else 3,
                'home_advantage': fixture.get('is_home', False) if fixture else False,
                'opponent': fixture.get('opponent_team', {}).get('short_name', 'TBD') if fixture else 'TBD'
            }
            
        except Exception as e:
            logger.error(f"Error predicting gameweek performance: {e}")
            return {
                'expected_points': 0,
                'goals_expected': 0,
                'assists_expected': 0,
                'clean_sheet_probability': 0,
                'fixture_difficulty': 3
            }

    def _get_position_multiplier(self, position: int) -> Dict[str, int]:
        """Get scoring multipliers based on position"""
        multipliers = {
            1: {'goals': 6, 'clean_sheet': 4},  # Goalkeeper
            2: {'goals': 6, 'clean_sheet': 4},  # Defender
            3: {'goals': 5, 'clean_sheet': 1},  # Midfielder
            4: {'goals': 4, 'clean_sheet': 0}   # Forward
        }
        return multipliers.get(position, multipliers[3])

    async def _prepare_player_features(
        self,
        player_data: Dict,
        recent_history: List[Dict],
        fixture: Optional[Dict]
    ) -> List[float]:
        """Prepare feature vector for a player"""
        features = []
        
        try:
            # Basic player features
            features.extend([
                player_data.get('total_points', 0),
                player_data.get('goals_scored', 0),
                player_data.get('assists', 0),
                player_data.get('clean_sheets', 0),
                player_data.get('goals_conceded', 0),
                player_data.get('own_goals', 0),
                player_data.get('penalties_saved', 0),
                player_data.get('penalties_missed', 0),
                player_data.get('yellow_cards', 0),
                player_data.get('red_cards', 0),
                player_data.get('saves', 0),
                player_data.get('bonus', 0),
                player_data.get('bps', 0),
                player_data.get('influence', 0),
                player_data.get('creativity', 0),
                player_data.get('threat', 0),
                player_data.get('ict_index', 0),
                player_data.get('minutes', 0),
                float(player_data.get('form', 0))
            ])
            
            # Fixture-based features
            if fixture:
                features.extend([
                    fixture.get('difficulty', 3),
                    1 if fixture.get('is_home', False) else 0
                ])
            else:
                features.extend([3, 0])  # Default values
            
            # Recent form features
            if recent_history:
                recent_points = [h.get('total_points', 0) for h in recent_history[-5:]]
                features.extend([
                    np.mean(recent_points) if recent_points else 0,
                    np.std(recent_points) if len(recent_points) > 1 else 0
                ])
            else:
                features.extend([0, 0])
            
            # Pad or truncate to ensure consistent feature length
            target_length = 23  # Adjust based on model training
            if len(features) < target_length:
                features.extend([0] * (target_length - len(features)))
            elif len(features) > target_length:
                features = features[:target_length]
            
            return features
            
        except Exception as e:
            logger.error(f"Error preparing player features: {e}")
            return [0] * 23

    async def analyze_fixtures(
        self,
        team_id: Optional[int] = None,
        gameweeks: int = 5,
        include_predictions: bool = True
    ) -> Dict[str, Any]:
        """Analyze fixtures and provide difficulty ratings"""
        try:
            logger.info(f"Analyzing fixtures for team {team_id}")
            
            if team_id:
                fixtures = await self.data_pipeline.get_team_fixtures(team_id, gameweeks)
                teams_to_analyze = [team_id]
            else:
                fixtures = await self.data_pipeline.get_all_fixtures(gameweeks)
                teams_to_analyze = list(range(1, 21))  # All 20 teams
            
            analyses = []
            
            for team in teams_to_analyze:
                team_fixtures = [f for f in fixtures if f.get('team_h') == team or f.get('team_a') == team]
                
                if team_fixtures:
                    analysis = await self._analyze_team_fixtures(team, team_fixtures, include_predictions)
                    analyses.append(analysis)
            
            return {
                'fixtures_analysis': analyses,
                'generated_at': datetime.utcnow().isoformat(),
                'gameweeks_analyzed': gameweeks
            }
            
        except Exception as e:
            logger.error(f"Error analyzing fixtures: {e}")
            raise

    async def _analyze_team_fixtures(
        self,
        team_id: int,
        fixtures: List[Dict],
        include_predictions: bool
    ) -> Dict[str, Any]:
        """Analyze fixtures for a specific team"""
        try:
            team_data = await self.data_pipeline.get_team_data(team_id)
            team_name = team_data.get('name', f'Team {team_id}')
            
            # Analyze each fixture
            fixture_analyses = []
            total_difficulty = 0
            predicted_points = 0
            
            for fixture in fixtures:
                fixture_analysis = await self._analyze_single_fixture(fixture, team_id)
                fixture_analyses.append(fixture_analysis)
                total_difficulty += fixture_analysis.get('difficulty_rating', 3)
                
                if include_predictions:
                    predicted_points += fixture_analysis.get('predicted_team_points', 0)
            
            # Calculate average difficulty
            avg_difficulty = total_difficulty / len(fixtures) if fixtures else 3
            
            # Team strength analysis
            strength_analysis = await self._analyze_team_strength(team_id)
            
            # Key matchups
            key_matchups = await self._identify_key_matchups(fixtures, team_id)
            
            return {
                'team_id': team_id,
                'team_name': team_name,
                'fixtures': fixture_analyses,
                'difficulty_rating': round(avg_difficulty, 2),
                'predicted_points': round(predicted_points, 1) if include_predictions else None,
                'strength_analysis': strength_analysis,
                'key_matchups': key_matchups
            }
            
        except Exception as e:
            logger.error(f"Error analyzing team fixtures: {e}")
            return {
                'team_id': team_id,
                'team_name': f'Team {team_id}',
                'fixtures': [],
                'difficulty_rating': 3.0,
                'predicted_points': 0,
                'strength_analysis': {},
                'key_matchups': []
            }

    async def _analyze_single_fixture(self, fixture: Dict, team_id: int) -> Dict[str, Any]:
        """Analyze a single fixture"""
        try:
            is_home = fixture.get('team_h') == team_id
            opponent_id = fixture.get('team_a') if is_home else fixture.get('team_h')
            
            # Get team strengths
            team_strength = await self.data_pipeline.get_team_strength(team_id)
            opponent_strength = await self.data_pipeline.get_team_strength(opponent_id)
            
            # Calculate difficulty rating
            if is_home:
                # Home advantage
                difficulty_rating = max(1, min(5, opponent_strength.get('overall', 3) - 0.3))
            else:
                # Away disadvantage
                difficulty_rating = max(1, min(5, opponent_strength.get('overall', 3) + 0.3))
            
            # Get match predictions
            match_prediction = await self._predict_match_outcome(team_id, opponent_id, is_home)
            
            return {
                'gameweek': fixture.get('event'),
                'opponent_id': opponent_id,
                'opponent_name': fixture.get('opponent_name', f'Team {opponent_id}'),
                'is_home': is_home,
                'difficulty_rating': round(difficulty_rating, 1),
                'predicted_team_points': match_prediction.get('expected_points', 0),
                'win_probability': match_prediction.get('win_probability', 0.33),
                'clean_sheet_probability': match_prediction.get('clean_sheet_probability', 0.25),
                'goals_expected': match_prediction.get('goals_expected', 1.0)
            }
            
        except Exception as e:
            logger.error(f"Error analyzing single fixture: {e}")
            return {
                'difficulty_rating': 3.0,
                'predicted_team_points': 0,
                'win_probability': 0.33,
                'clean_sheet_probability': 0.25
            }

    async def analyze_player_form(
        self,
        player_id: int,
        gameweeks_back: int = 6,
        include_trends: bool = True,
        include_comparisons: bool = False
    ) -> Dict[str, Any]:
        """Analyze player form and trends"""
        try:
            logger.info(f"Analyzing form for player {player_id}")
            
            # Get player data
            player_data = await self.data_pipeline.get_player_data(player_id)
            if not player_data:
                raise ValueError(f"Player {player_id} not found")
            
            # Get recent performance history
            recent_performances = await self.data_pipeline.get_player_history(
                player_id, gameweeks=gameweeks_back
            )
            
            if not recent_performances:
                return await self._generate_default_form_analysis(player_data)
            
            # Calculate current form rating
            current_form = await self._calculate_form_rating(recent_performances)
            
            # Determine form trend
            form_trend = await self._determine_form_trend(recent_performances)
            
            # Calculate consistency rating
            consistency_rating = await self._calculate_consistency(recent_performances)
            
            # Analyze recent performances
            performance_analysis = await self._analyze_recent_performances(recent_performances)
            
            # Position comparisons
            comparison_data = {}
            if include_comparisons:
                comparison_data = await self._compare_to_position_peers(player_data, current_form)
            
            # Identify factors affecting form
            form_factors = await self._identify_form_factors(player_data, recent_performances)
            
            return {
                'player_id': player_id,
                'name': player_data.get('web_name'),
                'current_form': round(current_form, 1),
                'form_trend': form_trend,
                'consistency_rating': round(consistency_rating, 2),
                'recent_performances': performance_analysis,
                'comparison_to_position': comparison_data if include_comparisons else {},
                'factors_affecting_form': form_factors
            }
            
        except Exception as e:
            logger.error(f"Error analyzing player form: {e}")
            raise

    async def _calculate_form_rating(self, performances: List[Dict]) -> float:
        """Calculate form rating based on recent performances"""
        if not performances:
            return 0.0
        
        # Weight recent games more heavily
        weights = [0.4, 0.3, 0.2, 0.1] if len(performances) >= 4 else [1.0]
        weighted_points = []
        
        for i, perf in enumerate(performances[-4:]):  # Last 4 games
            weight = weights[i] if i < len(weights) else 0.1
            points = perf.get('total_points', 0)
            weighted_points.append(points * weight)
        
        return sum(weighted_points)

    async def _determine_form_trend(self, performances: List[Dict]) -> str:
        """Determine if form is improving, stable, or declining"""
        if len(performances) < 3:
            return FormTrend.STABLE.value
        
        # Get points from last 6 games
        recent_points = [p.get('total_points', 0) for p in performances[-6:]]
        
        # Calculate trend using linear regression
        if len(recent_points) >= 3:
            x = np.arange(len(recent_points))
            slope = np.polyfit(x, recent_points, 1)[0]
            
            if slope > 0.5:
                return FormTrend.IMPROVING.value
            elif slope < -0.5:
                return FormTrend.DECLINING.value
        
        return FormTrend.STABLE.value

    async def _calculate_consistency(self, performances: List[Dict]) -> float:
        """Calculate consistency rating based on point variance"""
        if len(performances) < 2:
            return 0.0
        
        points = [p.get('total_points', 0) for p in performances]
        mean_points = np.mean(points)
        std_points = np.std(points)
        
        # Consistency is inverse of coefficient of variation
        if mean_points > 0:
            cv = std_points / mean_points
            consistency = max(0, 1 - cv)
        else:
            consistency = 0
        
        return min(1.0, consistency)

    async def get_performance_stats(self) -> Dict[str, Any]:
        """Get AI model performance statistics"""
        try:
            stats = []
            
            for model_name, performance in self.performance_tracker.items():
                stats.append({
                    'model_name': model_name,
                    'accuracy': 1 - min(1.0, performance.get('mae', 1.0)),  # Approximate accuracy
                    'precision': performance.get('r2_score', 0.0),
                    'recall': performance.get('r2_score', 0.0),
                    'f1_score': performance.get('r2_score', 0.0),
                    'mean_absolute_error': performance.get('mae', 0.0),
                    'predictions_made': performance.get('predictions_made', 0),
                    'last_updated': performance.get('last_trained', datetime.utcnow())
                })
            
            return {
                'models': stats,
                'total_models': len(stats),
                'overall_health': 'healthy' if len(stats) > 0 else 'unhealthy',
                'last_training': max([s['last_updated'] for s in stats]) if stats else None
            }
            
        except Exception as e:
            logger.error(f"Error getting performance stats: {e}")
            return {
                'models': [],
                'total_models': 0,
                'overall_health': 'unhealthy',
                'error': str(e)
            }

    async def retrain_models(self):
        """Retrain models with latest data"""
        try:
            logger.info("Retraining prediction models...")
            
            # Get latest training data
            historical_data = await self.data_pipeline.get_historical_player_data()
            fixture_data = await self.data_pipeline.get_historical_fixture_data()
            
            if historical_data and len(historical_data) > 100:
                await self._train_models_with_data(historical_data, fixture_data)
                logger.info("✅ Models retrained successfully")
            else:
                logger.warning("Insufficient data for model retraining")
                
        except Exception as e:
            logger.error(f"Error retraining models: {e}")
            raise

    # Helper methods for various analyses
    async def _analyze_team_strength(self, team_id: int) -> Dict[str, float]:
        """Analyze team's offensive and defensive strength"""
        # Placeholder implementation
        return {
            'offensive_strength': 1.0,
            'defensive_strength': 1.0,
            'home_advantage': 0.3,
            'away_performance': 0.9,
            'recent_form': 1.0
        }

    async def _identify_key_matchups(self, fixtures: List[Dict], team_id: int) -> List[Dict[str, Any]]:
        """Identify key matchups in upcoming fixtures"""
        # Placeholder implementation
        return []

    async def _predict_match_outcome(self, team_id: int, opponent_id: int, is_home: bool) -> Dict[str, float]:
        """Predict match outcome between two teams"""
        # Placeholder implementation
        return {
            'win_probability': 0.4 if is_home else 0.3,
            'draw_probability': 0.3,
            'loss_probability': 0.3 if is_home else 0.4,
            'expected_points': 1.5 if is_home else 1.2,
            'goals_expected': 1.2,
            'clean_sheet_probability': 0.25
        }

    async def _generate_default_form_analysis(self, player_data: Dict) -> Dict[str, Any]:
        """Generate default form analysis when no history available"""
        return {
            'player_id': player_data.get('id'),
            'name': player_data.get('web_name'),
            'current_form': float(player_data.get('form', 0)),
            'form_trend': FormTrend.STABLE.value,
            'consistency_rating': 0.0,
            'recent_performances': [],
            'comparison_to_position': {},
            'factors_affecting_form': ['Insufficient historical data']
        }

    async def _analyze_recent_performances(self, performances: List[Dict]) -> List[Dict[str, Any]]:
        """Analyze recent performance data"""
        return [
            {
                'gameweek': p.get('round', 0),
                'points': p.get('total_points', 0),
                'goals': p.get('goals_scored', 0),
                'assists': p.get('assists', 0),
                'minutes': p.get('minutes', 0),
                'opponent': p.get('opponent_team', 'Unknown')
            }
            for p in performances[-5:]  # Last 5 performances
        ]

    async def _compare_to_position_peers(self, player_data: Dict, current_form: float) -> Dict[str, float]:
        """Compare player to others in same position"""
        position = player_data.get('element_type', 3)
        
        # Placeholder - would compare to actual position averages
        return {
            'position_average_form': current_form * 0.9,
            'percentile_rank': 0.65,
            'top_performers_gap': current_form * 0.1
        }

    async def _identify_form_factors(self, player_data: Dict, performances: List[Dict]) -> List[str]:
        """Identify factors affecting player form"""
        factors = []
        
        # Check recent minutes
        recent_minutes = [p.get('minutes', 0) for p in performances[-3:]]
        if recent_minutes and np.mean(recent_minutes) < 60:
            factors.append("Limited playing time in recent games")
        
        # Check injury status
        if player_data.get('chance_of_playing_next_round', 100) < 75:
            factors.append("Injury concerns affecting availability")
        
        # Check price changes
        if player_data.get('cost_change_event', 0) < 0:
            factors.append("Recent price drops indicate declining popularity")
        elif player_data.get('cost_change_event', 0) > 0:
            factors.append("Recent price rises indicate high demand")
        
        return factors if factors else ["No significant factors identified"]

    async def _calculate_confidence_intervals(self, player_id: int, predictions: List[Dict]) -> Dict[str, Tuple[float, float]]:
        """Calculate confidence intervals for predictions"""
        # Simplified confidence interval calculation
        intervals = {}
        
        for pred in predictions:
            expected_points = pred.get('expected_points', 0)
            # Simple assumption: 20% variance around prediction
            lower_bound = max(0, expected_points * 0.8)
            upper_bound = expected_points * 1.2
            
            gw = pred.get('gameweek', 0)
            intervals[f'gameweek_{gw}'] = (round(lower_bound, 1), round(upper_bound, 1))
        
        return intervals

    async def _analyze_performance_trends(self, history: List[Dict], predictions: List[Dict]) -> Dict[str, Any]:
        """Analyze performance trends"""
        return {
            'trend_direction': 'stable',
            'momentum_score': 0.5,
            'volatility': 'medium',
            'prediction_confidence': 'moderate'
        }

    async def _identify_key_factors(self, player_data: Dict, fixtures: List[Dict]) -> List[str]:
        """Identify key factors affecting predictions"""
        factors = []
        
        if fixtures:
            avg_difficulty = np.mean([f.get('difficulty', 3) for f in fixtures])
            if avg_difficulty <= 2.5:
                factors.append("Favorable upcoming fixtures")
            elif avg_difficulty >= 3.5:
                factors.append("Challenging upcoming fixtures")
        
        if float(player_data.get('form', 0)) > 7:
            factors.append("Excellent recent form")
        elif float(player_data.get('form', 0)) < 4:
            factors.append("Poor recent form")
        
        return factors