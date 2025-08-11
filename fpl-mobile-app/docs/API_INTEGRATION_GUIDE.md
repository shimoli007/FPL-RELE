# FPL Mobile App - API Integration Guide

This guide explains how to integrate your existing **Fantasy Premier League MCP Server** with the new **Node.js backend** and **React Native mobile app**.

## Architecture Overview

```
┌─────────────────────┐    ┌──────────────────────┐    ┌─────────────────────┐
│   React Native      │    │   Node.js Backend    │    │   Python MCP        │
│   Mobile App        │◄──►│   (Express.js)       │◄──►│   Server (Your      │
│                     │    │                      │    │   Existing Server)  │
│   - FPLService      │    │   - MCP Client       │    │                     │
│   - WebSocketService│    │   - WebSocket Layer  │    │   - FPL API Tools   │
│   - ApiService      │    │   - REST APIs        │    │   - AI/ML Tools     │
│   - Notifications   │    │   - Database         │    │   - Market Analysis │
└─────────────────────┘    └──────────────────────┘    └─────────────────────┘
```

## 1. MCP Server Integration

### 1.1 MCP Client Configuration

The Node.js backend includes an MCP client that communicates with your Python server:

```javascript
// backend/src/config/mcp-config.js
const MCP_CONFIG = {
  baseURL: process.env.MCP_SERVER_URL || 'http://localhost:8000',
  timeout: 30000,
  retryAttempts: 3,
  retryDelay: 1000
};
```

**Environment Variables:**
```env
MCP_SERVER_URL=http://localhost:8000
MCP_TIMEOUT=30000
MCP_RETRY_ATTEMPTS=3
MCP_RETRY_DELAY=1000
```

### 1.2 Expected MCP Server Endpoints

Your MCP server should expose these endpoints:

#### FPL Data Tools
- `GET /tools/fpl/current-gameweek` - Get current gameweek info
- `GET /tools/fpl/players/{id}` - Get player data with predictions
- `GET /tools/fpl/teams/{id}` - Get team data for specific gameweek
- `GET /tools/fpl/fixtures` - Get fixture data
- `GET /tools/fpl/leagues/{id}/standings` - Get league standings

#### AI Recommendation Tools
- `POST /tools/ai/transfer-recommendations` - Get transfer suggestions
- `POST /tools/ai/captain-recommendations` - Get captain suggestions  
- `GET /tools/ai/player-predictions/{id}` - Get player performance predictions
- `GET /tools/ai/differential-picks` - Get differential player picks
- `GET /tools/ai/form-analysis/{id}` - Get player form analysis

#### Market Analysis Tools
- `GET /tools/market/price-changes` - Get recent price changes
- `GET /tools/market/ownership` - Get ownership statistics
- `GET /tools/market/transfer-trends` - Get transfer trend data

#### Utility Tools
- `POST /tools/validate/team` - Validate team selection
- `GET /tools/utility/deadline` - Get deadline information
- `GET /tools/utility/bootstrap` - Get bootstrap data
- `GET /health` - Health check endpoint

### 1.3 Data Formats

#### Current Gameweek Response
```json
{
  "id": 1,
  "name": "Gameweek 1",
  "deadline_time": "2024-08-16T17:30:00Z",
  "is_current": true,
  "is_next": false,
  "finished": false,
  "data_checked": false
}
```

#### AI Recommendations Response
```json
{
  "transfers": {
    "recommendations": [
      {
        "player_out": { "id": 123, "name": "Player A", "price": 7.5 },
        "player_in": { "id": 456, "name": "Player B", "price": 7.0 },
        "priority": "high",
        "reason": "Better fixtures and form",
        "confidence": 0.85
      }
    ],
    "total_cost": 0.5,
    "free_transfers_used": 1
  },
  "captain": {
    "recommended": { "id": 789, "name": "Player C" },
    "alternatives": [
      { "id": 101, "name": "Player D" },
      { "id": 102, "name": "Player E" }
    ],
    "confidence": 0.92
  }
}
```

## 2. Backend API Endpoints

### 2.1 Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login  
- `GET /api/auth/profile` - Get user profile
- `POST /api/auth/refresh` - Refresh JWT token

### 2.2 FPL Data (integrates with MCP)
- `GET /api/fpl/gameweek` - Current gameweek
- `GET /api/fpl/players/{id}` - Player data
- `GET /api/fpl/recommendations` - AI recommendations
- `GET /api/fpl/teams/{id}/analysis` - Team analysis
- `POST /api/fpl/sync` - Sync user scores

### 2.3 Leagues & Promotion/Relegation
- `GET /api/leagues` - Public leagues
- `POST /api/leagues` - Create league
- `POST /api/leagues/join` - Join league
- `GET /api/leagues/{id}/standings` - League standings

### 2.4 Real-time WebSocket
- `ws://localhost:3001/ws?token={jwt}` - WebSocket connection

## 3. Mobile App Integration

### 3.1 Service Architecture

The React Native app uses three main services:

#### ApiService.js
```javascript
import ApiService from './services/ApiService';

// Get AI recommendations
const recommendations = await ApiService.getAIRecommendations({
  gameweek: 1,
  budget: 100.0,
  formation: '3-5-2'
});
```

#### WebSocketService.js
```javascript
import WebSocketService from './services/WebSocketService';

// Connect and subscribe to updates
WebSocketService.connect();
WebSocketService.subscribeToFPLUpdates();

// Listen for real-time updates
WebSocketService.on('price_changes', (data) => {
  console.log('Price changes:', data.changes);
});
```

