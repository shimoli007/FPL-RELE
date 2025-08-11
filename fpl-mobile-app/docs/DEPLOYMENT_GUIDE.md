# FPL Mobile App - Deployment Guide

This guide covers deploying the complete FPL Mobile App system with your existing MCP server.

## System Architecture

```
┌─────────────────┐  ┌─────────────────┐  ┌────────────────┐  ┌─────────────────┐
│                 │  │                 │  │                │  │                 │
│  Mobile Apps    │  │  Node.js API    │  │  PostgreSQL    │  │  Python MCP     │
│  (iOS/Android)  │◄─┤  + WebSocket    │◄─┤  Database      │  │  Server         │
│                 │  │  + Redis        │  │                │  │  (Your Server)  │
│                 │  │                 │  │                │  │                 │
└─────────────────┘  └─────────────────┘  └────────────────┘  └─────────────────┘
         │                     │                                        │
         │                     │                                        │
    Push Notifications    Load Balancer                          AI/ML Services
         │                     │                                        │
         │                     │                                        │
┌─────────────────┐  ┌─────────────────┐                  ┌────────────────┐
│                 │  │                 │                  │                │
│  FCM/APNs       │  │  Docker         │                  │  External APIs │
│  Services       │  │  Containers     │                  │  (FPL, etc)    │
│                 │  │                 │                  │                │
└─────────────────┘  └─────────────────┘                  └────────────────┘
```

## 1. Prerequisites

### System Requirements
- **Node.js**: 18.x or higher
- **PostgreSQL**: 14.x or higher  
- **Redis**: 7.x or higher
- **Docker**: 24.x or higher (optional)
- **Python**: 3.9+ (for your existing MCP server)

### Cloud Provider Accounts
- **AWS/GCP/Azure** for hosting
- **Firebase/APNs** for push notifications
- **Domain** and **SSL certificates**

## 2. Database Deployment

### 2.1 PostgreSQL Setup

**For Production (Managed Database):**
```bash
# AWS RDS PostgreSQL
aws rds create-db-instance \
  --db-instance-identifier fpl-mobile-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --engine-version 14.9 \
  --allocated-storage 20 \
  --db-name fpl_mobile_app \
  --master-username fplapp \
  --master-user-password your-secure-password
```

**For Self-Hosted:**
```bash
# Install PostgreSQL
sudo apt update
sudo apt install postgresql postgresql-contrib

# Create database and user
sudo -u postgres createdb fpl_mobile_app
sudo -u postgres createuser fplapp
sudo -u postgres psql -c "ALTER USER fplapp WITH PASSWORD 'your-password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE fpl_mobile_app TO fplapp;"
```

### 2.2 Database Migration

```bash
cd backend
npm install

# Run migrations
npm run migrate

# Seed initial data (achievements, etc)
npm run seed
```

### 2.3 Database Backup Strategy

```bash
# Setup automated backups
#!/bin/bash
# backup-db.sh
pg_dump -h your-db-host -U fplapp fpl_mobile_app | gzip > "backup-$(date +%Y%m%d-%H%M%S).sql.gz"

# Add to crontab for daily backups
0 2 * * * /path/to/backup-db.sh
```

## 3. Backend API Deployment

### 3.1 Docker Deployment (Recommended)

**Dockerfile:**
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy source code
COPY . .

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001

# Set permissions
RUN chown -R nodejs:nodejs /app
USER nodejs

EXPOSE 5000
CMD ["npm", "start"]
```

**docker-compose.yml:**
```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "5000:5000"
    environment:
      - NODE_ENV=production
      - DB_HOST=db
      - DB_PASSWORD=your-password
      - REDIS_URL=redis://redis:6379
      - MCP_SERVER_URL=http://mcp-server:8000
    depends_on:
      - db
      - redis
    restart: unless-stopped

  db:
    image: postgres:14
    environment:
      - POSTGRES_DB=fpl_mobile_app
      - POSTGRES_USER=fplapp
      - POSTGRES_PASSWORD=your-password
    volumes:
      - postgres_data:/var/lib/postgresql/data
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    restart: unless-stopped

  mcp-server:
    # Your existing MCP server image
    build: ../fantasy-pl-mcp-main
    ports:
      - "8000:8000"
    restart: unless-stopped

volumes:
  postgres_data:
```

**Deploy with Docker Compose:**
```bash
# Build and start services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f app
```

### 3.2 Cloud Deployment Options

#### Option A: AWS ECS with Fargate

**Task Definition (task-def.json):**
```json
{
  "family": "fpl-mobile-app",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "executionRoleArn": "arn:aws:iam::account:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::account:role/ecsTaskRole",
  "containerDefinitions": [
    {
      "name": "fpl-backend",
      "image": "your-ecr-repo/fpl-backend:latest",
      "portMappings": [
        {
          "containerPort": 5000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        },
        {
          "name": "DB_HOST",
          "value": "your-rds-endpoint"
        }
      ],
      "secrets": [
        {
          "name": "DB_PASSWORD",
          "valueFrom": "arn:aws:ssm:region:account:parameter/fpl/db-password"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/fpl-mobile-app",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

**Deploy to ECS:**
```bash
# Register task definition
aws ecs register-task-definition --cli-input-json file://task-def.json

# Create service
aws ecs create-service \
  --cluster fpl-cluster \
  --service-name fpl-backend \
  --task-definition fpl-mobile-app:1 \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-xxx],securityGroups=[sg-xxx],assignPublicIp=ENABLED}"
```

#### Option B: Google Cloud Run

**Deploy to Cloud Run:**
```bash
# Build and push to Google Container Registry
docker build -t gcr.io/your-project/fpl-backend .
docker push gcr.io/your-project/fpl-backend

# Deploy to Cloud Run
gcloud run deploy fpl-backend \
  --image gcr.io/your-project/fpl-backend \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 5000 \
  --memory 1Gi \
  --cpu 1 \
  --set-env-vars NODE_ENV=production,MCP_SERVER_URL=https://your-mcp-server.com
```

#### Option C: Traditional VPS (DigitalOcean, Linode, etc.)

**Setup Script (setup.sh):**
```bash
#!/bin/bash

# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL and Redis
sudo apt install postgresql postgresql-contrib redis-server -y

# Install PM2 for process management
sudo npm install -g pm2

# Clone repository
git clone https://github.com/your-username/fpl-mobile-app.git
cd fpl-mobile-app/backend

# Install dependencies
npm ci --only=production

# Setup database
sudo -u postgres createdb fpl_mobile_app
sudo -u postgres createuser fplapp
sudo -u postgres psql -c "ALTER USER fplapp WITH PASSWORD 'your-password';"

# Run migrations
npm run migrate

# Create PM2 ecosystem file
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'fpl-backend',
    script: './src/server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 5000,
      DB_HOST: 'localhost',
      DB_PASSWORD: 'your-password'
    }
  }]
}
EOF

# Start with PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### 3.3 Environment Configuration

**Production Environment (.env.production):**
```env
NODE_ENV=production
PORT=5000

# Database
DB_HOST=your-production-db-host
DB_PORT=5432
DB_NAME=fpl_mobile_app
DB_USER=fplapp
DB_PASSWORD=your-secure-db-password

# Redis
REDIS_URL=redis://your-redis-host:6379
REDIS_PASSWORD=your-redis-password

# JWT
JWT_SECRET=your-very-secure-jwt-secret
JWT_EXPIRES_IN=24h
JWT_REFRESH_EXPIRES_IN=7d

# MCP Server
MCP_SERVER_URL=https://your-mcp-server.com
MCP_TIMEOUT=30000
MCP_RETRY_ATTEMPTS=3

# WebSocket
WS_PORT=3001

# CORS
CORS_ORIGIN=https://your-domain.com,https://admin.your-domain.com

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100

# Logging
LOG_LEVEL=info
LOG_FILE=logs/app.log

# Monitoring
SENTRY_DSN=your-sentry-dsn
NEW_RELIC_LICENSE_KEY=your-newrelic-key

# Email (if needed)
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=your-sendgrid-key
```

## 4. MCP Server Integration

### 4.1 Ensure Your MCP Server is Production-Ready

**Health Check Implementation:**
```python
# In your MCP server
@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow().isoformat(),
        "version": "1.0.0",
        "services": {
            "fpl_api": await check_fpl_api(),
            "database": await check_database(),
            "ml_models": await check_ml_models()
        }
    }
```

**Docker Deployment of MCP Server:**
```dockerfile
# Dockerfile for your MCP server
FROM python:3.9-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 4.2 Load Balancing (if needed)

**nginx.conf for MCP Server:**
```nginx
upstream mcp_backend {
    server mcp-server-1:8000;
    server mcp-server-2:8000;
    server mcp-server-3:8000;
}

server {
    listen 80;
    server_name your-mcp-server.com;

    location / {
        proxy_pass http://mcp_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 5. Load Balancer & Reverse Proxy

### 5.1 Nginx Configuration

**nginx.conf:**
```nginx
upstream fpl_backend {
    server 127.0.0.1:5000;
    # Add more instances for horizontal scaling
    # server 127.0.0.1:5001;
    # server 127.0.0.1:5002;
}

upstream fpl_websocket {
    ip_hash; # Ensure WebSocket connections stick to same server
    server 127.0.0.1:3001;
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /etc/ssl/certs/your-domain.pem;
    ssl_certificate_key /etc/ssl/private/your-domain.key;

    # API endpoints
    location /api/ {
        proxy_pass http://fpl_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # WebSocket endpoint
    location /ws {
        proxy_pass http://fpl_websocket;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # WebSocket timeouts
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # Health check endpoint
    location /health {
        proxy_pass http://fpl_backend/health;
        access_log off;
    }
}
```

## 6. Mobile App Deployment

### 6.1 iOS App Store Deployment

**Prepare for Production:**
```bash
cd mobile/ios

# Update build number
agvtool next-version -all

# Archive for App Store
xcodebuild -workspace FPLMobileApp.xcworkspace \
  -scheme FPLMobileApp \
  -configuration Release \
  -archivePath FPLMobileApp.xcarchive \
  archive

# Upload to App Store Connect
xcodebuild -exportArchive \
  -archivePath FPLMobileApp.xcarchive \
  -exportPath . \
  -exportOptionsPlist exportOptions.plist
```

**exportOptions.plist:**
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>app-store</string>
    <key>teamID</key>
    <string>YOUR_TEAM_ID</string>
    <key>uploadBitcode</key>
    <true/>
    <key>uploadSymbols</key>
    <true/>
</dict>
</plist>
```

### 6.2 Android Play Store Deployment

**Build Release APK/AAB:**
```bash
cd mobile/android

# Generate keystore (first time only)
keytool -genkeypair -v -keystore my-upload-key.keystore -alias my-key-alias \
  -keyalg RSA -keysize 2048 -validity 10000

# Build release bundle
./gradlew bundleRelease

# Sign APK
jarsigner -verbose -sigalg SHA1withRSA -digestalg SHA1 \
  -keystore my-upload-key.keystore \
  app/build/outputs/bundle/release/app-release.aab \
  my-key-alias
```

**gradle.properties (add signing config):**
```properties
MYAPP_UPLOAD_STORE_FILE=my-upload-key.keystore
MYAPP_UPLOAD_KEY_ALIAS=my-key-alias
MYAPP_UPLOAD_STORE_PASSWORD=your-keystore-password
MYAPP_UPLOAD_KEY_PASSWORD=your-key-password
```

### 6.3 Production Configuration

**mobile/src/config/production.js:**
```javascript
export const PRODUCTION_CONFIG = {
  API_BASE_URL: 'https://api.your-domain.com/api',
  WS_URL: 'wss://api.your-domain.com/ws',
  SENTRY_DSN: 'your-sentry-dsn',
  ANALYTICS_KEY: 'your-analytics-key',
  
  // Feature flags
  FEATURES: {
    AI_RECOMMENDATIONS: true,
    REAL_TIME_UPDATES: true,
    PUSH_NOTIFICATIONS: true,
    ANALYTICS: true
  },

  // App Store/Play Store URLs
  APP_STORE_URL: 'https://apps.apple.com/app/your-app',
  PLAY_STORE_URL: 'https://play.google.com/store/apps/details?id=com.yourapp'
};
```

## 7. Monitoring & Logging

### 7.1 Application Performance Monitoring

**Sentry Integration:**
```javascript
// backend/src/utils/sentry.js
const Sentry = require('@sentry/node');

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1
});

module.exports = Sentry;
```

**New Relic Integration:**
```javascript
// Add to top of server.js
require('newrelic');
```

### 7.2 Health Checks & Monitoring

**health.js:**
```javascript
const healthChecks = {
  database: async () => {
    const result = await query('SELECT 1');
    return result.rows.length > 0;
  },
  
  redis: async () => {
    const result = await redisClient.ping();
    return result === 'PONG';
  },
  
  mcp_server: async () => {
    try {
      const response = await mcpClient.healthCheck();
      return response.status === 'healthy';
    } catch (error) {
      return false;
    }
  }
};

app.get('/health', async (req, res) => {
  const checks = {};
  let healthy = true;

  for (const [name, check] of Object.entries(healthChecks)) {
    try {
      checks[name] = await check();
      if (!checks[name]) healthy = false;
    } catch (error) {
      checks[name] = false;
      healthy = false;
    }
  }

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'unhealthy',
    checks,
    timestamp: new Date().toISOString()
  });
});
```

### 7.3 Logging

**Winston Configuration:**
```javascript
const winston = require('winston');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'fpl-backend' },
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});
```

## 8. Security Hardening

### 8.1 Backend Security

**Security Headers:**
```javascript
const helmet = require('helmet');

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"]
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
}));
```

**Rate Limiting:**
```javascript
const rateLimit = require('express-rate-limit');

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // limit each IP to 1000 requests per windowMs
  message: 'Too many requests from this IP'
});

app.use(globalLimiter);
```

### 8.2 Database Security

**Connection Security:**
```javascript
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});
```

### 8.3 SSL/TLS Configuration

**Let's Encrypt with Certbot:**
```bash
# Install certbot
sudo apt install certbot python3-certbot-nginx

# Get SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

## 9. Backup & Disaster Recovery

### 9.1 Database Backups

**Automated Backup Script:**
```bash
#!/bin/bash
# daily-backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/backups"
DB_NAME="fpl_mobile_app"

# Create backup
pg_dump -h $DB_HOST -U $DB_USER $DB_NAME | gzip > $BACKUP_DIR/backup_$DATE.sql.gz

# Keep only last 30 days
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +30 -delete

# Upload to S3 (optional)
aws s3 cp $BACKUP_DIR/backup_$DATE.sql.gz s3://your-backup-bucket/
```

### 9.2 Application Backups

**Docker Volume Backups:**
```bash
#!/bin/bash
# backup-volumes.sh

docker run --rm -v fpl_postgres_data:/data -v $(pwd):/backup alpine \
  tar czf /backup/postgres_backup_$(date +%Y%m%d).tar.gz -C /data .

docker run --rm -v fpl_redis_data:/data -v $(pwd):/backup alpine \
  tar czf /backup/redis_backup_$(date +%Y%m%d).tar.gz -C /data .
```

## 10. Performance Optimization

### 10.1 Database Optimization

**Index Creation:**
```sql
-- Add performance indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_active ON users(is_active) WHERE is_active = true;
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_mcp_requests_created_at ON mcp_requests(created_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_gameweek_scores_user_gameweek ON gameweek_scores(user_id, gameweek);

-- Analyze tables
ANALYZE;
```

### 10.2 Redis Caching

**Cache Configuration:**
```javascript
const redis = require('redis');

const client = redis.createClient({
  url: process.env.REDIS_URL,
  retry_strategy: (options) => {
    if (options.error && options.error.code === 'ECONNREFUSED') {
      return new Error('Redis server refused connection');
    }
    if (options.total_retry_time > 1000 * 60 * 60) {
      return new Error('Retry time exhausted');
    }
    if (options.attempt > 10) {
      return undefined;
    }
    return Math.min(options.attempt * 100, 3000);
  }
});
```

### 10.3 CDN Configuration

**CloudFlare/CloudFront:**
```javascript
// Cache static assets
app.use('/static', express.static('public', {
  maxAge: '1y',
  etag: false
}));

// Cache API responses with appropriate headers
app.use('/api/fpl/fixtures', (req, res, next) => {
  res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
  next();
});
```

## 11. Maintenance & Updates

### 11.1 Rolling Updates

**Zero-Downtime Deployment:**
```bash
#!/bin/bash
# deploy.sh

# Build new version
docker build -t fpl-backend:latest .

# Start new container
docker run -d --name fpl-backend-new fpl-backend:latest

# Health check
sleep 10
if curl -f http://localhost:5000/health; then
  # Update load balancer
  # Stop old container
  docker stop fpl-backend-old
  docker rm fpl-backend-old
  docker rename fpl-backend fpl-backend-old
  docker rename fpl-backend-new fpl-backend
else
  echo "Health check failed, rolling back"
  docker stop fpl-backend-new
  docker rm fpl-backend-new
  exit 1
fi
```

### 11.2 Database Migrations

**Migration Strategy:**
```bash
# Run migrations with downtime protection
npm run migrate:check  # Verify migration safety
npm run migrate:backup # Backup before migration
npm run migrate       # Run migrations
npm run migrate:verify # Verify migration success
```

This deployment guide provides a comprehensive approach to deploying your FPL Mobile App system. Adjust the configurations based on your specific requirements and infrastructure preferences.