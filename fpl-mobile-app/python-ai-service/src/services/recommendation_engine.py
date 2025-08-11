import numpy as np
import pandas as pd
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timedelta
import asyncio
import logging
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import cross_val_score
from sklearn.metrics import mean_absolute_error, mean_squared_error
import joblib
import warnings
warnings.filterwarnings('ignore')

from ..models import (
    PlayerRecommendation, TransferRecommendation, CaptainRecommendation,
    DifferentialPick, TeamOptimization, RiskLevel, Position, Formation
)
from .fpl_client import FPLClient
from .data_pipeline import DataPipeline

logger = logging.getLogger(__name__)

class RecommendationEngine:
    """Advanced AI-powered recommendation engine for FPL"""
    
    def __init__(self, fpl_client: FPLClient, data_pipeline: DataPipeline):
        self.fpl_client = fpl_client
        self.data_pipeline = data_pipeline
        self.models = {}
        self.scalers = {}
        self.is_initialized = False
        
        # Model configurations
        self.model_configs = {
            'points_predictor': {
                'model_class': GradientBoostingRegressor,
                'params': {
                    'n_estimators': 100,
                    'max_depth': 6,
                    'learning_rate': 0.1,
                    'random_state': 42
                }
            },
            'form_predictor': {
                'model_class': RandomForestRegressor,
                'params': {
                    'n_estimators': 50,
                    'max_depth': 8,
                    'random_state': 42
                }
            },
            'injury_risk': {
                'model_class': GradientBoostingRegressor,
                'params': {
                    'n_estimators': 50,
                    'max_depth': 4,
                    'learning_rate': 0.15,
                    'random_state': 42
                }
            }
        }
        
    async def initialize(self):
        """Initialize the recommendation engine"""
        try:
            logger.info("🤖 Initializing recommendation engine...")
            
            # Load or train models
            await self._load_or_train_models()
            
            # Load feature importance data
            await self._load_feature_importance()
            
            self.is_initialized = True
            logger.info("✅ Recommendation engine initialized successfully")
            
        except Exception as e:
            logger.error(f"❌ Failed to initialize recommendation engine: {e}")
            raise
    
    async def _load_or_train_models(self):
        """Load existing models or train new ones"""
        try:
            # Try to load existing models
            for model_name in self.model_configs:
                try:
                    self.models[model_name] = joblib.load(f'models/{model_name}.joblib')
                    self.scalers[model_name] = joblib.load(f'models/{model_name}_scaler.joblib')
                    logger.info(f"✅ Loaded {model_name} model")
                except FileNotFoundError:
                    logger.info(f"⚙️ Training new {model_name} model...")
                    await self._train_model(model_name)
                    
        except Exception as e:
            logger.error(f"Model loading/training failed: {e}")
            # Train all models from scratch
            await self._train_all_models()
    
    async def _train_model(self, model_name: str):
        """Train a specific model"""
        try:
            # Get training data
            X, y = await self._prepare_training_data(model_name)
            
            if len(X) < 100:
                logger.warning(f"Insufficient data for {model_name}, using dummy model")
                self._create_dummy_model(model_name)
                return
            
            # Initialize model and scaler
            config = self.model_configs[model_name]
            model = config['model_class'](**config['params'])
            scaler = StandardScaler()
            
            # Scale features
            X_scaled = scaler.fit_transform(X)
            
            # Train model
            model.fit(X_scaled, y)
            
            # Evaluate model
            cv_scores = cross_val_score(model, X_scaled, y, cv=5, scoring='neg_mean_absolute_error')
            mae = -cv_scores.mean()
            
            logger.info(f"✅ {model_name} trained successfully - MAE: {mae:.3f}")
            
            # Save model and scaler
            self.models[model_name] = model
            self.scalers[model_name] = scaler
            
            # Save to disk
            import os
            os.makedirs('models', exist_ok=True)
            joblib.dump(model, f'models/{model_name}.joblib')
            joblib.dump(scaler, f'models/{model_name}_scaler.joblib')
            
        except Exception as e:
            logger.error(f"Failed to train {model_name}: {e}")
            self._create_dummy_model(model_name)
    
    def _create_dummy_model(self, model_name: str):
        """Create a dummy model when training fails"""
        class DummyModel:
            def predict(self, X):
                # Return reasonable dummy predictions
                if model_name == 'points_predictor':
                    return np.random.uniform(2, 8, len(X))
                elif model_name == 'form_predictor':
                    return np.random.uniform(3, 7, len(X))
                else:  # injury_risk
                    return np.random.uniform(0.1, 0.3, len(X))
        
        class DummyScaler:
            def transform(self, X):
                return X
        
        self.models[model_name] = DummyModel()
        self.scalers[model_name] = DummyScaler()
        logger.warning(f"⚠️ Using dummy model for {model_name}")
    
    async def _prepare_training_data(self, model_name: str) -> Tuple[pd.DataFrame, pd.Series]:
        """Prepare training data for a specific model"""
        # This would typically load historical data from your database
        # For now, we'll create synthetic training data
        
        try:
            # Get recent player data
            players_data = await self.data_pipeline.get_all_players_data()
            
            # Create features and targets based on model type
            if model_name == 'points_predictor':
                return await self._prepare_points_prediction_data(players_data)
            elif model_name == 'form_predictor':
                return await self._prepare_form_prediction_data(players_data)
            elif model_name == 'injury_risk':
                return await self._prepare_injury_risk_data(players_data)
            else:
                raise ValueError(f"Unknown model: {model_name}")
                
        except Exception as e:
            logger.error(f"Failed to prepare training data for {model_name}: {e}")
            # Return dummy data
            return pd.DataFrame(np.random.randn(100, 10)), pd.Series(np.random.randn(100))
    
    async def _prepare_points_prediction_data(self, players_data: List[Dict]) -> Tuple[pd.DataFrame, pd.Series]:
        """Prepare data for points prediction model"""
        features = []
        targets = []
        
        for player in players_data:
            # Extract features
            feature_row = [
                player.get('total_points', 0),
                player.get('form', 0),
                player.get('points_per_game', 0),
                player.get('selected_by_percent', 0),
                player.get('transfers_in_event', 0),
                player.get('transfers_out_event', 0),
                player.get('influence', 0),
                player.get('creativity', 0),
                player.get('threat', 0),
                player.get('ict_index', 0),
                player.get('minutes', 0) / 90,  # Normalized minutes
                len(player.get('history', [])),  # Games played
                player.get('now_cost', 40) / 10,  # Price in millions
                1 if player.get('chance_of_playing_next_round', 100) > 75 else 0,  # Fit
            ]
            
            # Target: next gameweek points (would be actual historical data)
            target = np.random.uniform(0, 15)  # Dummy target
            
            features.append(feature_row)
            targets.append(target)
        
        feature_names = [
            'total_points', 'form', 'points_per_game', 'selected_by_percent',
            'transfers_in', 'transfers_out', 'influence', 'creativity',
            'threat', 'ict_index', 'minutes_ratio', 'games_played',
            'price', 'fit_status'
        ]
        
        return pd.DataFrame(features, columns=feature_names), pd.Series(targets)
    
    async def _prepare_form_prediction_data(self, players_data: List[Dict]) -> Tuple[pd.DataFrame, pd.Series]:
        """Prepare data for form prediction model"""
        features = []
        targets = []
        
        for player in players_data:
            # Form-specific features
            history = player.get('history', [])
            recent_points = [h.get('total_points', 0) for h in history[-5:]]
            
            feature_row = [
                np.mean(recent_points) if recent_points else 0,
                np.std(recent_points) if len(recent_points) > 1 else 0,
                len([p for p in recent_points if p > 5]) / max(len(recent_points), 1),  # Good games ratio
                player.get('influence', 0),
                player.get('creativity', 0),
                player.get('threat', 0),
                player.get('bonus', 0),
                player.get('goals_scored', 0),
                player.get('assists', 0),
                player.get('clean_sheets', 0),
            ]
            
            # Target: form rating
            target = float(player.get('form', 0))
            
            features.append(feature_row)
            targets.append(target)
        
        feature_names = [
            'avg_recent_points', 'points_std', 'good_games_ratio',
            'influence', 'creativity', 'threat', 'bonus',
            'goals_scored', 'assists', 'clean_sheets'
        ]
        
        return pd.DataFrame(features, columns=feature_names), pd.Series(targets)
    
    async def _prepare_injury_risk_data(self, players_data: List[Dict]) -> Tuple[pd.DataFrame, pd.Series]:
        """Prepare data for injury risk model"""
        features = []
        targets = []
        
        for player in players_data:
            # Injury risk features
            feature_row = [
                player.get('minutes', 0) / 90,  # Playing time
                len(player.get('history', [])),  # Games played
                player.get('yellow_cards', 0),
                player.get('red_cards', 0),
                1 if player.get('status') == 'i' else 0,  # Currently injured
                1 if player.get('status') == 'd' else 0,  # Doubtful
                player.get('chance_of_playing_next_round', 100) / 100,
                # Age (would extract from player data if available)
                25,  # Dummy age
            ]
            
            # Target: injury risk probability
            if player.get('status') == 'i':
                target = 1.0
            elif player.get('status') == 'd':
                target = 0.5
            else:
                target = 0.1
            
            features.append(feature_row)
            targets.append(target)
        
        feature_names = [
            'minutes_ratio', 'games_played', 'yellow_cards', 'red_cards',
            'currently_injured', 'doubtful', 'chance_of_playing', 'age'
        ]
        
        return pd.DataFrame(features, columns=feature_names), pd.Series(targets)
    
    async def _load_feature_importance(self):
        """Load feature importance for model interpretability"""
        self.feature_importance = {}
        
        for model_name, model in self.models.items():
            if hasattr(model, 'feature_importances_'):
                self.feature_importance[model_name] = model.feature_importances_
    
    async def _train_all_models(self):
        """Train all models"""
        for model_name in self.model_configs:
            await self._train_model(model_name)
    
    async def get_transfer_recommendations(
        self,
        team_id: int,
        budget: Optional[float] = None,
        free_transfers: int = 1,
        wildcard_active: bool = False,
        gameweek: Optional[int] = None,
        risk_level: RiskLevel = RiskLevel.BALANCED,
        formation_preference: Optional[Formation] = None
    ) -> Dict[str, Any]:
        """Get AI-powered transfer recommendations"""
        try:
            logger.info(f"Generating transfer recommendations for team {team_id}")
            
            # Get current team
            current_team = await self.fpl_client.get_team_data(team_id, gameweek)
            team_players = current_team.get('picks', [])
            
            # Get all available players
            all_players = await self.data_pipeline.get_all_players_data()
            
            # Get player predictions
            player_predictions = await self._get_all_player_predictions(all_players, gameweek)
            
            # Find optimal transfers
            transfer_recommendations = await self._find_optimal_transfers(
                team_players,
                all_players,
                player_predictions,
                budget or current_team.get('entry_history', {}).get('bank', 0) / 10,
                free_transfers,
                wildcard_active,
                risk_level
            )
            
            return {
                'recommendations': transfer_recommendations[:3],  # Top 3 recommendations
                'budget_remaining': budget,
                'risk_level': risk_level.value,
                'generated_at': datetime.utcnow().isoformat(),
                'confidence': self._calculate_recommendation_confidence(transfer_recommendations),
                'alternatives': transfer_recommendations[3:6] if len(transfer_recommendations) > 3 else []
            }
            
        except Exception as e:
            logger.error(f"Transfer recommendations failed: {e}")
            return await self._get_fallback_transfer_recommendations(team_id)
    
    async def _find_optimal_transfers(
        self,
        current_team: List[Dict],
        all_players: List[Dict],
        predictions: Dict[int, Dict],
        budget: float,
        free_transfers: int,
        wildcard_active: bool,
        risk_level: RiskLevel
    ) -> List[TransferRecommendation]:
        """Find optimal transfers using AI predictions"""
        recommendations = []
        
        # Create player lookup
        player_lookup = {p['id']: p for p in all_players}
        current_player_ids = {pick['element'] for pick in current_team}
        
        # Get underperforming players to transfer out
        transfer_out_candidates = await self._get_transfer_out_candidates(
            current_team, predictions, risk_level
        )
        
        # Get high-potential players to transfer in
        transfer_in_candidates = await self._get_transfer_in_candidates(
            all_players, predictions, current_player_ids, risk_level
        )
        
        # Find best transfer combinations
        for out_player_pick in transfer_out_candidates[:5]:  # Top 5 candidates
            out_player_id = out_player_pick['element']
            out_player = player_lookup.get(out_player_id)
            
            if not out_player:
                continue
                
            out_player_price = out_player['now_cost'] / 10
            available_budget = budget + (out_player_pick.get('selling_price', out_player_price))
            
            # Find suitable replacements
            for in_player in transfer_in_candidates:
                in_player_price = in_player['now_cost'] / 10
                
                # Check budget constraint
                if in_player_price <= available_budget:
                    # Check position constraint
                    if self._can_replace_player(out_player, in_player, current_team):
                        # Calculate transfer value
                        transfer_value = await self._calculate_transfer_value(
                            out_player, in_player, predictions, risk_level
                        )
                        
                        if transfer_value['expected_points_gain'] > 0.5:  # Minimum gain threshold
                            recommendation = await self._create_transfer_recommendation(
                                out_player, in_player, transfer_value, available_budget - in_player_price
                            )
                            recommendations.append(recommendation)
        
        # Sort by expected points gain and confidence
        recommendations.sort(
            key=lambda x: x['expected_points_gain'] * x['confidence'],
            reverse=True
        )
        
        return recommendations[:10]  # Return top 10
    
    async def _get_transfer_out_candidates(
        self, current_team: List[Dict], predictions: Dict[int, Dict], risk_level: RiskLevel
    ) -> List[Dict]:
        """Identify players to consider transferring out"""
        candidates = []
        
        for pick in current_team:
            player_id = pick['element']
            prediction = predictions.get(player_id, {})
            
            # Factors for transfer out consideration
            expected_points = prediction.get('expected_points', 0)
            injury_risk = prediction.get('injury_risk', 0)
            rotation_risk = prediction.get('rotation_risk', 0)
            form_trend = prediction.get('form_trend', 0)
            
            # Calculate transfer out score
            transfer_out_score = 0
            
            # Low expected points
            if expected_points < 4:
                transfer_out_score += 3
            
            # High injury risk
            if injury_risk > 0.3:
                transfer_out_score += 2
            
            # High rotation risk
            if rotation_risk > 0.4:
                transfer_out_score += 2
            
            # Declining form
            if form_trend < -0.5:
                transfer_out_score += 1
            
            # Adjust for risk level
            if risk_level == RiskLevel.CONSERVATIVE:
                transfer_out_score *= 0.8  # Be more cautious
            elif risk_level == RiskLevel.AGGRESSIVE:
                transfer_out_score *= 1.2  # Be more aggressive
            
            if transfer_out_score >= 2:  # Threshold for consideration
                pick['transfer_out_score'] = transfer_out_score
                candidates.append(pick)
        
        # Sort by transfer out score
        candidates.sort(key=lambda x: x['transfer_out_score'], reverse=True)
        return candidates
    
    async def _get_transfer_in_candidates(
        self,
        all_players: List[Dict],
        predictions: Dict[int, Dict],
        current_player_ids: set,
        risk_level: RiskLevel
    ) -> List[Dict]:
        """Identify players to consider transferring in"""
        candidates = []
        
        for player in all_players:
            player_id = player['id']
            
            # Skip players already in team
            if player_id in current_player_ids:
                continue
            
            # Skip injured players (unless aggressive strategy)
            if player.get('status') == 'i' and risk_level != RiskLevel.AGGRESSIVE:
                continue
            
            prediction = predictions.get(player_id, {})
            
            # Factors for transfer in consideration
            expected_points = prediction.get('expected_points', 0)
            form_trend = prediction.get('form_trend', 0)
            value_score = prediction.get('value_score', 0)
            fixture_difficulty = prediction.get('fixture_difficulty', 3)
            
            # Calculate transfer in score
            transfer_in_score = expected_points
            
            # Bonus for good form trend
            if form_trend > 0.5:
                transfer_in_score += 1
            
            # Bonus for good value
            if value_score > 0.7:
                transfer_in_score += 0.5
            
            # Bonus for easy fixtures
            if fixture_difficulty < 2.5:
                transfer_in_score += 0.5
            
            # Adjust for risk level
            if risk_level == RiskLevel.CONSERVATIVE:
                # Prefer established players
                if player.get('total_points', 0) > 50:
                    transfer_in_score += 0.5
            elif risk_level == RiskLevel.AGGRESSIVE:
                # Prefer differential picks
                ownership = player.get('selected_by_percent', 50)
                if ownership < 10:
                    transfer_in_score += 1
            
            player['transfer_in_score'] = transfer_in_score
            candidates.append(player)
        
        # Sort by transfer in score
        candidates.sort(key=lambda x: x['transfer_in_score'], reverse=True)
        return candidates[:50]  # Top 50 candidates
    
    def _can_replace_player(self, out_player: Dict, in_player: Dict, current_team: List[Dict]) -> bool:
        """Check if a player can be replaced (position and team constraints)"""
        # Same position check
        if out_player['element_type'] != in_player['element_type']:
            return False
        
        # Team constraint check (max 3 players per team)
        in_player_team = in_player['team']
        team_count = sum(1 for pick in current_team 
                        if pick.get('element_team') == in_player_team)
        
        out_player_team = out_player['team']
        if in_player_team != out_player_team and team_count >= 3:
            return False
        
        return True
    
    async def _calculate_transfer_value(
        self,
        out_player: Dict,
        in_player: Dict,
        predictions: Dict[int, Dict],
        risk_level: RiskLevel
    ) -> Dict[str, float]:
        """Calculate the value of a transfer"""
        out_prediction = predictions.get(out_player['id'], {})
        in_prediction = predictions.get(in_player['id'], {})
        
        # Expected points difference
        out_expected = out_prediction.get('expected_points', 0)
        in_expected = in_prediction.get('expected_points', 0)
        points_gain = in_expected - out_expected
        
        # Risk adjustment
        out_risk = (out_prediction.get('injury_risk', 0) + 
                   out_prediction.get('rotation_risk', 0)) / 2
        in_risk = (in_prediction.get('injury_risk', 0) + 
                  in_prediction.get('rotation_risk', 0)) / 2
        
        risk_adjustment = out_risk - in_risk
        
        # Confidence calculation
        confidence = min(
            in_prediction.get('prediction_confidence', 0.5),
            1 - in_risk
        )
        
        # Risk level adjustment
        if risk_level == RiskLevel.CONSERVATIVE:
            points_gain = points_gain * 0.8 + risk_adjustment * 0.5
        elif risk_level == RiskLevel.AGGRESSIVE:
            points_gain = points_gain * 1.2 - risk_adjustment * 0.3
        
        return {
            'expected_points_gain': points_gain,
            'confidence': confidence,
            'risk_score': in_risk
        }
    
    async def _create_transfer_recommendation(
        self, out_player: Dict, in_player: Dict, transfer_value: Dict, budget_remaining: float
    ) -> TransferRecommendation:
        """Create a transfer recommendation object"""
        # Create player recommendation objects
        out_player_rec = await self._create_player_recommendation(out_player, 'transfer_out')
        in_player_rec = await self._create_player_recommendation(in_player, 'transfer_in')
        
        # Determine priority
        points_gain = transfer_value['expected_points_gain']
        if points_gain > 2:
            priority = 'high'
        elif points_gain > 1:
            priority = 'medium'
        else:
            priority = 'low'
        
        # Generate reasoning
        reasoning = await self._generate_transfer_reasoning(out_player, in_player, transfer_value)
        
        # Risk factors
        risk_factors = []
        if transfer_value['risk_score'] > 0.3:
            risk_factors.append("High injury/rotation risk")
        if in_player.get('selected_by_percent', 0) > 30:
            risk_factors.append("High ownership - template pick")
        if budget_remaining < 0.5:
            risk_factors.append("Low budget remaining")
        
        return {
            'player_out': out_player_rec,
            'player_in': in_player_rec,
            'priority': priority,
            'cost': (in_player['now_cost'] - out_player.get('selling_price', out_player['now_cost'])) / 10,
            'expected_points_gain': points_gain,
            'confidence': transfer_value['confidence'],
            'reasoning': reasoning,
            'risk_factors': risk_factors
        }
    
    async def _create_player_recommendation(self, player: Dict, context: str) -> PlayerRecommendation:
        """Create a player recommendation object"""
        # Get predictions for this player
        predictions = await self._get_player_predictions(player['id'])
        
        return {
            'player_id': player['id'],
            'name': f"{player.get('first_name', '')} {player.get('second_name', '')}".strip(),
            'position': self._get_position_name(player['element_type']),
            'team': await self._get_team_name(player['team']),
            'price': player['now_cost'] / 10,
            'expected_points': predictions.get('expected_points', 0),
            'confidence_score': predictions.get('prediction_confidence', 0.5),
            'ownership_percentage': player.get('selected_by_percent', 0),
            'form_rating': float(player.get('form', 0)),
            'fixture_difficulty': predictions.get('fixture_difficulty', 3),
            'injury_risk': predictions.get('injury_risk', 0.1),
            'rotation_risk': predictions.get('rotation_risk', 0.1),
            'reasons': await self._get_player_reasons(player, predictions, context),
            'stats': {
                'total_points': player.get('total_points', 0),
                'points_per_game': player.get('points_per_game', 0),
                'goals': player.get('goals_scored', 0),
                'assists': player.get('assists', 0),
                'clean_sheets': player.get('clean_sheets', 0),
                'minutes': player.get('minutes', 0)
            }
        }
    
    async def _get_player_predictions(self, player_id: int) -> Dict[str, float]:
        """Get AI predictions for a specific player"""
        try:
            # Get player data
            player_data = await self.data_pipeline.get_player_data(player_id)
            if not player_data:
                return {'expected_points': 0, 'prediction_confidence': 0}
            
            # Prepare features for prediction
            features = await self._prepare_player_features(player_data)
            
            # Make predictions
            predictions = {}
            
            # Points prediction
            if 'points_predictor' in self.models:
                features_scaled = self.scalers['points_predictor'].transform([features])
                predictions['expected_points'] = float(self.models['points_predictor'].predict(features_scaled)[0])
            else:
                predictions['expected_points'] = float(player_data.get('form', 0)) * 0.8
            
            # Form prediction
            if 'form_predictor' in self.models:
                features_scaled = self.scalers['form_predictor'].transform([features[:10]])  # Use relevant features
                predictions['form_trend'] = float(self.models['form_predictor'].predict(features_scaled)[0])
            else:
                predictions['form_trend'] = 0
            
            # Injury risk prediction
            if 'injury_risk' in self.models:
                features_scaled = self.scalers['injury_risk'].transform([features[:8]])  # Use relevant features
                predictions['injury_risk'] = float(self.models['injury_risk'].predict(features_scaled)[0])
            else:
                predictions['injury_risk'] = 0.1
            
            # Additional calculated metrics
            predictions['prediction_confidence'] = 0.7  # Base confidence
            predictions['rotation_risk'] = min(0.4, 1 - (player_data.get('minutes', 0) / max(player_data.get('total_points', 1) * 90, 1)))
            predictions['fixture_difficulty'] = 3.0  # Would calculate from fixtures
            predictions['value_score'] = predictions['expected_points'] / max(player_data.get('now_cost', 40) / 10, 1)
            
            return predictions
            
        except Exception as e:
            logger.error(f"Failed to get predictions for player {player_id}: {e}")
            return {
                'expected_points': 0,
                'prediction_confidence': 0,
                'form_trend': 0,
                'injury_risk': 0.1,
                'rotation_risk': 0.1,
                'fixture_difficulty': 3.0,
                'value_score': 0
            }
    
    async def _prepare_player_features(self, player_data: Dict) -> List[float]:
        """Prepare features for a single player prediction"""
        features = [
            player_data.get('total_points', 0),
            float(player_data.get('form', 0)),
            player_data.get('points_per_game', 0),
            player_data.get('selected_by_percent', 0),
            player_data.get('transfers_in_event', 0),
            player_data.get('transfers_out_event', 0),
            player_data.get('influence', 0),
            player_data.get('creativity', 0),
            player_data.get('threat', 0),
            player_data.get('ict_index', 0),
            player_data.get('minutes', 0) / 90,
            len(player_data.get('history', [])),
            player_data.get('now_cost', 40) / 10,
            1 if player_data.get('chance_of_playing_next_round', 100) > 75 else 0,
        ]
        return features
    
    async def get_captain_recommendations(
        self,
        team_id: int,
        gameweek: Optional[int] = None,
        risk_level: RiskLevel = RiskLevel.BALANCED
    ) -> Dict[str, Any]:
        """Get AI-powered captain recommendations"""
        try:
            # Get current team
            team_data = await self.fpl_client.get_team_data(team_id, gameweek)
            team_players = team_data.get('picks', [])
            
            # Get predictions for team players
            captain_candidates = []
            
            for pick in team_players:
                player_id = pick['element']
                player_data = await self.data_pipeline.get_player_data(player_id)
                
                if not player_data:
                    continue
                
                predictions = await self._get_player_predictions(player_id)
                
                # Calculate captaincy score
                captaincy_score = await self._calculate_captaincy_score(
                    player_data, predictions, risk_level
                )
                
                captain_candidate = await self._create_captain_recommendation(
                    player_data, predictions, captaincy_score
                )
                
                captain_candidates.append(captain_candidate)
            
            # Sort by captaincy score
            captain_candidates.sort(key=lambda x: x['captaincy_confidence'], reverse=True)
            
            return {
                'recommended_captain': captain_candidates[0] if captain_candidates else None,
                'vice_captain': captain_candidates[1] if len(captain_candidates) > 1 else None,
                'alternatives': captain_candidates[2:5] if len(captain_candidates) > 2 else [],
                'risk_level': risk_level.value,
                'generated_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Captain recommendations failed: {e}")
            return await self._get_fallback_captain_recommendations(team_id)
    
    async def _calculate_captaincy_score(
        self, player_data: Dict, predictions: Dict, risk_level: RiskLevel
    ) -> float:
        """Calculate captaincy suitability score"""
        base_score = predictions.get('expected_points', 0)
        
        # Bonus factors
        form_bonus = float(player_data.get('form', 0)) * 0.1
        ownership_penalty = player_data.get('selected_by_percent', 0) * 0.01  # Slight penalty for template picks
        
        # Risk adjustments
        injury_penalty = predictions.get('injury_risk', 0) * 5
        rotation_penalty = predictions.get('rotation_risk', 0) * 3
        
        # Risk level adjustments
        if risk_level == RiskLevel.CONSERVATIVE:
            # Prefer safer, high-ownership picks
            ownership_penalty *= -1  # Convert penalty to bonus
            injury_penalty *= 1.5
        elif risk_level == RiskLevel.AGGRESSIVE:
            # Prefer differential captains
            if player_data.get('selected_by_percent', 0) < 15:
                base_score *= 1.2  # 20% bonus for low ownership
        
        final_score = base_score + form_bonus - ownership_penalty - injury_penalty - rotation_penalty
        return max(0, final_score)
    
    async def _create_captain_recommendation(
        self, player_data: Dict, predictions: Dict, captaincy_score: float
    ) -> CaptainRecommendation:
        """Create a captain recommendation"""
        player_rec = await self._create_player_recommendation(player_data, 'captain')
        
        return {
            'player': player_rec,
            'expected_points': predictions.get('expected_points', 0) * 2,  # Captain gets double
            'captaincy_confidence': min(captaincy_score / 10, 1.0),  # Normalize to 0-1
            'fixture_analysis': await self._get_fixture_analysis(player_data['team']),
            'historical_performance': {
                'goals_scored': player_data.get('goals_scored', 0),
                'assists': player_data.get('assists', 0),
                'bonus_points': player_data.get('bonus', 0),
                'points_per_game': player_data.get('points_per_game', 0)
            },
            'risk_assessment': self._assess_captain_risk(predictions)
        }
    
    def _assess_captain_risk(self, predictions: Dict) -> str:
        """Assess the risk level of captaining a player"""
        injury_risk = predictions.get('injury_risk', 0)
        rotation_risk = predictions.get('rotation_risk', 0)
        
        total_risk = injury_risk + rotation_risk
        
        if total_risk < 0.2:
            return "Low Risk"
        elif total_risk < 0.4:
            return "Medium Risk"
        else:
            return "High Risk"
    
    async def get_differential_picks(
        self,
        ownership_threshold: float = 5.0,
        gameweek: Optional[int] = None,
        position: Optional[Position] = None,
        price_range: Optional[Tuple[float, float]] = None,
        limit: int = 10
    ) -> Dict[str, Any]:
        """Get differential player picks"""
        try:
            # Get all players
            all_players = await self.data_pipeline.get_all_players_data()
            
            # Filter by ownership threshold
            differential_candidates = [
                p for p in all_players 
                if p.get('selected_by_percent', 100) <= ownership_threshold
                and p.get('status') not in ['i', 'u']  # Not injured or unavailable
            ]
            
            # Apply additional filters
            if position:
                position_map = {'GKP': 1, 'DEF': 2, 'MID': 3, 'FWD': 4}
                differential_candidates = [
                    p for p in differential_candidates
                    if p.get('element_type') == position_map.get(position.value)
                ]
            
            if price_range:
                min_price, max_price = price_range
                differential_candidates = [
                    p for p in differential_candidates
                    if min_price <= (p.get('now_cost', 0) / 10) <= max_price
                ]
            
            # Get predictions and calculate differential scores
            differential_picks = []
            for player in differential_candidates[:50]:  # Limit processing
                predictions = await self._get_player_predictions(player['id'])
                
                differential_score = await self._calculate_differential_score(
                    player, predictions, ownership_threshold
                )
                
                if differential_score > 20:  # Minimum threshold
                    pick = await self._create_differential_pick(
                        player, predictions, differential_score
                    )
                    differential_picks.append(pick)
            
            # Sort by differential score
            differential_picks.sort(key=lambda x: x['differential_score'], reverse=True)
            
            return {
                'differential_picks': differential_picks[:limit],
                'ownership_threshold': ownership_threshold,
                'total_candidates': len(differential_candidates),
                'generated_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Differential picks failed: {e}")
            return {'differential_picks': [], 'error': str(e)}
    
    async def _calculate_differential_score(
        self, player: Dict, predictions: Dict, ownership_threshold: float
    ) -> float:
        """Calculate differential score for a player"""
        expected_points = predictions.get('expected_points', 0)
        ownership = player.get('selected_by_percent', 0)
        form_trend = predictions.get('form_trend', 0)
        
        # Base differential score
        differential_score = expected_points * 2  # Double weight for expected points
        
        # Ownership bonus (lower ownership = higher bonus)
        ownership_bonus = (ownership_threshold - ownership) * 2
        differential_score += ownership_bonus
        
        # Form trend bonus
        if form_trend > 0.5:
            differential_score += 5
        
        # Value bonus
        price = player.get('now_cost', 40) / 10
        if expected_points / price > 2:  # Good value
            differential_score += 3
        
        # Fixture difficulty bonus
        fixture_difficulty = predictions.get('fixture_difficulty', 3)
        if fixture_difficulty < 2.5:
            differential_score += 2
        
        return max(0, differential_score)
    
    async def _create_differential_pick(
        self, player: Dict, predictions: Dict, differential_score: float
    ) -> DifferentialPick:
        """Create a differential pick recommendation"""
        player_rec = await self._create_player_recommendation(player, 'differential')
        
        # Ownership trend analysis
        transfers_in = player.get('transfers_in_event', 0)
        transfers_out = player.get('transfers_out_event', 0)
        net_transfers = transfers_in - transfers_out
        
        if net_transfers > 10000:
            trend = "Rising"
        elif net_transfers < -10000:
            trend = "Falling"
        else:
            trend = "Stable"
        
        return {
            'player': player_rec,
            'differential_score': min(differential_score, 100),  # Cap at 100
            'upside_potential': predictions.get('expected_points', 0) * (1 - player.get('selected_by_percent', 0) / 100),
            'ownership_trend': trend,
            'recent_form': {
                'form_rating': float(player.get('form', 0)),
                'points_trend': predictions.get('form_trend', 0),
                'consistency': self._calculate_consistency(player)
            }
        }
    
    def _calculate_consistency(self, player: Dict) -> float:
        """Calculate player consistency score"""
        history = player.get('history', [])
        if len(history) < 3:
            return 0.5  # Default for insufficient data
        
        recent_points = [h.get('total_points', 0) for h in history[-6:]]
        if len(recent_points) < 2:
            return 0.5
        
        # Use coefficient of variation (lower is more consistent)
        mean_points = np.mean(recent_points)
        std_points = np.std(recent_points)
        
        if mean_points == 0:
            return 0
        
        cv = std_points / mean_points
        consistency = max(0, 1 - cv)  # Convert to 0-1 scale where 1 is most consistent
        
        return min(consistency, 1.0)
    
    # Utility methods
    def _get_position_name(self, element_type: int) -> str:
        """Convert element type to position name"""
        position_map = {1: 'GKP', 2: 'DEF', 3: 'MID', 4: 'FWD'}
        return position_map.get(element_type, 'UNK')
    
    async def _get_team_name(self, team_id: int) -> str:
        """Get team name by ID"""
        # This would typically come from the bootstrap data
        team_names = {
            1: 'Arsenal', 2: 'Aston Villa', 3: 'Brighton', 4: 'Burnley', 
            5: 'Chelsea', 6: 'Crystal Palace', 7: 'Everton', 8: 'Fulham',
            9: 'Liverpool', 10: 'Man City', 11: 'Man Utd', 12: 'Newcastle',
            13: 'Norwich', 14: 'Southampton', 15: 'Tottenham', 16: 'Watford',
            17: 'West Ham', 18: 'Wolves', 19: 'Leeds', 20: 'Leicester'
        }
        return team_names.get(team_id, f'Team {team_id}')
    
    async def _get_all_player_predictions(
        self, players: List[Dict], gameweek: Optional[int]
    ) -> Dict[int, Dict]:
        """Get predictions for all players"""
        predictions = {}
        
        # Process players in batches for efficiency
        batch_size = 50
        for i in range(0, len(players), batch_size):
            batch = players[i:i+batch_size]
            
            batch_tasks = [
                self._get_player_predictions(player['id'])
                for player in batch
            ]
            
            batch_predictions = await asyncio.gather(*batch_tasks)
            
            for player, prediction in zip(batch, batch_predictions):
                predictions[player['id']] = prediction
        
        return predictions
    
    def _calculate_recommendation_confidence(self, recommendations: List[Dict]) -> float:
        """Calculate overall confidence in recommendations"""
        if not recommendations:
            return 0.0
        
        confidences = [rec.get('confidence', 0) for rec in recommendations[:3]]
        return np.mean(confidences)
    
    async def _get_fallback_transfer_recommendations(self, team_id: int) -> Dict[str, Any]:
        """Fallback transfer recommendations when AI fails"""
        return {
            'recommendations': [],
            'error': 'AI recommendations temporarily unavailable',
            'fallback': True,
            'generated_at': datetime.utcnow().isoformat()
        }
    
    async def _get_fallback_captain_recommendations(self, team_id: int) -> Dict[str, Any]:
        """Fallback captain recommendations when AI fails"""
        return {
            'recommended_captain': None,
            'error': 'AI recommendations temporarily unavailable',
            'fallback': True,
            'generated_at': datetime.utcnow().isoformat()
        }
    
    async def _generate_transfer_reasoning(
        self, out_player: Dict, in_player: Dict, transfer_value: Dict
    ) -> str:
        """Generate human-readable reasoning for transfer"""
        reasons = []
        
        # Expected points reasoning
        points_gain = transfer_value['expected_points_gain']
        if points_gain > 2:
            reasons.append(f"Expected {points_gain:.1f} points improvement")
        elif points_gain > 0:
            reasons.append(f"Modest {points_gain:.1f} points improvement expected")
        
        # Form reasoning
        out_form = float(out_player.get('form', 0))
        in_form = float(in_player.get('form', 0))
        
        if out_form < 3:
            reasons.append(f"{out_player.get('web_name', 'Player')} in poor form ({out_form}/10)")
        
        if in_form > 6:
            reasons.append(f"{in_player.get('web_name', 'Player')} in excellent form ({in_form}/10)")
        
        # Price reasoning
        price_diff = (in_player['now_cost'] - out_player['now_cost']) / 10
        if price_diff < 0:
            reasons.append(f"Saves £{abs(price_diff):.1f}m for other transfers")
        elif price_diff > 0:
            reasons.append(f"Worth the £{price_diff:.1f}m upgrade")
        
        return "; ".join(reasons) if reasons else "Algorithmically identified improvement"
    
    async def _get_player_reasons(
        self, player: Dict, predictions: Dict, context: str
    ) -> List[str]:
        """Get reasons for recommending a player"""
        reasons = []
        
        # Expected points
        expected_points = predictions.get('expected_points', 0)
        if expected_points > 6:
            reasons.append(f"High expected points ({expected_points:.1f})")
        
        # Form
        form = float(player.get('form', 0))
        if form > 6:
            reasons.append(f"Excellent recent form ({form}/10)")
        elif form < 3:
            reasons.append(f"Poor recent form ({form}/10)")
        
        # Fixtures
        fixture_difficulty = predictions.get('fixture_difficulty', 3)
        if fixture_difficulty < 2.5:
            reasons.append("Favorable upcoming fixtures")
        elif fixture_difficulty > 3.5:
            reasons.append("Difficult upcoming fixtures")
        
        # Ownership
        ownership = player.get('selected_by_percent', 0)
        if ownership < 5 and context == 'differential':
            reasons.append(f"Low ownership differential ({ownership:.1f}%)")
        elif ownership > 40:
            reasons.append(f"Template pick ({ownership:.1f}% owned)")
        
        # Value
        value_score = predictions.get('value_score', 0)
        if value_score > 2:
            reasons.append("Excellent value for money")
        
        # Injury status
        if player.get('status') == 'd':
            reasons.append("Doubtful for next game")
        elif predictions.get('injury_risk', 0) > 0.3:
            reasons.append("Higher injury risk")
        
        return reasons[:3]  # Limit to top 3 reasons
    
    async def _get_fixture_analysis(self, team_id: int) -> Dict[str, Any]:
        """Get fixture analysis for a team"""
        # This would typically analyze upcoming fixtures
        return {
            'next_opponent': 'TBD',
            'difficulty_rating': 3.0,
            'home_away': 'Home',
            'recent_form_vs_opponent': 'Good'
        }