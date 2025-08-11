#!/bin/bash

# Production Secrets Setup Script for FPL Application
# This script creates Docker secrets for production deployment

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SECRETS_DIR="/opt/fpl/secrets"
BACKUP_DIR="/opt/fpl/secrets/backup"
LOG_FILE="/opt/fpl/logs/secrets-setup.log"

# Ensure we're running as root
if [[ $EUID -ne 0 ]]; then
   echo -e "${RED}This script must be run as root${NC}" 
   exit 1
fi

# Create directories
mkdir -p "$SECRETS_DIR" "$BACKUP_DIR" "$(dirname "$LOG_FILE")"
chmod 700 "$SECRETS_DIR" "$BACKUP_DIR"

# Logging function
log() {
    echo "$(date '+%Y-%m-%d %H:%M:%S') - $1" | tee -a "$LOG_FILE"
}

# Generate secure random string
generate_secret() {
    local length=${1:-32}
    openssl rand -base64 "$length" | tr -d "=+/" | cut -c1-"$length"
}

# Generate strong password
generate_password() {
    local length=${1:-16}
    openssl rand -base64 "$length" | tr -d "=+/" | cut -c1-"$length"
}

# Create Docker secret
create_docker_secret() {
    local secret_name="$1"
    local secret_value="$2"
    local backup_existing="${3:-true}"
    
    # Backup existing secret if requested
    if [[ "$backup_existing" == "true" ]] && docker secret ls | grep -q "$secret_name"; then
        log "Backing up existing secret: $secret_name"
        echo "$(date '+%Y-%m-%d_%H-%M-%S')" > "$BACKUP_DIR/${secret_name}.backup"
    fi
    
    # Remove existing secret
    if docker secret ls | grep -q "$secret_name"; then
        docker secret rm "$secret_name" 2>/dev/null || true
        log "Removed existing secret: $secret_name"
    fi
    
    # Create new secret
    echo "$secret_value" | docker secret create "$secret_name" - > /dev/null
    log "Created secret: $secret_name"
}

# Prompt for user input with validation
prompt_secret() {
    local prompt="$1"
    local var_name="$2"
    local default_value="${3:-}"
    local is_password="${4:-false}"
    
    if [[ "$is_password" == "true" ]]; then
        echo -e "${BLUE}$prompt${NC}"
        read -s -p "Enter value (or press Enter for auto-generated): " user_input
        echo
        if [[ -z "$user_input" && -n "$default_value" ]]; then
            user_input="$default_value"
        elif [[ -z "$user_input" ]]; then
            user_input=$(generate_password)
            echo -e "${YELLOW}Auto-generated secure password${NC}"
        fi
    else
        echo -e "${BLUE}$prompt${NC}"
        read -p "Enter value$([ -n "$default_value" ] && echo " (default: $default_value)"): " user_input
        if [[ -z "$user_input" && -n "$default_value" ]]; then
            user_input="$default_value"
        fi
    fi
    
    eval "$var_name='$user_input'"
}

