# FPL AI Recommendation Service

A comprehensive AI-powered Fantasy Premier League recommendation system built with FastAPI, featuring machine learning models for player predictions, transfer recommendations, and market analysis.

## 🚀 Features

- **AI-Powered Transfer Recommendations**: Machine learning models analyze player performance, fixtures, and form to suggest optimal transfers
- **Player Performance Predictions**: Predict points, goals, assists, and clean sheets for upcoming gameweeks
- **Fixture Analysis**: Advanced fixture difficulty ratings and match outcome predictions
- **Form Analysis**: Comprehensive player form trends and consistency ratings
- **Market Analysis**: Price change predictions and ownership statistics
- **Real-time Data Processing**: Background tasks keep data fresh and models updated
- **Risk-based Strategies**: Conservative, balanced, and aggressive recommendation modes
- **Comprehensive API**: RESTful endpoints with full OpenAPI documentation

## 🏗️ Architecture

```
┌─────────────────────┐    ┌─────────────────────┐    ┌─────────────────────┐
│   FastAPI Server    │    │   ML Engine         │    │   Data Pipeline     │
│                     │    │                     │    │                     │
│   • REST APIs       │◄──►│   • Scikit-learn    │◄──►│   • FPL API Client  │
│   • Health Checks   │    │   • Feature Eng.    │    │   • Data Caching    │
│   • Error Handling  │    │   • Model Training  │    │   • Background Jobs │
└─────────────────────┘    └─────────────────────┘    └─────────────────────┘
```

## 🛠️ Installation & Setup

### Using Docker (Recommended)

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd python-ai-service
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Run with Docker Compose**:
   ```bash
   # Development mode
   docker-compose up -d
   
   # Production mode with monitoring
   docker-compose --profile production --profile monitoring up -d
   ```

4. **Access the service**:
   - API: http://localhost:8000
   - Documentation: http://localhost:8000/docs
   - Health Check: http://localhost:8000/health

### Manual Installation

1. **Prerequisites**:
   - Python 3.9+
   - Redis (optional, for caching)
   
2. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

3. **Set environment variables**:
   ```bash
   export HOST=0.0.0.0
   export PORT=8000
   export LOG_LEVEL=INFO
   # ... other environment variables
   ```

4. **Run the service**:
   ```bash
   uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
   ```

## 📚 API Documentation

### Core Endpoints

#### AI Recommendations
- `POST /ai/recommendations/transfers` - Get transfer recommendations
- `POST /ai/recommendations/captain` - Get captain recommendations  
- `POST /ai/recommendations/differential` - Get differential picks

#### Player Analysis
- `POST /ai/predictions/player` - Get player performance predictions
- `POST /ai/analysis/form` - Analyze player form and trends

#### Fixture Analysis
- `POST /ai/analysis/fixtures` - Analyze fixture difficulty and predictions

#### Market Data
- `GET /market/price-changes` - Recent and predicted price changes
- `GET /market/ownership` - Ownership statistics
- `GET /market/transfer-trends` - Transfer trends analysis

#### System
- `GET /health` - Comprehensive health check
- `GET /stats/performance` - AI model performance statistics

### Example Request

```python
import requests

# Get transfer recommendations
response = requests.post('http://localhost:8000/ai/recommendations/transfers', json={
    "team_id": 123456,
    "budget": 2.5,
    "free_transfers": 1,
    "gameweek": 15,
    "risk_level": "balanced"
})

recommendations = response.json()
```

### Example Response

```json
{
    "success": true,
    "data": {
        "recommendations": [
            {
                "player_out": {
                    "id": 123,
                    "name": "Player A",
                    "position": "MID",
                    "price": 7.5,
                    "expected_points": 4.2
                },
                "player_in": {
                    "id": 456,
                    "name": "Player B", 
                    "position": "MID",
                    "price": 7.0,
                    "expected_points": 6.8
                },
                "priority": "high",
                "expected_points_gain": 2.6,
                "confidence": 0.85,
                "reasoning": "Better fixtures and improved form"
            }
        ],
        "total_cost": 0.5,
        "expected_total_gain": 5.2
    },
    "generated_at": "2024-01-15T10:30:00Z"
}
```

## 🤖 Machine Learning Models

The service uses several ML models for different prediction tasks:

### Models Included
- **Points Prediction**: Gradient Boosting Regressor for weekly points
- **Form Prediction**: Random Forest for player form trends  
- **Fixture Difficulty**: Random Forest for match difficulty rating
- **Goals/Assists Prediction**: Specialized models for attacking returns
- **Clean Sheet Probability**: Defensive performance prediction

### Features Used
- Historical performance data
- Fixture difficulty ratings
- Team strength metrics
- Player form and consistency
- Injury and rotation risk
- Ownership and price trends

### Model Performance
Models are continuously evaluated and retrained with new data:
- Mean Absolute Error tracking
- R² score monitoring
- Prediction accuracy validation
- Real-time performance feedback

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `HOST` | Server host | `0.0.0.0` |
| `PORT` | Server port | `8000` |
| `LOG_LEVEL` | Logging level | `INFO` |
| `REDIS_URL` | Redis connection URL | `redis://localhost:6379` |
| `ENABLE_BACKGROUND_TASKS` | Enable data refresh tasks | `true` |
| `MODEL_CACHE_TTL` | Model cache duration (seconds) | `3600` |
| `DATA_REFRESH_INTERVAL` | Data refresh interval (seconds) | `1800` |

### Feature Flags

Enable/disable specific features:
- `ENABLE_PREDICTIONS` - Player predictions
- `ENABLE_RECOMMENDATIONS` - Transfer recommendations  
- `ENABLE_MONITORING` - Performance monitoring
- `ENABLE_CACHING` - Data caching

## 📊 Monitoring & Health Checks

### Health Endpoints
- `/health` - Overall system health
- `/health/fpl` - FPL API connectivity
- `/stats/performance` - ML model performance
- `/stats/usage` - API usage statistics

### Monitoring Stack (Optional)
- **Prometheus** - Metrics collection
- **Grafana** - Dashboards and visualization
- **Sentry** - Error tracking and monitoring

### Key Metrics
- API response times
- Model prediction accuracy
- Data freshness
- Cache hit rates
- FPL API availability

## 🔒 Security Features

- **Rate Limiting**: Prevent API abuse
- **Input Validation**: Pydantic models for request validation
- **Error Handling**: Comprehensive error responses
- **Health Monitoring**: Continuous service health checks
- **CORS Configuration**: Configurable cross-origin settings

## 🚀 Deployment

### Development
```bash
docker-compose up -d
```

### Production
```bash
docker-compose --profile production up -d
```

### Cloud Deployment
The service is designed for easy deployment to:
- **AWS ECS/Fargate**
- **Google Cloud Run**
- **Azure Container Instances**
- **Kubernetes**

## 🤝 Integration

### With Node.js Backend
The service is designed to integrate with the existing Node.js backend:

```javascript
// Example integration
const aiService = new AIServiceClient('http://ai-service:8000');

// Get recommendations
const recommendations = await aiService.getTransferRecommendations({
    teamId: user.fplTeamId,
    budget: user.budget,
    riskLevel: 'balanced'
});
```

### WebSocket Support
Real-time updates can be pushed via WebSocket when:
- Price changes detected
- New recommendations available
- Model predictions updated

## 🧪 Testing

```bash
# Run tests
docker-compose exec fpl-ai-service pytest

# With coverage
docker-compose exec fpl-ai-service pytest --cov=src

# Integration tests
docker-compose exec fpl-ai-service pytest tests/integration/
```

## 📝 Development

### Code Quality
- **Black** - Code formatting
- **isort** - Import sorting
- **flake8** - Linting
- **mypy** - Type checking

### Pre-commit Hooks
```bash
pip install pre-commit
pre-commit install
```

## 🐛 Troubleshooting

### Common Issues

1. **Service won't start**
   ```bash
   # Check logs
   docker-compose logs fpl-ai-service
   
   # Verify environment variables
   docker-compose exec fpl-ai-service env
   ```

2. **FPL API errors**
   ```bash
   # Check API connectivity
   curl http://localhost:8000/health/fpl
   ```

3. **Model training fails**
   ```bash
   # Check data availability
   docker-compose exec fpl-ai-service python -c "from src.services.data_pipeline import DataPipeline; print('Data OK')"
   ```

### Performance Issues
- Enable Redis caching
- Adjust model cache TTL
- Scale with multiple workers
- Monitor resource usage

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📞 Support

For issues and questions:
- Create a GitHub issue
- Check the documentation at `/docs`
- Review health check endpoints for debugging

---

**Built with ❤️ for the FPL community**