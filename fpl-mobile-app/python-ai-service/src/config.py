"""
Configuration Settings for FPL AI Service

Handles environment variables and application configuration.
"""

import os
from typing import List, Optional
from pydantic import BaseSettings, validator

class Settings(BaseSettings):
    """Application settings"""
    
    # Server Configuration
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    RELOAD: bool = False
    LOG_LEVEL: str = "INFO"
    
    # Database Configuration
    DATABASE_URL: Optional[str] = None
    REDIS_URL: Optional[str] = None
    
    # API Configuration
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "FPL AI Service"
    PROJECT_VERSION: str = "1.0.0"
    
    # CORS Configuration
    CORS_ORIGINS: List[str] = ["*"]
    
    # FPL API Configuration
    FPL_API_BASE_URL: str = "https://fantasy.premierleague.com/api"
    FPL_API_RATE_LIMIT: int = 60  # requests per minute
    FPL_API_TIMEOUT: int = 30     # seconds
    
    # AI/ML Configuration
    MODEL_CACHE_TTL: int = 3600   # seconds
    PREDICTION_CACHE_TTL: int = 1800  # seconds
    TRAINING_DATA_LIMIT: int = 10000
    
    # Background Tasks Configuration
    DATA_REFRESH_INTERVAL: int = 1800  # seconds
    MODEL_RETRAIN_INTERVAL: int = 86400  # seconds (daily)
    PRICE_CHANGE_CHECK_INTERVAL: int = 900  # seconds
    
    # Security Configuration
    SECRET_KEY: str = "your-secret-key-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 8  # 8 days
    
    # Feature Flags
    ENABLE_PREDICTIONS: bool = True
    ENABLE_RECOMMENDATIONS: bool = True
    ENABLE_BACKGROUND_TASKS: bool = True
    ENABLE_CACHING: bool = True
    ENABLE_MONITORING: bool = True
    
    # Monitoring Configuration
    SENTRY_DSN: Optional[str] = None
    PROMETHEUS_ENABLED: bool = False
    HEALTH_CHECK_INTERVAL: int = 300  # seconds
    
    @validator("CORS_ORIGINS", pre=True)
    def assemble_cors_origins(cls, v: str) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)
    
    class Config:
        env_file = ".env"
        case_sensitive = True

# Global settings instance
settings = Settings()