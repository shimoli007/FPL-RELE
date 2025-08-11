from pydantic import BaseModel, Field, validator
from typing import Optional, List, Dict, Any, Tuple
from enum import Enum
from datetime import datetime

class RiskLevel(str, Enum):
    CONSERVATIVE = "conservative"
    BALANCED = "balanced"
    AGGRESSIVE = "aggressive"

class Position(str, Enum):
    GOALKEEPER = "GKP"
    DEFENDER = "DEF"
    MIDFIELDER = "MID"
    FORWARD = "FWD"

class Formation(str, Enum):
    F_3_4_3 = "3-4-3"
    F_3_5_2 = "3-5-2"
    F_4_3_3 = "4-3-3"
    F_4_4_2 = "4-4-2"
    F_4_5_1 = "4-5-1"
    F_5_3_2 = "5-3-2"
    F_5_4_1 = "5-4-1"

# Request Models
class TransferRequest(BaseModel):
    team_id: int = Field(..., description="FPL team ID", ge=1)
    budget: Optional[float] = Field(None, description="Available budget in millions", ge=0)
    free_transfers: Optional[int] = Field(1, description="Number of free transfers available", ge=0, le=5)
    wildcard_active: Optional[bool] = Field(False, description="Whether wildcard is active")
    gameweek: Optional[int] = Field(None, description="Target gameweek for recommendations", ge=1, le=38)
    risk_level: Optional[RiskLevel] = Field(RiskLevel.BALANCED, description="Risk tolerance level")
    formation_preference: Optional[Formation] = Field(None, description="Preferred formation")
    max_transfers: Optional[int] = Field(3, description="Maximum number of transfers to suggest", ge=1, le=11)
    include_injured: Optional[bool] = Field(False, description="Include injured players in recommendations")
    
    class Config:
        schema_extra = {
            "example": {
                "team_id": 123456,
                "budget": 2.5,
                "free_transfers": 1,
                "wildcard_active": False,
                "gameweek": 15,
                "risk_level": "balanced",
                "formation_preference": "3-5-2",
                "max_transfers": 2
            }
        }

class CaptainRequest(BaseModel):
    team_id: int = Field(..., description="FPL team ID", ge=1)
    gameweek: Optional[int] = Field(None, description="Target gameweek", ge=1, le=38)
    risk_level: Optional[RiskLevel] = Field(RiskLevel.BALANCED, description="Risk tolerance level")
    include_vice_captain: Optional[bool] = Field(True, description="Include vice-captain recommendation")
    consider_rotation: Optional[bool] = Field(True, description="Consider rotation risk")
    
    class Config:
        schema_extra = {
            "example": {
                "team_id": 123456,
                "gameweek": 15,
                "risk_level": "balanced",
                "include_vice_captain": True
            }
        }

class DifferentialRequest(BaseModel):
    ownership_threshold: Optional[float] = Field(5.0, description="Maximum ownership percentage", ge=0.1, le=50.0)
    gameweek: Optional[int] = Field(None, description="Target gameweek", ge=1, le=38)
    position: Optional[Position] = Field(None, description="Specific position to filter")
    price_range: Optional[Tuple[float, float]] = Field(None, description="Price range (min, max)")
    limit: Optional[int] = Field(10, description="Maximum number of recommendations", ge=1, le=50)
    min_expected_points: Optional[float] = Field(None, description="Minimum expected points", ge=0)
    
    class Config:
        schema_extra = {
            "example": {
                "ownership_threshold": 3.5,
                "gameweek": 15,
                "position": "MID",
                "limit": 5,
                "min_expected_points": 4.0
            }
        }

class PlayerPredictionRequest(BaseModel):
    player_id: int = Field(..., description="Player ID", ge=1)
    gameweeks: Optional[int] = Field(5, description="Number of gameweeks to predict", ge=1, le=38)
    include_confidence: Optional[bool] = Field(True, description="Include confidence intervals")
    include_breakdown: Optional[bool] = Field(False, description="Include detailed score breakdown")
    
    class Config:
        schema_extra = {
            "example": {
                "player_id": 302,
                "gameweeks": 5,
                "include_confidence": True,
                "include_breakdown": False
            }
        }

class FixtureAnalysisRequest(BaseModel):
    team_id: Optional[int] = Field(None, description="Premier League team ID (1-20)")
    gameweeks: Optional[int] = Field(5, description="Number of gameweeks to analyze", ge=1, le=38)
    include_predictions: Optional[bool] = Field(True, description="Include match outcome predictions")
    include_player_impact: Optional[bool] = Field(False, description="Include player-specific impact analysis")
    
    @validator('team_id')
    def validate_team_id(cls, v):
        if v is not None and (v < 1 or v > 20):
            raise ValueError('team_id must be between 1 and 20')
        return v
    
    class Config:
        schema_extra = {
            "example": {
                "team_id": 1,
                "gameweeks": 5,
                "include_predictions": True,
                "include_player_impact": False
            }
        }

class FormAnalysisRequest(BaseModel):
    player_id: int = Field(..., description="Player ID", ge=1)
    gameweeks_back: Optional[int] = Field(6, description="Number of gameweeks to analyze", ge=1, le=38)
    include_trends: Optional[bool] = Field(True, description="Include trend analysis")
    include_comparisons: Optional[bool] = Field(False, description="Include position comparisons")
    include_fixture_context: Optional[bool] = Field(True, description="Include fixture difficulty context")
    
    class Config:
        schema_extra = {
            "example": {
                "player_id": 302,
                "gameweeks_back": 6,
                "include_trends": True,
                "include_comparisons": False
            }
        }