#### FPLService.js
```javascript
import FPLService from './services/FPLService';

// Get current gameweek (with caching)
const gameweek = await FPLService.getCurrentGameweek();

// Listen for real-time events
FPLService.on('price_changes', (data) => {
  // Handle price changes in UI
});
```

### 3.2 Real-time Features

The mobile app receives these real-time updates:

- **gameweek_update** - Gameweek status changes
- **price_changes** - Player price changes  
- **deadline_alert** - Transfer deadline notifications
- **ownership_update** - Ownership percentage changes
- **transfer_trends** - Transfer trend data
- **league_update** - League-specific updates
- **promotion_relegation** - Promotion/relegation notifications
- **ai_recommendation** - New AI recommendations

### 3.3 Offline Support

The mobile app includes offline capabilities:

```javascript
// Data is cached and stored offline
const gameweek = await FPLService.getCurrentGameweek();
// Falls back to offline data if no internet

// Check connection status
if (!ApiService.isConnected()) {
  // Show offline indicator
}
```

## 4. Database Schema

### 4.1 MCP Integration Tables

The backend includes tables to track MCP server interactions:

- **mcp_requests** - Log all MCP server requests
- **mcp_subscriptions** - Track user subscriptions to real-time updates
- **mcp_cache** - Cache MCP server responses
- **ai_recommendations_history** - Track AI recommendations and user feedback

### 4.2 User Management

Enhanced user tables for mobile app features:

- **user_preferences_extended** - AI preferences, themes, notifications
- **user_sessions** - Track mobile app sessions
- **push_notification_tokens** - Store device tokens
- **websocket_connections** - Track real-time connections

## 5. Setup Instructions

### 5.1 Backend Setup

1. **Install Dependencies:**
```bash
cd backend
npm install
```

2. **Environment Configuration:**
```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=fpl_mobile_app
DB_USER=your_user
DB_PASSWORD=your_password

# MCP Server
MCP_SERVER_URL=http://localhost:8000
MCP_TIMEOUT=30000

# JWT
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=24h

# WebSocket
WS_PORT=3001
```

3. **Database Migration:**
```bash
# Run migrations
npm run migrate
```

4. **Start Server:**
```bash
npm run dev
```

### 5.2 Mobile App Setup

1. **Install Dependencies:**
```bash
cd mobile
npm install
cd ios && pod install # iOS only
```

2. **Configuration:**
```javascript
// mobile/src/config/api.js
export const API_CONFIG = {
  BASE_URL: __DEV__ ? 'http://localhost:5000/api' : 'https://your-domain.com/api',
  WS_URL: __DEV__ ? 'ws://localhost:3001/ws' : 'wss://your-domain.com/ws'
};
```

3. **Start App:**
```bash
npx react-native run-ios
# or
npx react-native run-android
```

## 6. Testing Integration

### 6.1 MCP Server Health Check

Test your MCP server integration:

```bash
# Test MCP server directly
curl http://localhost:8000/health

# Test through backend
curl http://localhost:5000/api/fpl/gameweek
```

### 6.2 WebSocket Testing

Test real-time features:

```javascript
// Connect to WebSocket
const ws = new WebSocket('ws://localhost:3001/ws?token=your_jwt_token');

// Subscribe to updates
ws.send(JSON.stringify({
  type: 'subscribe',
  data: { events: ['price_changes', 'gameweek_update'] }
}));
```

### 6.3 Mobile App Testing

Test mobile services:

```javascript
// Test API connection
import ApiService from './services/ApiService';
const gameweek = await ApiService.getCurrentGameweek();

// Test WebSocket
import WebSocketService from './services/WebSocketService';
WebSocketService.connect();
```

## 7. Deployment Considerations

### 7.1 Environment Variables

**Backend (.env):**
```env
NODE_ENV=production
PORT=5000
MCP_SERVER_URL=https://your-mcp-server.com
DB_HOST=your-production-db
REDIS_URL=redis://your-redis-server
```

**Mobile App:**
```javascript
const config = {
  API_URL: 'https://your-api-domain.com/api',
  WS_URL: 'wss://your-api-domain.com/ws'
};
```

### 7.2 Scaling Considerations

- **Redis** for WebSocket session management
- **Database connection pooling** for high load
- **MCP server load balancing** if needed
- **Mobile app offline-first** architecture

## 8. Monitoring & Analytics

### 8.1 Backend Monitoring

The backend tracks:
- MCP server request/response times
- WebSocket connection counts
- API usage by endpoint
- Error rates and types

### 8.2 Mobile App Analytics

Track user engagement:
- Screen views and user flows
- Feature usage (AI recommendations, real-time updates)
- Crash reporting and performance
- Push notification engagement

## 9. Security Considerations

- **JWT tokens** for API authentication
- **WebSocket authentication** via token validation
- **Rate limiting** on all API endpoints
- **Input validation** on all user inputs
- **SQL injection protection** via parameterized queries

## 10. Troubleshooting

### Common Issues:

1. **MCP Server Connection Failed**
   - Check MCP_SERVER_URL environment variable
   - Verify MCP server is running on correct port
   - Check network connectivity

2. **WebSocket Connection Issues**
   - Verify JWT token is valid
   - Check WebSocket URL format
   - Ensure server supports WebSocket upgrades

3. **Mobile App API Errors**
   - Check API base URL configuration
   - Verify backend server is running
   - Check network permissions in mobile app

For more detailed troubleshooting, see the logs from each service component.