from fastapi import FastAPI, HTTPException, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging
import uvicorn
from typing import Optional, List, Dict, Any
import asyncio
from datetime import datetime, timedelta

# Import our modules
from .models import (
    TransferRequest, CaptainRequest, DifferentialRequest,
    PlayerPredictionRequest, FixtureAnalysisRequest, FormAnalysisRequest,
    TeamOptimizationRequest
)
from .services.recommendation_engine import RecommendationEngine
from .services.prediction_engine import PredictionEngine
from .services.data_pipeline import DataPipeline
from .services.fpl_client import FPLClient
from .config import Settings
from .utils.logging_config import setup_logging
from .utils.health_check import HealthChecker

# Setup logging
setup_logging()
logger = logging.getLogger(__name__)

# Load settings
settings = Settings()

# Initialize services
fpl_client = FPLClient()
data_pipeline = DataPipeline(fpl_client)
recommendation_engine = RecommendationEngine(fpl_client, data_pipeline)
prediction_engine = PredictionEngine(data_pipeline)
health_checker = HealthChecker()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application startup and shutdown"""
    # Startup
    logger.info("🚀 Starting FPL AI Service...")
    
    try:
        # Initialize services
        await fpl_client.initialize()
        await data_pipeline.initialize()
        await recommendation_engine.initialize()
        await prediction_engine.initialize()
        
        # Start background tasks
        asyncio.create_task(data_pipeline.start_background_updates())
        
        logger.info("✅ FPL AI Service started successfully")
        yield
        
    except Exception as e:
        logger.error(f"❌ Failed to start FPL AI Service: {e}")
        raise
    finally:
        # Shutdown
        logger.info("🛑 Shutting down FPL AI Service...")
        await data_pipeline.cleanup()
        await fpl_client.cleanup()
        logger.info("✅ Shutdown complete")

# Create FastAPI app
app = FastAPI(
    title="FPL AI Recommendation Service",
    description="Advanced AI-powered Fantasy Premier League recommendations and analytics",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health check endpoints
@app.get("/health")
async def health_check():
    """Comprehensive health check"""
    try:
        health_status = await health_checker.check_all_services()
        
        return {
            "status": "healthy" if health_status["overall_healthy"] else "unhealthy",
            "timestamp": datetime.utcnow().isoformat(),
            "version": "1.0.0",
            "services": health_status["services"],
            "uptime": health_status["uptime"],
            "memory_usage": health_status["memory_usage"]
        }
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(status_code=503, detail="Health check failed")

@app.get("/health/fpl")
async def health_check_fpl():
    """Check FPL API connectivity"""
    try:
        is_healthy = await health_checker.check_fpl_api()
        return {
            "status": "healthy" if is_healthy else "unhealthy",
            "service": "fpl_api",
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"FPL API check failed: {str(e)}")

# AI Recommendation endpoints
@app.post("/ai/recommendations/transfers")
async def get_transfer_recommendations(request: TransferRequest):
    """Get AI-powered transfer recommendations"""
    try:
        logger.info(f"Transfer recommendations requested for team {request.team_id}")
        
        recommendations = await recommendation_engine.get_transfer_recommendations(
            team_id=request.team_id,
            budget=request.budget,
            free_transfers=request.free_transfers,
            wildcard_active=request.wildcard_active,
            gameweek=request.gameweek,
            risk_level=request.risk_level,
            formation_preference=request.formation_preference
        )
        
        return {
            "success": True,
            "data": recommendations,
            "generated_at": datetime.utcnow().isoformat(),
            "expires_at": (datetime.utcnow() + timedelta(hours=1)).isoformat()
        }
    except Exception as e:
        logger.error(f"Transfer recommendations failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/recommendations/captain")
async def get_captain_recommendations(request: CaptainRequest):
    """Get AI-powered captain recommendations"""
    try:
        logger.info(f"Captain recommendations requested for team {request.team_id}")
        
        recommendations = await recommendation_engine.get_captain_recommendations(
            team_id=request.team_id,
            gameweek=request.gameweek,
            risk_level=request.risk_level
        )
        
        return {
            "success": True,
            "data": recommendations,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Captain recommendations failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/recommendations/differential")
async def get_differential_picks(request: DifferentialRequest):
    """Get differential player recommendations"""
    try:
        logger.info(f"Differential picks requested with {request.ownership_threshold}% threshold")
        
        recommendations = await recommendation_engine.get_differential_picks(
            ownership_threshold=request.ownership_threshold,
            gameweek=request.gameweek,
            position=request.position,
            price_range=request.price_range,
            limit=request.limit
        )
        
        return {
            "success": True,
            "data": recommendations,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Differential picks failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/predictions/player")
async def get_player_predictions(request: PlayerPredictionRequest):
    """Get AI predictions for a specific player"""
    try:
        logger.info(f"Player predictions requested for player {request.player_id}")
        
        predictions = await prediction_engine.get_player_predictions(
            player_id=request.player_id,
            gameweeks=request.gameweeks,
            include_confidence=request.include_confidence
        )
        
        return {
            "success": True,
            "data": predictions,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Player predictions failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/analysis/fixtures")
async def analyze_fixtures(request: FixtureAnalysisRequest):
    """Analyze fixtures and provide difficulty ratings"""
    try:
        logger.info(f"Fixture analysis requested for gameweeks {request.gameweeks}")
        
        analysis = await prediction_engine.analyze_fixtures(
            team_id=request.team_id,
            gameweeks=request.gameweeks,
            include_predictions=request.include_predictions
        )
        
        return {
            "success": True,
            "data": analysis,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Fixture analysis failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/analysis/form")
async def analyze_player_form(request: FormAnalysisRequest):
    """Analyze player form and trends"""
    try:
        logger.info(f"Form analysis requested for player {request.player_id}")
        
        analysis = await prediction_engine.analyze_player_form(
            player_id=request.player_id,
            gameweeks_back=request.gameweeks_back,
            include_trends=request.include_trends,
            include_comparisons=request.include_comparisons
        )
        
        return {
            "success": True,
            "data": analysis,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Form analysis failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/optimization/team")
async def optimize_team(request: TeamOptimizationRequest):
    """Optimize entire team using AI"""
    try:
        logger.info(f"Team optimization requested for team {request.team_id}")
        
        optimization = await recommendation_engine.optimize_team(
            team_id=request.team_id,
            budget=request.budget,
            formation=request.formation,
            gameweeks_ahead=request.gameweeks_ahead,
            risk_level=request.risk_level,
            constraints=request.constraints
        )
        
        return {
            "success": True,
            "data": optimization,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Team optimization failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Market analysis endpoints
@app.get("/market/price-changes")
async def get_price_changes():
    """Get recent and predicted price changes"""
    try:
        changes = await data_pipeline.get_price_changes_with_predictions()
        
        return {
            "success": True,
            "data": changes,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Price changes failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/market/ownership")
async def get_ownership_stats(gameweek: Optional[int] = None):
    """Get ownership statistics"""
    try:
        stats = await data_pipeline.get_ownership_stats(gameweek)
        
        return {
            "success": True,
            "data": stats,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Ownership stats failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/market/transfer-trends")
async def get_transfer_trends(timeframe: str = "24h"):
    """Get transfer trends analysis"""
    try:
        trends = await data_pipeline.get_transfer_trends(timeframe)
        
        return {
            "success": True,
            "data": trends,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Transfer trends failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Utility endpoints
@app.get("/data/bootstrap")
async def get_bootstrap_data():
    """Get FPL bootstrap data"""
    try:
        data = await fpl_client.get_bootstrap_static()
        return {
            "success": True,
            "data": data,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Bootstrap data failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/data/gameweek")
async def get_current_gameweek():
    """Get current gameweek information"""
    try:
        gameweek = await fpl_client.get_current_gameweek()
        return {
            "success": True,
            "data": gameweek,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Current gameweek failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/data/players/{player_id}")
async def get_player_data(player_id: int, include_history: bool = True):
    """Get detailed player data"""
    try:
        player_data = await fpl_client.get_player_data(player_id, include_history)
        return {
            "success": True,
            "data": player_data,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Player data failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/data/teams/{team_id}")
async def get_team_data(team_id: int, gameweek: Optional[int] = None):
    """Get FPL team data"""
    try:
        team_data = await fpl_client.get_team_data(team_id, gameweek)
        return {
            "success": True,
            "data": team_data,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Team data failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Background task endpoints
@app.post("/admin/refresh-data")
async def refresh_data(background_tasks: BackgroundTasks):
    """Trigger data refresh (admin only)"""
    try:
        background_tasks.add_task(data_pipeline.refresh_all_data)
        return {
            "success": True,
            "message": "Data refresh initiated",
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Data refresh failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/admin/retrain-models")
async def retrain_models(background_tasks: BackgroundTasks):
    """Trigger model retraining (admin only)"""
    try:
        background_tasks.add_task(prediction_engine.retrain_models)
        return {
            "success": True,
            "message": "Model retraining initiated",
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Model retraining failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Stats and monitoring
@app.get("/stats/performance")
async def get_performance_stats():
    """Get AI model performance statistics"""
    try:
        stats = await prediction_engine.get_performance_stats()
        return {
            "success": True,
            "data": stats,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Performance stats failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/stats/usage")
async def get_usage_stats():
    """Get API usage statistics"""
    try:
        # This would track endpoint usage, response times, etc.
        stats = {
            "total_requests": 0,  # Implement request counter
            "average_response_time": 0,  # Implement timing
            "popular_endpoints": [],  # Track most used endpoints
            "error_rate": 0  # Track error rates
        }
        return {
            "success": True,
            "data": stats,
            "generated_at": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"Usage stats failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Exception handlers
@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "error": exc.detail,
            "timestamp": datetime.utcnow().isoformat()
        }
    )

@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    logger.error(f"Unhandled exception: {exc}")
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": "Internal server error",
            "timestamp": datetime.utcnow().isoformat()
        }
    )

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.RELOAD,
        log_level=settings.LOG_LEVEL.lower()
    )