# Validate email format
validate_email() {
    local email="$1"
    if [[ ! "$email" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
        echo -e "${RED}Invalid email format: $email${NC}"
        return 1
    fi
}

echo -e "${GREEN}=== FPL Application Secrets Setup ===${NC}"
echo -e "${YELLOW}This script will create Docker secrets for production deployment.${NC}"
echo -e "${YELLOW}Please provide the following information:${NC}"
echo

# Database Configuration
echo -e "${BLUE}=== Database Configuration ===${NC}"
prompt_secret "Database name" "DB_NAME" "fpl_prod"
prompt_secret "Database user" "DB_USER" "fpl_user"
prompt_secret "Database password" "DB_PASSWORD" "" "true"

# Redis Configuration
echo -e "${BLUE}=== Redis Configuration ===${NC}"
prompt_secret "Redis password" "REDIS_PASSWORD" "" "true"

# Application Secrets
echo -e "${BLUE}=== Application Secrets ===${NC}"
prompt_secret "JWT Secret (32+ characters)" "JWT_SECRET" "$(generate_secret 32)"
prompt_secret "Session Secret" "SESSION_SECRET" "$(generate_secret 32)"

# CORS Origins
echo -e "${BLUE}=== CORS Configuration ===${NC}"
prompt_secret "Allowed CORS origins (comma-separated)" "CORS_ORIGINS" "https://your-domain.com,https://app.your-domain.com"

# Admin Credentials
echo -e "${BLUE}=== Admin Credentials ===${NC}"
prompt_secret "Grafana admin username" "GRAFANA_USER" "admin"
prompt_secret "Grafana admin password" "GRAFANA_PASSWORD" "" "true"
prompt_secret "Grafana secret key" "GRAFANA_SECRET_KEY" "$(generate_secret 32)"

# Grafana Database
echo -e "${BLUE}=== Grafana Database ===${NC}"
prompt_secret "Grafana database name" "GRAFANA_DB_NAME" "grafana"
prompt_secret "Grafana database user" "GRAFANA_DB_USER" "grafana_user"
prompt_secret "Grafana database password" "GRAFANA_DB_PASSWORD" "" "true"

# API Keys
echo -e "${BLUE}=== External API Keys ===${NC}"
prompt_secret "FPL API Key (if required)" "FPL_API_KEY" ""
prompt_secret "OpenAI API Key (for AI features)" "OPENAI_API_KEY" ""
prompt_secret "SendGrid API Key (for emails)" "SENDGRID_API_KEY" ""

# SSL Configuration
echo -e "${BLUE}=== SSL Configuration ===${NC}"
if [[ ! -f "/opt/fpl/ssl/cert.pem" ]]; then
    echo -e "${YELLOW}SSL certificates not found. You should place them in /opt/fpl/ssl/${NC}"
    echo -e "${YELLOW}Required files: cert.pem, key.pem, dhparam.pem${NC}"
fi

# Create secrets
echo -e "${GREEN}=== Creating Docker Secrets ===${NC}"

# Database secrets
create_docker_secret "db_name" "$DB_NAME"
create_docker_secret "db_user" "$DB_USER"
create_docker_secret "db_password" "$DB_PASSWORD"

# Redis secrets
create_docker_secret "redis_password" "$REDIS_PASSWORD"

# Application secrets
create_docker_secret "jwt_secret" "$JWT_SECRET"
create_docker_secret "session_secret" "$SESSION_SECRET"
create_docker_secret "cors_origins" "$CORS_ORIGINS"

# Admin credentials
create_docker_secret "grafana_user" "$GRAFANA_USER"
create_docker_secret "grafana_password" "$GRAFANA_PASSWORD"
create_docker_secret "grafana_secret_key" "$GRAFANA_SECRET_KEY"

# Grafana database
create_docker_secret "grafana_db_name" "$GRAFANA_DB_NAME"
create_docker_secret "grafana_db_user" "$GRAFANA_DB_USER"
create_docker_secret "grafana_db_password" "$GRAFANA_DB_PASSWORD"

# API keys (only if provided)
[[ -n "$FPL_API_KEY" ]] && create_docker_secret "fpl_api_key" "$FPL_API_KEY"
[[ -n "$OPENAI_API_KEY" ]] && create_docker_secret "openai_api_key" "$OPENAI_API_KEY"
[[ -n "$SENDGRID_API_KEY" ]] && create_docker_secret "sendgrid_api_key" "$SENDGRID_API_KEY"

# Create environment file for production
echo -e "${GREEN}=== Creating Production Environment File ===${NC}"

cat > /opt/fpl/.env.prod << EOF
# Production Environment Variables
# Generated on $(date)

NODE_ENV=production
DOCKER_ENV=production
LOG_LEVEL=info

# Database
DB_HOST=postgres-primary
DB_READ_HOST=postgres-replica
DB_PORT=5432

# Redis
REDIS_HOST=redis-master
REDIS_REPLICA_HOST=redis-replica
REDIS_PORT=6379

# API Configuration
API_RATE_LIMIT=100
CORS_CREDENTIALS=true

# SSL/TLS
SSL_ENABLED=true

# Feature Flags
FEATURE_AI_RECOMMENDATIONS=true
FEATURE_ADVANCED_ANALYTICS=true
FEATURE_SOCIAL_LOGIN=true
FEATURE_PUSH_NOTIFICATIONS=true

# Performance
NODE_OPTIONS=--max-old-space-size=2048
CLUSTER_MODE=true

# Registry (update with your actual registry)
REGISTRY_URL=your-registry.com/fpl-app
IMAGE_TAG=latest
EOF

chmod 600 /opt/fpl/.env.prod

# Create secrets summary
echo -e "${GREEN}=== Secrets Summary ===${NC}"
echo "The following secrets have been created:"
docker secret ls | grep -E "(db_|redis_|jwt_|session_|cors_|grafana_|fpl_|openai_|sendgrid_)" || true

# Security recommendations
echo -e "${YELLOW}=== Security Recommendations ===${NC}"
echo "1. Regularly rotate secrets (recommended: every 90 days)"
echo "2. Monitor access to secrets using Docker logs"
echo "3. Backup secrets securely before rotation"
echo "4. Use hardware security modules (HSM) for additional security"
echo "5. Implement secret scanning in your CI/CD pipeline"
echo "6. Restrict access to the secrets directory: $SECRETS_DIR"

# Create rotation reminder
cat > /opt/fpl/scripts/rotate-secrets.sh << 'EOF'
#!/bin/bash
# Secret rotation reminder script
# Add this to crontab for regular reminders: 0 9 * * 1 /opt/fpl/scripts/rotate-secrets.sh

LAST_ROTATION_FILE="/opt/fpl/secrets/.last_rotation"
ROTATION_DAYS=90

if [[ -f "$LAST_ROTATION_FILE" ]]; then
    LAST_ROTATION=$(cat "$LAST_ROTATION_FILE")
    DAYS_SINCE=$(($(date +%s) - LAST_ROTATION))
    DAYS_SINCE=$((DAYS_SINCE / 86400))
    
    if [[ $DAYS_SINCE -gt $ROTATION_DAYS ]]; then
        echo "WARNING: Secrets are $DAYS_SINCE days old. Consider rotating them."
        # Send notification (implement your preferred method)
    fi
else
    echo "$(date +%s)" > "$LAST_ROTATION_FILE"
fi
EOF

chmod +x /opt/fpl/scripts/rotate-secrets.sh

echo -e "${GREEN}=== Setup Complete ===${NC}"
echo "Secrets have been created and stored securely."
echo "Production environment file created at: /opt/fpl/.env.prod"
echo "Log file available at: $LOG_FILE"
echo
echo -e "${BLUE}Next steps:${NC}"
echo "1. Review and test the configuration"
echo "2. Set up SSL certificates in /opt/fpl/ssl/"
echo "3. Configure monitoring and alerting"
echo "4. Run the production deployment"
echo "5. Set up secret rotation schedule"

log "Secrets setup completed successfully"