#!/bin/bash

echo "🗃️  Running database migrations..."

# Check if database container is running
if ! docker ps | grep -q fpl_postgres; then
    echo "❌ PostgreSQL container is not running. Please start it first with 'docker-compose up postgres'"
    exit 1
fi

# Wait for database to be ready
echo "⏳ Waiting for database to be ready..."
until docker exec fpl_postgres pg_isready -U fpl_user -d fpl_mobile_app; do
    sleep 2
done

# Run migrations
echo "📝 Running migrations..."
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/001_create_users.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/002_create_league_systems.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/003_create_divisions.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/004_create_memberships.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/005_create_promotion_history.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/006_create_achievements.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/007_create_notifications.sql
docker exec fpl_postgres psql -U fpl_user -d fpl_mobile_app -f /docker-entrypoint-initdb.d/008_create_indexes.sql

echo "✅ Database migrations completed successfully!"