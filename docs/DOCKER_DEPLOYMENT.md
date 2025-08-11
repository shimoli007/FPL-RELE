# FPL Application - Docker Production Deployment Guide

## Overview

This guide provides comprehensive instructions for deploying the FPL application using Docker in a production environment with proper security, monitoring, and scalability configurations.

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│     NGINX       │    │   Backend API   │    │   ML Service   │
│  Load Balancer  │────│   (Clustered)   │────│  (Clustered)   │
│   + SSL Term    │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                        │                       │
         │                        │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   WebSocket     │    │   PostgreSQL    │    │     Redis       │
│   Services      │    │ Primary/Replica │    │ Master/Replica  │
│                 │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                        │                       │
         └────────────────────────┼───────────────────────┘
                                  │
         ┌─────────────────────────────────────────────────┐
         │              Monitoring Stack                   │
         │  Prometheus | Grafana | AlertManager | Fluent  │
         └─────────────────────────────────────────────────┘
```

## Prerequisites

### System Requirements

- **OS**: Ubuntu 22.04 LTS (recommended) or similar Linux distribution
- **RAM**: Minimum 16GB, Recommended 32GB+
- **CPU**: Minimum 8 cores, Recommended 16+ cores
- **Storage**: Minimum 500GB SSD, Recommended 1TB+ SSD
- **Network**: High-speed internet connection with static IP

### Software Requirements

```bash
# Docker Engine (minimum version 24.0.0)
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Docker Compose (minimum version 2.20.0)
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Additional tools
sudo apt-get update
sudo apt-get install -y htop iotop nethogs fail2ban ufw openssl
```

## Directory Structure

```
/opt/fpl/
├── app/                     # Application code
├── data/                    # Persistent data
│   ├── postgres/           # PostgreSQL data
│   ├── postgres-replica/   # PostgreSQL replica data
│   ├── redis/              # Redis data
│   ├── redis-replica/      # Redis replica data
│   ├── ml-models/          # ML model files
│   ├── ml-cache/           # ML cache data
│   ├── prometheus/         # Prometheus data
│   ├── grafana/            # Grafana data
│   └── alertmanager/       # AlertManager data
├── logs/                   # Application logs
│   ├── backend/
│   ├── ml-service/
│   ├── websocket/
│   ├── nginx/
│   └── postgres/
├── cache/                  # Cache directories
│   └── nginx/
├── ssl/                    # SSL certificates
├── secrets/                # Secrets backup
├── config/                 # Configuration files
└── scripts/                # Deployment scripts
```

## Initial Setup

### 1. Create Directory Structure

```bash
sudo mkdir -p /opt/fpl/{app,data/{postgres,postgres-replica,redis,redis-replica,ml-models,ml-cache,prometheus,grafana,alertmanager},logs/{backend,ml-service,websocket,nginx,postgres},cache/nginx,ssl,secrets,config,scripts}

sudo chown -R $USER:docker /opt/fpl
sudo chmod -R 755 /opt/fpl
sudo chmod 700 /opt/fpl/secrets
```

### 2. Clone Application Code

```bash
cd /opt/fpl/app
git clone <repository-url> .
git checkout main
```

### 3. SSL Certificate Setup

```bash
# Option 1: Let's Encrypt (recommended)
sudo apt-get install certbot
sudo certbot certonly --standalone -d your-domain.com -d www.your-domain.com

# Copy certificates
sudo cp /etc/letsencrypt/live/your-domain.com/fullchain.pem /opt/fpl/ssl/cert.pem
sudo cp /etc/letsencrypt/live/your-domain.com/privkey.pem /opt/fpl/ssl/key.pem

# Option 2: Self-signed certificates (development/testing only)
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout /opt/fpl/ssl/key.pem \
  -out /opt/fpl/ssl/cert.pem \
  -subj "/C=US/ST=State/L=City/O=Organization/CN=your-domain.com"

# Generate DH parameters
openssl dhparam -out /opt/fpl/ssl/dhparam.pem 2048