class TeamOptimizationRequest(BaseModel):
    team_id: Optional[int] = Field(None, description="Existing FPL team ID to optimize")
    budget: float = Field(100.0, description="Total budget in millions", ge=80.0, le=120.0)
    formation: Optional[Formation] = Field(Formation.F_3_5_2, description="Preferred formation")
    gameweeks_ahead: Optional[int] = Field(5, description="Optimization horizon in gameweeks", ge=1, le=15)
    risk_level: Optional[RiskLevel] = Field(RiskLevel.BALANCED, description="Risk tolerance")
    constraints: Optional[Dict[str, Any]] = Field(None, description="Additional constraints")
    
    class Config:
        schema_extra = {
            "example": {
                "team_id": 123456,
                "budget": 100.0,
                "formation": "3-5-2",
                "gameweeks_ahead": 5,
                "risk_level": "balanced",
                "constraints": {
                    "max_team_players": 3,
                    "min_playing_chance": 0.8
                }
            }
        }

# Response Models
class PlayerRecommendation(BaseModel):
    player_id: int
    name: str
    position: Position
    team: str
    price: float
    expected_points: float
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    ownership_percentage: float
    form_rating: float
    fixture_difficulty: float
    injury_risk: float
    rotation_risk: float
    reasons: List[str]
    stats: Dict[str, Any]

class TransferRecommendation(BaseModel):
    player_out: PlayerRecommendation
    player_in: PlayerRecommendation
    priority: str = Field(..., regex="^(high|medium|low)$")
    cost: float
    expected_points_gain: float
    confidence: float = Field(..., ge=0.0, le=1.0)
    reasoning: str
    risk_factors: List[str]

class CaptainRecommendation(BaseModel):
    player: PlayerRecommendation
    expected_points: float
    captaincy_confidence: float = Field(..., ge=0.0, le=1.0)
    fixture_analysis: Dict[str, Any]
    historical_performance: Dict[str, float]
    risk_assessment: str

class DifferentialPick(BaseModel):
    player: PlayerRecommendation
    differential_score: float = Field(..., ge=0.0, le=100.0)
    upside_potential: float
    ownership_trend: str
    recent_form: Dict[str, float]

class PlayerPrediction(BaseModel):
    player_id: int
    name: str
    predictions: List[Dict[str, Any]]
    confidence_intervals: Optional[Dict[str, Tuple[float, float]]]
    trend_analysis: Dict[str, Any]
    key_factors: List[str]

class FixtureAnalysis(BaseModel):
    team_id: int
    team_name: str
    fixtures: List[Dict[str, Any]]
    difficulty_rating: float = Field(..., ge=1.0, le=5.0)
    predicted_points: float
    strength_analysis: Dict[str, float]
    key_matchups: List[Dict[str, Any]]

class FormAnalysis(BaseModel):
    player_id: int
    name: str
    current_form: float = Field(..., ge=0.0, le=10.0)
    form_trend: str = Field(..., regex="^(improving|stable|declining)$")
    consistency_rating: float
    recent_performances: List[Dict[str, Any]]
    comparison_to_position: Dict[str, float]
    factors_affecting_form: List[str]

class TeamOptimization(BaseModel):
    optimized_team: List[PlayerRecommendation]
    total_cost: float
    expected_total_points: float
    formation: Formation
    transfers_required: Optional[List[TransferRecommendation]]
    risk_analysis: Dict[str, float]
    alternatives: List[Dict[str, Any]]

# Utility Models
class PriceChange(BaseModel):
    player_id: int
    name: str
    position: Position
    team: str
    current_price: float
    price_change: float
    predicted_next_change: Optional[float]
    change_probability: Optional[float]
    net_transfers: int
    ownership_percentage: float

class OwnershipStat(BaseModel):
    player_id: int
    name: str
    position: Position
    team: str
    ownership_percentage: float
    selected_by_percent: float
    transfers_in: int
    transfers_out: int
    net_transfers: int
    ownership_trend: str

class TransferTrend(BaseModel):
    player_id: int
    name: str
    position: Position
    team: str
    transfers_in_24h: int
    transfers_out_24h: int
    net_transfers_24h: int
    transfers_in_gw: int
    transfers_out_gw: int
    net_transfers_gw: int
    trend_direction: str = Field(..., regex="^(rising|falling|stable)$")
    momentum_score: float

class HealthStatus(BaseModel):
    service: str
    status: str = Field(..., regex="^(healthy|unhealthy|degraded)$")
    response_time_ms: Optional[float]
    last_check: datetime
    error_message: Optional[str]

class PerformanceStats(BaseModel):
    model_name: str
    accuracy: float = Field(..., ge=0.0, le=1.0)
    precision: float = Field(..., ge=0.0, le=1.0)
    recall: float = Field(..., ge=0.0, le=1.0)
    f1_score: float = Field(..., ge=0.0, le=1.0)
    mean_absolute_error: float
    predictions_made: int
    last_updated: datetime

# Error Models
class ErrorResponse(BaseModel):
    success: bool = False
    error: str
    error_code: Optional[str]
    details: Optional[Dict[str, Any]]
    timestamp: datetime

class ValidationErrorResponse(BaseModel):
    success: bool = False
    error: str = "Validation Error"
    validation_errors: List[Dict[str, Any]]
    timestamp: datetime