# Set correct permissions
sudo chmod 600 /opt/fpl/ssl/*.pem
sudo chown root:root /opt/fpl/ssl/*.pem
```

### 4. Configure Secrets

```bash
cd /opt/fpl/app
sudo ./scripts/setup-secrets.sh
```

### 5. Environment Configuration

```bash
# Copy and customize environment file
cp .env.example .env.prod

# Edit production environment variables
sudo nano /opt/fpl/.env.prod
```

## Firewall Configuration

```bash
# Enable UFW
sudo ufw enable

# Allow SSH (adjust port if using non-standard)
sudo ufw allow 22

# Allow HTTP/HTTPS
sudo ufw allow 80
sudo ufw allow 443

# Allow monitoring (restrict to monitoring networks)
sudo ufw allow from 10.0.0.0/8 to any port 9090  # Prometheus
sudo ufw allow from 10.0.0.0/8 to any port 3000  # Grafana

# Deny all other incoming by default
sudo ufw default deny incoming
sudo ufw default allow outgoing
```

## Deployment

### 1. Build and Pull Images

```bash
cd /opt/fpl/app

# Set registry and tag
export REGISTRY_URL=your-registry.com/fpl-app
export IMAGE_TAG=latest

# Build images (if building locally)
docker-compose -f docker-compose.prod.yml build

# Or pull from registry
docker-compose -f docker-compose.prod.yml pull
```

### 2. Deploy Services

```bash
# Deploy in stages for zero-downtime deployment

# Stage 1: Infrastructure services
docker-compose -f docker-compose.prod.yml up -d \
  postgres-primary postgres-replica \
  redis-master redis-replica

# Wait for databases to be ready
sleep 30

# Stage 2: Application services
docker-compose -f docker-compose.prod.yml up -d \
  backend-1 backend-2 \
  ml-service-1 ml-service-2 \
  websocket-1 websocket-2

# Wait for applications to be ready
sleep 20

# Stage 3: Load balancer and monitoring
docker-compose -f docker-compose.prod.yml up -d \
  nginx \
  prometheus grafana alertmanager \
  fluent-bit
```

### 3. Health Check Verification

```bash
# Check service status
docker-compose -f docker-compose.prod.yml ps

# Test health endpoints
curl -f https://your-domain.com/health
curl -f https://your-domain.com/api/health

# Check logs
docker-compose -f docker-compose.prod.yml logs -f backend-1
```

## Monitoring Setup

### 1. Access Monitoring Dashboards

- **Grafana**: https://your-domain.com:3000 (admin/your-password)
- **Prometheus**: https://your-domain.com:9090
- **AlertManager**: https://your-domain.com:9093

### 2. Configure Alerts

```bash
# Test alert configuration
docker exec -it fpl-prometheus-prod promtool check config /etc/prometheus/prometheus.yml
docker exec -it fpl-prometheus-prod promtool check rules /etc/prometheus/rules/*.yml

# Test alertmanager configuration
docker exec -it fpl-alertmanager-prod amtool check-config /etc/alertmanager/alertmanager.yml
```

## Backup Strategy

### 1. Automated Database Backups

```bash
# Create backup script
cat > /opt/fpl/scripts/backup-database.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/opt/fpl/backups/$(date +%Y-%m-%d)"
mkdir -p "$BACKUP_DIR"

# PostgreSQL backup
docker exec fpl-postgres-primary pg_dump -U fpl_user fpl_prod | gzip > "$BACKUP_DIR/postgres-$(date +%H%M%S).sql.gz"

# Redis backup
docker exec fpl-redis-master redis-cli BGSAVE
docker cp fpl-redis-master:/data/dump.rdb "$BACKUP_DIR/redis-$(date +%H%M%S).rdb"

# Cleanup old backups (keep 30 days)
find /opt/fpl/backups -type d -mtime +30 -exec rm -rf {} \;
EOF

chmod +x /opt/fpl/scripts/backup-database.sh

# Add to crontab
echo "0 2 * * * /opt/fpl/scripts/backup-database.sh" | sudo crontab -
```

### 2. Application Data Backup

```bash
# Backup ML models and cache
rsync -av /opt/fpl/data/ml-models/ /backup/location/ml-models/
rsync -av /opt/fpl/data/ml-cache/ /backup/location/ml-cache/
```

## Scaling

### Horizontal Scaling

```bash
# Scale backend services
docker-compose -f docker-compose.prod.yml up -d --scale backend=4

# Scale ML services
docker-compose -f docker-compose.prod.yml up -d --scale ml-service=3

# Update NGINX upstream configuration accordingly
```

### Vertical Scaling

Update resource limits in `docker-compose.prod.yml`:

```yaml
services:
  backend-1:
    deploy:
      resources:
        limits:
          cpus: '4.0'
          memory: 4G
        reservations:
          cpus: '2.0'
          memory: 2G
```

## Security Hardening

### 1. Container Security

```bash
# Run security scan
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  aquasec/trivy image your-registry.com/fpl-backend:latest

# Check for vulnerabilities
docker run --rm -v /opt/fpl/app:/app \
  aquasec/trivy fs /app
```

### 2. Network Security

```bash
# Isolate networks
docker network create --driver bridge --internal database-network
docker network create --driver bridge --internal cache-network
```

### 3. Secret Rotation

```bash
# Regular secret rotation (every 90 days)
./scripts/setup-secrets.sh

# Update application services
docker-compose -f docker-compose.prod.yml up -d --force-recreate
```

## Troubleshooting

### Common Issues

1. **Service won't start**
   ```bash
   docker-compose -f docker-compose.prod.yml logs service-name
   docker exec -it container-name /bin/sh
   ```

2. **Database connection issues**
   ```bash
   docker exec -it fpl-postgres-primary psql -U fpl_user -d fpl_prod
   ```

3. **SSL certificate issues**
   ```bash
   openssl x509 -in /opt/fpl/ssl/cert.pem -text -noout
   nginx -t
   ```

4. **Memory/CPU issues**
   ```bash
   docker stats
   htop
   ```

### Log Analysis

```bash
# View aggregated logs
docker-compose -f docker-compose.prod.yml logs -f --tail=100

# Filter specific service logs
docker-compose -f docker-compose.prod.yml logs -f backend-1

# Real-time monitoring
tail -f /opt/fpl/logs/nginx/access.log | jq .
```

## Performance Tuning

### 1. Database Optimization

```sql
-- PostgreSQL tuning
ALTER SYSTEM SET shared_buffers = '256MB';
ALTER SYSTEM SET effective_cache_size = '1GB';
ALTER SYSTEM SET maintenance_work_mem = '64MB';
ALTER SYSTEM SET checkpoint_completion_target = 0.9;
SELECT pg_reload_conf();
```

### 2. Redis Optimization

```bash
# Redis configuration tuning
docker exec fpl-redis-master redis-cli CONFIG SET maxmemory-policy allkeys-lru
docker exec fpl-redis-master redis-cli CONFIG SET save "900 1 300 10 60 10000"
```

### 3. Application Tuning

```bash
# Node.js heap size
export NODE_OPTIONS="--max-old-space-size=2048"

# Python worker settings
export WORKER_CONNECTIONS=1000
export MAX_WORKERS=4
```

## Maintenance

### Regular Tasks

1. **Weekly**:
   - Check disk usage: `df -h`
   - Review application logs
   - Update security patches: `sudo apt update && sudo apt upgrade`

2. **Monthly**:
   - Rotate logs: `logrotate -f /etc/logrotate.conf`
   - Update Docker images
   - Review monitoring dashboards

3. **Quarterly**:
   - Rotate secrets
   - Performance review and optimization
   - Security audit

### Update Procedure

```bash
# 1. Backup current state
./scripts/backup-database.sh

# 2. Pull new images
docker-compose -f docker-compose.prod.yml pull

# 3. Rolling update
docker-compose -f docker-compose.prod.yml up -d --no-deps backend-1
sleep 30
docker-compose -f docker-compose.prod.yml up -d --no-deps backend-2

# 4. Verify health
curl -f https://your-domain.com/health

# 5. Update other services
docker-compose -f docker-compose.prod.yml up -d
```

## Support and Contacts

- **Emergency Contact**: ops-team@fpl-app.com
- **Documentation**: https://docs.fpl-app.com
- **Monitoring**: https://monitoring.fpl-app.com
- **Status Page**: https://status.fpl-app.com

---

**Remember**: Always test deployments in a staging environment before applying to production!